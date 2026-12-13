/**
 * Decide when a detail-page swipe-to-navigate gesture should yield so a
 * nested horizontal scroller (the "More like this" row, chip strips, etc.)
 * can pan natively.
 *
 * SwipeNavigator listens on an ancestor and starts a framer-motion drag on
 * pointerdown. That drag turns a horizontal pan into prev/next navigation.
 * The surface uses touch-action: pan-y, so the browser does not pan the
 * carousel itself. Yielding before the drag starts leaves the gesture to
 * the scroller.
 */

/** Mark a subtree that must never start detail-page swipe navigation. */
export const NO_SWIPE_NAV_SELECTOR = "[data-no-swipe-nav]";

/**
 * Layout can report a 1px overflow from subpixel rounding. That is not a
 * row the user can pan.
 */
export const HORIZONTAL_OVERFLOW_SLOP_PX = 1;

export function overflowXAllowsPan(overflowX: string): boolean {
  return overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay";
}

export function hasHorizontalOverflow(scrollWidth: number, clientWidth: number): boolean {
  return scrollWidth - clientWidth > HORIZONTAL_OVERFLOW_SLOP_PX;
}

export function elementCanScrollHorizontally(el: Element): boolean {
  if (typeof window === "undefined" || typeof HTMLElement === "undefined") return false;
  if (!(el instanceof HTMLElement)) return false;
  if (el.clientWidth <= 0) return false;
  const overflowX = window.getComputedStyle(el).overflowX;
  if (!overflowXAllowsPan(overflowX)) return false;
  return hasHorizontalOverflow(el.scrollWidth, el.clientWidth);
}

/** True when the element can actually scroll vertically, not just declare overflow. */
export function elementCanScrollVertically(el: Element): boolean {
  if (typeof window === "undefined" || typeof HTMLElement === "undefined") return false;
  if (!(el instanceof HTMLElement)) return false;
  if (el.clientHeight <= 0) return false;
  const overflowY = window.getComputedStyle(el).overflowY;
  if (!overflowXAllowsPan(overflowY)) return false;
  return el.scrollHeight - el.clientHeight > HORIZONTAL_OVERFLOW_SLOP_PX;
}

export interface SwipeGestureNode {
  matches(selector: string): boolean;
  parentElement: SwipeGestureNode | null;
  canScrollHorizontally(): boolean;
  /** Set by the DOM adapter. Fake nodes can omit it. */
  canScrollVertically?(): boolean;
}

/**
 * True when the gesture should not navigate. `boundary` is the swipe
 * surface; markers and scrollers outside it (the page chrome above the
 * navigator, the document itself) are ignored.
 */
export function swipeNavShouldIgnoreGesture(
  target: SwipeGestureNode | null,
  boundary: SwipeGestureNode | null,
  ignoreSelector?: string,
): boolean {
  if (!target) return false;
  const extraSelector = ignoreSelector?.trim() || "";

  let node: SwipeGestureNode | null = target;
  while (node) {
    if (node.matches(NO_SWIPE_NAV_SELECTOR)) return true;
    if (extraSelector && node.matches(extraSelector)) return true;
    if (node.canScrollHorizontally()) return true;
    if (node === boundary) break;
    node = node.parentElement;
  }
  return false;
}

function adaptElement(el: Element, cache: Map<Element, SwipeGestureNode>): SwipeGestureNode {
  const cached = cache.get(el);
  if (cached) return cached;
  const node: SwipeGestureNode = {
    matches(selector: string) {
      return el.matches(selector);
    },
    get parentElement() {
      const parent = el.parentElement;
      return parent ? adaptElement(parent, cache) : null;
    },
    canScrollHorizontally() {
      return elementCanScrollHorizontally(el);
    },
    canScrollVertically() {
      return elementCanScrollVertically(el);
    },
  };
  cache.set(el, node);
  return node;
}

/** Distance (px) a horizontal drag must travel to commit navigation. */
export const SWIPE_COMMIT_OFFSET_PX = 80;

/**
 * Velocity (px/s) that commits a flick even when the finger travels less
 * than `SWIPE_COMMIT_OFFSET_PX`.
 */
export const SWIPE_COMMIT_VELOCITY_PX_PER_S = 500;

/**
 * Ignore gestures that start this close to either screen edge so they
 * stay available for the system back gesture.
 */
export const SWIPE_EDGE_INSET_PX = 24;

/** Finger travel before a touch stops being a tap. Matches Quick Vote. */
export const SWIPE_TAP_SLOP_PX = 8;

/**
 * Distance before the in-slot pager claims an axis. A practice tap that
 * moves farther than this is a drag, not a vote.
 */
export const PAGING_LOCK_PX = 12;

/**
 * True when the pointer stayed inside a tap. Reaching the pager's axis-lock
 * distance is a drag, matching `claimPointerAxis`.
 */
export function pointerStayedWithinSlop(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  slop = PAGING_LOCK_PX,
): boolean {
  if (![startX, startY, endX, endY].every((value) => Number.isFinite(value))) return false;
  const limit = Number.isFinite(slop) && slop >= 0 ? slop : PAGING_LOCK_PX;
  const dx = endX - startX;
  const dy = endY - startY;
  return dx * dx + dy * dy < limit * limit;
}

/** How long after a swipe a vote control ignores the synthetic click. */
export const SWIPE_CLICK_SUPPRESS_MS = 350;

/** Marks a control that casts or selects a vote. A post-swipe click on it is dropped. */
export const SWIPE_VOTE_ATTR = "data-swipe-vote";

/**
 * Marks change, remove, and confirm. Those taps always go through, including
 * during the post-swipe window.
 */
export const SWIPE_CLICK_EXEMPT_ATTR = "data-swipe-click-exempt";

/** Expanded in-card lists. The pager must not claim a drag that starts here. */
export const SWIPE_VERTICAL_SCROLL_SELECTOR = "[data-swipe-scroll]";

/**
 * Pixel height for the mixed-feed category pager.
 * The page wrapper can stay at the pager's previous locked height while the
 * card's border box grows (Pick one "+N more"). Follow the card so the next
 * feed card moves down with it. A non-positive or non-finite reading is ignored.
 */
export function swipeFrameHeight(pageHeight: number, cardHeight: number): number {
  const page = Number.isFinite(pageHeight) && pageHeight > 0 ? pageHeight : 0;
  const card = Number.isFinite(cardHeight) && cardHeight > 0 ? cardHeight : 0;
  return Math.max(page, card);
}

export type SwipeClickRole = "vote" | "change" | "remove" | "confirm" | "other";

export interface SwipeClickNode {
  getAttribute(name: string): string | null;
  parentElement: SwipeClickNode | null;
}

let swipeClickSuppressUntil = 0;

/** Start (or extend) the post-swipe window. Returns the absolute deadline. */
export function armSwipeClickSuppress(now: number, ms = SWIPE_CLICK_SUPPRESS_MS): number {
  const until = now + ms;
  if (until > swipeClickSuppressUntil) swipeClickSuppressUntil = until;
  return swipeClickSuppressUntil;
}

export function swipeClickSuppressedUntil(): number {
  return swipeClickSuppressUntil;
}

/**
 * True when this click should be dropped. Change, remove, and confirm are
 * never dropped. Vote controls and every other tap inside the pager are
 * dropped until the window ends, so a swipe release cannot cast a vote.
 */
export function shouldSuppressPostSwipeClick(
  role: SwipeClickRole,
  now: number,
  suppressUntil: number,
): boolean {
  if (!Number.isFinite(now) || !Number.isFinite(suppressUntil) || now >= suppressUntil) return false;
  if (role === "change" || role === "remove" || role === "confirm") return false;
  return true;
}

/** Walk to the nearest vote or exempt marker. Exempt wins when it is nested inside a vote control. */
export function swipeClickRole(target: SwipeClickNode | null): SwipeClickRole {
  let node = target;
  while (node) {
    const exempt = node.getAttribute(SWIPE_CLICK_EXEMPT_ATTR);
    if (exempt === "change" || exempt === "remove" || exempt === "confirm") return exempt;
    if (node.getAttribute(SWIPE_VOTE_ATTR) != null) return "vote";
    node = node.parentElement;
  }
  return "other";
}

function adaptClickNode(el: Element): SwipeClickNode {
  return {
    getAttribute(name: string) {
      return el.getAttribute(name);
    },
    get parentElement() {
      const parent = el.parentElement;
      return parent ? adaptClickNode(parent) : null;
    },
  };
}

export function elementSwipeClickRole(target: EventTarget | null): SwipeClickRole {
  if (typeof Element === "undefined" || !(target instanceof Element)) return "other";
  return swipeClickRole(adaptClickNode(target));
}

/**
 * Vote-handler guard. Returns true when the caller should ignore the click.
 * Change, remove, and confirm handlers must not call this.
 */
export function blockSwipeVoteClick(
  event: { preventDefault(): void; stopPropagation(): void },
  now: number = typeof performance !== "undefined" ? performance.now() : Date.now(),
): boolean {
  if (!shouldSuppressPostSwipeClick("vote", now, swipeClickSuppressedUntil())) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

export type SwipeDirection = "left" | "right";

/**
 * Commit rule shared by detail-page swipe navigation and the mixed-feed
 * category pager. Direction follows the finger's offset, including flicks
 * that cross the velocity threshold before they cross the distance.
 * A zero offset with a fast velocity resolves left — the same branch the
 * detail navigator used before this helper existed.
 */
export function swipeCommitDirection(
  offsetX: number,
  velocityX: number,
  commitOffsetPx = SWIPE_COMMIT_OFFSET_PX,
  commitVelocityPxPerS = SWIPE_COMMIT_VELOCITY_PX_PER_S,
): SwipeDirection | null {
  if (Math.abs(offsetX) < commitOffsetPx && Math.abs(velocityX) < commitVelocityPxPerS) {
    return null;
  }
  return offsetX > 0 ? "right" : "left";
}

/**
 * True when `clientX` is inside the left or right system-gesture band.
 *
 * `clientX` and `viewportWidth` are both CSS pixels of the visual viewport
 * (`visualViewport.width`, otherwise `innerWidth`). A coordinate past the
 * viewport (a scaled or page x) is not the edge — comparing it with
 * `width - inset` would swallow swipes that start inside the card.
 */
export function pointerStartsInScreenEdge(
  clientX: number,
  viewportWidth: number,
  insetPx = SWIPE_EDGE_INSET_PX,
): boolean {
  if (insetPx <= 0) return false;
  if (!Number.isFinite(clientX) || !Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return false;
  }
  if (clientX < 0 || clientX > viewportWidth) return false;
  return clientX <= insetPx || clientX >= viewportWidth - insetPx;
}

export type PointerAxisClaim = "pending" | "vertical" | "horizontal";

/**
 * Leave the gesture with the page until movement is clearly one axis.
 * Vertical wins ties that are mostly downward or upward, so a scroll
 * that drifts sideways is not captured.
 */
export function claimPointerAxis(
  dx: number,
  dy: number,
  lockPx = PAGING_LOCK_PX,
): PointerAxisClaim {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absY >= lockPx && absY >= absX) return "vertical";
  if (absX >= lockPx && absX > absY) return "horizontal";
  return "pending";
}

/**
 * DOM entry point used by SwipeNavigator. Returns false for non-elements
 * (and in non-DOM test runners) so a pointerdown still navigates.
 */
export function pointerTargetYieldsSwipeNav(
  target: EventTarget | null,
  boundary: Element,
  ignoreSelector?: string,
): boolean {
  if (typeof Element === "undefined") return false;
  if (!(target instanceof Element)) return false;
  const cache = new Map<Element, SwipeGestureNode>();
  return swipeNavShouldIgnoreGesture(
    adaptElement(target, cache),
    adaptElement(boundary, cache),
    ignoreSelector,
  );
}

/**
 * Paging yield. Detail-page navigation keeps `swipeNavShouldIgnoreGesture`
 * (horizontal rows only). An expanded opinion list scrolls vertically, and
 * the 12px axis lock must not take that gesture.
 */
export function pagingSwipeShouldYield(
  target: SwipeGestureNode | null,
  boundary: SwipeGestureNode | null,
  ignoreSelector?: string,
): boolean {
  if (swipeNavShouldIgnoreGesture(target, boundary, ignoreSelector)) return true;
  let node = target;
  while (node) {
    if (node.matches(SWIPE_VERTICAL_SCROLL_SELECTOR)) return true;
    if (node.canScrollVertically?.()) return true;
    if (node === boundary) break;
    node = node.parentElement;
  }
  return false;
}

export function pointerTargetYieldsPagingSwipe(
  target: EventTarget | null,
  boundary: Element,
  ignoreSelector?: string,
): boolean {
  if (typeof Element === "undefined") return false;
  if (!(target instanceof Element)) return false;
  const cache = new Map<Element, SwipeGestureNode>();
  return pagingSwipeShouldYield(
    adaptElement(target, cache),
    adaptElement(boundary, cache),
    ignoreSelector,
  );
}
