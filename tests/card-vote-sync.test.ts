import test from "node:test";
import assert from "node:assert/strict";

import { resolveCardVote } from "../client/src/lib/cardVoteSync";

test("a swapped-in unvoted card never renders the previous card's selection", () => {
  const shown = resolveCardVote({
    cardId: "bears",
    cardVote: null,
    trackedId: "packers",
    trackedVote: "option_a",
    trackedProp: "option_a",
  });
  assert.deepEqual(shown, { id: "bears", vote: null, prop: null });
  assert.equal(shown.vote, null);

  const sentiment = resolveCardVote({
    cardId: "topic-2",
    cardVote: null,
    trackedId: "topic-1",
    trackedVote: "agree",
    trackedProp: "agree",
  });
  assert.equal(sentiment.vote, null);

  const opinion = resolveCardVote({
    cardId: "poll-2",
    cardVote: null,
    trackedId: "poll-1",
    trackedVote: "opt-a",
    trackedProp: "opt-a",
  });
  assert.equal(opinion.vote, null);

  const rating = resolveCardVote({
    cardId: "person-2",
    cardVote: null,
    trackedId: "person-1",
    trackedVote: 5,
    trackedProp: 5,
  });
  assert.equal(rating.vote, null);
});

test("the same card keeps an optimistic selection until its own vote prop changes", () => {
  const optimistic = resolveCardVote({
    cardId: "packers",
    cardVote: null,
    trackedId: "packers",
    trackedVote: "option_a",
    trackedProp: null,
  });
  assert.equal(optimistic.vote, "option_a");

  const confirmed = resolveCardVote({
    cardId: "packers",
    cardVote: "option_a",
    trackedId: "packers",
    trackedVote: "option_a",
    trackedProp: null,
  });
  assert.equal(confirmed.vote, "option_a");
  assert.equal(confirmed.prop, "option_a");
});
