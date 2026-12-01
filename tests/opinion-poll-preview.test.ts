import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const card = readFileSync(
  new URL("../client/src/components/opinion-polls/OpinionPollCard.tsx", import.meta.url),
  "utf8",
);
const vote = readFileSync(new URL("../client/src/pages/VotePage.tsx", import.meta.url), "utf8");

describe("pick one card preview count", () => {
  it("shows five options on the mobile section swiper and six on desktop and the mixed feed", () => {
    assert.match(card, /const OPINION_POLL_VOTED_PREVIEW_COUNT = 4/);
    assert.match(card, /const OPINION_POLL_UNVOTED_PREVIEW_DESKTOP = 6/);
    assert.match(card, /const OPINION_POLL_UNVOTED_PREVIEW_MOBILE_SECTION = 5/);
    assert.match(card, /if \(feedLayout \|\| desktop\) return OPINION_POLL_UNVOTED_PREVIEW_DESKTOP/);
    assert.match(card, /return OPINION_POLL_UNVOTED_PREVIEW_MOBILE_SECTION/);
    assert.match(card, /displayOptions\.slice\(0, previewCount\)/);
    assert.match(card, /View all \{options\.length\} options/);
  });

  it("stretches the Opinion Polls swiper to its tallest slide without a desktop height lock", () => {
    const sectionAt = vote.indexOf('testIdPrefix="section-opinion-polls"');
    const section = vote.slice(sectionAt, sectionAt + 220);
    assert.match(section, /fillSlides/);
    assert.equal(card.includes("md:min-h-["), false);
  });
});
