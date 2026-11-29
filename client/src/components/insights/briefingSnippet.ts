/** Three lines of the briefing body (`text-sm` / `leading-relaxed`). */
export const BRIEFING_SNIPPET_LINES = 3;

/** Tailwind `leading-relaxed`. Used when the used line-height is `normal`. */
export const BRIEFING_RELAXED_LINE_HEIGHT = 1.625;

/** Matches the `max-height` transition on a briefing row. */
export const BRIEFING_EXPAND_MS = 300;

/**
 * `getComputedStyle().lineHeight` is a pixel length, a unitless multiplier,
 * or the keyword `normal` (which does not match `leading-relaxed`).
 */
export function briefingLineHeightPx(usedLineHeight: string, fontSizePx: number): number {
  const fontSize = Number.isFinite(fontSizePx) && fontSizePx > 0 ? fontSizePx : 14;
  const parsed = Number.parseFloat(usedLineHeight);
  const raw = usedLineHeight.trim().toLowerCase();
  if (Number.isFinite(parsed) && parsed > 0 && raw.endsWith("px")) return parsed;
  if (Number.isFinite(parsed) && parsed > 0 && !/[a-z%]/i.test(raw)) return parsed * fontSize;
  return fontSize * BRIEFING_RELAXED_LINE_HEIGHT;
}

export function briefingSnippetMaxHeightPx(
  lineHeightPx: number,
  lines: number = BRIEFING_SNIPPET_LINES,
): number {
  if (!(lineHeightPx > 0) || !(lines > 0)) return 0;
  return Math.ceil(lineHeightPx * lines);
}

/**
 * True when the unclamped paragraph is taller than the 3-line snippet.
 * A 1px slack absorbs subpixel rounding so a beat that already fits is
 * not given an expand control.
 */
export function isBriefingTextTruncated(
  textHeightPx: number,
  lineHeightPx: number,
  lines: number = BRIEFING_SNIPPET_LINES,
): boolean {
  const collapsed = briefingSnippetMaxHeightPx(lineHeightPx, lines);
  if (!(textHeightPx > 0) || collapsed <= 0) return false;
  return textHeightPx > collapsed + 1;
}

export function shouldOfferBriefingExpand(measured: boolean, truncated: boolean): boolean {
  return measured && truncated;
}

/**
 * Short beats show "Visit profile" immediately. Truncated beats show it
 * once the row is open (and while it is closing, so the link doesn't
 * vanish before the height animation finishes).
 */
export function shouldShowBriefingVisitLink(
  hasProfile: boolean,
  measured: boolean,
  truncated: boolean,
  expandedOrClosing: boolean,
): boolean {
  if (!hasProfile || !measured) return false;
  if (!truncated) return true;
  return expandedOrClosing;
}

export function briefingExpandLabel(expanded: boolean, personName: string | null): string {
  const name = personName?.trim();
  if (name) {
    return expanded
      ? `Collapse why ${name} is trending`
      : `Show the rest of why ${name} is trending`;
  }
  return expanded ? "Collapse this briefing" : "Show the rest of this briefing";
}
