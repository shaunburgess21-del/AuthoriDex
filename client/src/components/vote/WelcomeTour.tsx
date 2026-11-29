import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useWelcomeTourAutostart } from "@/hooks/useWelcomeTourAutostart";
import { browserLocalStorage } from "@/lib/returningUserStrip";
import { logFunnelEvent } from "@/lib/funnelTelemetry";
import { isNativeApp } from "@/lib/nativeOAuth";
import { isNativeSurface } from "@/lib/nativeCopy";
import { pointerStayedWithinSlop } from "@/components/vote/swipeGesture";
import { VOTE_FEED_REVEAL_FIRST_MATCHUP, VOTE_STICKY_BAND_REVEAL } from "@/lib/voteMixedFeed";
import { cn } from "@/lib/utils";
import {
  CATEGORY_BAND_TEST_ID,
  PREDICT_NAV_TEST_IDS,
  RANKINGS_NAV_TEST_IDS,
  WELCOME_TOUR_CARD_ATTR,
  advanceTour,
  armTourRealVote,
  currentTourStep,
  PRACTICE_CARD_WAIT_MS,
  lockDocumentScroll,
  pickPracticeTarget,
  pickVisibleId,
  placeBubble,
  readCardVote,
  readPracticeCandidates,
  readPracticeSplit,
  readSafeAreaInsets,
  readTourPracticeTargetId,
  roundSplitTo100,
  bindTourPracticeGuard,
  clearTourPracticeSelection,
  setTourPracticeHandler,
  setTourPracticeOverlay,
  setTourPracticeTarget,
  setWelcomeTourActive,
  startRunning,
  stepSpotlights,
  subscribeTourRequest,
  takeTourRequest,
  targetNeedsScroll,
  tourAnnouncement,
  tourNextLabel,
  tourStepCopy,
  tourTargetScrolls,
  tourTelemetrySource,
  waitForSettledNode,
  withoutPractice,
  writeTourSeen,
  type PracticeCandidate,
  type PracticeTargetPath,
  type RectBox,
  type RunningTour,
  type TourPhase,
  type TourSource,
  type TourStepId,
} from "@/lib/welcomeTour";

const BUBBLE_HEIGHT_ESTIMATE = 176;
const SPLIT_BLOCK_PX = 96;

function bubbleWidthFor(viewportWidth: number): number {
  return viewportWidth >= 768 ? 320 : 304;
}

function usePrefersReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduce(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return reduce;
}

function tourCards(root: ParentNode): HTMLElement[] {
  const nodes = root.querySelectorAll<HTMLElement>(`[${WELCOME_TOUR_CARD_ATTR}]`);
  const visible: HTMLElement[] = [];
  const hidden: HTMLElement[] = [];
  for (const node of nodes) {
    if (node.closest('[aria-hidden="true"]')) continue;
    if (node.getClientRects().length > 0) visible.push(node);
    else hidden.push(node);
  }
  return visible.length > 0 ? visible : hidden;
}

function domPracticeCandidates(root: ParentNode): PracticeCandidate[] {
  const cards: PracticeCandidate[] = [];
  const seen = new Set<string>();
  for (const node of tourCards(root)) {
    const id = node.getAttribute("data-matchup-id")?.trim() ?? "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    cards.push({ id, vote: readCardVote(node.getAttribute("data-tour-vote")) });
  }
  return cards;
}

/**
 * The chosen head-to-head, or the first visible one before a choice exists.
 * Swipe clones live in an aria-hidden slide, so they are not the feed card.
 * A display:none responsive copy loses to the copy that is on screen.
 */
function findPracticeCard(root: ParentNode): HTMLElement | null {
  const nodes = tourCards(root);
  const target = readTourPracticeTargetId();
  if (target) return nodes.find((node) => node.getAttribute("data-matchup-id") === target) ?? null;
  return nodes[0] ?? null;
}

function revealPracticeCard(matchupId?: string): void {
  window.dispatchEvent(
    new CustomEvent(VOTE_FEED_REVEAL_FIRST_MATCHUP, {
      detail: matchupId ? { matchupId } : null,
    }),
  );
}

/**
 * First unvoted card in feed order. Voted-only and still-unknown lists use
 * the overlay path. An empty published list means the feed has no matchup.
 */
async function resolvePracticePick(): Promise<{ id: string; path: PracticeTargetPath } | null> {
  const started = performance.now();
  let fallback: { id: string; path: PracticeTargetPath } | null = null;
  let frames = 0;
  while (performance.now() - started < PRACTICE_CARD_WAIT_MS) {
    if (frames === 0 || frames === 8 || frames === 24) revealPracticeCard();
    frames += 1;
    const published = readPracticeCandidates();
    if (published && published.length === 0) return null;
    const cards = published ?? domPracticeCandidates(document);
    const picked = pickPracticeTarget(cards);
    if (picked) fallback = picked;
    const unknown = cards.some((card) => card.vote === "unknown");
    if (picked && (picked.path === "unvoted" || (published != null && !unknown))) return picked;
    await nextFrames(1);
  }
  return fallback;
}

/** Mount the chosen card the same way the first head-to-head is mounted today. */
async function waitForFirstPracticeCard(path: PracticeTargetPath): Promise<HTMLElement | null> {
  const started = performance.now();
  for (let frame = 0; frame < 48; frame += 1) {
    revealPracticeCard(readTourPracticeTargetId() ?? undefined);
    const swipe = document.querySelector("[data-testid='matchup-category-swipe']");
    const node = findPracticeCard(document);
    const overlayReady = path !== "overlay" || node?.getAttribute("data-tour-practice-overlay") === "true";
    if (!swipe && node && overlayReady) return node;
    if (frame === 8 || frame === 24) revealPracticeCard(readTourPracticeTargetId() ?? undefined);
    await nextFrames(1);
  }
  let node = findPracticeCard(document);
  while (performance.now() - started < PRACTICE_CARD_WAIT_MS) {
    const overlayReady = path !== "overlay" || node?.getAttribute("data-tour-practice-overlay") === "true";
    if (node && overlayReady) return node;
    await nextFrames(1);
    revealPracticeCard(readTourPracticeTargetId() ?? undefined);
    node = findPracticeCard(document);
  }
  return node;
}

function findVisibleByTestId(root: ParentNode, testId: string): HTMLElement | null {
  const nodes = root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`);
  for (const node of nodes) {
    if (node.getClientRects().length === 0) continue;
    return node;
  }
  return null;
}

function firstVisible(root: ParentNode, ids: readonly string[]): HTMLElement | null {
  const id = pickVisibleId(ids, (testId) => findVisibleByTestId(root, testId) != null);
  return id ? findVisibleByTestId(root, id) : null;
}

function sameBox(a: RectBox | null, b: RectBox | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

function toBox(node: HTMLElement | null): RectBox | null {
  if (!node) return null;
  const box = node.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return null;
  return { top: box.top, left: box.left, width: box.width, height: box.height };
}

function measureNode(step: TourStepId): HTMLElement | null {
  if (step === "practice_tap" || step === "practice_reveal" || step === "your_turn") return findPracticeCard(document);
  if (step === "categories") return findVisibleByTestId(document, CATEGORY_BAND_TEST_ID);
  if (step === "predict") return firstVisible(document, PREDICT_NAV_TEST_IDS);
  if (step === "rankings") return firstVisible(document, RANKINGS_NAV_TEST_IDS);
  return null;
}

function measureStepTarget(step: TourStepId): RectBox | null {
  if (!stepSpotlights(step)) return null;
  return toBox(measureNode(step));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function nextFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) resolve();
      else requestAnimationFrame(() => step(left - 1));
    };
    step(count);
  });
}

function waitForScrollEnd(reduceMotion: boolean): Promise<void> {
  if (reduceMotion) return nextFrames(2);
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener("scrollend", finish);
      window.clearTimeout(timer);
      resolve();
    };
    window.addEventListener("scrollend", finish);
    const timer = window.setTimeout(finish, 900);
  });
}

function chromeOffset(step: TourStepId): number {
  const header = document.querySelector("header");
  const headerH = header instanceof HTMLElement ? header.getBoundingClientRect().height : 64;
  let offset = headerH + 12;
  if (step === "practice_tap" || step === "practice_reveal" || step === "your_turn") {
    const band = document.querySelector("[data-testid='vote-sticky-band']");
    if (band instanceof HTMLElement) offset += band.getBoundingClientRect().height;
  }
  return offset;
}

async function waitForSwipeCarouselGone(): Promise<void> {
  for (let frame = 0; frame < 24; frame += 1) {
    if (!document.querySelector("[data-testid='matchup-category-swipe']")) {
      await nextFrames(1);
      return;
    }
    await nextFrames(1);
  }
}

/** Spotlight settle. Same pipeline auto-start waits on before its idle gap. */
async function waitForSettledRect(step: TourStepId): Promise<RectBox | null> {
  return waitForSettledNode(() => measureNode(step));
}

/** Keep the hole on the live card, including after the feed replaces the node. */
function trackStepTarget(step: TourStepId, onRect: (rect: RectBox) => void): () => void {
  let raf = 0;
  let current: HTMLElement | null = null;
  let ro: ResizeObserver | null = null;
  let io: IntersectionObserver | null = null;
  let mo: MutationObserver | null = null;
  const publishNow = () => {
    const node = measureNode(step);
    attach(node);
    const rect = toBox(node);
    if (rect) onRect(rect);
  };
  const schedule = () => {
    if (raf) return;
    raf = window.requestAnimationFrame(() => {
      raf = 0;
      publishNow();
    });
  };
  const attach = (node: HTMLElement | null) => {
    if (node === current) return;
    ro?.disconnect();
    io?.disconnect();
    mo?.disconnect();
    ro = null;
    io = null;
    mo = null;
    current = node;
    const practiceStep = step === "practice_tap" || step === "practice_reveal" || step === "your_turn";
    bindTourPracticeGuard(practiceStep ? node : null);
    if (!node) return;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(schedule);
      ro.observe(node);
      if (node.parentElement) ro.observe(node.parentElement);
      const feed = node.closest("[data-testid='vote-mixed-feed']");
      if (feed instanceof HTMLElement) ro.observe(feed);
    }
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(schedule, { threshold: [0, 0.25, 0.5, 0.75, 1] });
      io.observe(node);
    }
    const feed = node.closest("[data-testid='vote-mixed-feed']");
    if (feed instanceof HTMLElement && typeof MutationObserver !== "undefined") {
      mo = new MutationObserver(schedule);
      mo.observe(feed, { childList: true, subtree: true });
    }
  };
  window.addEventListener("scroll", schedule, { capture: true, passive: true });
  window.addEventListener("resize", schedule);
  attach(measureNode(step));
  return () => {
    window.removeEventListener("scroll", schedule, true);
    window.removeEventListener("resize", schedule);
    bindTourPracticeGuard(null);
    if (raf) window.cancelAnimationFrame(raf);
    ro?.disconnect();
    io?.disconnect();
    mo?.disconnect();
  };
}

async function waitForCardImages(node: HTMLElement | null): Promise<void> {
  if (!node) return;
  const pending = [...node.querySelectorAll("img")].filter((img) => !img.complete);
  if (pending.length === 0) return;
  await Promise.race([
    Promise.all(pending.map((img) => new Promise<void>((resolve) => {
      img.addEventListener("load", () => resolve(), { once: true });
      img.addEventListener("error", () => resolve(), { once: true });
    }))),
    delay(500),
  ]);
}

function revealScrollDelta(card: HTMLElement, bubbleHeight: number): number {
  const insets = readSafeAreaInsets(getComputedStyle(document.documentElement));
  const rect = card.getBoundingClientRect();
  const roomBelow = SPLIT_BLOCK_PX + 12 + bubbleHeight + 8;
  const maxBottom = window.innerHeight - insets.bottom - roomBelow;
  const delta = rect.bottom - maxBottom;
  if (delta > 2) return delta;
  const splitTop = rect.bottom + 10;
  const minTop = insets.top + 8;
  if (splitTop < minTop) return splitTop - minTop;
  return 0;
}

function scrollTargetBelowChrome(element: HTMLElement, step: TourStepId, reduceMotion: boolean): boolean {
  const rect = element.getBoundingClientRect();
  const desired = Math.max(0, window.scrollY + rect.top - chromeOffset(step));
  if (Math.abs(desired - window.scrollY) < 2) return false;
  window.scrollTo({ top: desired, behavior: reduceMotion ? "auto" : "smooth" });
  return true;
}

function readSideNames(): { a: string; b: string } | null {
  const card = findPracticeCard(document);
  const a = card?.getAttribute("data-option-a-text")?.trim() ?? "";
  const b = card?.getAttribute("data-option-b-text")?.trim() ?? "";
  if (!a && !b) return null;
  return { a, b };
}

function fitHole(
  rect: RectBox,
  reveal: boolean,
  insets: { top: number; right: number; bottom: number; left: number },
): { x: number; y: number; w: number; h: number } {
  const pad = 8;
  const margin = 8;
  let x = rect.left - pad;
  let y = rect.top - pad;
  let w = rect.width + pad * 2;
  let h = rect.height + pad * 2 + (reveal ? 76 : 0);
  const minX = insets.left + margin;
  const minY = insets.top + margin;
  const maxX = window.innerWidth - insets.right - margin;
  const maxY = window.innerHeight - insets.bottom - margin;
  if (x < minX) {
    w -= minX - x;
    x = minX;
  }
  if (y < minY) {
    h -= minY - y;
    y = minY;
  }
  if (x + w > maxX) w = Math.max(28, maxX - x);
  if (y + h > maxY) h = Math.max(28, maxY - y);
  return { x, y, w, h };
}

function barWidth(value: number): string {
  return `${Math.min(100, Math.max(0, value))}%`;
}

/** Eat the pointerup and click that follow a Skip press, so they cannot land on a card. */
function swallowTrailingPointer(): void {
  if (typeof document === "undefined") return;
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  document.addEventListener("pointerup", stop, true);
  document.addEventListener("click", stop, true);
  window.setTimeout(() => {
    document.removeEventListener("pointerup", stop, true);
    document.removeEventListener("click", stop, true);
  }, 500);
}

/**
 * Guided practice vote, then a short tour of chips, Predict, and Rankings.
 * Mounted on the vote hub. Requests can arrive before this mounts (the
 * account menu navigates here); session storage holds that request.
 */
export function WelcomeTourHost() {
  useWelcomeTourAutostart();
  const reduce = usePrefersReducedMotion();
  const [phase, setPhase] = useState<TourPhase>({ status: "idle" });
  const [measured, setMeasured] = useState<{ step: TourStepId; rect: RectBox | null } | null>(null);
  const [bubbleHeight, setBubbleHeight] = useState(BUBBLE_HEIGHT_ESTIMATE);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const bubbleRef = useRef<HTMLDivElement>(null);
  const bubbleHeightRef = useRef(bubbleHeight);
  bubbleHeightRef.current = bubbleHeight;
  const endedRef = useRef(false);
  const practicePickRef = useRef<{ id: string; path: PracticeTargetPath } | null>(null);
  const practiceRef = useRef<((side: "a" | "b") => void) | null>(null);
  const onPracticeRef = useRef<(side: "a" | "b") => void>(() => {});

  const finish = useCallback((kind: "skip" | "complete") => {
    if (endedRef.current) return;
    const current = phaseRef.current;
    if (current.status !== "running" && current.status !== "seeking") return;
    endedRef.current = true;
    // The rest of this press must not fall through to a card once the
    // overlay and the vote blocker go away.
    swallowTrailingPointer();
    const step = current.status === "running" ? (currentTourStep(current) ?? "practice_tap") : "practice_tap";
    const store = browserLocalStorage();
    if (store) writeTourSeen(store);
    if (kind === "skip") logFunnelEvent("tour_skipped", "vote", { step });
    else logFunnelEvent("tour_completed", "vote");
    setWelcomeTourActive(false);
    setPhase({ status: "idle" });
  }, []);

  const skip = useCallback(() => finish("skip"), [finish]);
  const complete = useCallback(() => finish("complete"), [finish]);

  const begin = useCallback((source: TourSource) => {
    endedRef.current = false;
    practicePickRef.current = null;
    clearTourPracticeSelection();
    const armPractice = () => {
      practiceRef.current = (side) => onPracticeRef.current(side);
    };
    armPractice();
    const store = browserLocalStorage();
    if (store) {
      writeTourSeen(store);
      armTourRealVote(store);
    }
    logFunnelEvent("tour_started", "vote", { source: tourTelemetrySource(source) });
    setWelcomeTourActive(true);
    // A parent re-render from the tour flag can run this component with the
    // previous phase and clear the ref. Put it back before the blocker waits.
    armPractice();
    setMeasured(null);
    setPhase(startRunning(source, true));
  }, []);

  useLayoutEffect(() => {
    setTourPracticeHandler((side) => {
      practiceRef.current?.(side);
    });
    return () => setTourPracticeHandler(null);
  }, []);

  useEffect(() => {
    const onRequest = () => {
      const source = takeTourRequest();
      if (!source) return;
      begin(source);
    };
    const unsubscribe = subscribeTourRequest(onRequest);
    onRequest();
    return () => {
      unsubscribe();
      setWelcomeTourActive(false);
    };
  }, [begin]);

  const step = currentTourStep(phase);

  useEffect(() => {
    const active = phase.status === "running" || phase.status === "seeking";
    if (!active) return;
    document.documentElement.dataset.welcomeTour = "on";
    return () => {
      delete document.documentElement.dataset.welcomeTour;
    };
  }, [phase.status]);

  useEffect(() => {
    if (!step) return;
    logFunnelEvent("tour_step_viewed", "vote", { step });
  }, [step]);

  useEffect(() => {
    if (phase.status !== "running" || !step) {
      setMeasured(null);
      return;
    }
    const measuredStep = step;
    let cancel = false;
    let release = () => {};
    let stopTracking = () => {};
    const publish = (rect: RectBox | null) => {
      setMeasured((current) => {
        if (current?.step === measuredStep && sameBox(current.rect, rect)) return current;
        return { step: measuredStep, rect };
      });
    };
    const practiceStep = measuredStep === "practice_tap" || measuredStep === "practice_reveal" || measuredStep === "your_turn";
    const run = async () => {
      try {
      setMeasured(null);
      if (measuredStep === phase.steps[0]) {
        await delay(reduce ? 0 : 340);
        if (cancel) return;
      }
      if (practiceStep) {
        if (!practicePickRef.current) {
          const picked = await resolvePracticePick();
          if (cancel) return;
          if (!picked) {
            clearTourPracticeSelection();
            setPhase((current) => (current.status === "running" ? withoutPractice(current) : current));
            return;
          }
          practicePickRef.current = picked;
          setTourPracticeTarget(picked.id);
          setTourPracticeOverlay(picked.path === "overlay" ? picked.id : null);
          logFunnelEvent("tour_practice_target", "vote", { path: picked.path });
        } else if (practicePickRef.current.path === "overlay") {
          setTourPracticeOverlay(practicePickRef.current.id);
        }
        const card = await waitForFirstPracticeCard(practicePickRef.current.path);
        if (cancel) return;
        if (!card) {
          practicePickRef.current = null;
          clearTourPracticeSelection();
          setPhase((current) => (current.status === "running" ? withoutPractice(current) : current));
          return;
        }
      }
      await waitForSwipeCarouselGone();
      if (cancel) return;
      if (measuredStep === "categories") {
        window.dispatchEvent(new Event(VOTE_STICKY_BAND_REVEAL));
        await nextFrames(2);
        if (cancel) return;
      }
      let node = measureNode(measuredStep);
      const fixedNav = Boolean(node?.closest("[data-testid='nav-bottom']"));
      if (node && tourTargetScrolls(measuredStep) && !fixedNav) {
        let scrolled = false;
        if (measuredStep === "practice_reveal") {
          const delta = revealScrollDelta(node, bubbleHeightRef.current);
          if (Math.abs(delta) >= 2) {
            window.scrollBy({ top: delta, behavior: reduce ? "auto" : "smooth" });
            scrolled = true;
          }
        } else {
          const insets = readSafeAreaInsets(getComputedStyle(document.documentElement));
          const box = node.getBoundingClientRect();
          const bringPracticeIn = measuredStep === "practice_tap";
          if (bringPracticeIn || targetNeedsScroll(
            { top: box.top, bottom: box.bottom, height: box.height },
            window.innerHeight,
            insets.top,
            insets.bottom,
          )) {
            scrolled = scrollTargetBelowChrome(node, measuredStep, reduce);
          }
        }
        if (scrolled) await waitForScrollEnd(reduce);
        if (measuredStep === "categories") {
          window.dispatchEvent(new Event(VOTE_STICKY_BAND_REVEAL));
          await nextFrames(2);
        }
      }
      if (cancel) return;
      node = measureNode(measuredStep);
      await waitForCardImages(node);
      if (typeof document !== "undefined" && document.fonts?.ready) {
        await document.fonts.ready;
      }
      if (cancel) return;
      const settled = await waitForSettledRect(measuredStep);
      if (cancel) return;
      if (practiceStep && !settled) {
        practicePickRef.current = null;
        clearTourPracticeSelection();
        setPhase((current) => (current.status === "running" ? withoutPractice(current) : current));
        return;
      }
      publish(settled);
      stopTracking = trackStepTarget(measuredStep, (rect) => {
        if (!cancel) publish(rect);
      });
      release = lockDocumentScroll(document);
      } catch {
        if (!cancel) {
          setWelcomeTourActive(false);
          setPhase({ status: "idle" });
        }
      }
    };
    void run();
    return () => {
      cancel = true;
      stopTracking();
      release();
    };
  }, [phase.status, step, reduce, phase.status === "running" ? phase.steps[0] : null]);

  useEffect(() => {
    if (phase.status === "idle") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      skip();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [phase.status, skip]);

  const onPractice = useCallback((side: "a" | "b") => {
    const current = phaseRef.current;
    if (current.status !== "running" || currentTourStep(current) !== "practice_tap") return;
    const card = findPracticeCard(document);
    const split = readPracticeSplit(
      card?.getAttribute("data-option-a-percent"),
      card?.getAttribute("data-option-b-percent"),
    );
    // Practice only. Do not call a vote route, the anon budget, credits, or XP.
    logFunnelEvent("tour_practice_vote", "vote", { side, hasSplit: split != null });
    const moved = advanceTour({ ...current, side, split });
    if (moved.status === "done") {
      complete();
      return;
    }
    setPhase(moved);
  }, [complete]);

  onPracticeRef.current = onPractice;
  practiceRef.current = phase.status === "running" && step === "practice_tap"
    ? (side) => onPracticeRef.current(side)
    : null;

  const onNext = useCallback(() => {
    const current = phaseRef.current;
    if (current.status !== "running") return;
    const moved = advanceTour(current);
    if (moved.status === "done") {
      complete();
      return;
    }
    setPhase(moved);
  }, [complete]);

  const showChrome = phase.status === "running" && step != null;
  if (!showChrome || typeof document === "undefined") return null;

  const running = phase.status === "running" ? phase : null;
  const split = running?.split ?? null;
  const rounded = split ? roundSplitTo100(split.a, split.b) : null;
  const rect = measured && measured.step === step ? measured.rect : null;
  const copy = step ? tourStepCopy(step, rounded) : { title: "One moment", body: "Finding a head-to-head card." };
  const spotlight = step != null && stepSpotlights(step) && rect != null;
  const holeRect = spotlight && rect
    ? step === "practice_reveal"
      ? { ...rect, height: rect.height + 76 }
      : rect
    : null;
  const targetForBubble = holeRect;

  return createPortal(
    <TourOverlay
      native={isNativeSurface() || isNativeApp()}
      reduce={reduce}
      rect={spotlight ? rect : null}
      reveal={step === "practice_reveal"}
      split={rounded}
      picked={running?.side ?? null}
      names={readSideNames()}
      finale={step === "ready"}
      avoid={step === "your_turn" ? rect : null}
      practice={step === "practice_tap"}
      onPractice={onPractice}
      title={copy.title}
      body={copy.body}
      announcement={step ? tourAnnouncement(step, rounded) : `${copy.title}. ${copy.body}`}
      steps={running?.steps ?? null}
      index={running?.index ?? 0}
      nextLabel={
        step === "practice_tap" && rect == null
          ? "Next"
          : step
            ? tourNextLabel(step)
            : null
      }
      target={targetForBubble}
      bubbleHeight={bubbleHeight}
      bubbleRef={bubbleRef}
      onSkip={skip}
      onNext={onNext}
      onMeasureHeight={(next) => {
        setBubbleHeight((current) => (Math.abs(current - next) < 1 ? current : next));
      }}
    />,
    document.body,
  );
}

function TourOverlay({
  native,
  reduce,
  rect,
  reveal,
  split,
  picked,
  names,
  finale,
  avoid,
  practice,
  onPractice,
  title,
  body,
  announcement,
  steps,
  index,
  nextLabel,
  target,
  bubbleHeight,
  bubbleRef,
  onSkip,
  onNext,
  onMeasureHeight,
}: {
  native: boolean;
  reduce: boolean;
  rect: RectBox | null;
  reveal: boolean;
  split: RunningTour["split"];
  picked: "a" | "b" | null;
  names: { a: string; b: string } | null;
  finale: boolean;
  avoid: RectBox | null;
  practice: boolean;
  onPractice: (side: "a" | "b") => void;
  title: string;
  body: string;
  announcement: string;
  steps: readonly TourStepId[] | null;
  index: number;
  nextLabel: "Next" | "Done" | null;
  target: RectBox | null;
  bubbleHeight: number;
  bubbleRef: RefObject<HTMLDivElement>;
  onSkip: () => void;
  onNext: () => void;
  onMeasureHeight: (height: number) => void;
}) {
  const insets = readSafeAreaInsets(getComputedStyle(document.documentElement));
  const placement = placeBubble({
    target: finale ? null : target,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    bubbleWidth: bubbleWidthFor(window.innerWidth),
    bubbleHeight,
    insets,
    avoid: finale ? null : avoid,
  });

  const onMeasureRef = useRef(onMeasureHeight);
  onMeasureRef.current = onMeasureHeight;
  const practiceAt = useRef(0);
  const practicePress = useRef<{ x: number; y: number; drag: boolean } | null>(null);
  const acceptPractice = (side: "a" | "b") => {
    // A drag past the pager's axis lock is not the practice tap. The click
    // that follows pointerup is the same press, so a drag stays a drag.
    if (practicePress.current?.drag) return;
    const now = performance.now();
    // pointerup and the click that follows it are one tap. A press that
    // started on the screen blocker (before these buttons mounted) still
    // counts on pointerup.
    if (now - practiceAt.current < 80) return;
    practiceAt.current = now;
    onPractice(side);
  };
  const notePracticeDown = (event: { clientX: number; clientY: number }) => {
    practicePress.current = { x: event.clientX, y: event.clientY, drag: false };
  };
  const notePracticeUp = (event: { clientX: number; clientY: number }) => {
    const press = practicePress.current;
    if (!press) return;
    if (!pointerStayedWithinSlop(press.x, press.y, event.clientX, event.clientY)) {
      press.drag = true;
    }
  };

  useLayoutEffect(() => {
    const node = bubbleRef.current;
    if (!node) return;
    const previous = node.style.height;
    node.style.height = "auto";
    const next = Math.ceil(node.getBoundingClientRect().height);
    node.style.height = previous;
    if (next > 0) onMeasureRef.current(next);
  }, [bubbleRef, title, body, nextLabel, placement.width]);

  useEffect(() => {
    bubbleRef.current?.focus({ preventScroll: true });
  }, [bubbleRef, title]);

  const hole = rect ? fitHole(rect, reveal, insets) : null;

  return (
    <div
      className="fixed inset-0 z-[80]"
      data-testid="welcome-tour"
      data-welcome-tour-overlay=""
      data-native={native ? "true" : "false"}
      onPointerDownCapture={notePracticeDown}
      onPointerUpCapture={notePracticeUp}
    >
      <div
        className="absolute inset-0 z-0"
        onPointerUp={(event) => {
          if (!practice || !rect || practicePress.current?.drag) return;
          const x = event.clientX;
          const y = event.clientY;
          if (x < rect.left || y < rect.top || x > rect.left + rect.width || y > rect.top + rect.height) return;
          event.preventDefault();
          event.stopPropagation();
          acceptPractice(x < rect.left + rect.width / 2 ? "a" : "b");
        }}
      />
      {finale ? (
        <div className="pointer-events-none absolute inset-0 bg-slate-950/40 dark:bg-black/55" data-testid="welcome-tour-finale-dim" />
      ) : null}
      <AnimatePresence>
        {hole && !finale ? (
          <motion.div
            key="scrim"
            className="pointer-events-none absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.22 }}
          >
            <svg className="h-full w-full" aria-hidden>
              <defs>
                <mask id="welcome-tour-cutout">
                  <rect width="100%" height="100%" fill="white" />
                  <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx="16" fill="black" />
                </mask>
              </defs>
              <rect
                width="100%"
                height="100%"
                mask="url(#welcome-tour-cutout)"
                className="fill-slate-950/60 dark:fill-black/70"
              />
            </svg>
            <div
              className="absolute rounded-2xl ring-2 ring-cyan-500/80 shadow-[0_0_0_6px_rgba(6,182,212,0.16)] dark:ring-cyan-300/80"
              style={{ top: hole.y, left: hole.x, width: hole.w, height: hole.h }}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      {practice && rect ? (
        <>
          <PracticeSide
            side="a"
            label="Practice tap, left side"
            rect={rect}
            onPractice={acceptPractice}
          />
          <PracticeSide
            side="b"
            label="Practice tap, right side"
            rect={rect}
            onPractice={acceptPractice}
          />
        </>
      ) : null}
      {reveal && rect ? (
        <div
          className="pointer-events-none absolute z-[86] px-1"
          style={{ top: rect.top + rect.height + 10, left: rect.left + 12, width: Math.max(0, rect.width - 24) }}
        >
          <PracticeSplit split={split} picked={picked} names={names} />
        </div>
      ) : null}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <div
        ref={bubbleRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tour-title"
        aria-describedby="welcome-tour-body"
        tabIndex={-1}
        data-testid="welcome-tour-bubble"
        data-tour-allow-scroll=""
        data-side={placement.side}
        className="pointer-events-auto fixed z-[90] flex max-h-[calc(100dvh-var(--safe-area-inset-top,0px)-var(--safe-area-inset-bottom,0px)-1rem)] w-[304px] max-w-[calc(100vw-var(--safe-area-inset-left,0px)-var(--safe-area-inset-right,0px)-16px)] flex-col overflow-visible rounded-2xl border border-cyan-500/35 bg-popover p-3.5 text-popover-foreground shadow-xl outline-none md:w-[320px] dark:border-cyan-400/30"
        style={{
          top: `max(${placement.top}px, calc(var(--safe-area-inset-top, 0px) + 8px))`,
          left: `max(${placement.left}px, calc(var(--safe-area-inset-left, 0px) + 8px))`,
          width: placement.width,
          height: bubbleHeight === BUBBLE_HEIGHT_ESTIMATE ? undefined : bubbleHeight,
          maxWidth: "calc(100vw - var(--safe-area-inset-left, 0px) - var(--safe-area-inset-right, 0px) - 16px)",
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          onSkip();
        }}
      >
        <h2 id="welcome-tour-title" className="text-sm font-semibold leading-snug text-foreground">
          {title}
        </h2>
        <p id="welcome-tour-body" className="mt-1 text-sm leading-snug text-muted-foreground">
          {body}
        </p>
        {steps ? (
          <>
            <p className="sr-only">{`Step ${index + 1} of ${steps.length}`}</p>
            <div className="mt-3 flex items-center justify-center gap-1.5" data-testid="welcome-tour-dots" aria-hidden="true">
              {steps.map((id, dot) => (
                <span
                  key={id}
                  className={cn(
                    "h-1.5 rounded-full",
                    dot === index ? "w-4 bg-cyan-600 dark:bg-cyan-300" : "w-1.5 bg-foreground/20",
                  )}
                />
              ))}
            </div>
          </>
        ) : null}
        <div className="mt-3 flex h-11 shrink-0 items-center justify-between gap-3" data-testid="welcome-tour-actions">
          <button
            type="button"
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onSkip();
            }}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onSkip();
            }}
            data-testid="welcome-tour-skip"
            data-welcome-tour-skip=""
            className="pointer-events-auto relative z-[91] inline-flex h-11 min-w-[5.5rem] items-center justify-center rounded-md border border-border bg-background px-3 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Skip
          </button>
          {nextLabel ? (
            <button
              type="button"
              onClick={onNext}
              data-testid="welcome-tour-next"
              className="inline-flex h-11 min-w-[7rem] items-center justify-center rounded-full bg-cyan-500 px-4 text-sm font-semibold text-white hover:bg-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {nextLabel}
            </button>
          ) : (
            <span className="inline-flex h-11 min-w-[7rem] items-center justify-center text-sm font-medium text-foreground">Tap a side</span>
          )}
        </div>
      </div>
    </div>
  );
}

function PracticeSide({
  side,
  label,
  rect,
  onPractice,
}: {
  side: "a" | "b";
  label: string;
  rect: RectBox;
  onPractice: (side: "a" | "b") => void;
}) {
  const width = rect.width / 2;
  const accept = (event: { preventDefault(): void; stopPropagation(): void }) => {
    event.preventDefault();
    event.stopPropagation();
    onPractice(side);
  };
  return (
    <button
      type="button"
      data-testid={side === "a" ? "welcome-tour-practice-a" : "welcome-tour-practice-b"}
      aria-label={label}
      className="absolute z-[85] bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
      style={{
        top: rect.top,
        left: side === "a" ? rect.left : rect.left + width,
        width,
        height: rect.height,
      }}
      onPointerUp={accept}
      onClick={accept}
    />
  );
}

function PracticeSplit({
  split,
  picked,
  names,
}: {
  split: RunningTour["split"];
  picked: "a" | "b" | null;
  names: { a: string; b: string } | null;
}) {
  return (
    <div className="rounded-xl border border-cyan-500/40 bg-popover/95 px-3 py-2 shadow-lg backdrop-blur-sm dark:border-cyan-300/30">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">Practice</p>
      {split ? (
        <>
          <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-muted" data-testid="welcome-tour-split-bar">
            <div
              className={cn(
                "h-full bg-gradient-to-r from-blue-600 to-blue-400",
                picked === "a" && "opacity-100 ring-2 ring-inset ring-slate-950 dark:ring-white",
                picked === "b" && "opacity-60 dark:opacity-40",
              )}
              style={{ width: barWidth(split.a) }}
            />
            <div
              className={cn(
                "h-full bg-gradient-to-r from-amber-400 to-amber-600",
                picked === "b" && "opacity-100 ring-2 ring-inset ring-slate-950 dark:ring-white",
                picked === "a" && "opacity-60 dark:opacity-40",
              )}
              style={{ width: barWidth(split.b) }}
            />
          </div>
          <div className="mt-1.5 flex justify-between gap-3 text-xs tabular-nums">
            <span
              data-testid="welcome-tour-split-a"
              data-emphasized={picked === "a" ? "true" : "false"}
              className={cn("min-w-0 truncate", picked === "a" ? "font-bold text-foreground opacity-100" : "font-medium text-muted-foreground opacity-60 dark:opacity-40")}
            >
              {names?.a ? `${names.a} ` : ""}{split.a}%
            </span>
            <span
              data-testid="welcome-tour-split-b"
              data-emphasized={picked === "b" ? "true" : "false"}
              className={cn("min-w-0 truncate text-right", picked === "b" ? "font-bold text-foreground opacity-100" : "font-medium text-muted-foreground opacity-60 dark:opacity-40")}
            >
              {names?.b ? `${names.b} ` : ""}{split.b}%
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}
