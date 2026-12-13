import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  HOME_PULSE_ROW_MIN_PX,
  IPHONE_18_PRO_WIDTH_PX,
  homePulseCardFits,
  homePulseCardWidth,
  homePulseCardsShareARow,
  homePulseContentWidth,
} from "../client/src/lib/homePulseLayout";

test("phone pulse cards fill the content box instead of peeking the next title", () => {
  for (const width of [320, 390, IPHONE_18_PRO_WIDTH_PX, 440]) {
    assert.equal(homePulseCardsShareARow(width), false);
    assert.equal(homePulseCardWidth(width), homePulseContentWidth(width));
    assert.equal(homePulseCardFits(width), true);
  }
  assert.equal(homePulseContentWidth(440), 424);
  assert.equal(homePulseContentWidth(390), 374);
  assert.equal(homePulseCardsShareARow(HOME_PULSE_ROW_MIN_PX), true);
  assert.equal(homePulseCardsShareARow(1024), true);
  assert.equal(homePulseCardFits(16), false);
});

test("the home pulse row stacks below md and stays a 3-column grid above", () => {
  const home = readFileSync(new URL("../client/src/pages/HomePage.tsx", import.meta.url), "utf8");
  assert.match(home, /Momentum \\u00B7 7d/);
  assert.match(home, /flex w-full min-w-0 max-w-full flex-col gap-3/);
  assert.match(home, /md:grid md:grid-cols-3/);
  assert.match(home, /w-full min-w-0 md:w-auto md:max-w-none/);
  assert.match(home, /min-w-0 flex-1/);
  assert.equal(home.includes("overflow-x-auto"), false);
  assert.equal(home.includes("w-[min(100%,20rem)]"), false);
  assert.equal(home.includes("min-w-[280px]"), false);
  assert.match(home, /container mx-auto min-w-0 max-w-7xl px-2/);
  assert.match(home, /shrink-0 px-2 py-0\.5 rounded text-xs font-mono/);
});
