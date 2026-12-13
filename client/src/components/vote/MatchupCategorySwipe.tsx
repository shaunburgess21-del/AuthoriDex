import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowLeftRight } from "lucide-react";
import { WindowedDotIndicator } from "@/components/WindowedDotIndicator";
import {
  SwipeNavigator,
  type SwipeNavigatorHandle,
} from "@/components/vote/SwipeNavigator";
import { SWIPE_EDGE_INSET_PX, swipeFrameHeight, type SwipeDirection } from "@/components/vote/swipeGesture";
import { isDiscussionShellOpen } from "@/lib/discussionShell";
import { logFunnelEvent } from "@/lib/funnelTelemetry";
import { tipDebug } from "@/lib/tipDebug";
import { VOTE_FEED_CUE_LABELS, type VoteFeedKind } from "@/lib/voteMixedFeed";
import { useWelcomeTourActive } from "@/lib/welcomeTour";
import {
  buildSameCategoryMatchupQueue,
  hasSeenSwipeTrialNudge,
  markSwipeTrialNudgeSeen,
  primaryCanonicalId,
  reconcileSwipeQueueIndex,
  initialSwipeTipWatch,
  planSwipeTip,
  rememberSwipeSlot,
  stepSwipeQueueIndex,
  swipeSlotMemoryKey,
  swipeSlotStartIndex,
  SWIPE_TIP_DWELL_MS,
  SWIPE_TIP_VISIBLE_RATIO,
  swipeTipFrameVisible,
  swipeTipPhase,
  swipeTipSeenBlockedByTour,
  swipeTipTargetVisible,
  syncSwipeSlotMemoryFilter,
  type SwipeTipWatch,
  type MatchupQueueOptions,
  type SwipeTrialMatchup,
  type SwipeTrialStorage,
} from "@/lib/swipeTrial";
import { cn } from "@/lib/utils";

const SURFACE = "vote_feed";
const PEEK_DELAY_MS = 700;
const NUDGE_DISMISS_MS = 5000;

/** One tip for the whole feed, whichever card kind shows it first. */
const SHARED_SWIPE_TIP = {
  title: "Swipe for more",
  body: "Left or right shows another card of this type in the same category. The rest of the list stays put.",
};

let discoveryPeekClaim: string | null = null;
let discoveryPeekDone = false;
let nudgeShownLogged = false;
const SWIPE_TIP_BLOCK_EVENT = "voxdex-swipe-tip-block";

function blockSwipeTip(source: string): void {
  // A gesture hides an open tip. It does not latch eligibility and it does
  // not write the seen flag. A committed swipe or a far dot does that.
  tipDebug("gesture", { source, seen: false });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SWIPE_TIP_BLOCK_EVENT));
  }
}

function persistSwipeTipSeen(reason: "dwell" | "swipe" | "far-dot"): void {
  if (reason === "swipe" && swipeTipSeenBlockedByTour()) return;
  markSwipeTrialNudgeSeen(browserStorage(), reason);
}

/** Sticky site header. A tip underneath it is rendered but not visible. */
function swipeTipMinTop(): number {
  if (typeof document === "undefined") return 0;
  const header = document.querySelector("header");
  if (!(header instanceof HTMLElement)) return 0;
  const bottom = header.getBoundingClientRect().bottom;
  return bottom > 0 ? bottom : 0;
}

function markInert(node: HTMLDivElement | null): void {
  if (node) node.inert = true;
}

function browserStorage(): SwipeTrialStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function MatchupCategorySwipe<T extends SwipeTrialMatchup>({
  kind = "matchup",
  anchorId,
  items,
  resolveCanonicalId,
  gesturesEnabled,
  offerNudge,
  native,
  override,
  allowFinePointer,
  fallback,
  filterKey,
  restrictToPrimaryId = null,
  excludeIds = null,
  renderItem,
}: {
  /** Same-kind queue. Head-to-head stays the default so existing callers keep their copy. */
  kind?: VoteFeedKind;
  anchorId: string;
  /** Already filtered (hidden, country, Not voted / eye, search, category). */
  items: readonly T[];
  resolveCanonicalId: (stored: string | null | undefined) => string;
  gesturesEnabled: boolean;
  /** This slot may show the one shared tip. Only the first swipable card of any kind should. */
  offerNudge: boolean;
  native: boolean;
  override: boolean;
  allowFinePointer: boolean;
  fallback: T;
  /** Category, search, and eye filter. Changing it returns the slot to its feed card. */
  filterKey: string;
  restrictToPrimaryId?: MatchupQueueOptions["restrictToPrimaryId"];
  excludeIds?: MatchupQueueOptions["excludeIds"];
  renderItem: (item: T, opts: { priority: boolean }) => ReactNode;
}) {
  syncSwipeSlotMemoryFilter(filterKey);
  const queueOptions = useMemo<MatchupQueueOptions>(
    () => ({ restrictToPrimaryId, excludeIds, kind }),
    [excludeIds, kind, restrictToPrimaryId],
  );
  const liveQueue = useMemo(
    () => buildSameCategoryMatchupQueue(items, anchorId, resolveCanonicalId, queueOptions),
    [anchorId, items, queueOptions, resolveCanonicalId],
  );
  const liveSignature = liveQueue.map((item) => item.id).join("\0");
  const [index, setIndex] = useState(() =>
    swipeSlotStartIndex(kind, liveQueue.map((item) => item.id), anchorId),
  );
  const [seenFilter, setSeenFilter] = useState(filterKey);
  const indexRef = useRef(index);
  const displayedIdRef = useRef(liveQueue[index]?.id ?? anchorId);
  if (seenFilter !== filterKey) {
    setSeenFilter(filterKey);
    const ids = liveQueue.map((item) => item.id);
    const found = ids.indexOf(anchorId);
    const next = found >= 0 ? found : 0;
    displayedIdRef.current = ids[next] ?? anchorId;
    indexRef.current = next;
    setIndex(next);
  }
  const draggingRef = useRef(false);
  const frozenRef = useRef<readonly T[] | null>(null);
  const liveQueueRef = useRef(liveQueue);
  const justSwipedRef = useRef(false);
  const commitFromSwipeRef = useRef(true);
  const dismissTipRef = useRef<(reason: "dismissed" | "timeout" | "swipe") => void>(() => {});
  const tipOpenRef = useRef(false);
  liveQueueRef.current = liveQueue;

  const queue = frozenRef.current ?? liveQueue;
  const safeIndex = queue.length === 0 ? 0 : Math.min(index, queue.length - 1);
  const shown = queue[safeIndex] ?? fallback;
  const categoryId = primaryCanonicalId(fallback.category, resolveCanonicalId) ?? "";
  const kindLabel = VOTE_FEED_CUE_LABELS[kind];
  const positionLabel = `${kindLabel} ${safeIndex + 1} of ${queue.length}`;
  const slotKey = swipeSlotMemoryKey(kind, anchorId);

  useEffect(() => {
    if (draggingRef.current) return;
    const ids = liveQueue.map((item) => item.id);
    const next = reconcileSwipeQueueIndex(ids, displayedIdRef.current, indexRef.current);
    const id = ids[next];
    if (id) {
      displayedIdRef.current = id;
      rememberSwipeSlot(kind, anchorId, id);
    }
    indexRef.current = next;
    setIndex((current) => (current === next ? current : next));
  }, [anchorId, kind, liveSignature, liveQueue]);

  const sourceMeta = useCallback(
    (extra?: Record<string, unknown>) => ({
      native,
      override,
      type: kind,
      category: categoryId,
      queueSize: queue.length,
      ...extra,
    }),
    [categoryId, kind, native, override, queue.length],
  );

  const settleOn = useCallback(
    (nextIndex: number, sourceQueue: readonly T[]) => {
      const id = sourceQueue[nextIndex]?.id;
      if (!id) return;
      displayedIdRef.current = id;
      indexRef.current = nextIndex;
      rememberSwipeSlot(kind, anchorId, id);
      setIndex(nextIndex);
    },
    [anchorId, kind],
  );

  const releaseGesture = useCallback(() => {
    frozenRef.current = null;
    const ids = liveQueueRef.current.map((item) => item.id);
    const next = reconcileSwipeQueueIndex(ids, displayedIdRef.current, indexRef.current);
    const id = ids[next];
    if (id) {
      displayedIdRef.current = id;
      rememberSwipeSlot(kind, anchorId, id);
    }
    indexRef.current = next;
    setIndex(next);
  }, [anchorId, kind]);

  const onGestureActiveChange = useCallback(
    (active: boolean) => {
      if (active) {
        draggingRef.current = true;
        frozenRef.current = liveQueueRef.current;
        return;
      }
      draggingRef.current = false;
      releaseGesture();
    },
    [releaseGesture],
  );

  const logCommitted = useCallback(
    (direction: SwipeDirection, fromIndex: number, toIndex: number) => {
      if (!commitFromSwipeRef.current) {
        commitFromSwipeRef.current = true;
        return;
      }
      justSwipedRef.current = true;
      logFunnelEvent(
        "swipe_trial_swipe_committed",
        SURFACE,
        sourceMeta({ direction, fromIndex, toIndex }),
      );
    },
    [sourceMeta],
  );

  const onSwipeLeft = useCallback(() => {
    const source = frozenRef.current ?? liveQueueRef.current;
    const fromIndex = indexRef.current;
    const step = stepSwipeQueueIndex(fromIndex, source.length, "left");
    if (step.type !== "page") return;
    persistSwipeTipSeen("swipe");
    logCommitted("left", fromIndex, step.index);
    settleOn(step.index, source);
  }, [logCommitted, settleOn]);

  const onSwipeRight = useCallback(() => {
    const source = frozenRef.current ?? liveQueueRef.current;
    const fromIndex = indexRef.current;
    const step = stepSwipeQueueIndex(fromIndex, source.length, "right");
    if (step.type !== "page") return;
    persistSwipeTipSeen("swipe");
    logCommitted("right", fromIndex, step.index);
    settleOn(step.index, source);
  }, [logCommitted, settleOn]);

  const onEdgeBounce = useCallback(
    (direction: SwipeDirection) => {
      logFunnelEvent(
        "swipe_trial_edge_bounce",
        SURFACE,
        sourceMeta({ direction, fromIndex: indexRef.current }),
      );
    },
    [sourceMeta],
  );

  const onHorizontalIntent = useCallback(
    (direction: SwipeDirection) => {
      blockSwipeTip("horizontal-intent");
      if (tipOpenRef.current) dismissTipRef.current("swipe");
      logFunnelEvent(
        "swipe_trial_swipe_started",
        SURFACE,
        sourceMeta({ direction, fromIndex: indexRef.current }),
      );
    },
    [sourceMeta],
  );

  const canStart = useCallback(() => !isDiscussionShellOpen(), []);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const tipWatchRef = useRef<SwipeTipWatch>(initialSwipeTipWatch(hasSeenSwipeTrialNudge(browserStorage())));
  const releaseTipWatch = useRef<(() => void) | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<SwipeNavigatorHandle>(null);
  const [frameHeight, setFrameHeight] = useState<number | null>(null);
  const frameHeightRef = useRef<number | null>(null);
  const [smoothHeight, setSmoothHeight] = useState(false);
  // Content growth (Pick one "+N more") snaps. A swipe to another card still eases.
  const [snapHeight, setSnapHeight] = useState(false);
  const [inView, setInView] = useState(false);
  const [tipInView, setTipInView] = useState(false);
  const tipInViewRef = useRef(false);
  const [tipOpen, setTipOpen] = useState(false);
  const tipDismissed = useRef(false);
  const peekedFor = useRef(new Set<string>());

  const tourActive = useWelcomeTourActive();
  const paging = gesturesEnabled && !tourActive && queue.length >= 2;
  const hasNext = safeIndex < queue.length - 1;
  const displayedId = shown.id;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setSmoothHeight(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useLayoutEffect(() => {
    if (!snapHeight) return;
    const frame = window.requestAnimationFrame(() => setSnapHeight(false));
    return () => window.cancelAnimationFrame(frame);
  }, [snapHeight]);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (page) page.inert = false;
    if (!page || !paging) return;
    let frame = 0;
    let fromContent = false;
    const apply = () => {
      // The pager's own height can clamp the page wrapper. The card border
      // box is what has to push the next feed card down.
      const card = page.querySelector<HTMLElement>(".shadcn-card");
      const next = swipeFrameHeight(page.offsetHeight, card?.offsetHeight ?? 0);
      if (next <= 0) return;
      const prev = frameHeightRef.current;
      if (fromContent && prev != null && prev !== next) setSnapHeight(true);
      if (prev !== next) {
        frameHeightRef.current = next;
        setFrameHeight(next);
      }
    };
    apply();
    fromContent = true;
    const observer = new ResizeObserver(apply);
    observer.observe(page);
    const card = page.querySelector<HTMLElement>(".shadcn-card");
    if (card) observer.observe(card);
    // Option rows mount and unmount on "+N more". Measure after that layout,
    // including when a ResizeObserver misses the border-box change.
    const mutation = new MutationObserver(() => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        apply();
      });
    });
    mutation.observe(page, { childList: true, subtree: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      mutation.disconnect();
    };
  }, [displayedId, paging]);

  useEffect(() => {
    const node = frameRef.current;
    if (!node || !paging) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(Boolean(entry?.isIntersecting));
      },
      { threshold: [0, 0.15, 0.45] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [paging]);

  const publishTipWatch = useCallback((watch: SwipeTipWatch) => {
    tipWatchRef.current = watch;
    tipInViewRef.current = watch.visible && watch.attached;
    setTipInView((current) => (current === tipInViewRef.current ? current : tipInViewRef.current));
  }, []);

  const measureTipFrame = useCallback(
    (node: HTMLElement | null) => {
      const viewportHeight = window.innerHeight || 0;
      const rect = node?.getBoundingClientRect();
      const visible = node && rect ? swipeTipFrameVisible(rect, viewportHeight, swipeTipMinTop()) : false;
      tipDebug("measure", {
        visible,
        top: rect?.top ?? null,
        height: rect?.height ?? null,
        viewportHeight,
        attached: tipWatchRef.current.attached,
      });
      const watch = planSwipeTip(
        tipWatchRef.current,
        node ? { type: "measure", visible } : { type: "detach" },
      );
      publishTipWatch(watch);
      return watch;
    },
    [publishTipWatch],
  );

  // The frame mounts after the feed hydrates, and a checklist or late image
  // can move it without a scroll. A callback ref re-attaches the watch to
  // whatever node is actually on the page, and layout changes remeasure it.
  const setTipFrame = useCallback(
    (node: HTMLDivElement | null) => {
      releaseTipWatch.current?.();
      releaseTipWatch.current = null;
      frameRef.current = node;
      if (!node) {
        tipDebug("detach", { source: "frame-ref" });
        publishTipWatch(planSwipeTip(tipWatchRef.current, { type: "detach" }));
        return;
      }
      tipDebug("attach", { source: "frame-ref" });
      publishTipWatch(planSwipeTip(tipWatchRef.current, { type: "attach" }));
      const measure = () => measureTipFrame(frameRef.current);
      measure();
      const io =
        typeof IntersectionObserver === "undefined"
          ? null
          : new IntersectionObserver(() => measure(), { threshold: [0, SWIPE_TIP_VISIBLE_RATIO, 1] });
      io?.observe(node);
      const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => measure());
      ro?.observe(node);
      if (ro && document.documentElement) ro.observe(document.documentElement);
      const onMove = () => measure();
      window.addEventListener("scroll", onMove, { capture: true, passive: true });
      window.addEventListener("resize", onMove);
      const visual = window.visualViewport;
      visual?.addEventListener("resize", onMove);
      visual?.addEventListener("scroll", onMove);
      releaseTipWatch.current = () => {
        io?.disconnect();
        ro?.disconnect();
        window.removeEventListener("scroll", onMove, true);
        window.removeEventListener("resize", onMove);
        visual?.removeEventListener("resize", onMove);
        visual?.removeEventListener("scroll", onMove);
      };
    },
    [measureTipFrame, publishTipWatch],
  );

  useEffect(() => {
    if (!paging || !inView || !hasNext || discoveryPeekDone) return;
    const id = displayedId;
    if (peekedFor.current.has(id)) return;
    if (discoveryPeekClaim && discoveryPeekClaim !== slotKey) return;
    discoveryPeekClaim = slotKey;
    const timer = window.setTimeout(() => {
      if (draggingRef.current || discoveryPeekDone) return;
      peekedFor.current.add(id);
      discoveryPeekDone = true;
      justSwipedRef.current = false;
      swipeRef.current?.peekNext();
    }, PEEK_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      if (discoveryPeekClaim === slotKey && !discoveryPeekDone) discoveryPeekClaim = null;
    };
  }, [displayedId, hasNext, inView, paging, slotKey]);

  useEffect(() => {
    if (tipOpen) return;
    const node = frameRef.current;
    if (node) {
      const visible = swipeTipFrameVisible(node.getBoundingClientRect(), window.innerHeight || 0, swipeTipMinTop());
      const watch = planSwipeTip(tipWatchRef.current, { type: "measure", visible });
      if (watch.visible !== tipInViewRef.current || watch.attached !== tipWatchRef.current.attached) {
        publishTipWatch(watch);
        return;
      }
    }
    const openedAt = performance.now();
    let sawVsTip = false;
    let timer = 0;
    const vsTipBlocking = () => {
      const frame = frameRef.current;
      const labelVisible = Boolean(frame?.querySelector("[data-vs-hesitation]"));
      if (labelVisible) sawVsTip = true;
      const hasVsButton = Boolean(frame?.querySelector("[data-testid^='button-vote-neutral']"));
      const stillWaitingToLearn = hasVsButton && !sawVsTip && performance.now() - openedAt < 2300;
      return labelVisible || stillWaitingToLearn;
    };
    const phase = () => {
      const decision = swipeTipPhase({
        offerNudge,
        paging,
        inView: tipInView,
        seen: hasSeenSwipeTrialNudge(browserStorage()),
        swipeStarted: false,
        tourActive,
        vsTipVisible: vsTipBlocking(),
      });
      tipDebug("eligibility", {
        decision,
        offerNudge,
        paging,
        tipInView,
        tourActive,
        anchorId,
        queue: liveSignature,
      });
      return decision;
    };
    if (phase() === "skip") return;
    const schedule = () => {
      window.clearTimeout(timer);
      if (phase() !== "show") return;
      timer = window.setTimeout(() => {
        if (phase() !== "show") return;
        setTipOpen(true);
      }, PEEK_DELAY_MS);
    };
    schedule();
    const frame = frameRef.current;
    const observer = frame ? new MutationObserver(schedule) : null;
    observer?.observe(frame as HTMLElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-vs-hesitation"],
    });
    const learnTimer = window.setTimeout(schedule, 2300);
    const onBlock = () => {
      window.clearTimeout(timer);
      setTipOpen(false);
    };
    window.addEventListener(SWIPE_TIP_BLOCK_EVENT, onBlock);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(learnTimer);
      observer?.disconnect();
      window.removeEventListener(SWIPE_TIP_BLOCK_EVENT, onBlock);
    };
  }, [anchorId, liveSignature, offerNudge, paging, publishTipWatch, tipInView, tipOpen, tourActive]);

  const dismissTip = useCallback(
    (reason: "dismissed" | "timeout" | "swipe") => {
      if (!tipOpenRef.current) return;
      tipDebug("close-without-seen", { reason });
      planSwipeTip(tipWatchRef.current, reason === "swipe" ? { type: "defer", gate: "swipe" } : { type: "timeout" });
      tipOpenRef.current = false;
      setTipOpen(false);
      logFunnelEvent("swipe_trial_nudge_dismissed", SURFACE, sourceMeta({ reason, seen: false }));
    },
    [sourceMeta],
  );
  dismissTipRef.current = dismissTip;
  tipOpenRef.current = tipOpen;

  useEffect(() => {
    if (!tipOpen) return;
    const frame = frameRef.current;
    if (!frame) return;
    // The VS bubble has priority. Hide this tip while it is up, and do not
    // mark the swipe tip seen — the dwell timer is cleared with the close.
    const yieldToVsBubble = () => {
      if (!frame.querySelector("[data-vs-hesitation]")) return;
      tipOpenRef.current = false;
      setTipOpen(false);
    };
    yieldToVsBubble();
    const observer = new MutationObserver(yieldToVsBubble);
    observer.observe(frame, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-vs-hesitation"],
    });
    return () => observer.disconnect();
  }, [tipOpen]);

  useEffect(() => {
    if (!tipOpen) return;
    if (!tipInView) {
      tipOpenRef.current = false;
      setTipOpen(false);
      return;
    }
    if (!nudgeShownLogged) {
      nudgeShownLogged = true;
      tipDebug("rendered", { anchorId });
      planSwipeTip(tipWatchRef.current, { type: "render" });
      logFunnelEvent("swipe_trial_nudge_shown", SURFACE, sourceMeta());
    }
    const dwell = window.setTimeout(() => {
      const node = frameRef.current;
      const tip = node?.querySelector("[data-swipe-trial-nudge]");
      const rendered = tip instanceof HTMLElement;
      const box = rendered ? tip.getBoundingClientRect() : null;
      const viewportHeight = window.innerHeight || 0;
      const visible = box
        ? swipeTipTargetVisible({
            top: box.top,
            bottom: box.bottom,
            height: box.height,
            viewportHeight,
            intersectionRatio: 1,
            minTop: swipeTipMinTop(),
          })
        : false;
      const decided = planSwipeTip(
        { ...tipWatchRef.current, attached: Boolean(node), visible, rendered },
        { type: "dwell" },
      );
      publishTipWatch(decided);
      tipDebug("dwell", { rendered, visible, markSeen: decided.markSeen });
      if (decided.markSeen) persistSwipeTipSeen("dwell");
    }, SWIPE_TIP_DWELL_MS);
    const timer = window.setTimeout(() => dismissTip("timeout"), NUDGE_DISMISS_MS);
    const onPointerDown = (event: PointerEvent) => {
      const tip = frameRef.current?.querySelector("[data-swipe-trial-nudge]");
      if (tip && event.target instanceof Node && tip.contains(event.target)) return;
      if (frameRef.current && event.target instanceof Node && frameRef.current.contains(event.target)) {
        return;
      }
      dismissTip("dismissed");
    };
    window.addEventListener("pointerdown", onPointerDown, { capture: true });
    return () => {
      window.clearTimeout(dwell);
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [dismissTip, sourceMeta, tipInView, tipOpen]);

  const onDotClick = (slideIndex: number) => {
    if (slideIndex === safeIndex || draggingRef.current) return;
    if (Math.abs(slideIndex - safeIndex) === 1) {
      commitFromSwipeRef.current = false;
      swipeRef.current?.slide(slideIndex > safeIndex ? "left" : "right");
      return;
    }
  justSwipedRef.current = false;
  persistSwipeTipSeen("far-dot");
  settleOn(slideIndex, queue);
};

  const card = (
    <div key={shown.id} ref={pageRef} className="min-w-0">
      {renderItem(shown, { priority: true })}
    </div>
  );

  if (!paging) {
    return renderItem(shown, { priority: true });
  }

  const previous = safeIndex > 0 ? queue[safeIndex - 1] : null;
  const next = hasNext ? queue[safeIndex + 1] : null;

  return (
    <div className="min-w-0" data-testid={`${kind}-category-swipe`}>
      <div
        ref={setTipFrame}
        className={cn(
          "swipe-trial-pager relative min-w-0 [overflow-anchor:none]",
          smoothHeight && !snapHeight && "transition-[height] duration-300 ease-out motion-reduce:transition-none",
        )}
        style={{
          // Clip both axes. overflow-y: visible lets a late height update paint
          // the open option list over the card below; clip keeps that ink inside
          // the box that the next feed card sits under.
          overflowX: "clip",
          overflowY: "clip",
          touchAction: "pan-y",
          height: frameHeight ?? undefined,
        }}
        role="group"
        aria-roledescription="carousel"
        aria-label={positionLabel}
      >
        <SwipeNavigator
          ref={swipeRef}
          paging
          pageKey={displayedId}
          allowFinePointer={allowFinePointer}
          edgeInsetPx={SWIPE_EDGE_INSET_PX}
          disableLeft={!hasNext}
          disableRight={safeIndex <= 0}
          onSwipeLeft={onSwipeLeft}
          onSwipeRight={onSwipeRight}
          onEdgeBounce={onEdgeBounce}
          onHorizontalIntent={onHorizontalIntent}
          onGestureActiveChange={onGestureActiveChange}
          canStart={canStart}
          className="w-full"
        >
          <div className="relative w-full">
            {previous ? (
              <div
                key={previous.id}
                ref={markInert}
                className="pointer-events-none absolute top-0 right-[calc(100%+1px)] w-full"
                aria-hidden
              >
                {renderItem(previous, { priority: true })}
              </div>
            ) : null}
            {card}
            {next ? (
              <div
                key={next.id}
                ref={markInert}
                className="pointer-events-none absolute top-0 left-[calc(100%+1px)] w-full"
                aria-hidden
              >
                {renderItem(next, { priority: true })}
              </div>
            ) : null}
          </div>
        </SwipeNavigator>
        <p className="sr-only" aria-live="polite">
          {positionLabel}
        </p>
        {tipOpen ? (
          <div
            role="status"
            data-swipe-trial-nudge=""
            data-testid="swipe-trial-nudge"
            className="pointer-events-none absolute inset-x-3 top-3 z-30 rounded-xl border border-border bg-popover/95 px-3 py-2.5 text-left shadow-lg backdrop-blur-md"
          >
            <p className="flex items-center gap-1.5 text-[13px] font-medium leading-snug text-popover-foreground">
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden />
              {SHARED_SWIPE_TIP.title}
            </p>
            <p className="mt-1 text-xs leading-snug text-muted-foreground">
              {SHARED_SWIPE_TIP.body}
            </p>
          </div>
        ) : null}
      </div>
      {queue.length >= 3 ? (
        <div data-no-swipe-nav="">
          <WindowedDotIndicator
            totalSlides={queue.length}
            activeIndex={safeIndex}
            accent="cyan"
            testIdPrefix={`${kind}-swipe-trial-dots`}
            onDotClick={onDotClick}
          />
        </div>
      ) : null}
    </div>
  );
}
