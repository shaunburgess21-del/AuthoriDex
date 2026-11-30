/**
 * Voted-state chrome for head-to-head matchup photos.
 *
 * Layout-neutral on purpose: opacity, filter, border colour, and box-shadow.
 * No padding, margin, or border-width changes, so a vote cannot shift the card.
 *
 * The picked frame, ring, and glow use the theme foreground
 * (`--foreground`: near-white on dark, near-black on light). Side colours
 * stay on the result bars and the name-bar wash. The photo itself has no
 * check badge. "Your pick" is the accessible name for the selection.
 */

export type MatchupSide = "a" | "b";

/** Unpicked side after a vote: ~40% opacity and a light greyscale. */
export const MATCHUP_UNPICKED_CLASS = "opacity-40 grayscale-[0.35]";

/**
 * Neutral edge plus a soft foreground glow. Ring and shadow do not affect
 * layout. Both sides share one frame; `side` stays so callers do not branch.
 */
export function matchupPickedFrameClass(_side: MatchupSide): string {
  return "z-10 border-foreground ring-2 ring-foreground/60 dark:ring-foreground/70 shadow-[0_0_18px_-2px_hsl(var(--foreground)_/_0.55)]";
}

/** Name-bar wash in the same hue as that side's result bar. */
export function matchupPickedNameBarClass(side: MatchupSide): string {
  if (side === "a") {
    return "bg-blue-100 border-blue-300/80 dark:bg-blue-950/75 dark:border-blue-400/50";
  }
  return "bg-amber-100 border-amber-300/80 dark:bg-amber-950/75 dark:border-amber-400/50";
}
