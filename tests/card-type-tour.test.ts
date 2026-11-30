import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  CARD_TOUR_ROLES,
  CARD_TYPE_TOUR_KINDS,
  CARD_TYPE_TOUR_LABEL,
  cardTypeTourAnnouncement,
  cardTypeTourBackEnabled,
  cardTypeTourForSection,
  cardTypeTourNextLabel,
  cardTypeTourPlan,
  pickTourCardIndex,
  cardTypeTourSteps,
  isCardTypeTourActive,
  placeAnchoredPanel,
  placeBubbleClearOfPanel,
  requestCardTypeTour,
  resetCardTypeTourBus,
  setCardTypeTourActive,
  subscribeCardTypeTour,
  takeCardTypeTourRequest,
  type CardTypeTourKind,
} from "../client/src/lib/cardTypeTour";
import {
  publishVoteTourSection,
  resetVoteTourSection,
  showMeHow,
  tourForShowMeHow,
} from "../client/src/lib/showMeHow";
import {
  isWelcomeTourActive,
  requestWelcomeTour,
  resetWelcomeTourBus,
  subscribeTourRequest,
  takeTourRequest,
} from "../client/src/lib/welcomeTour";
import { TOUR_CLICK_SHIELD_EVENTS, TOUR_CLICK_SHIELD_MS, armTourClickShieldOn } from "../client/src/lib/tourClickShield";
import { VOTE_FEED_CUE_LABELS } from "../client/src/lib/voteMixedFeed";

const tourLib = readFileSync(new URL("../client/src/lib/cardTypeTour.ts", import.meta.url), "utf8");
const tourUi = readFileSync(new URL("../client/src/components/vote/CardTypeTour.tsx", import.meta.url), "utf8");
const votePage = readFileSync(new URL("../client/src/pages/VotePage.tsx", import.meta.url), "utf8");
const discussion = readFileSync(new URL("../client/src/components/comments/DiscussionButton.tsx", import.meta.url), "utf8");
const pill = readFileSync(new URL("../client/src/components/InteractiveCategoryPill.tsx", import.meta.url), "utf8");

const CARD_FILES = [
  "client/src/components/sentiment/DiscourseCard.tsx",
  "client/src/components/matchups/VersusCard.tsx",
  "client/src/components/opinion-polls/OpinionPollCard.tsx",
  "client/src/components/OverallRatingCard.tsx",
  "client/src/components/curate/CurateProfileCard.tsx",
  "client/src/pages/VotePage.tsx",
];

describe("card type tour selection", () => {
  it("keeps All and unknown chips on the generic tour", () => {
    assert.equal(cardTypeTourForSection("All"), null);
    assert.equal(cardTypeTourForSection(""), null);
    assert.equal(cardTypeTourForSection("Predict"), null);
    assert.equal(cardTypeTourForSection("Rankings"), null);
  });

  it("maps each card-type filter to its own tour", () => {
    assert.deepEqual(
      {
        sentiment: cardTypeTourForSection("Sentiment Polls"),
        matchup: cardTypeTourForSection("Matchups"),
        opinion: cardTypeTourForSection("Opinion Polls"),
        rating: cardTypeTourForSection("Overall Rating"),
        induction: cardTypeTourForSection("Induction Queue"),
        curate: cardTypeTourForSection("Curate Profile"),
      },
      {
        sentiment: "sentiment",
        matchup: "matchup",
        opinion: "opinion",
        rating: "rating",
        induction: "induction",
        curate: "curate",
      },
    );
    assert.equal(CARD_TYPE_TOUR_LABEL.sentiment, VOTE_FEED_CUE_LABELS.sentiment);
    assert.equal(CARD_TYPE_TOUR_LABEL.matchup, VOTE_FEED_CUE_LABELS.matchup);
    assert.equal(CARD_TYPE_TOUR_LABEL.opinion, VOTE_FEED_CUE_LABELS.opinion);
    assert.equal(CARD_TYPE_TOUR_LABEL.rating, VOTE_FEED_CUE_LABELS.rating);
  });

  it("starts from the vote footer only when a card-type filter is active", () => {
    assert.match(votePage, /cardTypeTourForSection\(activeSection\)/);
    assert.match(votePage, /requestCardTypeTour\(cardType\)/);
    assert.match(votePage, /requestWelcomeTour\("footer"\)/);
    assert.match(votePage, /<CardTypeTourHost \/>/);
    const footer = votePage.slice(
      votePage.indexOf('data-testid="button-footer-how-it-works-vote"') - 800,
      votePage.indexOf('data-testid="button-footer-how-it-works-vote"'),
    );
    assert.match(footer, /if \(cardType\) requestCardTypeTour\(cardType\)/);
    assert.match(footer, /else requestWelcomeTour\("footer"\)/);
  });

  it("does not touch the generic tour latch, real-vote flag, or swipe tip", () => {
    const forbidden = [
      "voxdex_swipe_trial_nudge_seen",
      "voxdex_welcome_tour_real_vote_pending",
      "voxdex_welcome_tour_seen",
      "voxdex_welcome_tour_pending",
      "tour_first_real_vote",
      "setWelcomeTourActive",
      "armTourRealVote",
      "writeTourSeen",
      "markSwipeTrialNudgeSeen",
      "requestWelcomeTour",
      "localStorage",
      "fetch(",
      "apiRequest",
    ];
    for (const token of forbidden) {
      assert.equal(tourLib.includes(token), false, token);
      assert.equal(tourUi.includes(token), false, token);
    }
    assert.match(tourUi, /isWelcomeTourActive/);
    assert.equal(tourUi.includes('method: "POST"'), false);
    assert.equal(tourUi.includes("<form"), false);
    assert.equal(tourUi.includes("<textarea"), false);
    assert.equal(tourUi.includes("<button"), true);
  });
});

describe("card type tour steps", () => {
  it("defines vote, comments, and category copy for every card type", () => {
    for (const kind of CARD_TYPE_TOUR_KINDS) {
      const steps = cardTypeTourSteps(kind);
      assert.deepEqual(
        steps.map((step) => step.role),
        ["vote", "comments", "category"],
        kind,
      );
      const ids = new Set<string>();
      for (const step of steps) {
        assert.equal(ids.has(step.id), false);
        ids.add(step.id);
        assert.ok(step.title.trim().length > 0);
        assert.ok(step.body.trim().length > 0);
        assert.equal(step.body.includes("\n"), false);
        assert.equal(cardTypeTourAnnouncement(step), `${step.title}. ${step.body}`);
      }
    }
  });

  it("keeps the vote copy specific to each card", () => {
    const vote = (kind: CardTypeTourKind) => cardTypeTourSteps(kind)[0];
    assert.equal(vote("sentiment").title, "Agree?");
    assert.match(vote("sentiment").body, /Agree, Neutral, or Disagree/);
    assert.equal(vote("matchup").title, "Head-to-head");
    assert.match(vote("matchup").body, /VS/);
    assert.equal(vote("opinion").title, "Pick one");
    assert.match(vote("opinion").body, /Tap an option/);
    assert.equal(vote("rating").title, "Rate");
    assert.match(vote("rating").body, /Submit/);
    assert.equal(vote("induction").title, "Vote to induct");
    assert.match(vote("induction").body, /Vote to Induct/);
    assert.equal(vote("curate").title, "Choose a photo");
    assert.match(vote("curate").body, /photo/);
  });

  it("describes the category pill as more options, not a filter", () => {
    for (const kind of CARD_TYPE_TOUR_KINDS) {
      const step = cardTypeTourSteps(kind).find((item) => item.role === "category");
      assert.ok(step);
      assert.equal(step.title, "Category pill");
      assert.equal(step.body, "Tap the pill for more options in this category. Nothing here is applied.");
      assert.equal(step.body.toLowerCase().includes("filter"), false);
    }
  });

  it("drops a step when that control is missing and falls back when none remain", () => {
    const all = CARD_TOUR_ROLES;
    assert.deepEqual(
      cardTypeTourPlan("sentiment", all).map((step) => step.role),
      ["vote", "comments", "category"],
    );
    assert.deepEqual(
      cardTypeTourPlan("curate", ["vote", "category"]).map((step) => step.id),
      ["curate:vote", "curate:category"],
    );
    assert.deepEqual(
      cardTypeTourPlan("matchup", ["comments"]).map((step) => step.role),
      ["comments"],
    );
    const empty = cardTypeTourPlan("rating", []);
    assert.equal(empty.length, 1);
    assert.equal(empty[0].role, "empty");
    assert.equal(empty[0].id, "rating:empty");
    assert.equal(cardTypeTourNextLabel(0, 3), "Next");
    assert.equal(cardTypeTourNextLabel(2, 3), "Done");
    assert.equal(cardTypeTourNextLabel(0, 1), "Done");
  });

  it("marks the live vote, comments, and category controls", () => {
    assert.match(discussion, /data-card-tour="comments"/);
    assert.match(pill, /data-card-tour="category"/);
    for (const file of CARD_FILES) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      assert.match(source, /data-card-tour="vote"/, file);
    }
  });
});

describe("card type tour demo placement", () => {
  it("keeps the opened preview below the sticky header", () => {
    const underHeader = placeAnchoredPanel({
      anchor: { top: 20, left: 16, width: 80, height: 28 },
      viewportWidth: 390,
      viewportHeight: 844,
      panelWidth: 224,
      panelHeight: 188,
      topInset: 128,
    });
    assert.ok(underHeader.top >= 128);
    assert.ok(underHeader.left >= 8);
    assert.ok(underHeader.left + underHeader.width <= 382);

    const below = placeAnchoredPanel({
      anchor: { top: 200, left: 16, width: 80, height: 28 },
      viewportWidth: 390,
      viewportHeight: 844,
      panelWidth: 224,
      panelHeight: 188,
      topInset: 128,
    });
    assert.equal(below.top, 248);

    const above = placeAnchoredPanel({
      anchor: { top: 700, left: 300, width: 72, height: 40 },
      viewportWidth: 390,
      viewportHeight: 844,
      panelWidth: 224,
      panelHeight: 188,
      topInset: 128,
    });
    assert.equal(above.top, 492);
    assert.equal(above.left, 158);
  });

  it("keeps the category preview off the spotlighted pill", () => {
    const anchor = { top: 120, left: 280, width: 78, height: 28 };
    const placed = placeAnchoredPanel({
      anchor,
      viewportWidth: 390,
      viewportHeight: 844,
      panelWidth: 224,
      panelHeight: 188,
      topInset: 96,
    });
    const panel = { top: placed.top, left: placed.left, width: placed.width, height: 188 };
    const pill = {
      top: anchor.top - 8,
      left: anchor.left - 8,
      width: anchor.width + 16,
      height: anchor.height + 16,
    };
    const overlapW = Math.min(panel.left + panel.width, pill.left + pill.width) - Math.max(panel.left, pill.left);
    const overlapH = Math.min(panel.top + panel.height, pill.top + pill.height) - Math.max(panel.top, pill.top);
    assert.ok(overlapW <= 0 || overlapH <= 0);
    assert.ok(placed.top >= anchor.top + anchor.height + 8);
  });

  it("moves the bubble off the demo panel", () => {
    const panel = { top: 180, left: 16, width: 240, height: 140 };
    const top = placeBubbleClearOfPanel({
      bubble: { top: 200, left: 24, width: 304, height: 160 },
      panel,
      topInset: 120,
      bottomInset: 72,
      viewportHeight: 844,
    });
    const bubbleBottom = top + 160;
    const overlaps = bubbleBottom > panel.top && top < panel.top + panel.height;
    assert.equal(overlaps, false);
    assert.ok(top >= 120);
    assert.ok(bubbleBottom <= 844 - 72);
  });
});

describe("card type tour pinning and entry points", () => {
  it("pins every step to the first card fully below the sticky header", () => {
    const row = (left: number) => ({ top: 180, bottom: 560, left, right: left + 360 });
    assert.equal(
      pickTourCardIndex([row(24), row(420), row(820)], 140, 1280, 800),
      0,
    );
    const underHeader = { top: 100, bottom: 480, left: 24, right: 400 };
    const next = { top: 180, bottom: 560, left: 420, right: 800 };
    assert.equal(pickTourCardIndex([underHeader, next], 140, 1280, 800), 1);
    const hidden = { top: 0, bottom: 0, left: 0, right: 0 };
    assert.equal(pickTourCardIndex([hidden, row(24)], 140, 390, 844), 1);
  });

  it("enables Back only after the first step", () => {
    assert.equal(cardTypeTourBackEnabled(0), false);
    assert.equal(cardTypeTourBackEnabled(1), true);
    assert.match(tourUi, /data-testid="card-type-tour-back"/);
    assert.match(tourUi, /disabled=\{!cardTypeTourBackEnabled\(run\.index\)\}/);
    assert.match(tourUi, /CARD_TOUR_PIN_ATTR/);
  });
});

describe("show me how chooses the tour from the active chip", () => {
  it("keeps All on the generic tour and uses the card tour for a filter", () => {
    assert.deepEqual(tourForShowMeHow("All"), { kind: "generic" });
    assert.deepEqual(tourForShowMeHow("Opinion Polls"), { kind: "card", cardType: "opinion" });
    assert.deepEqual(tourForShowMeHow("Overall Rating"), { kind: "card", cardType: "rating" });

    resetCardTypeTourBus();
    resetWelcomeTourBus();
    resetVoteTourSection();
    const cards: string[] = [];
    const generics: string[] = [];
    const stopCard = subscribeCardTypeTour(() => {
      const kind = takeCardTypeTourRequest();
      if (kind) cards.push(kind);
    });
    const stopGeneric = subscribeTourRequest(() => {
      const source = takeTourRequest();
      if (source) generics.push(source);
    });
    publishVoteTourSection("All");
    showMeHow("link");
    publishVoteTourSection("Sentiment Polls");
    showMeHow("menu");
    publishVoteTourSection("Matchups");
    showMeHow("footer");
    assert.deepEqual(generics, ["link"]);
    assert.deepEqual(cards, ["sentiment", "matchup"]);
    stopCard();
    stopGeneric();
    resetVoteTourSection();
    resetCardTypeTourBus();
    resetWelcomeTourBus();

    const checklist = readFileSync(new URL("../client/src/components/vote/WelcomeChecklist.tsx", import.meta.url), "utf8");
    const preview = readFileSync(new URL("../client/src/components/vote/WelcomeTourPreview.tsx", import.meta.url), "utf8");
    const menu = readFileSync(new URL("../client/src/components/UserMenu.tsx", import.meta.url), "utf8");
    assert.match(checklist, /showMeHow\("link"\)/);
    assert.match(preview, /showMeHow\("preview"\)/);
    assert.match(menu, /showMeHow\("menu"\)/);
    assert.match(votePage, /publishVoteTourSection\(activeSection\)/);
  });
});

describe("tour click shield", () => {
  it("swallows pointer and click events, then removes itself", () => {
    const listeners = new Map<string, (event: Event) => void>();
    let removed = false;
    let scheduled: (() => void) | null = null;
    let delay = 0;
    const disarm = armTourClickShieldOn(
      {
        addEventListener: (type, listener) => {
          listeners.set(type, listener);
        },
        removeEventListener: (type) => {
          listeners.delete(type);
        },
        createShield: () => ({
          remove: () => {
            removed = true;
          },
        }),
        setTimeout: (fn, ms) => {
          scheduled = fn;
          delay = ms;
          return 1;
        },
        clearTimeout: () => {
          scheduled = null;
        },
      },
      TOUR_CLICK_SHIELD_MS,
    );
    assert.equal(delay, 400);
    for (const type of TOUR_CLICK_SHIELD_EVENTS) {
      assert.equal(listeners.has(type), true);
    }
    let prevented = false;
    let stopped = false;
    listeners.get("click")?.({
      preventDefault: () => {
        prevented = true;
      },
      stopPropagation: () => {
        stopped = true;
      },
    } as Event);
    assert.equal(prevented, true);
    assert.equal(stopped, true);
    scheduled?.();
    assert.equal(removed, true);
    assert.equal(listeners.size, 0);
    disarm();
    assert.match(tourUi, /armTourClickShield\(\)/);
    const welcome = readFileSync(new URL("../client/src/components/vote/WelcomeTour.tsx", import.meta.url), "utf8");
    assert.match(welcome, /armTourClickShield\(\)/);
  });
});

describe("card type tour request bus", () => {
  it("does not let the main tour replace an open card tour", () => {
    resetCardTypeTourBus();
    resetWelcomeTourBus();
    const started: string[] = [];
    const stop = subscribeTourRequest(() => {
      const source = takeTourRequest();
      if (source) started.push(source);
    });
    try {
      requestCardTypeTour("opinion");
      assert.equal(isCardTypeTourActive(), true);
      requestWelcomeTour("auto");
      requestWelcomeTour("footer");
      assert.deepEqual(started, []);
      assert.equal(isWelcomeTourActive(), false);
      setCardTypeTourActive(false);
      requestWelcomeTour("footer");
      assert.deepEqual(started, ["footer"]);
    } finally {
      stop();
      resetCardTypeTourBus();
      resetWelcomeTourBus();
    }

    assert.equal(tourUi.includes("if (welcomeActive) setRun(null)"), false);
    assert.match(tourUi, /setCardTypeTourActive\(true\)/);
    assert.match(tourUi, /setCardTypeTourActive\(false\)/);
    const auto = readFileSync(new URL("../client/src/hooks/useWelcomeTourAutostart.ts", import.meta.url), "utf8");
    const welcome = readFileSync(new URL("../client/src/lib/welcomeTour.ts", import.meta.url), "utf8");
    assert.match(auto, /isCardTypeTourActive\(\)/);
    assert.match(auto, /subscribeCardTypeTourActive/);
    assert.match(welcome, /if \(isCardTypeTourActive\(\)\) return/);
    const publish = votePage.slice(
      votePage.indexOf("publishVoteTourSection(activeSection)"),
      votePage.indexOf("publishVoteTourSection(activeSection)") + 80,
    );
    assert.equal(publish.includes('publishVoteTourSection("All")'), false);
  });

  it("delivers one opt-in request and does not keep it", () => {
    resetCardTypeTourBus();
    const seen: CardTypeTourKind[] = [];
    const stop = subscribeCardTypeTour(() => {
      const kind = takeCardTypeTourRequest();
      if (kind) seen.push(kind);
    });
    requestCardTypeTour("opinion");
    assert.deepEqual(seen, ["opinion"]);
    assert.equal(takeCardTypeTourRequest(), null);
    stop();
    requestCardTypeTour("rating");
    assert.equal(takeCardTypeTourRequest(), "rating");
    resetCardTypeTourBus();
  });
});
