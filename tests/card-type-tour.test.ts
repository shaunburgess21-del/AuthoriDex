import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  CARD_TOUR_ROLES,
  CARD_TYPE_TOUR_KINDS,
  CARD_TYPE_TOUR_LABEL,
  cardTypeTourAnnouncement,
  cardTypeTourForSection,
  cardTypeTourNextLabel,
  cardTypeTourPlan,
  cardTypeTourSteps,
  placeAnchoredPanel,
  placeBubbleClearOfPanel,
  requestCardTypeTour,
  resetCardTypeTourBus,
  subscribeCardTypeTour,
  takeCardTypeTourRequest,
  type CardTypeTourKind,
} from "../client/src/lib/cardTypeTour";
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
    assert.equal(below.top, 236);

    const above = placeAnchoredPanel({
      anchor: { top: 700, left: 300, width: 72, height: 40 },
      viewportWidth: 390,
      viewportHeight: 844,
      panelWidth: 224,
      panelHeight: 188,
      topInset: 128,
    });
    assert.equal(above.top, 504);
    assert.equal(above.left, 158);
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

describe("card type tour request bus", () => {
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
