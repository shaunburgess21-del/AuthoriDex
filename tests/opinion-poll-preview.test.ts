import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../client/src/components/opinion-polls/OpinionPollCard.tsx", import.meta.url),
  "utf8",
);

describe("pick one card preview count", () => {
  it("shows six options before a vote and four after, so the card height stays put", () => {
    assert.match(source, /const OPINION_POLL_VOTED_PREVIEW_COUNT = 4/);
    assert.match(source, /const OPINION_POLL_UNVOTED_PREVIEW_COUNT = 6/);
    assert.match(
      source,
      /const previewLimit = hasVoted \? OPINION_POLL_VOTED_PREVIEW_COUNT : OPINION_POLL_UNVOTED_PREVIEW_COUNT/,
    );
    assert.match(source, /displayOptions\.slice\(0, previewCount\)/);
    assert.match(source, /options\.length - visibleOptions\.length/);
  });

  it("collapses an expanded list when the vote lands, without a height lock", () => {
    const voteStart = source.indexOf("const handleVote");
    const voteEnd = source.indexOf("const openChangeDialog", voteStart);
    const vote = source.slice(voteStart, voteEnd);
    assert.match(vote, /setVoted\(optionId\)/);
    assert.match(vote, /setFeedExpanded\(false\)/);
    assert.match(vote, /if \(wasExpanded\) setFeedExpanded\(true\)/);
    assert.equal(/min-h-\[|h-\[\d/.test(vote), false);
  });
});
