/**
 * Home pulse cards (Daily Movers, Weekly Gainers, Weekly Droppers).
 *
 * On phones they used to sit in one horizontal strip. Each card was capped
 * at 20rem, so on a 440pt phone (~424px of content) the next card peeked
 * in by about 88px and its title was cut ("Wee" / "MOM"). Phones now stack
 * the cards, each as wide as the content box, so every title is fully
 * readable. From the md breakpoint (768px, iPad and desktop) they stay a
 * 3-column grid.
 */

export const HOME_PULSE_GUTTER_PX = 8;
/** Tailwind `md`. iPad portrait and desktop share the 3-column row. */
export const HOME_PULSE_ROW_MIN_PX = 768;
/** iPhone 18 Pro logical width. Kept so the old 402pt case stays covered. */
export const IPHONE_18_PRO_WIDTH_PX = 402;

export function homePulseContentWidth(
  viewportPx: number,
  gutterPx = HOME_PULSE_GUTTER_PX,
): number {
  return Math.max(0, viewportPx - gutterPx * 2);
}

/** True when the three cards sit side by side (md and up). */
export function homePulseCardsShareARow(viewportPx: number): boolean {
  return viewportPx >= HOME_PULSE_ROW_MIN_PX;
}

/**
 * Width of one phone card. It fills the content box, so a following card
 * cannot peek in and clip a title. The md grid does not use this width.
 */
export function homePulseCardWidth(viewportPx: number): number {
  return homePulseContentWidth(viewportPx);
}

/** The phone card's right edge sits inside the content box. */
export function homePulseCardFits(viewportPx: number): boolean {
  const content = homePulseContentWidth(viewportPx);
  const width = homePulseCardWidth(viewportPx);
  return content > 0 && width > 0 && width <= content;
}
