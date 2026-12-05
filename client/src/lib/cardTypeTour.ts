/**
 * Opt-in tours for one Vote card type.
 *
 * "Show me how" uses these only while a card-type filter is selected.
 * All keeps the generic welcome tour. This module does not read or write
 * welcome-tour, swipe-tip, or neutral-hint storage, and it never starts
 * itself.
 */

import { sentimentPollOptionsPhrase } from "@shared/lib/sentiment-poll-choice";

export const CARD_TOUR_TARGET_ATTR = "data-card-tour";

/** Set on the one card every step of a tour measures. */
export const CARD_TOUR_PIN_ATTR = "data-card-tour-pin";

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
      title: "Yes or No?",
      body: `Tap ${sentimentPollOptionsPhrase()}. One tap saves your vote.`,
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
      body: "Tap the pill for more options in this category. Nothing here is applied.",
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
      body: "Tap the pill for more options in this category. Nothing here is applied.",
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
      body: "Tap the pill for more options in this category. Nothing here is applied.",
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
      body: "Tap the pill for more options in this category. Nothing here is applied.",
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
      body: "Tap the pill for more options in this category. Nothing here is applied.",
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
      body: "Tap the pill for more options in this category. Nothing here is applied.",
    },
  ],
};

/** Chip label used in the footer control's accessible name. */
export const CARD_TYPE_TOUR_LABEL: Record<CardTypeTourKind, string> = {
  sentiment: "Yes or No?",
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

/** Back is present on every step and only does something after the first. */
export function cardTypeTourBackEnabled(index: number): boolean {
  return index > 0;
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

/** Spotlight ring pad. The preview must clear the ring, not only the control. */
export const CARD_TOUR_SPOTLIGHT_PAD = 8;

export interface TourCardBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * First card that sits fully below the sticky header and inside the viewport.
 * A card tucked under the header is skipped. A card taller than the viewport
 * is used once its top is below the header. Zero-size copies are ignored.
 */
export function pickTourCardIndex(
  cards: readonly TourCardBox[],
  chromeBottom: number,
  viewportWidth: number,
  viewportHeight: number,
): number | null {
  const usable = cards
    .map((card, index) => ({ card, index }))
    .filter(({ card }) => card.right - card.left > 1 && card.bottom - card.top > 1);
  const inLane = usable.filter(({ card }) => card.left >= -1 && card.right <= viewportWidth + 1);
  const pool = inLane.length > 0 ? inLane : usable;
  const fully = pool.filter(
    ({ card }) => card.top >= chromeBottom - 1 && card.bottom <= viewportHeight + 1,
  );
  if (fully.length > 0) return fully[0].index;
  const belowHeader = pool.filter(({ card }) => card.top >= chromeBottom - 1 && card.bottom > chromeBottom);
  if (belowHeader.length > 0) return belowHeader[0].index;
  const visible = pool.filter(({ card }) => card.bottom > chromeBottom && card.top < viewportHeight);
  if (visible.length > 0) return visible[0].index;
  return pool[0]?.index ?? null;
}

/**
 * Put a demo panel next to a control without sliding under `topInset`
 * (the sticky header and chip band) and without covering the control.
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
  const gap = args.gap ?? 12;
  const side = args.sideInset ?? 8;
  const bottomInset = args.bottomInset ?? 8;
  const clearance = gap + CARD_TOUR_SPOTLIGHT_PAD;
  const width = Math.max(160, Math.min(args.panelWidth, args.viewportWidth - side * 2));
  const minLeft = side;
  const maxLeft = Math.max(minLeft, args.viewportWidth - side - width);
  const left = Math.min(maxLeft, Math.max(minLeft, args.anchor.left));
  const minTop = args.topInset;
  const below = args.anchor.top + args.anchor.height + clearance;
  const above = args.anchor.top - clearance - args.panelHeight;
  const roomBelow = args.viewportHeight - bottomInset - below;
  const roomAbove = above - minTop;
  const preferBelow = roomBelow >= args.panelHeight || roomBelow >= roomAbove;
  let top = preferBelow ? below : above;
  const coversAnchor = (value: number) =>
    boxesOverlap(
      { top: value, left, width, height: args.panelHeight },
      {
        top: args.anchor.top - CARD_TOUR_SPOTLIGHT_PAD,
        left: args.anchor.left - CARD_TOUR_SPOTLIGHT_PAD,
        width: args.anchor.width + CARD_TOUR_SPOTLIGHT_PAD * 2,
        height: args.anchor.height + CARD_TOUR_SPOTLIGHT_PAD * 2,
      },
    );
  if (coversAnchor(top)) {
    if (!coversAnchor(below)) top = below;
    else if (above >= minTop && !coversAnchor(above)) top = above;
    else top = below;
  }
  // Keep the preview under the sticky header only when that does not
  // land it on the spotlighted control.
  if (top < minTop && !coversAnchor(minTop)) top = minTop;
  return { top, left, width };
}

let pending: CardTypeTourKind | null = null;
let cardTourActive = false;
const listeners = new Set<() => void>();
const activeListeners = new Set<() => void>();

/** True from the moment a card tour is requested until it closes. */
export function isCardTypeTourActive(): boolean {
  return cardTourActive;
}

export function setCardTypeTourActive(next: boolean): void {
  if (cardTourActive === next) return;
  cardTourActive = next;
  for (const listener of activeListeners) listener();
}

export function subscribeCardTypeTourActive(listener: () => void): () => void {
  activeListeners.add(listener);
  return () => {
    activeListeners.delete(listener);
  };
}

/**
 * Opt-in only. Callers decide; nothing here watches first-run state.
 * The active flag is set before listeners run so a main-tour request in
 * the same turn cannot replace this tour.
 */
export function requestCardTypeTour(kind: CardTypeTourKind): void {
  pending = kind;
  setCardTypeTourActive(true);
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
  cardTourActive = false;
  listeners.clear();
  activeListeners.clear();
}
