import { measureScrollEdge, type ScrollEdge } from "@/lib/scrollEdgeFade";

/**
 * Phone vote-chip row. The row scrolls, but a 24px edge fade was leaving
 * the next chip's label as a fragment ("Hea"). Below the md breakpoint the
 * row hides any chip that is not fully inside the readable band and shows
 * a chevron in the reserved gutter.
 */
/** Chevron is 28px. 4px keeps the last full label off the button. */
export const CHIP_SCROLL_GUTTER_PX = 32;

export interface ChipBox {
  /** Left edge in the scroller's content coordinates. */
  start: number;
  /** Right edge in the scroller's content coordinates. */
  end: number;
}

export interface CompleteChipWindow {
  /** Visible content starts this many pixels from the scroller's left edge. */
  left: number;
  /** Visible content ends this many pixels from the scroller's left edge. */
  right: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function insets(edge: ScrollEdge, gutter: number): { left: number; right: number } {
  return {
    left: edge === "end" || edge === "both" ? gutter : 0,
    right: edge === "start" || edge === "both" ? gutter : 0,
  };
}

/**
 * Bounds of the chips that sit entirely inside the readable band.
 * A chip that crosses the band is omitted so its label is never a fragment.
 * Returns null when the row does not overflow, or when no chip fits whole
 * (the caller keeps the soft edge fade in that case).
 */
export function completeChipWindow(
  chips: ChipBox[],
  clientWidth: number,
  scrollLeft: number,
  edge: ScrollEdge,
  gutter = CHIP_SCROLL_GUTTER_PX,
): CompleteChipWindow | null {
  if (edge === "none" || clientWidth <= 0) return null;
  const { left: leftInset, right: rightInset } = insets(edge, gutter);
  const bandLeft = scrollLeft + leftInset;
  const bandRight = scrollLeft + clientWidth - rightInset;
  if (bandRight - bandLeft < 1) return null;

  let firstStart: number | null = null;
  let lastEnd: number | null = null;
  for (const chip of chips) {
    if (!(chip.end - chip.start >= 1)) continue;
    const fully = chip.start >= bandLeft - 1 && chip.end <= bandRight + 1;
    if (!fully) continue;
    if (firstStart === null) firstStart = chip.start;
    lastEnd = chip.end;
  }
  if (firstStart === null || lastEnd === null) return null;
  return {
    left: clamp(firstStart - scrollLeft, 0, clientWidth),
    right: clamp(lastEnd - scrollLeft, 0, clientWidth),
  };
}

/** Hard mask so pixels outside the complete-chip window are invisible. */
export function completeChipMaskImage(window: CompleteChipWindow | null): string | undefined {
  if (!window) return undefined;
  const left = Math.max(0, window.left);
  const right = Math.max(left, window.right);
  return `linear-gradient(to right, transparent ${left}px, #000 ${left}px, #000 ${right}px, transparent ${right}px)`;
}

/**
 * Scroll offset that brings the next clipped chip fully into the band.
 * `direction` 1 moves toward the end of the row.
 */
export function scrollToNeighborChip(
  chips: ChipBox[],
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
  direction: -1 | 1,
  edge: ScrollEdge,
  gutter = CHIP_SCROLL_GUTTER_PX,
): number {
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  const { left: leftInset, right: rightInset } = insets(edge, gutter);
  const bandLeft = scrollLeft + leftInset;
  const bandRight = scrollLeft + clientWidth - rightInset;

  if (direction > 0) {
    const next = chips.find((chip) => chip.end > bandRight + 1);
    if (!next) return maxScroll;
    return clamp(next.start - gutter, 0, maxScroll);
  }

  const previous = [...chips].reverse().find((chip) => chip.start < bandLeft - 1);
  if (!previous) return 0;
  const inset = edge === "end" ? 0 : gutter;
  return clamp(previous.start - inset, 0, maxScroll);
}

/**
 * Resting scroll position after a flick. Lands on a chip start so the row
 * does not sit with a half label under the chevron.
 */
export function snapScrollToChipStart(
  chips: ChipBox[],
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
  gutter = CHIP_SCROLL_GUTTER_PX,
): number {
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  if (scrollLeft <= 1) return 0;
  if (scrollLeft >= maxScroll - 1) return maxScroll;

  let best = scrollLeft;
  let bestDist = Infinity;
  for (const chip of chips) {
    if (!(chip.end - chip.start >= 1)) continue;
    const target = clamp(chip.start - gutter, 0, maxScroll);
    const dist = Math.abs(target - scrollLeft);
    if (dist < bestDist) {
      bestDist = dist;
      best = target;
    }
  }
  return best;
}

export function chipRowEdge(
  scrollLeft: number,
  scrollWidth: number,
  clientWidth: number,
): ScrollEdge {
  return measureScrollEdge({ scrollLeft, scrollWidth, clientWidth });
}
