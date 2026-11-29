import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  SWIPE_NEARBY_FEED_RADIUS,
  SWIPE_TRIAL_STORAGE_KEY,
  buildSameCategoryMatchupQueue,
  categoryFilterPrimaryId,
  firstSwipableFeedKey,
  firstSwipableMatchupId,
  initialSwipeTipWatch,
  isSwipeTrialGateOpen,
  matchupMatchesCanonicalCategory,
  nearbyFeedCardIds,
  nearbyFeedMatchupIds,
  readSwipeSlot,
  planSwipeTip,
  readSwipeTrialOverride,
  reconcileSwipeQueueIndex,
  rememberSwipeSlot,
  resetSwipeTipTourGraceForTests,
  shouldPersistSwipeTipSeen,
  stepSwipeQueueIndex,
  suppressSwipeTipSeenAfterTour,
  SWIPE_TIP_TOUR_GRACE_MS,
  swipeSlotStartIndex,
  swipeTipAfterGate,
  swipeTipPhase,
  swipeTipSeenBlockedByTour,
  swipeTipTargetVisible,
  syncSwipeSlotMemoryFilter,
  type CategoryIdResolver,
  type SwipeTrialMatchup,
  type SwipeTrialStorage,
} from "../client/src/lib/swipeTrial";
import { readTipDebugEnabled } from "../client/src/lib/tipDebug";
import { VOTE_FEED_PAGE_SIZE, voteAllUsesMixedFeed } from "../client/src/lib/voteMixedFeed";

function memoryStorage(initial: Record<string, string> = {}): SwipeTrialStorage & { snapshot(): Record<string, string> } {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = value;
    },
    removeItem(key) {
      delete data[key];
    },
    snapshot() {
      return { ...data };
    },
  };
}

const resolve: CategoryIdResolver = (stored) => {
  const value = (stored ?? "").trim().toLowerCase();
  if (value === "media" || value === "media & podcast" || value === "media-and-podcast") return "media";
  if (!value) return "misc";
  return value;
};

function card(
  id: string,
  category: string | null,
  secondary: string[] = [],
  kind?: string,
): SwipeTrialMatchup {
  return { id, kind, category, secondaryCategories: secondary };
}

test("preview override stays off until it is explicitly set", () => {
  const storage = memoryStorage();
  assert.equal(readSwipeTrialOverride(storage, ""), false);
  assert.equal(readSwipeTrialOverride(storage, "?ref=abc"), false);
  assert.equal(readSwipeTrialOverride(storage, "?swipeTrial=true"), false);
  assert.deepEqual(storage.snapshot(), {});
});

test("?swipeTrial=1 persists the preview flag and ?swipeTrial=0 clears it", () => {
  const storage = memoryStorage();
  assert.equal(readSwipeTrialOverride(storage, "?section=all&swipeTrial=1"), true);
  assert.equal(storage.snapshot()[SWIPE_TRIAL_STORAGE_KEY], "1");
  assert.equal(readSwipeTrialOverride(storage, ""), true);
  assert.equal(readSwipeTrialOverride(storage, "swipeTrial=0"), false);
  assert.equal(storage.getItem(SWIPE_TRIAL_STORAGE_KEY), null);
  assert.equal(readSwipeTrialOverride(storage, ""), false);
});

test("a storage failure leaves the trial off instead of throwing", () => {
  const broken: SwipeTrialStorage = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("blocked");
    },
    removeItem() {
      throw new Error("blocked");
    },
  };
  assert.equal(readSwipeTrialOverride(broken, ""), false);
  assert.equal(readSwipeTrialOverride(broken, "?swipeTrial=1"), true);
  assert.equal(readSwipeTrialOverride(broken, "?swipeTrial=0"), false);
});

test("the gate opens on the All mixed feed for web, PWA, and native, and stays shut otherwise", () => {
  const open = {
    native: false,
    override: false,
    allSelected: true,
    mixedFeed: true,
    snapOrOverlayOpen: false,
  };
  assert.equal(isSwipeTrialGateOpen(open), true);
  assert.equal(isSwipeTrialGateOpen({ ...open, native: true }), true);
  assert.equal(isSwipeTrialGateOpen({ ...open, override: true }), true);
  assert.equal(isSwipeTrialGateOpen({ ...open, allSelected: false }), false);
  assert.equal(isSwipeTrialGateOpen({ ...open, mixedFeed: false }), false);
  assert.equal(isSwipeTrialGateOpen({ ...open, snapOrOverlayOpen: true }), false);
  assert.equal(isSwipeTrialGateOpen({ ...open, native: true, snapOrOverlayOpen: true }), false);
  assert.equal(isSwipeTrialGateOpen({ ...open, override: true, mixedFeed: false }), false);
});

test("web under 768px with All is enabled without the swipeTrial param", () => {
  const storage = memoryStorage();
  assert.equal(readSwipeTrialOverride(storage, ""), false);
  assert.equal(voteAllUsesMixedFeed(767), true);
  assert.equal(voteAllUsesMixedFeed(768), false);
  const web = {
    native: false,
    override: false,
    allSelected: true,
    snapOrOverlayOpen: false,
  };
  assert.equal(isSwipeTrialGateOpen({ ...web, mixedFeed: voteAllUsesMixedFeed(767) }), true);
  assert.equal(isSwipeTrialGateOpen({ ...web, mixedFeed: voteAllUsesMixedFeed(768) }), false);
  assert.equal(
    isSwipeTrialGateOpen({ ...web, mixedFeed: voteAllUsesMixedFeed(767), allSelected: false }),
    false,
  );
  assert.equal(
    isSwipeTrialGateOpen({ ...web, mixedFeed: voteAllUsesMixedFeed(767), snapOrOverlayOpen: true }),
    false,
  );
});

test("the queue matches the displayed primary category and ignores secondaries", () => {
  const items = [
    card("solo", "tech"),
    card("sports-media", "sports", ["Media & Podcast"]),
    card("media-a", "media"),
    card("tech", "tech"),
    card("media-b", "Media & Podcast"),
    card("blank", ""),
    card("food-lifestyle", "food", ["lifestyle"]),
    card("lifestyle", "lifestyle"),
  ];

  assert.equal(matchupMatchesCanonicalCategory(items[1]!, "media", resolve), false);
  assert.equal(matchupMatchesCanonicalCategory(items[2]!, "media", resolve), true);
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "media-a", resolve).map((item) => item.id),
    ["media-a", "media-b"],
  );
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "lifestyle", resolve).map((item) => item.id),
    ["lifestyle"],
  );
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "tech", resolve).map((item) => item.id),
    ["solo", "tech"],
  );
});

test("an active category filter keeps only that primary, and a mismatched card does not page", () => {
  const items = [
    card("food", "food", ["dating"]),
    card("date-a", "dating"),
    card("date-b", "Dating"),
    card("sports", "sports", ["dating"]),
  ];
  assert.equal(categoryFilterPrimaryId("all", resolve), null);
  assert.equal(categoryFilterPrimaryId("dating", resolve), "dating");
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "food", resolve, { restrictToPrimaryId: "dating" }).map((item) => item.id),
    ["food"],
  );
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "date-a", resolve, { restrictToPrimaryId: "dating" }).map((item) => item.id),
    ["date-a", "date-b"],
  );
  assert.equal(
    firstSwipableMatchupId(items, resolve, { restrictToPrimaryId: "dating" }),
    "date-a",
  );
  assert.deepEqual(stepSwipeQueueIndex(0, 1, "left"), { type: "edge" });
});

test("nearby feed slots are left out of the queue so a swipe does not repeat the card below", () => {
  const feed = [
    { kind: "matchup", id: "eth" },
    { kind: "sentiment", id: "s1" },
    { kind: "opinion", id: "o1" },
    { kind: "rating", id: "r1" },
    { kind: "matchup", id: "sol" },
    { kind: "sentiment", id: "s2" },
    { kind: "matchup", id: "ada" },
  ];
  const nearby = nearbyFeedMatchupIds(feed, "eth", 4);
  assert.deepEqual([...nearby], ["sol"]);
  const items = [card("eth", "crypto"), card("sol", "crypto"), card("ada", "crypto")];
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "eth", resolve, { excludeIds: nearby }).map((item) => item.id),
    ["eth", "ada"],
  );
});

test("a card with no primary category is a queue of one, and a missing anchor is empty", () => {
  const items = [card("blank", "  "), card("music", "music"), card("also", null)];
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "blank", resolve).map((item) => item.id),
    ["blank"],
  );
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "also", resolve).map((item) => item.id),
    ["also"],
  );
  assert.deepEqual(buildSameCategoryMatchupQueue(items, "gone", resolve), []);
});

test("a card is not duplicated when its primary and secondary resolve to the same id", () => {
  const items = [card("once", "media", ["Media & Podcast"]), card("other", "media")];
  assert.deepEqual(
    buildSameCategoryMatchupQueue(items, "once", resolve).map((item) => item.id),
    ["once", "other"],
  );
});

test("the queue is only the list the caller already filtered", () => {
  const visible = [card("a", "music"), card("c", "music")];
  assert.deepEqual(
    buildSameCategoryMatchupQueue(visible, "a", resolve).map((item) => item.id),
    ["a", "c"],
  );
});

test("the first swipable anchor skips a category that cannot page", () => {
  const items = [card("solo", "tech"), card("m1", "music"), card("m2", "music"), card("m3", "music")];
  assert.equal(firstSwipableMatchupId(items, resolve), "m1");
  assert.equal(firstSwipableMatchupId([card("solo", "tech")], resolve), null);
  assert.equal(firstSwipableMatchupId([], resolve), null);
});

test("rebuilding the queue keeps the card under the finger", () => {
  assert.equal(reconcileSwipeQueueIndex(["a", "b", "c"], "b", 0), 1);
  assert.equal(reconcileSwipeQueueIndex(["a", "c"], "b", 1), 1);
  assert.equal(reconcileSwipeQueueIndex(["a"], "b", 4), 0);
  assert.equal(reconcileSwipeQueueIndex([], "b", 2), 0);
});

test("a queue stays in one kind and one primary category, and nearby exclusion is per kind", () => {
  const feed = [
    { kind: "sentiment", id: "s-anchor" },
    { kind: "matchup", id: "m-same" },
    { kind: "opinion", id: "o-same" },
    { kind: "sentiment", id: "s-near" },
    { kind: "rating", id: "r-same" },
    { kind: "sentiment", id: "s-far" },
    { kind: "sentiment", id: "s-anchor" },
  ];
  const nearby = nearbyFeedCardIds(feed, "sentiment", "s-anchor", 4);
  assert.equal(nearby.has("s-anchor"), false);
  assert.equal(nearby.has("s-near"), true);
  assert.equal(nearby.has("m-same"), false);
  assert.equal(nearby.has("o-same"), false);
  assert.equal(nearby.has("r-same"), false);
  assert.equal(nearby.has("s-far"), false);
  assert.deepEqual(nearbyFeedCardIds(feed, "missing", "s-anchor"), new Set());

  const items = [
    card("s-anchor", "music", ["sports"], "sentiment"),
    card("s-anchor", "music", [], "sentiment"),
    card("m-same", "music", [], "matchup"),
    card("o-same", "music", [], "opinion"),
    card("s-near", "music", [], "sentiment"),
    card("s-secondary", "food", ["music"], "sentiment"),
    card("s-other", "sports", [], "sentiment"),
    card("r-same", "music", [], "rating"),
    card("s-far", "Music", [], "sentiment"),
  ];
  const queue = buildSameCategoryMatchupQueue(items, "s-anchor", resolve, {
    kind: "sentiment",
    excludeIds: nearby,
  });
  assert.deepEqual(queue.map((item) => item.id), ["s-anchor", "s-far"]);
  assert.equal(queue.filter((item) => item.id === "s-anchor").length, 1);
  assert.equal(queue.some((item) => item.kind !== "sentiment"), false);

  const withSelfExcluded = buildSameCategoryMatchupQueue(items, "s-anchor", resolve, {
    kind: "sentiment",
    excludeIds: new Set(["s-anchor", "s-far"]),
  });
  assert.equal(withSelfExcluded.filter((item) => item.id === "s-anchor").length, 1);
  assert.equal(withSelfExcluded.some((item) => item.id === "s-far"), false);
  assert.equal(withSelfExcluded.some((item) => item.id === "s-near"), true);
});

test("the shared tip follows the first card of any kind that can page", () => {
  const fillers = Array.from({ length: 9 }, (_, index) => ({ kind: "rating", id: `pad-${index}` }));
  const feed = [
    { kind: "matchup", id: "solo" },
    { kind: "sentiment", id: "s1" },
    ...fillers,
    { kind: "sentiment", id: "s2" },
  ];
  const byKind: Record<string, SwipeTrialMatchup[]> = {
    matchup: [card("solo", "tech", [], "matchup")],
    sentiment: [card("s1", "music", [], "sentiment"), card("s2", "music", [], "sentiment")],
    opinion: [],
    rating: fillers.map((entry) => card(entry.id, "music", [], "rating")),
  };
  assert.equal(
    firstSwipableFeedKey(feed, (kind) => byKind[kind] ?? [], resolve, {
      excludeIdsFor: (kind, id) => nearbyFeedCardIds(feed, kind, id, 8),
    }),
    "sentiment:s1",
  );
  assert.equal(firstSwipableFeedKey([], () => [], resolve), null);
});

test("the phone All feed pages every vote kind, and later sections do not", () => {
  const vote = readFileSync(new URL("../client/src/pages/VotePage.tsx", import.meta.url), "utf8");
  const mixedStart = vote.indexOf("<VoteMixedFeed");
  const mixedEnd = vote.indexOf("{showDesktopAllSections && overallRatingSection}");
  assert.ok(mixedStart > 0 && mixedEnd > mixedStart);
  const mixed = vote.slice(mixedStart, mixedEnd);
  for (const kind of ["matchup", "sentiment", "opinion", "rating"]) {
    assert.match(mixed, new RegExp(`pageInSlot\\("${kind}"`));
  }
  assert.equal(vote.slice(mixedEnd).includes("pageInSlot("), false);
  assert.equal(vote.slice(0, mixedStart).includes("<MatchupCategorySwipe"), false);
  assert.equal(vote.slice(mixedEnd).includes("<MatchupCategorySwipe"), false);
  assert.match(vote, /snapScrollOpen/);
  assert.match(vote, /const swipeTrialOn = swipeTrialSurface && !swipeTrialOverlayOpen/);
  assert.match(vote, /gesturesEnabled=\{swipeTrialOn\}/);
  const induction = vote.slice(vote.indexOf('id="vote-induction"'));
  assert.match(induction, /<CardSection/);
  assert.equal(induction.includes("pageInSlot("), false);
  assert.equal(induction.includes("<MatchupCategorySwipe"), false);
  const carousel = readFileSync(new URL("../client/src/components/MobileCardCarousel.tsx", import.meta.url), "utf8");
  const snap = readFileSync(new URL("../client/src/components/snap-scroll/VoteSnapScrollView.tsx", import.meta.url), "utf8");
  assert.equal(carousel.includes("SwipeNavigator"), false);
  assert.equal(carousel.includes("MatchupCategorySwipe"), false);
  assert.match(carousel, /WindowedDotIndicator/);
  assert.equal(snap.includes("MatchupCategorySwipe"), false);
  assert.equal(snap.includes("SwipeNavigator"), false);
  assert.match(snap, /handleHPanTouchStart/);
  assert.match(snap, /commitHorizontalSwipe/);
});

test("a paged card survives unmount, and mounting other anchors does not erase it", () => {
  syncSwipeSlotMemoryFilter("session-memory");
  rememberSwipeSlot("matchup", "first", "paged-card");
  for (let i = 0; i < 120; i += 1) {
    rememberSwipeSlot("sentiment", `slot-${i}`, `slot-${i}`);
  }
  assert.equal(readSwipeSlot("matchup", "first"), "paged-card");
  assert.equal(swipeSlotStartIndex("matchup", ["first", "mid", "paged-card"], "first"), 2);
  rememberSwipeSlot("matchup", "first", "first");
  assert.equal(readSwipeSlot("matchup", "first"), null);
  assert.equal(swipeSlotStartIndex("matchup", ["first", "paged-card"], "first"), 0);
  rememberSwipeSlot("matchup", "first", "paged-card");
  syncSwipeSlotMemoryFilter("session-memory-next");
  assert.equal(readSwipeSlot("matchup", "first"), null);
  syncSwipeSlotMemoryFilter("session-memory");
});

test("a sentiment card inside the mounted page cannot repeat in a non-adjacent slot", () => {
  assert.ok(SWIPE_NEARBY_FEED_RADIUS >= VOTE_FEED_PAGE_SIZE);
  // Three kinds, so sentiment sits every 3 entries. Distance 9 is on screen
  // together with the anchor and used to slip past a radius of 8.
  const kinds = ["matchup", "sentiment", "rating"] as const;
  const feed = Array.from({ length: 20 }, (_, index) => {
    const kind = kinds[index % kinds.length]!;
    return { kind, id: `${kind}-${index}` };
  });
  const anchor = feed.find((entry) => entry.kind === "sentiment");
  assert.ok(anchor);
  const anchorIndex = feed.findIndex((entry) => entry.id === anchor.id);
  const nearby = nearbyFeedCardIds(feed, "sentiment", anchor.id);
  const sentiments = feed.filter((entry) => entry.kind === "sentiment" && entry.id !== anchor.id);
  let farId = "";
  for (const entry of sentiments) {
    const distance = feed.findIndex((item) => item.id === entry.id) - anchorIndex;
    if (distance <= VOTE_FEED_PAGE_SIZE) assert.equal(nearby.has(entry.id), true, entry.id);
    else farId = entry.id;
  }
  assert.ok(farId);
  assert.equal(nearby.has(farId), false);
  const items = feed
    .filter((entry) => entry.kind === "sentiment")
    .map((entry) => card(entry.id, "music", [], "sentiment"));
  const queue = buildSameCategoryMatchupQueue(items, anchor.id, resolve, {
    kind: "sentiment",
    excludeIds: nearby,
  });
  assert.equal(queue.some((item) => nearby.has(item.id)), false);
  assert.equal(queue.some((item) => item.id === farId), true);
  assert.equal(queue.filter((item) => item.id === anchor.id).length, 1);
});

test("each paged card is keyed by its own id so the neighbour is not the previous instance", () => {
  const pager = readFileSync(new URL("../client/src/components/vote/MatchupCategorySwipe.tsx", import.meta.url), "utf8");
  const navigator = readFileSync(new URL("../client/src/components/vote/SwipeNavigator.tsx", import.meta.url), "utf8");
  const vote = readFileSync(new URL("../client/src/pages/VotePage.tsx", import.meta.url), "utf8");
  assert.match(pager, /key=\{shown\.id\}/);
  assert.match(pager, /key=\{previous\.id\}/);
  assert.match(pager, /key=\{next\.id\}/);
  assert.match(pager, /renderItem\(previous, \{ priority: true \}\)/);
  assert.match(pager, /renderItem\(next, \{ priority: true \}\)/);
  assert.match(pager, /right-\[calc\(100%\+1px\)\]/);
  assert.match(pager, /left-\[calc\(100%\+1px\)\]/);
  assert.match(navigator, /prefersReducedMotion\(\)/);
  assert.match(navigator, /x\.set\(0\)/);
  assert.match(vote, /allowFinePointer=\{!swipeTrialNative\}/);
});

test("the swipe tip stays unseen while its card is below the fold", () => {
  const onScreen = {
    top: 80,
    bottom: 480,
    height: 400,
    viewportHeight: 800,
    intersectionRatio: 1,
  };
  assert.equal(swipeTipTargetVisible(onScreen), true);
  assert.equal(
    swipeTipTargetVisible({ ...onScreen, top: 900, bottom: 1300, intersectionRatio: 0 }),
    false,
  );
  assert.equal(
    swipeTipTargetVisible({
      top: 760,
      bottom: 1160,
      height: 400,
      viewportHeight: 800,
      intersectionRatio: 0.1,
    }),
    false,
  );
  assert.equal(
    swipeTipTargetVisible({
      top: -80,
      bottom: 320,
      height: 400,
      viewportHeight: 800,
      intersectionRatio: 0.8,
    }),
    false,
  );
  assert.equal(swipeTipTargetVisible({ ...onScreen, intersectionRatio: 0.6 }), true);
  assert.equal(swipeTipTargetVisible({ ...onScreen, intersectionRatio: 0.59 }), false);
  assert.equal(shouldPersistSwipeTipSeen("timeout", false), false);
  assert.equal(shouldPersistSwipeTipSeen("dismissed", false), false);
  assert.equal(shouldPersistSwipeTipSeen("timeout", true), false);
  assert.equal(shouldPersistSwipeTipSeen("dwell", true, false), false);
  assert.equal(shouldPersistSwipeTipSeen("dwell", true, true), true);
  assert.equal(shouldPersistSwipeTipSeen("dwell", false, true), false);
  assert.equal(shouldPersistSwipeTipSeen("swipe", false), true);
  assert.equal(shouldPersistSwipeTipSeen("far-dot", false), true);
  assert.equal(swipeTipTargetVisible({ ...onScreen, top: 40, minTop: 80 }), false);
  assert.equal(swipeTipTargetVisible({ ...onScreen, top: 96, minTop: 80 }), true);

  const ready = {
    offerNudge: true,
    paging: true,
    inView: false,
    seen: false,
    swipeStarted: false,
    tourActive: false,
    vsTipVisible: false,
  };
  assert.equal(swipeTipPhase(ready), "wait");
  assert.equal(swipeTipPhase({ ...ready, inView: true }), "show");

  const pager = readFileSync(new URL("../client/src/components/vote/MatchupCategorySwipe.tsx", import.meta.url), "utf8");
  assert.match(pager, /setTipFrame/);
  assert.match(pager, /planSwipeTip/);
  assert.match(pager, /swipeTipFrameVisible/);
  assert.match(pager, /SWIPE_TIP_VISIBLE_RATIO/);
  assert.match(pager, /inView: tipInView/);
  assert.match(pager, /markSwipeTrialNudgeSeen\(browserStorage\(\), reason\)/);
  assert.match(pager, /blockSwipeTip\("horizontal-intent"\)/);
  assert.match(pager, /persistSwipeTipSeen\("swipe"\)/);
  assert.match(pager, /persistSwipeTipSeen\("far-dot"\)/);
  assert.match(pager, /persistSwipeTipSeen\("dwell"\)/);
  assert.match(pager, /liveSignature/);
});

test("a cold load can hydrate late and move the card off screen without burning the tip", () => {
  let watch = initialSwipeTipWatch(false);
  // Feed has not mounted the frame yet. A measurement must not stick.
  watch = planSwipeTip(watch, { type: "measure", visible: true });
  assert.equal(watch.visible, false);
  assert.equal(watch.seen, false);
  assert.equal(watch.show, false);

  // Slot mounts below the fold.
  watch = planSwipeTip(watch, { type: "attach" });
  watch = planSwipeTip(watch, { type: "measure", visible: false });
  assert.equal(watch.show, false);
  assert.equal(watch.seen, false);

  // Images and the checklist have not arrived. The short card is on screen.
  watch = planSwipeTip(watch, { type: "measure", visible: true });
  assert.equal(watch.show, true);
  // Layout shift pushes it under the checklist. The timeout must not mark it seen.
  watch = planSwipeTip(watch, { type: "measure", visible: false });
  watch = planSwipeTip(watch, { type: "timeout" });
  assert.equal(watch.seen, false);
  assert.equal(watch.markSeen, false);

  // The frame remounts when the feed hydrates, then the user scrolls it into view.
  watch = planSwipeTip(watch, { type: "detach" });
  assert.equal(watch.attached, false);
  assert.equal(watch.seen, false);
  watch = planSwipeTip(watch, { type: "attach" });
  watch = planSwipeTip(watch, { type: "measure", visible: true });
  assert.equal(watch.show, true);
  assert.equal(watch.seen, false);

  // A timeout, even while visible, does not record the tip. Only a dwell
  // after the tip has rendered does.
  watch = planSwipeTip(watch, { type: "timeout" });
  assert.equal(watch.markSeen, false);
  assert.equal(watch.seen, false);
  watch = planSwipeTip(watch, { type: "render" });
  watch = planSwipeTip(watch, { type: "dwell" });
  assert.equal(watch.markSeen, true);
  assert.equal(watch.seen, true);

  // A later remount does not bring it back.
  watch = planSwipeTip(watch, { type: "detach" });
  watch = planSwipeTip(watch, { type: "attach" });
  watch = planSwipeTip(watch, { type: "measure", visible: true });
  assert.equal(watch.show, false);

  // A swipe or a far dot still counts while the card is off screen.
  const fresh = initialSwipeTipWatch(false);
  const paged = planSwipeTip(planSwipeTip(fresh, { type: "attach" }), { type: "user-page" });
  assert.equal(paged.markSeen, true);
  assert.equal(paged.seen, true);
  assert.equal(paged.show, false);
});

test("the swipe hint shows once for mouse or touch, waits out the VS tip, and stays off after a swipe or the tour", () => {
  const ready = {
    offerNudge: true,
    paging: true,
    inView: true,
    seen: false,
    swipeStarted: false,
    tourActive: false,
    vsTipVisible: false,
  };
  assert.equal(swipeTipPhase(ready), "show");
  assert.equal(swipeTipPhase({ ...ready, vsTipVisible: true }), "wait");
  assert.equal(swipeTipPhase({ ...ready, inView: false }), "wait");
  assert.equal(swipeTipPhase({ ...ready, seen: true }), "skip");
  assert.equal(swipeTipPhase({ ...ready, swipeStarted: true }), "wait");
  assert.equal(swipeTipPhase({ ...ready, swipeStarted: true, vsTipVisible: true }), "wait");
  assert.equal(swipeTipPhase({ ...ready, tourActive: true }), "wait");
  assert.equal(swipeTipPhase({ ...ready, offerNudge: false }), "wait");
  assert.equal(swipeTipPhase({ ...ready, paging: false }), "wait");
});

test("a blocked tour or arbiter defers the tip, and late layout can still show it", () => {
  const ready = {
    gate: null,
    visible: true,
    seen: false,
    offerNudge: true,
    paging: true,
  } as const;
  assert.equal(swipeTipAfterGate({ ...ready, gate: "tour" }), "wait");
  assert.equal(swipeTipAfterGate({ ...ready, gate: "arbiter" }), "wait");
  assert.equal(swipeTipAfterGate(ready), "show");

  let watch = initialSwipeTipWatch(false);
  watch = planSwipeTip(watch, { type: "attach" });
  watch = planSwipeTip(watch, { type: "defer", gate: "tour" });
  assert.equal(watch.seen, false);
  watch = planSwipeTip(watch, { type: "defer", gate: "arbiter" });
  assert.equal(watch.seen, false);
  assert.equal(swipeTipAfterGate({ ...ready, gate: null }), "show");

  // Fonts and the checklist push a short card off screen, then it comes back.
  watch = planSwipeTip(watch, { type: "measure", visible: true });
  watch = planSwipeTip(watch, { type: "defer", gate: "fonts" });
  assert.equal(watch.seen, false);
  watch = planSwipeTip(watch, { type: "measure", visible: false });
  watch = planSwipeTip(watch, { type: "render" });
  watch = planSwipeTip(watch, { type: "dwell" });
  assert.equal(watch.markSeen, false);
  assert.equal(watch.seen, false);
  watch = planSwipeTip(watch, { type: "measure", visible: true });
  watch = planSwipeTip(watch, { type: "dwell" });
  assert.equal(watch.markSeen, true);
  assert.equal(watch.seen, true);
});

test("leaving the welcome tour does not count as the swipe that retires the tip", () => {
  resetSwipeTipTourGraceForTests();
  const now = 1_700_000_000_000;
  assert.equal(swipeTipSeenBlockedByTour(now), false);
  suppressSwipeTipSeenAfterTour(now);
  assert.equal(swipeTipSeenBlockedByTour(now + SWIPE_TIP_TOUR_GRACE_MS - 1), true);
  assert.equal(swipeTipSeenBlockedByTour(now + SWIPE_TIP_TOUR_GRACE_MS), false);
  resetSwipeTipTourGraceForTests();
  assert.equal(swipeTipSeenBlockedByTour(now + 1), false);

  const tour = readFileSync(new URL("../client/src/lib/welcomeTour.ts", import.meta.url), "utf8");
  const close = tour.slice(tour.indexOf("if (!next)"), tour.indexOf("for (const listener of activeListeners)"));
  assert.match(close, /suppressSwipeTipSeenAfterTour\(\)/);
  const pager = readFileSync(new URL("../client/src/components/vote/MatchupCategorySwipe.tsx", import.meta.url), "utf8");
  const persist = pager.slice(pager.indexOf("function persistSwipeTipSeen"), pager.indexOf("function swipeTipMinTop"));
  assert.match(persist, /reason === "swipe" && swipeTipSeenBlockedByTour\(\)/);
  assert.match(pager, /minTop: swipeTipMinTop\(\)/);
});

test("tip debug stays off unless the query or the stored flag asks for it", () => {
  const storage = memoryStorage();
  assert.equal(readTipDebugEnabled(storage, ""), false);
  assert.equal(readTipDebugEnabled(storage, "?ref=abc"), false);
  assert.equal(readTipDebugEnabled(storage, "?tipDebug=1"), true);
  assert.equal(storage.getItem("vdx:tipDebug"), "1");
  assert.equal(readTipDebugEnabled(storage, ""), true);
  assert.equal(readTipDebugEnabled(storage, "?tipDebug=0"), false);
  assert.equal(storage.getItem("vdx:tipDebug"), null);
});

test("a queue of one does not page, and a queue of two rubber-bands at both ends", () => {
  assert.deepEqual(stepSwipeQueueIndex(0, 1, "left"), { type: "edge" });
  assert.deepEqual(stepSwipeQueueIndex(0, 2, "right"), { type: "edge" });
  assert.deepEqual(stepSwipeQueueIndex(0, 2, "left"), { type: "page", index: 1 });
  assert.deepEqual(stepSwipeQueueIndex(1, 2, "left"), { type: "edge" });
  assert.deepEqual(stepSwipeQueueIndex(1, 2, "right"), { type: "page", index: 0 });
});
