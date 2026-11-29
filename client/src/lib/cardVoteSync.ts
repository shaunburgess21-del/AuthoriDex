import { useState } from "react";

/**
 * Vote chrome for one card. Local optimistic state stays while the card id
 * is unchanged. A different card never inherits it, including on the first
 * render, so a swapped-in unvoted card cannot paint the previous selection.
 */
export function resolveCardVote<T>(input: {
  cardId: string;
  cardVote: T;
  trackedId: string;
  trackedVote: T;
  trackedProp: T;
}): { id: string; vote: T; prop: T } {
  if (input.trackedId !== input.cardId || input.trackedProp !== input.cardVote) {
    return { id: input.cardId, vote: input.cardVote, prop: input.cardVote };
  }
  return { id: input.trackedId, vote: input.trackedVote, prop: input.trackedProp };
}

export function useResolvedCardVote<T>(cardId: string, cardVote: T): [T, (vote: T) => void] {
  const [tracked, setTracked] = useState(() => ({
    id: cardId,
    vote: cardVote,
    prop: cardVote,
  }));
  const resolved = resolveCardVote({
    cardId,
    cardVote,
    trackedId: tracked.id,
    trackedVote: tracked.vote,
    trackedProp: tracked.prop,
  });
  if (
    resolved.id !== tracked.id ||
    resolved.vote !== tracked.vote ||
    resolved.prop !== tracked.prop
  ) {
    setTracked(resolved);
  }
  return [
    resolved.vote,
    (vote: T) => {
      setTracked((current) => ({ id: cardId, vote, prop: current.prop }));
    },
  ];
}
