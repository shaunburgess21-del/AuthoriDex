import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  PRACTICE_CARD_WAIT_MS,
  PREDICT_NAV_TEST_IDS,
  RANKINGS_NAV_TEST_IDS,
  WELCOME_TOUR_PENDING_KEY,
  WELCOME_TOUR_REAL_VOTE_LOGGED_KEY,
  WELCOME_TOUR_REAL_VOTE_PENDING_KEY,
  WELCOME_TOUR_SEEN_KEY,
  advanceTour,
  armTourRealVote,
  clearTourPending,
  consumeTourRealVote,
  currentTourStep,
  formatLivePercent,
  roundSplitTo100,
  lockDocumentScroll,
  pickPracticeTarget,
  pickVisibleId,
  placeBubble,
  practicePercentDataset,
  practiceRevealCopy,
  practiceVoteState,
  readPracticeSplit,
  readTourPending,
  readTourPracticeTargetId,
  readTourSeen,
  rectNeedsScroll,
  isTourVoteBlocked,
  requestWelcomeTour,
  resetWelcomeTourBus,
  setTourPracticeOverlay,
  setTourPracticeTarget,
  setWelcomeTourActive,
  tourPracticeIgnoresVote,
  anonBudgetVoteFromPayload,
  bindAutostartScrollWatch,
  decideTourAutostart,
  emptyProgrammaticScroll,
  endProgrammaticScroll,
  eventTargetsTourSkip,
  noteProgrammaticScroll,
  programmaticScrollActive,
  programmaticScrollHoldMs,
  userScrollCancelsAutostart,
  wheelCancelsAutostart,
  matchupVotesFromPayload,
  readLocalHasVote,
  shouldAutoStartTour,
  signedInVotesFromPayload,
  stepAutostart,
  tourBlockedByOtherPrompt,
  tourSignalsFromQueries,
  tourTelemetrySource,
  shouldSkipPractice,
  startRunning,
  stepsForTour,
  subscribeTourRequest,
  takeTourRequest,
  tourNextLabel,
  tourReplayDestination,
  tourStepCopy,
  withoutPractice,
  WELCOME_TOUR_NUDGE_QUIET_KEY,
  WELCOME_TOUR_NUDGE_QUIET_MS,
  readTourNudgeQuietUntil,
  writeTourNudgeQuiet,
  writeTourPending,
  writeTourSeen,
  type TourPhase,
  type TourStorage,
} from "../client/src/lib/welcomeTour";

function memory(initial: Record<string, string> = {}): TourStorage & { snapshot(): Record<string, string> } {
  const data = { ...initial };
  return {
    getItem: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
    snapshot: () => ({ ...data }),
  };
}

function throwingStorage(): TourStorage {
  return {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };
}

const tourUi = readFileSync(new URL("../client/src/components/vote/WelcomeTour.tsx", import.meta.url), "utf8");
const preview = readFileSync(new URL("../client/src/components/vote/WelcomeTourPreview.tsx", import.meta.url), "utf8");
const checklist = readFileSync(new URL("../client/src/components/vote/WelcomeChecklist.tsx", import.meta.url), "utf8");
const versus = readFileSync(new URL("../client/src/components/matchups/VersusCard.tsx", import.meta.url), "utf8");
const funnel = readFileSync(new URL("../client/src/lib/funnelTelemetry.ts", import.meta.url), "utf8");
const host = readFileSync(new URL("../client/src/components/quick-vote/QuickVoteHost.tsx", import.meta.url), "utf8");
const help = readFileSync(new URL("../client/src/components/help-chat/HelpChat.tsx", import.meta.url), "utf8");
const nudge = readFileSync(new URL("../client/src/components/AnonFirstVoteNudge.tsx", import.meta.url), "utf8");
const swipe = readFileSync(new URL("../client/src/components/vote/MatchupCategorySwipe.tsx", import.meta.url), "utf8");
const menu = readFileSync(new URL("../client/src/components/UserMenu.tsx", import.meta.url), "utf8");
const tourLib = readFileSync(new URL("../client/src/lib/welcomeTour.ts", import.meta.url), "utf8");
const votePage = readFileSync(new URL("../client/src/pages/VotePage.tsx", import.meta.url), "utf8");

describe("welcome tour seen state", () => {
  it("stays unseen until skip or completion writes the device flag", () => {
    const store = memory();
    assert.equal(readTourSeen(store), false);
    assert.equal(shouldAutoStartTour(), false);
    writeTourSeen(store);
    assert.equal(readTourSeen(store), true);
    assert.equal(store.getItem(WELCOME_TOUR_SEEN_KEY), "1");
    assert.equal(shouldAutoStartTour(), false);
  });

  it("does not auto-start from the seen flag or a prior vote", () => {
    for (const seen of [false, true]) {
      for (const hasPriorVote of [null, false, true] as const) {
        assert.equal(shouldAutoStartTour({ seen, hasPriorVote }), false);
      }
    }
    const autoStart = tourLib.slice(
      tourLib.indexOf("export function shouldAutoStartTour"),
      tourLib.indexOf("export interface TourQuerySnapshot"),
    );
    assert.match(autoStart, /return false/);
    assert.equal(autoStart.includes("anonBudget"), false);
    assert.equal(autoStart.includes("requestWelcomeTour"), false);
    assert.equal(checklist.includes("shouldAutoStartTour"), false);
    const model = checklist.slice(
      checklist.indexOf("function useWelcomeModel"),
      checklist.indexOf("function StepMark"),
    );
    assert.match(model, /anonBudgetProvesVote/);
    assert.equal(model.includes("requestWelcomeTour"), false);
    assert.equal(checklist.includes("requestWelcomeTour"), false);
    assert.match(checklist, /showMeHow\("link"\)/);
  });

  it("ignores storage that throws", () => {
    const store = throwingStorage();
    assert.equal(readTourSeen(store), false);
    assert.doesNotThrow(() => writeTourSeen(store));
    assert.doesNotThrow(() => armTourRealVote(store));
    assert.equal(consumeTourRealVote(store), false);
  });

  it("logs the first real vote once, and only after a tour has started", () => {
    const store = memory();
    assert.equal(consumeTourRealVote(store), false);
    armTourRealVote(store);
    assert.equal(store.getItem(WELCOME_TOUR_REAL_VOTE_PENDING_KEY), "1");
    assert.equal(consumeTourRealVote(store), true);
    assert.equal(store.getItem(WELCOME_TOUR_REAL_VOTE_LOGGED_KEY), "1");
    assert.equal(store.getItem(WELCOME_TOUR_REAL_VOTE_PENDING_KEY), null);
    armTourRealVote(store);
    assert.equal(consumeTourRealVote(store), false);
  });
});

describe("welcome tour steps", () => {
  it("skips the guided vote when the feed has no head-to-head card", () => {
    assert.deepEqual(stepsForTour(false), ["categories", "predict", "rankings", "ready"]);
    assert.equal(shouldSkipPractice({ cardFound: true, waitedMs: 9_000, feedEmpty: true }), false);
    assert.equal(shouldSkipPractice({ cardFound: false, waitedMs: 0, feedEmpty: true }), true);
    assert.equal(
      shouldSkipPractice({ cardFound: false, waitedMs: PRACTICE_CARD_WAIT_MS - 1, feedEmpty: false }),
      false,
    );
    assert.equal(
      shouldSkipPractice({ cardFound: false, waitedMs: PRACTICE_CARD_WAIT_MS, feedEmpty: false }),
      true,
    );

    const seen: string[] = [];
    let phase: TourPhase = startRunning("link", false);
    while (phase.status === "running") {
      const step = currentTourStep(phase);
      assert.ok(step);
      seen.push(step);
      const next = advanceTour(phase);
      if (next.status === "done") break;
      phase = next;
    }
    assert.deepEqual(seen, ["categories", "predict", "rankings", "ready"]);
  });

  it("walks practice, then the quick tour, and keeps the chosen split", () => {
    const started = startRunning("preview", true);
    assert.equal(currentTourStep(started), "practice_tap");
    assert.equal(tourNextLabel("practice_tap"), null);
    assert.equal(tourNextLabel("categories"), "Next");
    assert.equal(tourNextLabel("ready"), "Done");

    const reveal = advanceTour({ ...started, side: "b", split: { a: 41, b: 59 } });
    assert.equal(reveal.status, "running");
    if (reveal.status !== "running") return;
    assert.equal(currentTourStep(reveal), "practice_reveal");
    assert.equal(reveal.side, "b");
    assert.deepEqual(reveal.split, { a: 41, b: 59 });
    assert.equal(tourStepCopy("your_turn", null).title, "Now it's your turn");
    assert.equal(tourStepCopy("ready", null).title, "You're set");
  });
});

describe("practice target", () => {
  it("picks the first unvoted head-to-head in order", () => {
    assert.equal(practiceVoteState(undefined, false), "unknown");
    assert.equal(practiceVoteState(null, false), "unknown");
    assert.equal(practiceVoteState("option_b", false), "unknown");
    assert.equal(practiceVoteState(null, true), "unvoted");
    assert.equal(practiceVoteState("", true), "unvoted");
    assert.equal(practiceVoteState("option_b", true), "voted");

    assert.deepEqual(
      pickPracticeTarget([
        { id: "umbrella", vote: "voted" },
        { id: "sunny", vote: "unvoted" },
        { id: "later", vote: "unvoted" },
      ]),
      { id: "sunny", path: "unvoted" },
    );
    assert.deepEqual(
      pickPracticeTarget([
        { id: "umbrella", vote: "unknown" },
        { id: "sunny", vote: "unvoted" },
      ]),
      { id: "sunny", path: "unvoted" },
    );
    assert.equal(pickPracticeTarget([]), null);
  });

  it("uses a no-save overlay when every card is voted or the ballot is unknown", () => {
    assert.deepEqual(
      pickPracticeTarget([
        { id: "umbrella", vote: "voted" },
        { id: "sunny", vote: "voted" },
      ]),
      { id: "umbrella", path: "overlay" },
    );
    assert.deepEqual(
      pickPracticeTarget([
        { id: "umbrella", vote: "unknown" },
        { id: "sunny", vote: "voted" },
      ]),
      { id: "umbrella", path: "overlay" },
    );
    assert.deepEqual(
      pickPracticeTarget([{ id: "umbrella", vote: "unknown" }]),
      { id: "umbrella", path: "overlay" },
    );

    assert.match(tourUi, /logFunnelEvent\("tour_practice_target", "vote", \{ path: picked\.path \}\)/);
    assert.match(tourUi, /resolvePracticePick/);
    assert.match(tourUi, /setTourPracticeOverlay\(picked\.path === "overlay" \? picked\.id : null\)/);
    assert.match(tourUi, /waitForFirstPracticeCard/);
    assert.equal(tourUi.includes("fetch("), false);
    assert.equal(tourUi.includes("/api/"), false);
    assert.equal(tourUi.includes("apiRequest"), false);
    assert.equal(tourUi.includes("trackVoteCast"), false);

    assert.match(versus, /data-matchup-id=\{matchup\.id\}/);
    assert.match(versus, /data-tour-vote=\{tourVoteAttr\}/);
    assert.match(versus, /data-tour-practice-overlay=\{practiceOverlay \? "true" : undefined\}/);
    assert.match(versus, /const shownVote = practiceOverlay \? null : userVote/);
    assert.equal(versus.includes("md:min-h-[390px]"), false);

    assert.match(votePage, /publishPracticeCandidates/);
    assert.match(votePage, /tourVote=\{tourVoteFor\(/);
    assert.match(votePage, /votesKnown: matchupVotesKnown/);
    const feed = readFileSync(new URL("../client/src/components/vote/VoteMixedFeed.tsx", import.meta.url), "utf8");
    assert.match(feed, /detail\.matchupId/);
    const hook = readFileSync(new URL("../client/src/hooks/useMatchupVotes.tsx", import.meta.url), "utf8");
    const cast = hook.slice(
      hook.indexOf("mutationFn: async ({ matchupId, option })"),
      hook.indexOf("onMutate: ({ matchupId, option, previousVote })"),
    );
    assert.match(cast, /rejectTourVote\(matchupId\)/);
    assert.ok(cast.indexOf("rejectTourVote") < cast.indexOf("apiRequest"));

    resetWelcomeTourBus();
    setTourPracticeTarget("umbrella");
    setTourPracticeOverlay("umbrella");
    assert.equal(readTourPracticeTargetId(), "umbrella");
    assert.equal(tourPracticeIgnoresVote("umbrella"), true);
    assert.equal(tourPracticeIgnoresVote("sunny"), false);
    setWelcomeTourActive(false);
    assert.equal(tourPracticeIgnoresVote("umbrella"), false);
    assert.equal(readTourPracticeTargetId(), null);
    resetWelcomeTourBus();
  });
});

describe("practice vote data", () => {
  it("uses only finite feed percents and explains a missing split without numbers", () => {
    assert.equal(readPracticeSplit(null, "10"), null);
    assert.equal(readPracticeSplit("", "10"), null);
    assert.equal(readPracticeSplit("nope", "40"), null);
    assert.equal(readPracticeSplit("10", undefined), null);
    assert.deepEqual(readPracticeSplit("62", "38"), { a: 62, b: 38 });
    assert.deepEqual(readPracticeSplit(" 0 ", "100"), { a: 0, b: 100 });
    assert.equal(practicePercentDataset(undefined, 10), null);
    assert.equal(practicePercentDataset(Number.NaN, 10), null);
    assert.deepEqual(practicePercentDataset(0, 100), {
      "data-option-a-percent": "0",
      "data-option-b-percent": "100",
    });
    assert.equal(formatLivePercent(62), "62");
    assert.equal(formatLivePercent(62.5), "62.5");
    assert.deepEqual(roundSplitTo100(62, 38), { a: 62, b: 38 });
    assert.deepEqual(roundSplitTo100(62.6, 37.4), { a: 63, b: 37 });
    assert.deepEqual(roundSplitTo100(33.3, 66.6), { a: 33, b: 67 });
    const thirds = roundSplitTo100(33.3, 66.6);
    assert.equal(thirds && thirds.a + thirds.b, 100);
    const missing = practiceRevealCopy(null);
    assert.equal(missing.includes("%"), false);
    assert.match(missing, /not saved/);
    assert.match(practiceRevealCopy({ a: 62, b: 38 }), /62% and 38%/);
  });

  it("does not count a drag on the spotlight card as the practice tap", () => {
    assert.match(tourUi, /pointerStayedWithinSlop/);
    assert.match(tourUi, /onPointerDownCapture=\{notePracticeDown\}/);
    assert.match(tourUi, /onPointerUpCapture=\{notePracticeUp\}/);
    assert.match(tourUi, /if \(practicePress\.current\?\.drag\) return/);
  });

  it("never calls a vote API from the practice tap", () => {
    assert.match(tourUi, /logFunnelEvent\("tour_practice_vote", "vote"/);
    assert.match(tourUi, /readPracticeSplit\(/);
    assert.equal(tourUi.includes("trackVoteCast"), false);
    assert.equal(tourUi.includes("fetch("), false);
    assert.equal(tourUi.includes("/api/"), false);
    assert.equal(tourUi.includes("useAnonBudget"), false);
    assert.equal(tourUi.includes("handleMatchupVote"), false);
    assert.match(versus, /data-welcome-tour-h2h=""/);
    assert.match(versus, /practicePercentDataset\(matchup\.optionAPercent, matchup\.optionBPercent\)/);
    assert.match(funnel, /consumeTourRealVote\(localStorage\)/);
    assert.match(funnel, /logFunnelEvent\("tour_first_real_vote", "vote"\)/);
  });
});

describe("welcome tour entry points", () => {
  it("starts from the checklist in place, and from replay on the vote hub", () => {
    assert.match(checklist, /data-testid="vote-welcome-tour-slot"/);
    assert.match(checklist, /className="mt-3 h-32"/);
    assert.match(checklist, /showMeHow\("link"\)/);
    assert.match(preview, /showMeHow\("preview"\)/);
    assert.match(preview, /tour_preview_tapped/);
    assert.match(preview, /welcome-tour-preview-bar/);
    assert.equal(preview.includes("usePrefersReducedMotion"), false);
    assert.equal(preview.includes("fetch("), false);
    const css = readFileSync(new URL("../client/src/index.css", import.meta.url), "utf8");
    assert.match(css, /@keyframes welcome-tour-preview-bar/);
    assert.match(css, /@keyframes welcome-tour-preview-finger/);
    assert.match(css, /prefers-reduced-motion: reduce/);
    assert.match(menu, /showMeHow\("menu"\)/);
    assert.match(votePage, /requestWelcomeTour\("footer"\)/);
    assert.match(menu, /button-show-me-how/);
    assert.equal(tourReplayDestination("/"), null);
    assert.equal(tourReplayDestination("/vote"), null);
    assert.equal(tourReplayDestination("/rankings"), "/vote");
    assert.equal(tourReplayDestination("/how-it-works"), "/vote");
  });

  it("queues one request for a later vote-page mount", () => {
    resetWelcomeTourBus();
    const store = memory();
    writeTourPending(store, "replay");
    assert.equal(readTourPending(store), "replay");
    assert.equal(store.getItem(WELCOME_TOUR_PENDING_KEY), "replay");
    clearTourPending(store);
    assert.equal(readTourPending(store), null);

    let heard = 0;
    const stop = subscribeTourRequest(() => {
      heard += 1;
    });
    requestWelcomeTour("link");
    assert.equal(heard, 1);
    assert.equal(takeTourRequest(), "link");
    assert.equal(takeTourRequest(), null);
    stop();
    resetWelcomeTourBus();
  });
});

describe("welcome tour chrome", () => {
  it("hides the pills and the anon nudge, and turns swipe trial drags off", () => {
    assert.match(host, /useWelcomeTourActive\(\)/);
    assert.match(host, /if \(tourActive\) return null/);
    assert.match(host, /useCornerPillIntro\("quick-vote", showFab\)/);
    assert.match(help, /useWelcomeTourActive\(\)/);
    assert.match(help, /if \(hidden \|\| tourActive\) return null/);
    assert.match(help, /useCornerPillIntro\("help-chat", !hidden\)/);
    assert.match(nudge, /useWelcomeTourActive\(\)/);
    assert.match(nudge, /placement === "hidden" \|\| tourActive/);
    assert.match(swipe, /gesturesEnabled && !tourActive && queue\.length >= 2/);
  });

  it("picks whichever Predict and Rankings control is actually visible", () => {
    assert.equal(
      pickVisibleId(PREDICT_NAV_TEST_IDS, (id) => id === "nav-predict"),
      "nav-predict",
    );
    assert.equal(
      pickVisibleId(RANKINGS_NAV_TEST_IDS, (id) => id === "nav-rankings-desktop"),
      "nav-rankings-desktop",
    );
    assert.equal(pickVisibleId(PREDICT_NAV_TEST_IDS, () => false), null);
  });

  it("keeps the bubble inside the safe area and locks scroll without fixing the body", () => {
    const phone = placeBubble({
      target: { top: 120, left: 16, width: 358, height: 420 },
      viewportWidth: 390,
      viewportHeight: 844,
      bubbleWidth: 304,
      bubbleHeight: 180,
      insets: { top: 47, right: 0, bottom: 34, left: 0 },
    });
    assert.ok(phone.top >= 47 + 8);
    assert.ok(phone.left >= 8);
    assert.ok(phone.left + phone.width <= 390 - 8);

    const nav = placeBubble({
      target: { top: 740, left: 80, width: 70, height: 56 },
      viewportWidth: 1280,
      viewportHeight: 800,
      bubbleWidth: 304,
      bubbleHeight: 170,
      insets: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    assert.equal(nav.side, "top");
    assert.ok(nav.top + 170 <= 740);

    assert.equal(rectNeedsScroll({ top: 8, bottom: 300 }, 800, 47), true);
    assert.equal(rectNeedsScroll({ top: 200, bottom: 500 }, 800, 0), false);

    const listeners = new Map<string, EventListener>();
    const html = { style: { overflow: "", overscrollBehavior: "" }, clientWidth: 1000 };
    const body = {
      style: { overflow: "", paddingRight: "4px", touchAction: "", position: "" },
    };
    const doc = {
      documentElement: html,
      body,
      defaultView: { innerWidth: 1015 },
      addEventListener(type: string, listener: EventListener) {
        listeners.set(type, listener);
      },
      removeEventListener(type: string) {
        listeners.delete(type);
      },
    };
    const release = lockDocumentScroll(doc as unknown as Document);
    assert.equal(html.style.overflow, "");
    assert.equal(body.style.overflow, "");
    assert.equal(body.style.position, "");
    assert.equal(body.style.paddingRight, "4px");
    assert.equal(listeners.has("wheel"), true);
    assert.equal(listeners.has("touchmove"), true);
    assert.equal(listeners.has("keydown"), true);
    release();
    assert.equal(html.style.overflow, "");
    assert.equal(body.style.paddingRight, "4px");
    assert.equal(body.style.position, "");
    assert.equal(listeners.size, 0);
  });

  it("keeps Skip and Next in the bubble and measures after the swipe carousel is gone", () => {
    assert.match(tourUi, /data-testid="welcome-tour-actions"/);
    assert.equal(tourUi.includes("min-h-[240px]"), false);
    assert.match(tourUi, /mt-3 flex h-11/);
    assert.match(tourUi, /min-w-\[5\.5rem\]/);
    assert.match(tourUi, /bg-background px-3 text-sm font-semibold text-foreground/);
    assert.equal(tourUi.includes("md:bottom-6"), false);
    assert.match(tourUi, /waitForSwipeCarouselGone/);
    assert.match(tourUi, /waitForFirstPracticeCard/);
    assert.match(tourUi, /VOTE_FEED_REVEAL_FIRST_MATCHUP/);
    assert.match(tourUi, /new ResizeObserver/);
    assert.match(tourUi, /new IntersectionObserver/);
    assert.match(tourUi, /scrollend/);
    assert.equal(tourUi.includes("welcome-tour-pending"), false);
    assert.match(tourUi, /opacity-60 dark:opacity-40/);
    assert.match(tourUi, /revealScrollDelta/);
    assert.match(tourUi, /data-emphasized=/);
    assert.match(menu, /replayPending/);
    assert.match(menu, /onCloseAutoFocus=\{finishMenuClose\}/);
    const feed = readFileSync(new URL("../client/src/components/vote/VoteMixedFeed.tsx", import.meta.url), "utf8");
    assert.match(feed, /VOTE_FEED_REVEAL_FIRST_MATCHUP/);
    assert.match(feed, /item\.kind === "matchup"/);
    const nudgeHook = readFileSync(new URL("../client/src/hooks/useMatchupNeutralNudge.ts", import.meta.url), "utf8");
    assert.match(nudgeHook, /isTourNudgeQuiet\(\)/);
    assert.match(nudgeHook, /nudgeQuiet/);
    assert.match(versus, /useMatchupNeutralNudge\(/);
    const running = startRunning("replay", true);
    assert.equal(withoutPractice(running).steps[0], "categories");
    assert.equal(withoutPractice(running).index, 0);
  });
});

describe("tour nudge quiet period", () => {
  it("stays quiet for 60 seconds after a tour exit and then allows nudges again", () => {
    const store = memory();
    const now = 1_700_000_000_000;
    writeTourNudgeQuiet(store, now);
    assert.equal(store.getItem(WELCOME_TOUR_NUDGE_QUIET_KEY), String(now + WELCOME_TOUR_NUDGE_QUIET_MS));
    assert.equal(readTourNudgeQuietUntil(store, now + 1_000), now + WELCOME_TOUR_NUDGE_QUIET_MS);
    assert.equal(readTourNudgeQuietUntil(store, now + WELCOME_TOUR_NUDGE_QUIET_MS), 0);
    assert.equal(readTourNudgeQuietUntil(memory(), now), 0);
  });
});

describe("tour vote block", () => {
  it("arms when a tour is requested and clears on every exit", () => {
    resetWelcomeTourBus();
    assert.equal(isTourVoteBlocked(), false);
    requestWelcomeTour("replay");
    assert.equal(isTourVoteBlocked(), true);
    setWelcomeTourActive(false);
    assert.equal(isTourVoteBlocked(), false);

    requestWelcomeTour("link");
    assert.equal(isTourVoteBlocked(), true);
    setWelcomeTourActive(true);
    assert.equal(isTourVoteBlocked(), true);
    setWelcomeTourActive(false);
    assert.equal(isTourVoteBlocked(), false);
    resetWelcomeTourBus();
  });

  it("refuses the matchup vote POST while the flag is set, including the duplicate call sites", () => {
    const hook = readFileSync(new URL("../client/src/hooks/useMatchupVotes.tsx", import.meta.url), "utf8");
    const cast = hook.slice(hook.indexOf("mutationFn: async ({ matchupId, option })"), hook.indexOf("onMutate: ({ matchupId, option, previousVote })"));
    assert.match(cast, /rejectTourVote\(matchupId\)/);
    assert.ok(cast.indexOf("rejectTourVote") < cast.indexOf("apiRequest"));
    assert.match(hook, /if \(rejectTourVote\(matchupId\)\) return \{ ok: false, reason: "tour" \}/);
    const remove = hook.slice(hook.indexOf("mutationFn: async ({ matchupId })"), hook.indexOf("onMutate: ({ matchupId, previousVote })"));
    assert.ok(remove.indexOf("rejectTourVote") < remove.indexOf("apiRequest"));
    for (const file of ["../client/src/pages/PersonDetailPage.tsx", "../client/src/pages/MatchupDetailPage.tsx"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      assert.match(source, /isTourVoteBlocked\(\)/);
      assert.match(source, /tour_practice_blocked_real_vote/);
    }
    assert.match(tourUi, /bindTourPracticeGuard/);
    assert.match(tourUi, /data-welcome-tour-overlay/);
    assert.match(tourUi, /setWelcomeTourActive\(false\)/);
  });

  it("lets the host attach the practice handler before the vote blocker", () => {
    resetWelcomeTourBus();
    let blockedWhenHeard = true;
    const stop = subscribeTourRequest(() => {
      blockedWhenHeard = isTourVoteBlocked();
    });
    requestWelcomeTour("menu");
    assert.equal(blockedWhenHeard, false);
    assert.equal(isTourVoteBlocked(), true);
    stop();
    resetWelcomeTourBus();
  });
});

function listable(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    removeItem: (key: string) => {
      delete data[key];
    },
    get length() {
      return Object.keys(data).length;
    },
    key: (index: number) => Object.keys(data)[index] ?? null,
  };
}

const readyQuery = { status: "success" as const, fetchStatus: "idle" as const, data: {} };
const emptyVotes = { status: "success" as const, fetchStatus: "idle" as const, data: [] };
const emptyBudget = {
  status: "success" as const,
  fetchStatus: "idle" as const,
  data: { authenticated: false, used: 0, limit: 8, remaining: 8, exhausted: false },
};

function newVisitorSignals() {
  return tourSignalsFromQueries({
    seen: false,
    authPending: false,
    signedIn: false,
    localHasVote: false,
    checklistTicked: false,
    matchupVotes: { ...readyQuery, data: {} },
    anonBudget: emptyBudget,
    meVotes: emptyVotes,
  });
}

describe("welcome tour auto-start", () => {
  it("starts for a new visitor and stays closed for seen, any vote, or missing data", () => {
    const fresh = newVisitorSignals();
    assert.equal(fresh.pending, false);
    assert.deepEqual(decideTourAutostart(fresh.signals), { start: true });
    assert.equal(shouldAutoStartTour(fresh.signals), true);

    assert.deepEqual(decideTourAutostart({ ...fresh.signals, seen: true }), { start: false, reason: "seen" });
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, localHasVote: true }),
      { start: false, reason: "has_vote" },
    );
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, signedInVotes: true }),
      { start: false, reason: "has_vote" },
    );
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, matchupVotes: true }),
      { start: false, reason: "has_vote" },
    );
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, anonBudgetVote: true }),
      { start: false, reason: "has_vote" },
    );
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, hasPriorVote: true }),
      { start: false, reason: "has_vote" },
    );
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, matchupVotes: "unknown" }),
      { start: false, reason: "data_unavailable" },
    );
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, anonBudgetVote: "unknown" }),
      { start: false, reason: "data_unavailable" },
    );
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, signedInVotes: "unknown" }),
      { start: false, reason: "data_unavailable" },
    );
    assert.deepEqual(
      decideTourAutostart({ ...fresh.signals, localHasVote: "unknown" }),
      { start: false, reason: "data_unavailable" },
    );
    assert.equal(shouldAutoStartTour(), false);

    const signedIn = tourSignalsFromQueries({
      seen: false,
      authPending: false,
      signedIn: true,
      localHasVote: false,
      checklistTicked: false,
      matchupVotes: { ...readyQuery, data: {} },
      anonBudget: { ...readyQuery, data: { authenticated: true } },
      meVotes: emptyVotes,
    });
    assert.equal(signedIn.pending, false);
    assert.equal(decideTourAutostart(signedIn.signals).start, true);

    const loading = tourSignalsFromQueries({
      seen: false,
      authPending: true,
      signedIn: false,
      localHasVote: false,
      checklistTicked: false,
      matchupVotes: { status: "pending", fetchStatus: "fetching", data: undefined },
      anonBudget: { status: "pending", fetchStatus: "fetching", data: undefined },
      meVotes: { status: "pending", fetchStatus: "idle", data: undefined },
    });
    assert.equal(loading.pending, true);
    assert.equal(decideTourAutostart(loading.signals).reason, "data_unavailable");

    const failed = tourSignalsFromQueries({
      seen: false,
      authPending: false,
      signedIn: false,
      localHasVote: false,
      checklistTicked: false,
      matchupVotes: { status: "error", fetchStatus: "idle", data: undefined },
      anonBudget: emptyBudget,
      meVotes: emptyVotes,
    });
    assert.equal(failed.pending, false);
    assert.deepEqual(decideTourAutostart(failed.signals), { start: false, reason: "data_unavailable" });

    assert.equal(matchupVotesFromPayload({}), false);
    assert.equal(matchupVotesFromPayload({ m1: "option_a" }), true);
    assert.equal(matchupVotesFromPayload(null), "unknown");
    assert.equal(anonBudgetVoteFromPayload({ authenticated: false, used: 0 }), false);
    assert.equal(anonBudgetVoteFromPayload({ authenticated: false, used: 1 }), true);
    assert.equal(anonBudgetVoteFromPayload({ authenticated: true }), false);
    assert.equal(anonBudgetVoteFromPayload({ error: "nope" }), "unknown");
    assert.equal(signedInVotesFromPayload([]), false);
    assert.equal(signedInVotesFromPayload([{ id: "v" }]), true);
    assert.equal(signedInVotesFromPayload({ votes: [] }), "unknown");
  });

  it("reads a local ballot and ignores an empty device", () => {
    const session = listable();
    assert.equal(readLocalHasVote(listable(), session), false);
    assert.equal(readLocalHasVote(listable({ "authoridex-has-ever-voted": "1" }), session), true);
    assert.equal(readLocalHasVote(listable({ voxdex_lifetime_vote_count: "2" }), session), true);
    assert.equal(readLocalHasVote(listable({ "sentiment-vote-p1": "4" }), session), true);
    assert.equal(readLocalHasVote(listable({ vote_p1: "1" }), session), true);
    assert.equal(readLocalHasVote(listable(), listable({ voxdex_funnel_session_votes: "1" })), true);
    assert.equal(readLocalHasVote(null, session), "unknown");
  });

  it("cancels a pending open on scroll, tap, vote, menu, dialog, or leave", () => {
    let state = stepAutostart({ status: "pending", settled: false }, { type: "idle_elapsed" });
    assert.deepEqual(state, { status: "pending", settled: false });
    state = stepAutostart(state, { type: "settled" });
    assert.deepEqual(state, { status: "pending", settled: true });
    assert.deepEqual(stepAutostart(state, { type: "idle_elapsed" }), { status: "open" });
    for (const type of ["scroll", "tap", "vote", "menu", "dialog", "leave"] as const) {
      assert.deepEqual(
        stepAutostart({ status: "pending", settled: false }, { type }),
        { status: "cancelled" },
      );
    }
    assert.equal(tourBlockedByOtherPrompt({
      dialogOpen: false,
      helpChatOpen: true,
      firstVoteNudgeOpen: false,
      authSurface: false,
      quickVoteNudgeOpen: false,
    }), true);
    assert.equal(tourBlockedByOtherPrompt({
      dialogOpen: false,
      helpChatOpen: false,
      firstVoteNudgeOpen: false,
      authSurface: false,
      quickVoteNudgeOpen: false,
    }), false);
  });

  it("maps start sources and writes seen when the tour opens", () => {
    assert.equal(tourTelemetrySource("auto"), "auto");
    assert.equal(tourTelemetrySource("preview"), "checklist");
    assert.equal(tourTelemetrySource("link"), "checklist");
    assert.equal(tourTelemetrySource("checklist"), "checklist");
    assert.equal(tourTelemetrySource("menu"), "menu");
    assert.equal(tourTelemetrySource("footer"), "footer");
    assert.equal(tourTelemetrySource("replay"), "replay");

    const begin = tourUi.slice(
      tourUi.indexOf("const begin = useCallback"),
      tourUi.indexOf("useLayoutEffect(() => {\n    setTourPracticeHandler"),
    );
    assert.match(begin, /writeTourSeen\(store\)/);
    assert.ok(begin.indexOf("writeTourSeen(store)") < begin.indexOf("setWelcomeTourActive(true)"));
    assert.match(begin, /tourTelemetrySource\(source\)/);
    assert.match(tourUi, /logFunnelEvent\("tour_skipped", "vote"/);
    assert.match(tourUi, /logFunnelEvent\("tour_completed", "vote"\)/);
    assert.match(tourUi, /data-testid="welcome-tour-skip"/);
    assert.match(tourUi, /data-welcome-tour-skip=""/);
    assert.match(tourUi, /onPointerDown=\{\(event\) => \{/);
    assert.match(tourUi, /swallowTrailingPointer\(\)/);
    assert.match(tourUi, /pointer-events-auto relative z-\[91\]/);
    assert.match(tourUi, /phase.status === "running" && step != null/);
    const block = tourLib.slice(
      tourLib.indexOf("function blockFeedPointer"),
      tourLib.indexOf("function armVoteBlock"),
    );
    assert.ok(block.indexOf("eventTargetsTourSkip") < block.indexOf("preventDefault"));
    const skip = { closest: (selector: string) => selector.includes("welcome-tour-skip") ? skip : null };
    const card = { closest: () => null };
    assert.equal(eventTargetsTourSkip(skip), true);
    assert.equal(eventTargetsTourSkip(card), false);
    assert.equal(eventTargetsTourSkip(null), false);
  });

  it("cancels on a user scroll from the first moment, and ignores the tour's own scroll", () => {
    assert.equal(userScrollCancelsAutostart({ programmatic: false, deltaY: 24 }), true);
    assert.equal(userScrollCancelsAutostart({ programmatic: false, deltaY: -8 }), true);
    assert.equal(userScrollCancelsAutostart({ programmatic: true, deltaY: 400 }), false);
    assert.equal(userScrollCancelsAutostart({ programmatic: false, deltaY: 0 }), false);
    assert.equal(wheelCancelsAutostart(0, 12), true);
    assert.equal(wheelCancelsAutostart(-4, 0), true);
    assert.equal(wheelCancelsAutostart(0, 0), false);
    assert.equal(programmaticScrollHoldMs("auto"), 48);
    assert.equal(programmaticScrollHoldMs("smooth"), 900);

    const now = 5_000;
    let mark = noteProgrammaticScroll(emptyProgrammaticScroll(), now, 48);
    assert.equal(programmaticScrollActive(mark, now), true);
    mark = endProgrammaticScroll(mark);
    assert.equal(programmaticScrollActive(mark, now + 10), true);
    assert.equal(programmaticScrollActive(mark, now + 48), false);

    const hook = readFileSync(
      new URL("../client/src/hooks/useWelcomeTourAutostart.ts", import.meta.url),
      "utf8",
    );
    assert.match(hook, /return bindAutostartScrollWatch\(window/);
    assert.equal(hook.includes('machine.settled) cancel("scroll")'), false);
    assert.equal(hook.includes("if (machine.status === \"pending\" && machine.settled) cancel"), false);

    const realNow = Date.now;
    let clock = 10_000;
    Date.now = () => clock;
    const listeners = new Map<string, Array<(event: Event) => void>>();
    const timers: Array<() => void> = [];
    let y = 0;
    const win = {
      get scrollY() {
        return y;
      },
      set scrollY(value: number) {
        y = value;
      },
      setTimeout(fn: () => void) {
        timers.push(fn);
        return timers.length;
      },
      addEventListener(type: string, fn: (event: Event) => void) {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener(type: string, fn: (event: Event) => void) {
        listeners.set(type, (listeners.get(type) ?? []).filter((item) => item !== fn));
      },
      scrollTo(_x: number, top?: number) {
        y = typeof _x === "object" && _x && "top" in _x ? Number((_x as { top: number }).top) : Number(top ?? 0);
        for (const fn of listeners.get("scroll") ?? []) fn(new Event("scroll"));
      },
      scrollBy() {},
    };
    let scrolls = 0;
    const release = bindAutostartScrollWatch(win as unknown as Window, () => {
      scrolls += 1;
    });
    win.scrollTo(0, 180);
    assert.equal(scrolls, 0);
    for (const fn of timers.splice(0)) fn();
    clock += 1_000;
    y = 260;
    for (const fn of listeners.get("scroll") ?? []) fn(new Event("scroll"));
    assert.equal(scrolls, 1);
    for (const fn of listeners.get("wheel") ?? []) {
      fn({ deltaX: 0, deltaY: 20 } as unknown as Event);
    }
    assert.equal(scrolls, 1);
    release();
    Date.now = realNow;
  });

  it("does not issue a vote request from auto-start or the practice tap", () => {
    const auto = readFileSync(new URL("../client/src/hooks/useWelcomeTourAutostart.ts", import.meta.url), "utf8");
    assert.equal(auto.includes("apiRequest"), false);
    assert.equal(auto.includes("fetch("), false);
    assert.equal((auto.match(/enabled: false/g) ?? []).length, 3);
    assert.match(auto, /tour_autostart_suppressed/);
    assert.match(auto, /waitForSettledNode/);
    assert.match(auto, /TOUR_AUTOSTART_IDLE_MS/);
    assert.match(tourUi, /waitForSettledNode/);
    assert.equal(tourUi.includes("fetch("), false);
    assert.equal(tourUi.includes("/api/"), false);
    assert.equal(tourUi.includes("armed.current"), false);
    assert.match(tourUi, /onPointerUp=\{accept\}/);
    assert.match(tourUi, /onClick=\{accept\}/);
    const request = tourLib.slice(
      tourLib.indexOf("export function requestWelcomeTour"),
      tourLib.indexOf("export function takeTourRequest"),
    );
    assert.ok(request.indexOf("requestListeners") < request.indexOf("armVoteBlock()"));
  });
});
