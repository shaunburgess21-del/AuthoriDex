import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  CHIP_SCROLL_GUTTER_PX,
  completeChipMaskImage,
  completeChipWindow,
  scrollToNeighborChip,
  snapScrollToChipStart,
} from "../client/src/lib/completeChipWindow";

/**
 * Chip boxes modeled on the Vote hub at phone width, after the Categories
 * control. The third chip is Head-to-head. A raw clip through it reads "Hea".
 */
const VOTE_CHIPS = [
  { start: 0, end: 78 },
  { start: 86, end: 214 },
  { start: 222, end: 370 },
  { start: 378, end: 490 },
];

test("a 440pt vote row hides a partial Head-to-head chip", () => {
  const clientWidth = 257;
  const window = completeChipWindow(VOTE_CHIPS, clientWidth, 0, "start");
  assert.ok(window);
  assert.equal(window.left, 0);
  assert.equal(window.right, 214);
  assert.ok(window.right <= VOTE_CHIPS[2].start);
  const mask = completeChipMaskImage(window);
  assert.match(mask ?? "", /#000 214px/);
});

test("a 390pt vote row does not leave Yes or No half visible", () => {
  const window = completeChipWindow(VOTE_CHIPS, 207, 0, "start");
  assert.ok(window);
  assert.equal(window.left, 0);
  assert.equal(window.right, 78);
  assert.ok(window.right <= VOTE_CHIPS[1].start);
});

test("scrolling to the next chip shows that chip whole", () => {
  const clientWidth = 257;
  const scrollWidth = 500;
  const next = scrollToNeighborChip(VOTE_CHIPS, 0, clientWidth, scrollWidth, 1, "start");
  assert.equal(next, VOTE_CHIPS[2].start - CHIP_SCROLL_GUTTER_PX);
  const window = completeChipWindow(VOTE_CHIPS, clientWidth, next, "both");
  assert.ok(window);
  const visibleStart = next + window.left;
  const visibleEnd = next + window.right;
  assert.ok(visibleStart <= VOTE_CHIPS[2].start + 1);
  assert.ok(visibleEnd >= VOTE_CHIPS[2].end - 1);
  assert.ok(visibleStart >= VOTE_CHIPS[1].end - 1);
});

test("a flick rests on a chip start instead of a half label", () => {
  const next = snapScrollToChipStart(VOTE_CHIPS, 40, 257, 500);
  assert.equal(next, VOTE_CHIPS[1].start - CHIP_SCROLL_GUTTER_PX);
  assert.equal(snapScrollToChipStart(VOTE_CHIPS, 0, 257, 500), 0);
  assert.equal(snapScrollToChipStart(VOTE_CHIPS, 243, 257, 500), 243);
});

test("an unclipped row does not take a hard mask", () => {
  assert.equal(completeChipWindow(VOTE_CHIPS, 520, 0, "none"), null);
  assert.equal(completeChipMaskImage(null), undefined);
});

test("the vote hub opts into complete chips and still scrolls on one line", () => {
  const vote = readFileSync(new URL("../client/src/pages/VotePage.tsx", import.meta.url), "utf8");
  const row = readFileSync(
    new URL("../client/src/components/ScrollMaskedChipRow.tsx", import.meta.url),
    "utf8",
  );
  assert.match(vote, /completeChips/);
  assert.match(vote, /flex flex-nowrap items-center gap-2/);
  assert.match(row, /flex flex-nowrap items-center gap-2 overflow-x-auto/);
  assert.equal(row.includes("flex-wrap"), false);
  assert.match(row, /hidden md:flex/);
  assert.match(row, /max-width: 767px/);
});
