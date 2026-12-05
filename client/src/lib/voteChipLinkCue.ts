import {
  VOTE_ALL_SECTION_LAYOUT_MIN_PX,
  VOTE_FEED_CUE_LABELS,
  VOTE_SECTION_CUE_LABELS,
  type VoteFeedKind,
} from "@/lib/voteMixedFeed";

/** How many times one chip may explain itself during a browser session. */
export const VOTE_CHIP_CUE_MAX_SHOWS = 2;

export const VOTE_CHIP_CUE_STORAGE_KEY = "voxdex.voteChipLinkCue";

/**
 * Widest the pill may paint at a 320px viewport without meeting the header
 * actions or the screen edge. Page padding, the header inset, and the
 * help / browse buttons account for the reserved space.
 */
export const VOTE_CHIP_CUE_NARROW_BUDGET_PX = 184;

const SECTION_KIND: Record<string, VoteFeedKind> = {
  "Sentiment Polls": "sentiment",
  Matchups: "matchup",
  "Opinion Polls": "opinion",
  "Overall Rating": "rating",
};

export interface VoteChipLinkCue {
  section: string;
  kind: VoteFeedKind;
  chipLabel: string;
  /** Chip label, then the section name. "Yes or No? = Sentiment Polls". */
  text: string;
}

export interface VoteChipCueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Link copy for a typed section, or null for All, Induction, and Curate. */
export function voteChipLinkCue(section: string): VoteChipLinkCue | null {
  const kind = SECTION_KIND[section];
  if (!kind) return null;
  const chipLabel = VOTE_SECTION_CUE_LABELS[section] ?? VOTE_FEED_CUE_LABELS[kind];
  return {
    section,
    kind,
    chipLabel,
    text: `${chipLabel} = ${section}`,
  };
}

/**
 * A chip tap on a narrow viewport is the only time the cue is offered.
 * Loading a section, restoring one, or using the desktop layout stays quiet.
 */
export function shouldOfferVoteChipLinkCue(args: {
  section: string;
  viewportWidth: number;
  fromChipTap: boolean;
}): boolean {
  if (!args.fromChipTap) return false;
  if (args.viewportWidth >= VOTE_ALL_SECTION_LAYOUT_MIN_PX) return false;
  return voteChipLinkCue(args.section) !== null;
}

function readCounts(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const counts: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      const n = typeof value === "number" ? value : Number(value);
      if (Number.isFinite(n) && n > 0) counts[key] = Math.floor(n);
    }
    return counts;
  } catch {
    return {};
  }
}

/**
 * Record one show and return the cue, or null when this chip is out of
 * shows (or storage cannot remember the count). Does not write for sections
 * that have no cue.
 */
export function claimVoteChipLinkCue(
  section: string,
  store: VoteChipCueStore,
): VoteChipLinkCue | null {
  const cue = voteChipLinkCue(section);
  if (!cue) return null;
  try {
    const counts = readCounts(store.getItem(VOTE_CHIP_CUE_STORAGE_KEY));
    const seen = counts[section] ?? 0;
    if (seen >= VOTE_CHIP_CUE_MAX_SHOWS) return null;
    counts[section] = seen + 1;
    store.setItem(VOTE_CHIP_CUE_STORAGE_KEY, JSON.stringify(counts));
    return cue;
  } catch {
    return null;
  }
}

/**
 * Inter regular advances at 11px, rounded up to 0.01em, for the letters in
 * the four cue lines. A flat 0.56em treated "Yes or No?" like a row of wide
 * capitals. Unknown characters use 0.95em so a wide new label fails closed.
 */
const CUE_EM: Record<string, number> = {
  " ": 0.29,
  "-": 0.47,
  "=": 0.66,
  "?": 0.51,
  A: 0.68,
  H: 0.75,
  M: 0.89,
  N: 0.76,
  O: 0.77,
  P: 0.64,
  R: 0.64,
  S: 0.64,
  Y: 0.67,
  a: 0.57,
  c: 0.56,
  d: 0.63,
  e: 0.59,
  g: 0.61,
  h: 0.6,
  i: 0.24,
  k: 0.55,
  l: 0.24,
  m: 0.87,
  n: 0.59,
  o: 0.6,
  p: 0.61,
  r: 0.38,
  s: 0.53,
  t: 0.37,
  u: 0.59,
  v: 0.56,
};

const CUE_FONT_PX = 11;
/** Tailwind tracking-tight on the cue label. */
const CUE_TRACKING_EM = -0.025;
/** Headroom from regular to medium. */
const CUE_MEDIUM_SCALE = 1.04;
const CUE_UNKNOWN_EM = 0.95;

/** Label width at 11px with tracking-tight. A pass still fits the 320px pill. */
export function voteChipLinkCueLabelWidthPx(text: string): number {
  let em = 0;
  for (const ch of text) em += CUE_EM[ch] ?? CUE_UNKNOWN_EM;
  const gaps = Math.max(0, text.length - 1);
  return Math.ceil((em + gaps * CUE_TRACKING_EM) * CUE_FONT_PX * CUE_MEDIUM_SCALE);
}

/** Icon, gap, horizontal padding, and the 1px border around the label. */
export const VOTE_CHIP_CUE_CHROME_PX = 30;

export function voteChipLinkCueFitsNarrowViewport(text: string, viewport = 320): boolean {
  const budget = VOTE_CHIP_CUE_NARROW_BUDGET_PX + (viewport - 320);
  return voteChipLinkCueLabelWidthPx(text) + VOTE_CHIP_CUE_CHROME_PX <= budget;
}
