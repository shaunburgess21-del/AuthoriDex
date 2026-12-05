/**
 * Sentiment-poll option labels are display-only.
 * Stored keys stay agree | neutral | disagree.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  LEGACY_SENTIMENT_POLL_OPTIONS_PHRASE,
  SENTIMENT_POLL_CHOICES,
  SENTIMENT_POLL_CHOICE_COLOR,
  SENTIMENT_POLL_NEUTRAL_COLOR,
  getSentimentPollChoiceColor,
  getSentimentPollChoiceLabel,
  mapLegacySentimentPollOptionsPhrase,
  sentimentPollOptionsPhrase,
  sentimentPollResultsSpokenSplit,
  sentimentPollScreenReaderDescription,
} from "../shared/lib/sentiment-poll-choice";
import { sentimentDocumentDescription } from "../shared/sentiment-poll-og";
import { choiceCrowdLine, sentimentCrowdLine } from "../client/src/lib/crowdLine";
import { myVoteCrowdCopy } from "../client/src/lib/myVoteCrowd";
import { buildVoteActionDisplay } from "../shared/lib/vote-action-display";
import { buildVoteDisplay } from "../shared/lib/credit-history-display";
import { FALLBACK_HELP_RATES, renderRatesArticle } from "../server/help/rates";
import { VOTE_SECTION_CUE_LABELS } from "../client/src/lib/voteMixedFeed";

test("maps stored sentiment choices to Yes / Not sure / No", () => {
  assert.deepEqual(SENTIMENT_POLL_CHOICES, ["agree", "neutral", "disagree"]);
  assert.equal(getSentimentPollChoiceLabel("agree"), "Yes");
  assert.equal(getSentimentPollChoiceLabel("neutral"), "Not sure");
  assert.equal(getSentimentPollChoiceLabel("disagree"), "No");
  assert.equal(getSentimentPollChoiceLabel("support"), "Yes");
  assert.equal(getSentimentPollChoiceLabel("oppose"), "No");
  assert.equal(getSentimentPollChoiceLabel("approve"), "Yes");
  assert.equal(getSentimentPollChoiceLabel("disapprove"), "No");
  assert.equal(getSentimentPollChoiceLabel("  AGREE "), "Yes");
  assert.equal(getSentimentPollChoiceLabel(null), "");
  assert.equal(getSentimentPollChoiceLabel(""), "");
});

test("keeps Yes green and No red, and themes Not sure", () => {
  assert.equal(SENTIMENT_POLL_CHOICE_COLOR.agree, "#00C853");
  assert.equal(SENTIMENT_POLL_CHOICE_COLOR.disagree, "#FF0000");
  assert.equal(SENTIMENT_POLL_CHOICE_COLOR.neutral, SENTIMENT_POLL_NEUTRAL_COLOR);
  assert.equal(getSentimentPollChoiceColor("agree"), "#00C853");
  assert.equal(getSentimentPollChoiceColor("disagree"), "#FF0000");
  assert.equal(getSentimentPollChoiceColor("neutral"), "hsl(var(--sentiment-choice-neutral))");
  assert.equal(getSentimentPollChoiceColor("support"), "#00C853");

  const css = readFileSync(new URL("../client/src/index.css", import.meta.url), "utf8");
  const light = css.slice(0, css.indexOf(".dark {"));
  const dark = css.slice(css.indexOf(".dark {"));
  assert.match(light, /--sentiment-choice-neutral:\s*215 19\.3% 34\.5%/);
  assert.match(dark, /--sentiment-choice-neutral:\s*0 0% 100%/);
  assert.equal(light.includes("--sentiment-choice-neutral: 0 0% 100%"), false);
});

test("option list phrase follows the label map and leaves the section chip alone", () => {
  assert.equal(sentimentPollOptionsPhrase(), "Yes, Not sure, or No");
  assert.equal(
    mapLegacySentimentPollOptionsPhrase(LEGACY_SENTIMENT_POLL_OPTIONS_PHRASE),
    "Yes, Not sure, or No",
  );
  assert.equal(
    mapLegacySentimentPollOptionsPhrase(
      `${LEGACY_SENTIMENT_POLL_OPTIONS_PHRASE} on a sentiment poll`,
    ),
    "Yes, Not sure, or No on a sentiment poll",
  );
  assert.equal(
    mapLegacySentimentPollOptionsPhrase("Agree? = Sentiment Polls"),
    "Agree? = Sentiment Polls",
  );
  assert.equal(
    mapLegacySentimentPollOptionsPhrase("Yes or No? = Sentiment Polls"),
    "Yes or No? = Sentiment Polls",
  );
  assert.equal(VOTE_SECTION_CUE_LABELS["Sentiment Polls"], "Yes or No?");
});

test("past votes render the new labels from both current and legacy display words", () => {
  assert.equal(
    myVoteCrowdCopy({ voteType: "trending_poll", crowdPercent: 40, choiceLabel: "Yes" }),
    "You and 40% said yes",
  );
  assert.equal(
    myVoteCrowdCopy({ voteType: "trending_poll", crowdPercent: 12, choiceLabel: "Not sure" }),
    "You and 12% said not sure",
  );
  assert.equal(
    myVoteCrowdCopy({ voteType: "trending_poll", crowdPercent: 7, choiceLabel: "No" }),
    "You and 7% said no",
  );
  assert.equal(
    myVoteCrowdCopy({ voteType: "trending_poll", crowdPercent: 40, choiceLabel: "Agree" }),
    "You and 40% said yes",
  );
  assert.equal(
    myVoteCrowdCopy({ voteType: "trending_poll", crowdPercent: 12, choiceLabel: "Neutral" }),
    "You and 12% said not sure",
  );
  assert.equal(
    myVoteCrowdCopy({ voteType: "trending_poll", crowdPercent: 7, choiceLabel: "Disagree" }),
    "You and 7% said no",
  );
});

test("activity and credit history use the display label, not the stored key", () => {
  const activity = buildVoteActionDisplay(
    {
      voteType: "trending_poll",
      actionKind: "create",
      targetId: "poll-1",
      nextValue: "neutral",
    },
    { pollHeadline: "Is the sequel better?" },
  );
  assert.equal(activity.displayTitle, "Is the sequel better? (Not sure)");

  const credit = buildVoteDisplay(
    { voteType: "trending_poll", entityId: "poll-1", choice: "disagree" },
    { pollHeadline: "Was it worth it?" },
  );
  assert.equal(credit.displayTitle, "Was it worth it? (No)");
});

test("help rates remap the stored XP description without needing a migration", () => {
  const remapped = renderRatesArticle({
    ...FALLBACK_HELP_RATES,
    xp: FALLBACK_HELP_RATES.xp.map((row) =>
      row.key === "vote_sentiment"
        ? { ...row, description: LEGACY_SENTIMENT_POLL_OPTIONS_PHRASE + " on a sentiment poll" }
        : row,
    ),
  });
  assert.match(remapped, /Yes, Not sure, or No on a sentiment poll/);
  assert.equal(remapped.includes(LEGACY_SENTIMENT_POLL_OPTIONS_PHRASE), false);
});

test("sentiment crowd line uses the display label and matchups keep agreed", () => {
  const sentiment = [
    { key: "agree", percent: 70 },
    { key: "neutral", percent: 10 },
    { key: "disagree", percent: 20 },
  ];
  assert.equal(sentimentCrowdLine(sentiment, "disagree")?.text, "20% also said No");
  assert.equal(sentimentCrowdLine(sentiment, "agree")?.text, "You're with the majority (70%)");
  assert.equal(sentimentCrowdLine(sentiment, "neutral")?.text, "10% also said Not sure");

  const matchup = choiceCrowdLine(
    [
      { key: "option_a", percent: 78 },
      { key: "option_b", percent: 22 },
    ],
    "option_b",
  );
  assert.equal(matchup?.text, "Only 22% agreed with you");
});

test("poll screen-reader split and OG description use Yes / Not sure / No", () => {
  const input = {
    subjectText: "Was it worth it?",
    agreePercent: 61,
    neutralPercent: 9,
    disagreePercent: 30,
    totalVotes: 100,
  };
  assert.equal(
    sentimentPollResultsSpokenSplit(input),
    "Yes 61% · Not sure 9% · No 30%",
  );
  assert.equal(
    sentimentPollScreenReaderDescription(input),
    "Was it worth it? Yes 61% · Not sure 9% · No 30%.",
  );
  assert.equal(
    sentimentDocumentDescription(input),
    "Was it worth it? Yes 61% · Not sure 9% · No 30%.",
  );
  assert.equal(
    sentimentDocumentDescription({ subjectText: "Was it worth it?", totalVotes: 0 }),
    "Was it worth it?",
  );
});

test("voice-balance chart and poll detail wire the display labels", () => {
  const votes = readFileSync(
    new URL("../client/src/pages/me/VotesPage.tsx", import.meta.url),
    "utf8",
  );
  assert.match(votes, /label: getSentimentPollChoiceLabel\("agree"\)/);
  assert.match(votes, /label: getSentimentPollChoiceLabel\("disagree"\)/);
  assert.match(votes, /label: getSentimentPollChoiceLabel\("neutral"\)/);
  assert.match(votes, /How often you say Yes, No, or Not sure/);
  assert.equal(votes.includes("cheer, challenge, or stay neutral"), false);
  assert.equal(votes.includes('label: "Agree"'), false);
  assert.equal(votes.includes('label: "Disagree"'), false);

  const insights = readFileSync(
    new URL("../client/src/components/insights/VoteTab.tsx", import.meta.url),
    "utf8",
  );
  assert.match(insights, /Sentiment polls with the closest Yes-vs-No split\./);
  assert.equal(insights.includes("agree-vs-disagree"), false);

  const poll = readFileSync(
    new URL("../client/src/pages/PollDetailPage.tsx", import.meta.url),
    "utf8",
  );
  assert.match(poll, /sentimentPollResultsSpokenSplit/);
  assert.match(poll, /sentimentPollScreenReaderDescription/);
  assert.match(poll, /socialDescription:/);
  assert.match(poll, /sentimentCrowdLine/);
  assert.equal(poll.includes("choiceCrowdLine"), false);
  assert.match(poll, /text-sentiment-neutral/);
  assert.equal(poll.includes("border border-white/40 text-white"), false);

  const badge = readFileSync(
    new URL("../client/src/components/VoteLabel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(badge, /getSentimentPollChoiceColor\(label\.choice\)/);

  const card = readFileSync(
    new URL("../client/src/components/sentiment/DiscourseCard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(card, /sentimentCrowdLine/);
  assert.equal(card.includes("choiceCrowdLine"), false);

  const matchup = readFileSync(
    new URL("../client/src/components/matchups/VersusCard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(matchup, /choiceCrowdLine/);
  assert.equal(matchup.includes("sentimentCrowdLine"), false);
});

test("result labels cannot wrap onto a second line", () => {
  const bars = readFileSync(
    new URL("../client/src/components/sentiment/SentimentPollResultsBars.tsx", import.meta.url),
    "utf8",
  );
  assert.match(bars, /w-14 shrink-0 self-center whitespace-nowrap text-\[11px\]/);

  const card = readFileSync(
    new URL("../client/src/components/sentiment/DiscourseCard.tsx", import.meta.url),
    "utf8",
  );
  assert.match(card, /w-\[4\.5rem\] whitespace-nowrap text-sm font-medium/);

  const profile = readFileSync(
    new URL("../client/src/pages/PersonDetailPage.tsx", import.meta.url),
    "utf8",
  );
  assert.match(profile, /w-\[4\.5rem\] shrink-0 font-medium whitespace-nowrap/);
});
