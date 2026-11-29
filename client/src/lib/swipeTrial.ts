/**
 * Same-kind, same-category paging on the phone All feed.
 *
 * The queue is built from cards the caller has already filtered (hidden
 * cards and country visibility come from the list endpoints; the Not voted
 * / eye filter, search, and category chips are applied by the vote hub
 * before this runs). A swipe stays inside one card kind — head-to-head,
 * sentiment, opinion, or rating — and that card's displayed primary
 * category. This module does not fetch or vote.
 *
 * Mobile web, the installed PWA, and native shells all use the pager on
 * the All mixed feed below 768px. At 768px and up the section grid stays
 * put. Snap view, overlays, the welcome tour, and an open discussion
 * still leave gestures off. `?swipeTrial=1` remains a harmless alias;
 * nothing requires it.
 */

import { tipDebug } from "@/lib/tipDebug";

export const SWIPE_TRIAL_STORAGE_KEY = "voxdex_swipe_trial";
export const SWIPE_TRIAL_QUERY_PARAM = "swipeTrial";
export const SWIPE_TRIAL_NUDGE_SEEN_KEY = "voxdex_swipe_trial_nudge_seen";

export interface SwipeTrialStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SwipeTrialMatchup {
  id: string;
  /** Feed kind. Absent cards are not filtered by kind (head-to-head callers). */
  kind?: string | null;
  category?: string | null;
  secondaryCategories?: readonly (string | null | undefined)[] | null;
}

export type CategoryIdResolver = (stored: string | null | undefined) => string;

export interface SwipeTrialGateInput {
  /** Capacitor native shell (iOS or Android). */
  native: boolean;
  /** Explicit preview flag. Never implied by the environment. */
  override: boolean;
  /** Vote hub section chip is All. */
  allSelected: boolean;
  /** Phone mixed feed, below the 768px section layout. */
  mixedFeed: boolean;
  /** Snap view or another vote-hub overlay is open. */
  snapOrOverlayOpen: boolean;
}

/**
 * Read the preview flag. `?swipeTrial=1` persists it; `?swipeTrial=0` clears it.
 * Any other query value leaves storage alone. Absent storage is off, including
 * in production.
 */
export function readSwipeTrialOverride(
  storage: SwipeTrialStorage | null | undefined,
  search: string,
): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const query = params.get(SWIPE_TRIAL_QUERY_PARAM);
  if (query === "1") {
    try {
      storage?.setItem(SWIPE_TRIAL_STORAGE_KEY, "1");
    } catch {
      /* private mode */
    }
    return true;
  }
  if (query === "0") {
    try {
      storage?.removeItem(SWIPE_TRIAL_STORAGE_KEY);
    } catch {
      /* private mode */
    }
    return false;
  }
  try {
    return storage?.getItem(SWIPE_TRIAL_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export interface SwipeTipInput {
  /** This slot is the first card in the feed that can actually page. */
  offerNudge: boolean;
  paging: boolean;
  inView: boolean;
  /** Persisted across kinds. One tip for the whole feed. */
  seen: boolean;
  /** A horizontal swipe already started. Do not show the tip afterwards. */
  swipeStarted: boolean;
  tourActive: boolean;
  /** Head-to-head "Can't decide? Tap VS" is on screen. Wait, then show. */
  vsTipVisible: boolean;
}

/** The card must be this much on screen, and its top (where the tip sits) inside the viewport. */
export const SWIPE_TIP_VISIBLE_RATIO = 0.6;

export interface SwipeTipVisibility {
  top: number;
  bottom: number;
  height: number;
  viewportHeight: number;
  intersectionRatio: number;
  minRatio?: number;
  /** Card/tip top must clear this, so a sticky header does not count as on screen. */
  minTop?: number;
}

/** Fraction of the card that overlaps the viewport. 0 when it has no height yet. */
export function swipeTipVisibleRatio(
  rect: { top: number; bottom: number; height: number },
  viewportHeight: number,
): number {
  if (!(rect.height > 0) || !(viewportHeight > 0)) return 0;
  const top = Math.max(rect.top, 0);
  const bottom = Math.min(rect.bottom, viewportHeight);
  return Math.max(0, bottom - top) / rect.height;
}

/** Manual measurement for a mounted frame. Same rule as the observer callback. */
export function swipeTipFrameVisible(
  rect: { top: number; bottom: number; height: number },
  viewportHeight: number,
  minTop = 0,
): boolean {
  return swipeTipTargetVisible({
    top: rect.top,
    bottom: rect.bottom,
    height: rect.height,
    viewportHeight,
    intersectionRatio: swipeTipVisibleRatio(rect, viewportHeight),
    minTop,
  });
}

/**
 * The tip's card is actually on screen. A sliver under the checklist is not.
 * The hint is pinned to the top of the card, so that edge has to be in the viewport too.
 */
export function swipeTipTargetVisible(input: SwipeTipVisibility): boolean {
  const minRatio = input.minRatio ?? SWIPE_TIP_VISIBLE_RATIO;
  const minTop = input.minTop ?? 0;
  if (![input.top, input.bottom, input.height, input.viewportHeight, input.intersectionRatio, minTop].every(Number.isFinite)) {
    return false;
  }
  if (!(input.height > 0) || !(input.viewportHeight > 0)) return false;
  if (!(input.intersectionRatio >= minRatio)) return false;
  return input.top >= minTop && input.top < input.viewportHeight && input.bottom > input.top;
}

/**
 * Skip unmounts the tour on pointerdown and the pager mounts under that
 * same press. A page change in this window is not a visitor choosing to swipe.
 */
export const SWIPE_TIP_TOUR_GRACE_MS = 800;

let swipeTipIgnoreUntil = 0;

export function suppressSwipeTipSeenAfterTour(now = Date.now()): void {
  swipeTipIgnoreUntil = now + SWIPE_TIP_TOUR_GRACE_MS;
}

export function swipeTipSeenBlockedByTour(now = Date.now()): boolean {
  return now < swipeTipIgnoreUntil;
}

export function resetSwipeTipTourGraceForTests(): void {
  swipeTipIgnoreUntil = 0;
}

/** How long the rendered tip must stay on screen before the seen flag is written. */
export const SWIPE_TIP_DWELL_MS = 1500;

export type SwipeTipSeenReason = "dwell" | "swipe" | "far-dot" | "dismissed" | "timeout";

/**
 * The seen flag is written only after the rendered tip has been on screen,
 * or when the user swipes or taps a far dot. A timeout, an outside tap,
 * the tour, and the interrupt arbiter do not write it.
 */
export function shouldPersistSwipeTipSeen(
  reason: SwipeTipSeenReason,
  cardVisible: boolean,
  rendered = false,
): boolean {
  if (reason === "swipe" || reason === "far-dot") return true;
  if (reason === "dwell") return cardVisible && rendered;
  return false;
}

/**
 * Whether the tip watcher is on a live frame, and whether that frame is on screen.
 * `seen` is the session decision. Measurements before attach are ignored, so a
 * late feed hydration cannot burn the tip, and a detach does not either.
 */
export interface SwipeTipWatch {
  attached: boolean;
  visible: boolean;
  /** The tip node has been rendered, not merely decided. */
  rendered: boolean;
  seen: boolean;
}

export interface SwipeTipPlan extends SwipeTipWatch {
  /** Write the seen flag from this event. */
  markSeen: boolean;
  /** The card is on screen and the tip has not been used up. */
  show: boolean;
}

export function initialSwipeTipWatch(seen = false): SwipeTipWatch {
  return { attached: false, visible: false, rendered: false, seen };
}

export function planSwipeTip(
  watch: SwipeTipWatch,
  event:
    | { type: "attach" }
    | { type: "detach" }
    | { type: "measure"; visible: boolean }
    | { type: "render" }
    | { type: "unrender" }
    | { type: "dwell" }
    | { type: "defer"; gate: string }
    | { type: "timeout" }
    | { type: "user-page" },
): SwipeTipPlan {
  const idle = { ...watch, markSeen: false, show: false };
  switch (event.type) {
    case "attach":
      return { ...idle, attached: true };
    case "detach":
      return { ...idle, attached: false, visible: false, rendered: false };
    case "measure": {
      if (!watch.attached) return idle;
      const visible = event.visible;
      return { ...idle, visible, show: visible && !watch.seen };
    }
    case "render":
      return { ...idle, rendered: true, show: watch.attached && watch.visible && !watch.seen };
    case "unrender":
      return { ...idle, rendered: false, show: false };
    case "defer":
      return idle;
    case "timeout":
      return { ...idle, show: false };
    case "dwell": {
      const markSeen = shouldPersistSwipeTipSeen("dwell", watch.attached && watch.visible, watch.rendered);
      return { ...idle, seen: watch.seen || markSeen, markSeen: markSeen && !watch.seen, show: false };
    }
    case "user-page":
      return { ...idle, seen: true, markSeen: !watch.seen, show: false };
    default:
      return idle;
  }
}

export type SwipeTipGate = "tour" | "arbiter" | "vs-tip" | "fonts" | "checklist" | null;

/**
 * A blocking gate defers the tip. It does not skip it and it does not mark it seen.
 * Only a stored seen flag ends eligibility.
 */
export function swipeTipAfterGate(input: {
  gate: SwipeTipGate;
  visible: boolean;
  seen: boolean;
  offerNudge: boolean;
  paging: boolean;
}): "show" | "wait" | "skip" {
  if (input.seen) return "skip";
  if (!input.offerNudge || !input.paging || !input.visible || input.gate) return "wait";
  return "show";
}

/**
 * The once-only swipe hint. Only a stored seen flag skips it.
 * The tour, a not-yet-ready feed, a swipe that has not committed, the VS
 * label, and being off screen all wait. None of them mark the tip seen.
 */
export function swipeTipPhase(input: SwipeTipInput): "show" | "wait" | "skip" {
  if (input.seen) return "skip";
  if (input.tourActive || !input.offerNudge || !input.paging || input.swipeStarted) return "wait";
  if (!input.inView || input.vsTipVisible) return "wait";
  return "show";
}

export function hasSeenSwipeTrialNudge(storage: SwipeTrialStorage | null | undefined): boolean {
  try {
    return storage?.getItem(SWIPE_TRIAL_NUDGE_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markSwipeTrialNudgeSeen(
  storage: SwipeTrialStorage | null | undefined,
  reason: SwipeTipSeenReason | "unspecified" = "unspecified",
): void {
  tipDebug("seen-write", { reason, key: SWIPE_TRIAL_NUDGE_SEEN_KEY });
  try {
    storage?.setItem(SWIPE_TRIAL_NUDGE_SEEN_KEY, "1");
  } catch {
    /* private mode */
  }
}

/**
 * All mixed feed below 768px, with no snap view or overlay covering it.
 * Mobile web, the installed PWA, and a native shell share this. The
 * preview override is not required: `?swipeTrial=1` does not open a
 * desktop grid, and `?swipeTrial=0` does not close the phone feed.
 * `native` and `override` stay on the input for telemetry callers.
 */
export function isSwipeTrialGateOpen(input: SwipeTrialGateInput): boolean {
  if (!input.allSelected || !input.mixedFeed || input.snapOrOverlayOpen) return false;
  return true;
}

/** Canonical id of a card's primary category, or null when it has none. */
export function primaryCanonicalId(
  category: string | null | undefined,
  resolveCanonicalId: CategoryIdResolver,
): string | null {
  if (category == null || String(category).trim() === "") return null;
  const id = resolveCanonicalId(category);
  if (!id || String(id).trim() === "") return null;
  return id;
}

/**
 * The category printed on the card: its primary, resolved to a canonical id.
 * Secondaries do not count. A Lifestyle card must not page into Food & Drink
 * just because one of them lists the other as a secondary.
 */
export function matchupMatchesCanonicalCategory(
  item: SwipeTrialMatchup,
  categoryId: string,
  resolveCanonicalId: CategoryIdResolver,
): boolean {
  if (!categoryId) return false;
  return primaryCanonicalId(item.category, resolveCanonicalId) === categoryId;
}

const OPEN_CATEGORY_FILTERS = new Set(["all", "trending", "favorites"]);

/**
 * Canonical id when a real category chip is selected.
 * All, Trending, and Favorites are not a single primary.
 */
export function categoryFilterPrimaryId(
  filter: string | null | undefined,
  resolveCanonicalId: CategoryIdResolver,
): string | null {
  if (filter == null || OPEN_CATEGORY_FILTERS.has(filter)) return null;
  return primaryCanonicalId(filter, resolveCanonicalId);
}

/**
 * Same-kind cards within this many feed entries cannot be paged into the
 * slot. It covers the mounted All window (12 cards) so a sentiment card
 * cannot also sit in a non-adjacent slot that is on screen. Cards further
 * away can still be swiped to; their own slot is not mounted beside this one.
 */
export const SWIPE_NEARBY_FEED_RADIUS = 12;

export interface MatchupQueueOptions {
  /**
   * Active category chip. Cards whose displayed primary is something else
   * stay a queue of one, even if a secondary put them in the filtered feed.
   */
  restrictToPrimaryId?: string | null;
  /** Other cards of this kind sitting within a few feed slots of this one. */
  excludeIds?: ReadonlySet<string> | null;
  /**
   * Keep the queue inside one card kind. A sentiment slot never pages into
   * a head-to-head, even when they share a primary category.
   */
  kind?: string | null;
}

/**
 * Ids of the same kind within `radius` feed entries of the anchor, not
 * including the anchor. A sentiment slot and a matchup slot do not exclude
 * each other. A paged-in card then cannot repeat the one directly above
 * or below.
 */
export function nearbyFeedCardIds(
  feed: readonly { kind: string; id: string }[],
  anchorKind: string,
  anchorId: string,
  radius = SWIPE_NEARBY_FEED_RADIUS,
): ReadonlySet<string> {
  const index = feed.findIndex((entry) => entry.kind === anchorKind && entry.id === anchorId);
  if (index < 0 || !anchorKind) return new Set();
  const ids = new Set<string>();
  const start = Math.max(0, index - radius);
  const end = Math.min(feed.length, index + radius + 1);
  for (let i = start; i < end; i += 1) {
    const entry = feed[i];
    if (!entry || entry.kind !== anchorKind || entry.id === anchorId) continue;
    ids.add(entry.id);
  }
  return ids;
}

/** Head-to-head ids near this slot. Same window as `nearbyFeedCardIds`. */
export function nearbyFeedMatchupIds(
  feed: readonly { kind: string; id: string }[],
  anchorId: string,
  radius = SWIPE_NEARBY_FEED_RADIUS,
): ReadonlySet<string> {
  return nearbyFeedCardIds(feed, "matchup", anchorId, radius);
}

/**
 * Cards that share the anchor's kind and displayed primary category, in
 * the caller's order. Secondaries are ignored. Nearby slots of the same
 * kind, other kinds, and a mismatched category chip are left out. The
 * anchor itself is kept once so the slot can show it — it is never a
 * second entry, and it is never in the nearby-exclusion set. A card with
 * no primary, or whose primary is not the active filter, is a queue of
 * one. A missing anchor is an empty queue.
 */
export function buildSameCategoryMatchupQueue<T extends SwipeTrialMatchup>(
  items: readonly T[],
  anchorId: string,
  resolveCanonicalId: CategoryIdResolver,
  options?: MatchupQueueOptions,
): T[] {
  const anchor = items.find((item) => item.id === anchorId);
  if (!anchor) return [];
  const ownPrimary = primaryCanonicalId(anchor.category, resolveCanonicalId);
  const restrict = options?.restrictToPrimaryId ?? null;
  if (restrict && ownPrimary !== restrict) return [anchor];
  const categoryId = restrict ?? ownPrimary;
  if (!categoryId) return [anchor];

  const kind = options?.kind ?? anchor.kind ?? null;
  const exclude = options?.excludeIds;
  const queue: T[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) continue;
    if (item.id !== anchor.id && exclude?.has(item.id)) continue;
    if (kind && item.id !== anchor.id && item.kind !== kind) continue;
    if (!matchupMatchesCanonicalCategory(item, categoryId, resolveCanonicalId)) continue;
    seen.add(item.id);
    queue.push(item);
  }
  if (!seen.has(anchor.id)) queue.unshift(anchor);
  return queue;
}

/**
 * First mixed-feed slot, in feed order, whose same-kind category queue can
 * page. The one-time tip uses this so every card kind shares a single nudge.
 * Returns `kind:id`, or null when nothing pages.
 */
export function firstSwipableFeedKey<T extends SwipeTrialMatchup>(
  feed: readonly { kind: string; id: string }[],
  itemsByKind: (kind: string) => readonly T[],
  resolveCanonicalId: CategoryIdResolver,
  options?: MatchupQueueOptions & {
    excludeIdsFor?: (kind: string, anchorId: string) => ReadonlySet<string> | null | undefined;
  },
): string | null {
  const lists = new Map<string, readonly T[]>();
  const itemsFor = (kind: string) => {
    const cached = lists.get(kind);
    if (cached) return cached;
    const next = itemsByKind(kind);
    lists.set(kind, next);
    return next;
  };
  for (const entry of feed) {
    const queue = buildSameCategoryMatchupQueue(itemsFor(entry.kind), entry.id, resolveCanonicalId, {
      kind: entry.kind,
      restrictToPrimaryId: options?.restrictToPrimaryId,
      excludeIds: options?.excludeIdsFor?.(entry.kind, entry.id) ?? options?.excludeIds,
    });
    if (queue.length >= 2) return `${entry.kind}:${entry.id}`;
  }
  return null;
}

/** First feed matchup whose category queue can actually page. */
export function firstSwipableMatchupId<T extends SwipeTrialMatchup>(
  items: readonly T[],
  resolveCanonicalId: CategoryIdResolver,
  options?: MatchupQueueOptions & {
    excludeIdsFor?: (anchorId: string) => ReadonlySet<string> | null | undefined;
  },
): string | null {
  for (const item of items) {
    const queue = buildSameCategoryMatchupQueue(items, item.id, resolveCanonicalId, {
      restrictToPrimaryId: options?.restrictToPrimaryId,
      excludeIds: options?.excludeIdsFor?.(item.id) ?? options?.excludeIds,
    });
    if (queue.length >= 2) return item.id;
  }
  return null;
}

/**
 * Keep the card under the finger when the filtered queue rebuilds.
 * If that card left the queue, stay near the previous index instead of
 * jumping back to the start.
 */
export function reconcileSwipeQueueIndex(
  ids: readonly string[],
  displayedId: string,
  previousIndex: number,
): number {
  if (ids.length === 0) return 0;
  const exact = ids.indexOf(displayedId);
  if (exact >= 0) return exact;
  const clamped = Number.isFinite(previousIndex) ? Math.floor(previousIndex) : 0;
  return Math.min(Math.max(clamped, 0), ids.length - 1);
}

export function stepSwipeQueueIndex(
  index: number,
  length: number,
  direction: "left" | "right",
): { type: "page"; index: number } | { type: "edge" } {
  if (length < 2) return { type: "edge" };
  const next = index + (direction === "left" ? 1 : -1);
  if (next < 0 || next >= length) return { type: "edge" };
  return { type: "page", index: next };
}

/**
 * Which card a feed slot is showing. Lives for the page session, outside
 * React, so a windowed unmount does not snap the slot back to its anchor.
 * A category, search, or eye-filter change drops it. The anchor itself is
 * not stored: mounting the default card must not evict a real swipe.
 */
const swipeSlotMemory = new Map<string, string>();
let swipeSlotMemoryFilter = "";
const SWIPE_SLOT_MEMORY_LIMIT = 400;

export function swipeSlotMemoryKey(kind: string, anchorId: string): string {
  return `${kind}:${anchorId}`;
}

export function syncSwipeSlotMemoryFilter(filterKey: string): void {
  if (swipeSlotMemoryFilter === filterKey) return;
  swipeSlotMemory.clear();
  swipeSlotMemoryFilter = filterKey;
}

export function rememberSwipeSlot(kind: string, anchorId: string, cardId: string): void {
  const key = swipeSlotMemoryKey(kind, anchorId);
  if (!anchorId || !cardId || cardId === anchorId) {
    swipeSlotMemory.delete(key);
    return;
  }
  if (swipeSlotMemory.has(key)) swipeSlotMemory.delete(key);
  swipeSlotMemory.set(key, cardId);
  while (swipeSlotMemory.size > SWIPE_SLOT_MEMORY_LIMIT) {
    const oldest = swipeSlotMemory.keys().next().value;
    if (oldest == null) break;
    swipeSlotMemory.delete(oldest);
  }
}

export function readSwipeSlot(kind: string, anchorId: string): string | null {
  if (!anchorId) return null;
  return swipeSlotMemory.get(swipeSlotMemoryKey(kind, anchorId)) ?? null;
}

/** Index to show when a slot mounts again. Falls back to the feed anchor. */
export function swipeSlotStartIndex(
  kind: string,
  ids: readonly string[],
  anchorId: string,
): number {
  const remembered = readSwipeSlot(kind, anchorId);
  if (remembered) {
    const found = ids.indexOf(remembered);
    if (found >= 0) return found;
  }
  const anchor = ids.indexOf(anchorId);
  return anchor >= 0 ? anchor : 0;
}
