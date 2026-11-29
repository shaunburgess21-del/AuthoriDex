/**
 * Opt-in tours for one Vote card type.
 *
 * "Show me how" uses these only while a card-type filter is selected.
 * All keeps the generic welcome tour. This module does not read or write
 * welcome-tour, swipe-tip, or neutral-hint storage, and it never starts
 * itself.
 */

export const CARD_TOUR_TARGET_ATTR = "data-card-tour";

export const CARD_TOUR_ROLES = ["vote", "comments", "category"] as const;

export type CardTourRole = (typeof CARD_TOUR_ROLES)[number];

export type CardTypeTourKind =
  | "sentiment"
  | "matchup"
  | "opinion"
  | "rating"
  | "induction"
  | "curate";

export const CARD_TYPE_TOUR_KINDS: readonly CardTypeTourKind[] = [
  "sentiment",
  "matchup",
  "opinion",
  "rating",
  "induction",
  "curate",
];

/** Section element that holds the cards for a filtered Vote view. */
export const CARD_TYPE_TOUR_SECTION_ID: Record<CardTypeTourKind, string> = {
  sentiment: "vote-sentiment",
  matchup: "vote-matchups",
  opinion: "vote-opinion",
  rating: "vote-rating",
  induction: "vote-induction",
  curate: "vote-curate",
};

/**
 * Vote hub section toggles. All, and any other chip, stay on the generic tour.
 * Keys match `SECTION_TOGGLES` in VotePage.
 */
const SECTION_KIND: Record<string, CardTypeTourKind> = {
  "Sentiment Polls": "sentiment",
  Matchups: "matchup",
  "Opinion Polls": "opinion",
  "Overall Rating": "rating",
  "Induction Queue": "induction",
  "Curate Profile": "curate",
};

export interface CardTypeTourStep {
  id: string;
  role: CardTourRole | "empty";
  title: string;
  body: string;
}

const STEPS: Record<CardTypeTourKind, readonly CardTypeTourStep[]> = {
  sentiment: [
    {
      id: "sentiment:vote",
      role: "vote",
      title: "Agree?",
      body: "Tap Agree, Neutral, or Disagree. One tap saves your vote.",
    },
    {
      id: "sentiment:comments",
      role: "comments",
      title: "Open comments",
      body: "Tap the speech bubble to read the thread. This preview does not post.",
    },
    {
      id: "sentiment:category",
      role: "category",
      title: "Category pill",
      body: "Tap the pill to filter polls in this category. Nothing here is applied.",
    },
  ],
  matchup: [
    {
      id: "matchup:vote",
      role: "vote",
      title: "Head-to-head",
      body: "Tap a side, or VS if you can't choose. That saves your vote.",
    },
    {
      id: "matchup:comments",
      role: "comments",
      title: "Open comments",
      body: "Tap the speech bubble for talk on this matchup. This preview does not post.",
    },
    {
      id: "matchup:category",
      role: "category",
      title: "Category pill",
      body: "Tap the pill to filter matchups in this category. Nothing here is applied.",
    },
  ],
  opinion: [
    {
      id: "opinion:vote",
      role: "vote",
      title: "Pick one",
      body: "Tap an option to vote. More choices open from the list.",
    },
    {
      id: "opinion:comments",
      role: "comments",
      title: "Open comments",
      body: "Tap the speech bubble to open the thread. This preview does not post.",
    },
    {
      id: "opinion:category",
      role: "category",
      title: "Category pill",
      body: "Tap the pill to filter these polls by category. Nothing here is applied.",
    },
  ],
  rating: [
    {
      id: "rating:vote",
      role: "vote",
      title: "Rate",
      body: "Choose 1 to 5, then tap Submit. That saves your rating.",
    },
    {
      id: "rating:comments",
      role: "comments",
      title: "Open comments",
      body: "Tap the speech bubble for comments on this person. This preview does not post.",
    },
    {
      id: "rating:category",
      role: "category",
      title: "Category pill",
      body: "Tap the pill to filter people in this category. Nothing here is applied.",
    },
  ],
  induction: [
    {
      id: "induction:vote",
      role: "vote",
      title: "Vote to induct",
      body: "Tap Vote to Induct to support them. Tap again to undo.",
    },
    {
      id: "induction:comments",
      role: "comments",
      title: "Open comments",
      body: "Tap the speech bubble for their profile thread. This preview does not post.",
    },
    {
      id: "induction:category",
      role: "category",
      title: "Category pill",
      body: "Tap the pill to filter candidates in this category. Nothing here is applied.",
    },
  ],
  curate: [
    {
      id: "curate:vote",
      role: "vote",
      title: "Choose a photo",
      body: "Tap the photo that fits them best. That saves your pick.",
    },
    {
      id: "curate:comments",
      role: "comments",
      title: "Open comments",
      body: "Tap the speech bubble to open comments. This preview does not post.",
    },
    {
      id: "curate:category",
      role: "category",
      title: "Category pill",
      body: "Tap the pill to filter profiles in this category. Nothing here is applied.",
    },
  ],
};

/** Chip label used in the footer control's accessible name. */
export const CARD_TYPE_TOUR_LABEL: Record<CardTypeTourKind, string> = {
  sentiment: "Agree?",
  matchup: "Head-to-head",
  opinion: "Pick one",
  rating: "Rate",
  induction: "Induction Queue",
  curate: "Curate Profile",
};

/** Null means keep the generic welcome tour (All, or an unknown chip). */
export function cardTypeTourForSection(section: string): CardTypeTourKind | null {
  return SECTION_KIND[section] ?? null;
}

/** Full step list for a card type, including roles the live card may not have. */
export function cardTypeTourSteps(kind: CardTypeTourKind): readonly CardTypeTourStep[] {
  return STEPS[kind];
}

/**
 * Steps whose controls are on the card now, in vote → comments → category order.
 * A card with none of them gets one line and no spotlight.
 */
export function cardTypeTourPlan(
  kind: CardTypeTourKind,
  available: readonly CardTourRole[],
): readonly CardTypeTourStep[] {
  const present = new Set(available);
  const steps = cardTypeTourSteps(kind).filter(
    (step): step is CardTypeTourStep & { role: CardTourRole } =>
      step.role !== "empty" && present.has(step.role),
  );
  if (steps.length > 0) return steps;
  return [
    {
      id: `${kind}:empty`,
      role: "empty",
      title: "No card in view",
      body: "When a card of this type is on screen, Show me how walks through it.",
    },
  ];
}

export function cardTypeTourNextLabel(index: number, count: number): "Next" | "Done" {
  if (count <= 0 || index >= count - 1) return "Done";
  return "Next";
}

export function cardTypeTourAnnouncement(step: CardTypeTourStep): string {
  return `${step.title}. ${step.body}`;
}

function boxesOverlap(
  a: { top: number; left: number; width: number; height: number },
  b: { top: number; left: number; width: number; height: number },
): boolean {
  const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return width > 0 && height > 0;
}

/**
 * Move the bubble off the demo panel. The panel stays next to the control;
 * the bubble uses the other side, then the bottom of the screen.
 */
export function placeBubbleClearOfPanel(args: {
  bubble: { top: number; left: number; width: number; height: number };
  panel: { top: number; left: number; width: number; height: number } | null;
  topInset: number;
  bottomInset: number;
  viewportHeight: number;
}): number {
  if (!args.panel) return args.bubble.top;
  const bubbleAt = (top: number) => ({ ...args.bubble, top });
  if (!boxesOverlap(bubbleAt(args.bubble.top), args.panel)) return args.bubble.top;
  const maxTop = Math.max(args.topInset, args.viewportHeight - args.bottomInset - args.bubble.height);
  const below = args.panel.top + args.panel.height + 12;
  const above = args.panel.top - 12 - args.bubble.height;
  if (below <= maxTop && !boxesOverlap(bubbleAt(below), args.panel)) return below;
  if (above >= args.topInset && !boxesOverlap(bubbleAt(above), args.panel)) return above;
  if (!boxesOverlap(bubbleAt(maxTop), args.panel)) return maxTop;
  return Math.max(args.topInset, Math.min(above, maxTop));
}

export interface AnchoredPanelBox {
  top: number;
  left: number;
  width: number;
}

/**
 * Put a demo panel next to a control without sliding under `topInset`
 * (the sticky header and chip band).
 */
export function placeAnchoredPanel(args: {
  anchor: { top: number; left: number; width: number; height: number };
  viewportWidth: number;
  viewportHeight: number;
  panelWidth: number;
  panelHeight: number;
  topInset: number;
  bottomInset?: number;
  sideInset?: number;
  gap?: number;
}): AnchoredPanelBox {
  const gap = args.gap ?? 8;
  const side = args.sideInset ?? 8;
  const bottomInset = args.bottomInset ?? 8;
  const width = Math.max(160, Math.min(args.panelWidth, args.viewportWidth - side * 2));
  const minLeft = side;
  const maxLeft = Math.max(minLeft, args.viewportWidth - side - width);
  const left = Math.min(maxLeft, Math.max(minLeft, args.anchor.left));
  const minTop = args.topInset;
  const below = args.anchor.top + args.anchor.height + gap;
  const above = args.anchor.top - gap - args.panelHeight;
  const roomBelow = args.viewportHeight - bottomInset - below;
  const roomAbove = above - minTop;
  const rawTop = roomBelow >= args.panelHeight || roomBelow >= roomAbove ? below : above;
  const maxTop = Math.max(minTop, args.viewportHeight - bottomInset - args.panelHeight);
  const top = Math.min(maxTop, Math.max(minTop, rawTop));
  return { top, left, width };
}

let pending: CardTypeTourKind | null = null;
const listeners = new Set<() => void>();

/** Opt-in only. Callers decide; nothing here watches first-run state. */
export function requestCardTypeTour(kind: CardTypeTourKind): void {
  pending = kind;
  for (const listener of listeners) listener();
}

export function takeCardTypeTourRequest(): CardTypeTourKind | null {
  const kind = pending;
  pending = null;
  return kind;
}

export function subscribeCardTypeTour(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetCardTypeTourBus(): void {
  pending = null;
  listeners.clear();
}
