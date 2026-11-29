import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  MATCHUP_NEUTRAL_VOTE_STATS_KEY,
  NEUTRAL_HINT_COOLDOWN_MS,
  NEUTRAL_HINT_LAST_SHOWN_KEY,
  NEUTRAL_HINT_RETIRED_KEY,
  NEUTRAL_HINT_SESSION_KEY,
  NEUTRAL_HINT_VISIBLE_DWELL_MS,
  beginNeutralHint,
  commitNeutralHint,
  consumeMatchupNeutralHesitation,
  consumeMatchupNeutralMorph,
  consumeNeutralHint,
  isNeutralHintEligible,
  neutralHintDeferred,
  neutralHintRectOnScreen,
  releaseNeutralHint,
  removeTrackedMatchupNeutralVote,
  resetMatchupNeutralNudgeForTests,
  shouldCommitNeutralHint,
  shouldShowNeutralHint,
  trackMatchupNeutralVote,
  type NeutralHintFrequency,
} from "../client/src/lib/matchup-neutral-nudge";

const T0 = 1_700_000_000_000;

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  } satisfies Storage;
}

const previousWindow = globalThis.window;

function installWindow() {
  const local = memoryStorage();
  const session = memoryStorage();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { localStorage: local, sessionStorage: session },
  });
  resetMatchupNeutralNudgeForTests();
  return { local, session };
}

beforeEach(() => {
  installWindow();
});

afterEach(() => {
  resetMatchupNeutralNudgeForTests();
  Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
});

function state(overrides: Partial<NeutralHintFrequency> = {}): NeutralHintFrequency {
  return {
    retired: false,
    lastShownAt: 0,
    shownThisSession: false,
    ...overrides,
  };
}

describe("neutral hint frequency rule", () => {
  it("documents a one-day cooldown and a visible dwell before the show is stored", () => {
    assert.equal(NEUTRAL_HINT_COOLDOWN_MS, 24 * 60 * 60 * 1000);
    assert.equal(NEUTRAL_HINT_VISIBLE_DWELL_MS, 1500);
  });

  it("shows on the first head-to-head and then stops for the session", () => {
    assert.equal(shouldShowNeutralHint(state(), T0), true);
    assert.equal(shouldShowNeutralHint(state({ shownThisSession: true }), T0), false);
    assert.equal(
      shouldShowNeutralHint(state({ shownThisSession: true, lastShownAt: 0 }), T0 + NEUTRAL_HINT_COOLDOWN_MS),
      false,
    );
  });

  it("allows one later show only after the cooldown and a new session", () => {
    const shown = state({ lastShownAt: T0 });
    assert.equal(shouldShowNeutralHint(shown, T0 + NEUTRAL_HINT_COOLDOWN_MS - 1), false);
    assert.equal(shouldShowNeutralHint(shown, T0 + NEUTRAL_HINT_COOLDOWN_MS), true);
    assert.equal(
      shouldShowNeutralHint({ ...shown, shownThisSession: true }, T0 + NEUTRAL_HINT_COOLDOWN_MS),
      false,
    );
  });

  it("stops forever after a neutral VS tap", () => {
    assert.equal(shouldShowNeutralHint(state({ retired: true }), T0), false);
    assert.equal(
      shouldShowNeutralHint(state({ retired: true, lastShownAt: 0, shownThisSession: false }), T0 + NEUTRAL_HINT_COOLDOWN_MS * 30),
      false,
    );
  });
});

describe("neutral hint persistence", () => {
  it("records the first show in localStorage and blocks every later swipe in the session", () => {
    const { local, session } = installWindow();
    assert.equal(consumeNeutralHint(T0), true);
    assert.equal(local.getItem(NEUTRAL_HINT_LAST_SHOWN_KEY), String(T0));
    assert.equal(session.getItem(NEUTRAL_HINT_SESSION_KEY), "1");

    for (let i = 1; i <= 12; i += 1) {
      assert.equal(consumeNeutralHint(T0 + i), false);
      assert.equal(isNeutralHintEligible(T0 + i), false);
    }
  });

  it("does not show again the same day in a new session, then shows once the next day", () => {
    const { session } = installWindow();
    assert.equal(consumeNeutralHint(T0), true);

    session.removeItem(NEUTRAL_HINT_SESSION_KEY);
    resetMatchupNeutralNudgeForTests();
    assert.equal(isNeutralHintEligible(T0 + 60 * 60 * 1000), false);
    assert.equal(consumeNeutralHint(T0 + NEUTRAL_HINT_COOLDOWN_MS - 1), false);

    resetMatchupNeutralNudgeForTests();
    assert.equal(consumeNeutralHint(T0 + NEUTRAL_HINT_COOLDOWN_MS), true);
    assert.equal(consumeNeutralHint(T0 + NEUTRAL_HINT_COOLDOWN_MS + 1), false);
  });

  it("retires on a neutral tap and stays retired if that vote is removed", () => {
    const { local, session } = installWindow();
    trackMatchupNeutralVote("m1", "option_a");
    assert.equal(consumeNeutralHint(T0), true);

    trackMatchupNeutralVote("m2", "neutral");
    assert.equal(local.getItem(NEUTRAL_HINT_RETIRED_KEY), "1");
    assert.equal(isNeutralHintEligible(T0 + NEUTRAL_HINT_COOLDOWN_MS * 5), false);

    removeTrackedMatchupNeutralVote("m2");
    session.removeItem(NEUTRAL_HINT_SESSION_KEY);
    resetMatchupNeutralNudgeForTests();
    assert.equal(isNeutralHintEligible(T0 + NEUTRAL_HINT_COOLDOWN_MS * 5), false);
    assert.equal(consumeNeutralHint(T0 + NEUTRAL_HINT_COOLDOWN_MS * 5), false);
  });

  it("treats a neutral vote stored before the flag existed as retired", () => {
    const { local } = installWindow();
    local.setItem(
      MATCHUP_NEUTRAL_VOTE_STATS_KEY,
      JSON.stringify({
        votesByMatchupId: { earlier: "neutral" },
        behavioralReminderUsed: true,
      }),
    );
    resetMatchupNeutralNudgeForTests();
    assert.equal(isNeutralHintEligible(T0), false);
    assert.equal(local.getItem(NEUTRAL_HINT_RETIRED_KEY), "1");
  });

  it("does not let the Tie? session counter or a side vote decide the bubble", () => {
    installWindow();
    trackMatchupNeutralVote("side", "option_b");
    for (let i = 0; i < 10; i += 1) {
      assert.equal(consumeMatchupNeutralHesitation(`card-${i}`, true), true);
    }
    assert.equal(consumeMatchupNeutralHesitation("card-10", true), false);
    assert.equal(consumeNeutralHint(T0), true);
    assert.equal(consumeNeutralHint(T0 + 1), false);
  });

  it("leaves the VS-to-tie morph budget independent of the bubble", () => {
    installWindow();
    assert.equal(consumeNeutralHint(T0), true);
    resetMatchupNeutralNudgeForTests();
    assert.equal(isNeutralHintEligible(T0 + 1), false);
    assert.equal(consumeMatchupNeutralMorph("morph-a", true), true);
  });
});

describe("neutral hint is stored only after it is actually seen", () => {
  const onScreen = { top: 20, bottom: 52, left: 80, right: 280, width: 200, height: 32 };
  const viewport = { width: 390, height: 700 };

  it("does not write storage when the attempt is only begun", () => {
    const { local, session } = installWindow();
    assert.equal(beginNeutralHint("card-a", T0), "ok");
    assert.equal(local.getItem(NEUTRAL_HINT_LAST_SHOWN_KEY), null);
    assert.equal(session.getItem(NEUTRAL_HINT_SESSION_KEY), null);
    assert.equal(beginNeutralHint("card-b", T0), "busy");
    releaseNeutralHint("card-a");
    assert.equal(commitNeutralHint("card-a", T0), false);
    assert.equal(local.getItem(NEUTRAL_HINT_LAST_SHOWN_KEY), null);
  });

  it("a swipe away before the 1.5s dwell leaves both keys unset", () => {
    const { local, session } = installWindow();
    assert.equal(beginNeutralHint("card-a", T0), "ok");
    assert.equal(
      shouldCommitNeutralHint({
        held: true,
        rendered: true,
        onScreen: true,
        deferred: false,
        dwellMet: false,
      }),
      false,
    );
    releaseNeutralHint("card-a");
    assert.equal(local.getItem(NEUTRAL_HINT_LAST_SHOWN_KEY), null);
    assert.equal(session.getItem(NEUTRAL_HINT_SESSION_KEY), null);
    assert.equal(isNeutralHintEligible(T0 + 500), true);
    assert.equal(beginNeutralHint("card-b", T0 + 500), "ok");
    assert.equal(commitNeutralHint("card-b", T0 + NEUTRAL_HINT_VISIBLE_DWELL_MS), true);
    assert.equal(local.getItem(NEUTRAL_HINT_LAST_SHOWN_KEY), String(T0 + NEUTRAL_HINT_VISIBLE_DWELL_MS));
    assert.equal(session.getItem(NEUTRAL_HINT_SESSION_KEY), "1");
  });

  it("writes storage only when the held bubble commits", () => {
    const { local, session } = installWindow();
    assert.equal(beginNeutralHint("card-a", T0), "ok");
    assert.equal(commitNeutralHint("card-a", T0), true);
    assert.equal(local.getItem(NEUTRAL_HINT_LAST_SHOWN_KEY), String(T0));
    assert.equal(session.getItem(NEUTRAL_HINT_SESSION_KEY), "1");
    assert.equal(beginNeutralHint("card-b", T0 + 1), "ineligible");
    assert.equal(commitNeutralHint("card-b", T0 + 1), false);
  });

  it("refuses to commit while a gate is deferring, or the bubble is not on screen", () => {
    assert.equal(neutralHintDeferred({ tourActive: true, nudgeQuiet: false }), true);
    assert.equal(neutralHintDeferred({ tourActive: false, nudgeQuiet: true }), true);
    assert.equal(neutralHintDeferred({ tourActive: false, nudgeQuiet: false }), false);
    const ready = {
      held: true,
      rendered: true,
      onScreen: true,
      deferred: false,
      dwellMet: true,
    };
    assert.equal(shouldCommitNeutralHint(ready), true);
    assert.equal(shouldCommitNeutralHint({ ...ready, deferred: true }), false);
    assert.equal(shouldCommitNeutralHint({ ...ready, rendered: false }), false);
    assert.equal(shouldCommitNeutralHint({ ...ready, onScreen: false }), false);
    assert.equal(shouldCommitNeutralHint({ ...ready, dwellMet: false }), false);
    assert.equal(shouldCommitNeutralHint({ ...ready, held: false }), false);
    assert.equal(neutralHintRectOnScreen(onScreen, viewport), true);
    assert.equal(neutralHintRectOnScreen({ ...onScreen, bottom: 820 }, viewport), false);
    assert.equal(neutralHintRectOnScreen({ ...onScreen, width: 0 }, viewport), false);
  });
});

describe("neutral hint bubble stays out of the card layout", () => {
  const card = readFileSync(new URL("../client/src/components/matchups/VersusCard.tsx", import.meta.url), "utf8");
  const hook = readFileSync(new URL("../client/src/hooks/useMatchupNeutralNudge.ts", import.meta.url), "utf8");

  it("keeps the bubble absolutely positioned with the same copy", () => {
    assert.match(card, /Can't decide\? Tap VS to stay neutral/);
    assert.match(card, /absolute bottom-\[calc\(100%\+8px\)\]/);
    assert.match(card, /data-vs-hesitation=""/);
  });

  it("keeps the VS-to-tie swap and the shimmer motion", () => {
    assert.match(card, /key="tie"/);
    assert.match(card, /Tie\?/);
    assert.match(card, /key="vs"/);
    assert.match(card, /scale: \[1, 1\.06, 1\]/);
    assert.match(card, /via-white\/35/);
    assert.match(hook, /flashMorph\(/);
    assert.match(hook, /runShimmerBurst\(/);
    assert.match(hook, /MOBILE_MORPH_REPEAT_MS/);
    assert.match(hook, /MOBILE_SHIMMER_REPEAT_MS/);
    assert.equal(hook.includes("armBubbleRepeat"), false);
    assert.equal(hook.includes("MOBILE_BUBBLE_REPEAT"), false);
    assert.equal(hook.includes("consumeNeutralHint("), false);
    assert.match(hook, /beginNeutralHint\(matchupId\)/);
    assert.match(hook, /commitNeutralHint\(matchupId\)/);
    assert.match(hook, /bubbleOnScreen\(\)/);
    const swipe = readFileSync(
      new URL("../client/src/components/vote/MatchupCategorySwipe.tsx", import.meta.url),
      "utf8",
    );
    const yieldAt = swipe.indexOf("const yieldToVsBubble");
    const yieldEffect = swipe.slice(yieldAt, swipe.indexOf("useEffect", yieldAt));
    assert.match(yieldEffect, /data-vs-hesitation/);
    assert.equal(yieldEffect.includes("persistSwipeTipSeen"), false);
    assert.equal(yieldEffect.includes("markSwipeTrialNudgeSeen"), false);
  });
});
