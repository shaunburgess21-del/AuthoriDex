import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { isCardTypeTourActive, subscribeCardTypeTourActive } from "@/lib/cardTypeTour";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { ANON_BUDGET_QUERY_KEY } from "@/hooks/useAnonBudget";
import { MATCHUP_USER_VOTES_KEY } from "@/hooks/useMatchupVotes";
import { isAuthSurfaceRoute } from "@/lib/anonFirstVoteNudge";
import { ME_VOTES_QUERY_KEY, subscribeDailyVoteGoal } from "@/lib/dailyVoteGoal";
import { logFunnelEvent } from "@/lib/funnelTelemetry";
import { canShowInterrupt, consumeInterrupt } from "@/lib/interruptArbiter";
import { browserLocalStorage } from "@/lib/returningUserStrip";
import { VOTE_FEED_REVEAL_FIRST_MATCHUP } from "@/lib/voteMixedFeed";
import {
  TOUR_AUTOSTART_IDLE_MS,
  WELCOME_TOUR_CARD_ATTR,
  bindAutostartScrollWatch,
  decideTourAutostart,
  isWelcomeTourActive,
  pickPracticeTarget,
  readLocalHasVote,
  readPracticeCandidates,
  readTourPending,
  readTourSeen,
  type ListableVoteStorage,
  requestWelcomeTour,
  stepAutostart,
  tourBlockedByOtherPrompt,
  tourSignalsFromQueries,
  waitForSettledNode,
  type AutostartEvent,
  type AutostartMachine,
  type TourPromptBlock,
  type TourQuerySnapshot,
} from "@/lib/welcomeTour";

const WELCOME_TOUR_INTERRUPT_ID = "welcome_tour";
const WELCOME_TOUR_INTERRUPT_CAP = 1;
const TARGET_WAIT_MS = 12_000;

function querySnapshot(query: {
  status: string;
  fetchStatus: string;
  data: unknown;
}): TourQuerySnapshot {
  const status = query.status === "success" || query.status === "error" ? query.status : "pending";
  const fetchStatus = query.fetchStatus === "fetching" || query.fetchStatus === "paused"
    ? query.fetchStatus
    : "idle";
  return { status, fetchStatus, data: query.data };
}

function readPromptBlock(): TourPromptBlock {
  return {
    dialogOpen: Boolean(document.querySelector(
      '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
    )),
    helpChatOpen: Boolean(document.querySelector("[data-testid='help-chat-panel']")),
    firstVoteNudgeOpen: Boolean(document.querySelector("[data-testid='anon-first-vote-nudge']")),
    authSurface: isAuthSurfaceRoute(window.location.pathname),
    quickVoteNudgeOpen: document.documentElement.dataset.quickVoteNudge === "open",
  };
}

/** The card auto-start will spotlight, once the vote page has published the list. */
function mountedTourTarget(): HTMLElement | null {
  const published = readPracticeCandidates();
  if (published == null) return null;
  if (published.length === 0) {
    return document.querySelector<HTMLElement>("[data-testid='vote-mixed-feed']")
      ?? document.querySelector<HTMLElement>("[data-testid='vote-sticky-band']");
  }
  const picked = pickPracticeTarget(published);
  if (!picked) return null;
  const nodes = document.querySelectorAll<HTMLElement>(`[${WELCOME_TOUR_CARD_ATTR}]`);
  for (const node of nodes) {
    if (node.getAttribute("data-matchup-id") !== picked.id) continue;
    if (node.closest('[aria-hidden="true"]')) continue;
    const box = node.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) return node;
  }
  return null;
}

function revealTarget(): void {
  const published = readPracticeCandidates();
  const picked = published && published.length > 0 ? pickPracticeTarget(published) : null;
  window.dispatchEvent(new CustomEvent(VOTE_FEED_REVEAL_FIRST_MATCHUP, {
    detail: picked ? { matchupId: picked.id } : null,
  }));
}

/**
 * On the vote hub, open the welcome tour once for a visitor with no ballot.
 * Vote queries are only observed. A miss or an error does not start it.
 */
export function useWelcomeTourAutostart(): void {
  const { user, loading } = useAuth();
  const matchupVotes = useQuery({ queryKey: MATCHUP_USER_VOTES_KEY, enabled: false });
  const anonBudget = useQuery({ queryKey: ANON_BUDGET_QUERY_KEY, enabled: false });
  const meVotes = useQuery({ queryKey: ME_VOTES_QUERY_KEY, enabled: false });
  const matchupStatus = matchupVotes.status;
  const matchupFetch = matchupVotes.fetchStatus;
  const matchupData = matchupVotes.data;
  const budgetStatus = anonBudget.status;
  const budgetFetch = anonBudget.fetchStatus;
  const budgetData = anonBudget.data;
  const meStatus = meVotes.status;
  const meFetch = meVotes.fetchStatus;
  const meData = meVotes.data;

  const gate = useMemo(() => {
    let store: ListableVoteStorage | null = null;
    let session: Pick<ListableVoteStorage, "getItem"> | null = null;
    try {
      store = window.localStorage;
      session = window.sessionStorage;
    } catch {
      store = null;
      session = null;
    }
    const localHasVote = readLocalHasVote(store, session);
    return tourSignalsFromQueries({
      seen: store ? readTourSeen(store) : false,
      authPending: loading,
      signedIn: !loading && user != null,
      localHasVote,
      checklistTicked: false,
      matchupVotes: querySnapshot({ status: matchupStatus, fetchStatus: matchupFetch, data: matchupData }),
      anonBudget: querySnapshot({ status: budgetStatus, fetchStatus: budgetFetch, data: budgetData }),
      meVotes: querySnapshot({ status: meStatus, fetchStatus: meFetch, data: meData }),
    });
  }, [
    budgetData,
    budgetFetch,
    budgetStatus,
    loading,
    matchupData,
    matchupFetch,
    matchupStatus,
    meData,
    meFetch,
    meStatus,
    user,
  ]);

  const gateKey = [
    gate.pending ? "1" : "0",
    gate.signals.seen ? "1" : "0",
    String(gate.signals.hasPriorVote),
    String(gate.signals.localHasVote),
    String(gate.signals.signedInVotes),
    String(gate.signals.matchupVotes),
    String(gate.signals.anonBudgetVote),
  ].join(":");
  const signalsRef = useRef(gate.signals);
  signalsRef.current = gate.signals;
  const loggedReason = useRef<string | null>(null);
  const userScrolledRef = useRef(false);
  const onUserScrollRef = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    return bindAutostartScrollWatch(window, () => {
      userScrolledRef.current = true;
      onUserScrollRef.current?.();
    });
  }, []);

  useEffect(() => {
    if (gate.pending) return;
    const decision = decideTourAutostart(signalsRef.current);
    if (!decision.start) {
      if (loggedReason.current === decision.reason) return;
      loggedReason.current = decision.reason;
      logFunnelEvent("tour_autostart_suppressed", "vote", { reason: decision.reason });
      return;
    }
    const path = window.location.pathname;
    if (path !== "/" && path !== "/vote") return;
    if (isWelcomeTourActive()) return;
    if (isCardTypeTourActive()) {
      if (loggedReason.current !== "interrupted") {
        loggedReason.current = "interrupted";
        logFunnelEvent("tour_autostart_suppressed", "vote", { reason: "interrupted" });
      }
      return;
    }
    try {
      if (readTourPending(window.sessionStorage)) return;
    } catch {
      return;
    }
    if (userScrolledRef.current) {
      if (loggedReason.current !== "interrupted") {
        loggedReason.current = "interrupted";
        logFunnelEvent("tour_autostart_suppressed", "vote", { reason: "interrupted" });
      }
      return;
    }

    let machine: AutostartMachine = { status: "pending", settled: false };
    let stop = false;
    let opened = false;
    let suppressed = false;
    let idleTimer = 0;
    let revealed = false;
    const started = performance.now();

    const suppress = (reason: "interrupted" | "seen" | "data_unavailable" | "has_vote") => {
      if (suppressed || opened) return;
      suppressed = true;
      stop = true;
      window.clearTimeout(idleTimer);
      logFunnelEvent("tour_autostart_suppressed", "vote", { reason });
    };
    const cancel = (type: Extract<AutostartEvent, { type: string }>["type"]) => {
      if (type === "settled" || type === "idle_elapsed") return;
      machine = stepAutostart(machine, { type });
      if (machine.status === "cancelled") suppress("interrupted");
    };

    onUserScrollRef.current = () => cancel("scroll");

    const onPointer = (event: Event) => {
      const target = event.target;
      const menu = target instanceof Element && Boolean(target.closest(
        "[data-testid='button-user-menu'], [data-testid='user-menu'], [role='menu']",
      ));
      cancel(menu ? "menu" : "tap");
    };
    const onKey = (event: KeyboardEvent) => {
      const scrolls = event.key === " " || event.key === "PageUp" || event.key === "PageDown"
        || event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "Home" || event.key === "End";
      if (scrolls) cancel("scroll");
    };
    const onLeave = () => cancel("leave");
    const onDialog = () => {
      if (tourBlockedByOtherPrompt(readPromptBlock())) cancel("dialog");
    };
    const unsubscribeVote = subscribeDailyVoteGoal(() => cancel("vote"));
    const unsubscribeCardTour = subscribeCardTypeTourActive(() => {
      if (isCardTypeTourActive()) cancel("dialog");
    });
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pagehide", onLeave);
    const observer = typeof MutationObserver !== "undefined"
      ? new MutationObserver(onDialog)
      : null;
    observer?.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-state"],
    });

    const open = () => {
      if (stop || machine.status !== "pending") return;
      if (isCardTypeTourActive()) {
        cancel("dialog");
        return;
      }
      const store = browserLocalStorage();
      if (store && readTourSeen(store)) {
        suppress("seen");
        return;
      }
      const latest = decideTourAutostart(signalsRef.current);
      if (!latest.start) {
        suppress(latest.reason);
        return;
      }
      if (tourBlockedByOtherPrompt(readPromptBlock())) {
        cancel("dialog");
        return;
      }
      if (!canShowInterrupt(WELCOME_TOUR_INTERRUPT_ID, WELCOME_TOUR_INTERRUPT_CAP)) {
        cancel("dialog");
        return;
      }
      if (!consumeInterrupt(WELCOME_TOUR_INTERRUPT_ID, WELCOME_TOUR_INTERRUPT_CAP)) {
        cancel("dialog");
        return;
      }
      machine = stepAutostart(machine, { type: "idle_elapsed" });
      if (machine.status !== "open") return;
      opened = true;
      // Opening writes the seen flag, which re-runs this effect. That pass
      // must not also log a suppression.
      loggedReason.current = "seen";
      requestWelcomeTour("auto");
    };

    const run = async () => {
      while (!stop && performance.now() - started < TARGET_WAIT_MS) {
        if (mountedTourTarget()) break;
        if (!revealed && performance.now() - started > 400) {
          revealed = true;
          revealTarget();
        }
        await new Promise((resolve) => window.setTimeout(resolve, 50));
      }
      if (stop) return;
      if (!mountedTourTarget()) {
        suppress("data_unavailable");
        return;
      }
      const box = await waitForSettledNode(() => mountedTourTarget(), () => stop);
      if (stop) return;
      if (!box) {
        suppress("data_unavailable");
        return;
      }
      machine = stepAutostart(machine, { type: "settled" });
      if (machine.status !== "pending" || !machine.settled) return;
      idleTimer = window.setTimeout(open, TOUR_AUTOSTART_IDLE_MS);
    };
    void run();

    return () => {
      stop = true;
      onUserScrollRef.current = null;
      window.clearTimeout(idleTimer);
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pagehide", onLeave);
      observer?.disconnect();
      unsubscribeVote();
      unsubscribeCardTour();
      if (!opened && !suppressed && window.location.pathname !== path) {
        logFunnelEvent("tour_autostart_suppressed", "vote", { reason: "interrupted" });
      }
    };
    // gateKey already changes when the signals do. The ref is the latest copy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gateKey]);
}
