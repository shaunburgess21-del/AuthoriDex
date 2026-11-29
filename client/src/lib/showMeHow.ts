/**
 * Every "Show me how" control on Vote.
 * A card-type filter plays that card's tour. All, and any other page,
 * keeps the generic welcome tour. This does not auto-start either tour.
 */

import { cardTypeTourForSection, requestCardTypeTour, type CardTypeTourKind } from "./cardTypeTour";
import { requestWelcomeTour, type TourSource } from "./welcomeTour";

let voteSection = "All";

/** VotePage publishes the chip that is selected. Other pages leave this as All. */
export function publishVoteTourSection(section: string): void {
  voteSection = section;
}

export function readVoteTourSection(): string {
  return voteSection;
}

export function resetVoteTourSection(): void {
  voteSection = "All";
}

export type ShowMeHowChoice =
  | { kind: "generic" }
  | { kind: "card"; cardType: CardTypeTourKind };

export function tourForShowMeHow(section: string): ShowMeHowChoice {
  const cardType = cardTypeTourForSection(section);
  if (cardType) return { kind: "card", cardType };
  return { kind: "generic" };
}

export function showMeHow(source: TourSource): void {
  const choice = tourForShowMeHow(readVoteTourSection());
  if (choice.kind === "card") {
    requestCardTypeTour(choice.cardType);
    return;
  }
  requestWelcomeTour(source);
}
