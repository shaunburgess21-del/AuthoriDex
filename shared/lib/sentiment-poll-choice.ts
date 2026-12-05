/**
 * Single source of truth for Sentiment Poll (trending_poll) choice vocabulary.
 *
 * Stored values: agree | neutral | disagree
 * Display labels: Yes | Not sure | No
 *
 * The stored keys never change. Every user-facing option name should come
 * from getSentimentPollChoiceLabel (or sentimentPollOptionsPhrase for the
 * three-way list). Legacy support/oppose are accepted by
 * normalizeSentimentChoice for safety during/after the rename migration.
 */

export type SentimentPollChoice = "agree" | "neutral" | "disagree";

export const SENTIMENT_POLL_CHOICES: readonly SentimentPollChoice[] = [
  "agree",
  "neutral",
  "disagree",
] as const;

export const SENTIMENT_POLL_CHOICE_LABEL: Record<SentimentPollChoice, string> = {
  agree: "Yes",
  neutral: "Not sure",
  disagree: "No",
};

/** Old option list, still stored in xp_actions.description. Display-only remap. */
export const LEGACY_SENTIMENT_POLL_OPTIONS_PHRASE = "Agree, Neutral, or Disagree";

/** "Yes, Not sure, or No" — derived from the label map so copy cannot drift. */
export function sentimentPollOptionsPhrase(): string {
  const labels = SENTIMENT_POLL_CHOICE_LABEL;
  return `${labels.agree}, ${labels.neutral}, or ${labels.disagree}`;
}

/**
 * Rewrite the old three-way list inside user-facing copy.
 * Leaves every other word alone, including the "Yes or No?" section chip.
 */
export function mapLegacySentimentPollOptionsPhrase(text: string): string {
  if (!text.includes(LEGACY_SENTIMENT_POLL_OPTIONS_PHRASE)) return text;
  return text.split(LEGACY_SENTIMENT_POLL_OPTIONS_PHRASE).join(sentimentPollOptionsPhrase());
}

/**
 * Not sure text and icon colour.
 * Light mode is slate-600 (#475569) and dark mode is #FFFFFF.
 * The channels live on --sentiment-choice-neutral in client/src/index.css
 * so every inline style and `text-sentiment-neutral` class follows the theme.
 * Yes stays #00C853 and No stays #FF0000 in both themes.
 *
 * Share-card SVG has no stylesheet, so it paints SENTIMENT_POLL_NEUTRAL_ON_DARK
 * (the same white the token resolves to in dark mode).
 */
export const SENTIMENT_POLL_NEUTRAL_COLOR = "hsl(var(--sentiment-choice-neutral))";

/** Not sure on a dark surface that cannot read the theme token. */
export const SENTIMENT_POLL_NEUTRAL_ON_DARK = "#FFFFFF";

export const SENTIMENT_POLL_CHOICE_COLOR: Record<SentimentPollChoice, string> = {
  agree: "#00C853",
  neutral: SENTIMENT_POLL_NEUTRAL_COLOR,
  disagree: "#FF0000",
};

/** Map legacy support/oppose (and current agree/disagree) to canonical choice. */
export function normalizeSentimentChoice(
  raw: string | null | undefined,
): SentimentPollChoice | null {
  if (!raw || typeof raw !== "string") return null;
  const c = raw.trim().toLowerCase();
  if (c === "agree" || c === "support" || c === "approve") return "agree";
  if (c === "disagree" || c === "oppose" || c === "disapprove") return "disagree";
  if (c === "neutral") return "neutral";
  return null;
}

export function isSentimentPollChoice(value: unknown): value is SentimentPollChoice {
  return value === "agree" || value === "neutral" || value === "disagree";
}

export function getSentimentPollChoiceLabel(choice: string | null | undefined): string {
  const normalized = normalizeSentimentChoice(choice);
  if (normalized) return SENTIMENT_POLL_CHOICE_LABEL[normalized];
  if (!choice || !choice.trim()) return "";
  const trimmed = choice.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

export function getSentimentPollChoiceColor(choice: string | null | undefined): string {
  const normalized = normalizeSentimentChoice(choice);
  if (normalized) return SENTIMENT_POLL_CHOICE_COLOR[normalized];
  return "#FFFFFF";
}

/** "Yes 61% · Not sure 9% · No 30%" for screen readers and the share-card description. */
export function sentimentPollResultsSpokenSplit(input: {
  agreePercent: number;
  neutralPercent: number;
  disagreePercent: number;
}): string {
  return [
    `${getSentimentPollChoiceLabel("agree")} ${input.agreePercent}%`,
    `${getSentimentPollChoiceLabel("neutral")} ${input.neutralPercent}%`,
    `${getSentimentPollChoiceLabel("disagree")} ${input.disagreePercent}%`,
  ].join(" · ");
}

/**
 * Document description a screen reader can announce on the poll page.
 * Same shape as the OG description, with the display labels.
 */
export function sentimentPollScreenReaderDescription(input: {
  subjectText?: string | null;
  description?: string | null;
  agreePercent?: number | null;
  neutralPercent?: number | null;
  disagreePercent?: number | null;
  totalVotes?: number | null;
}): string {
  const text = (input.subjectText || input.description || "").trim();
  const base = text || "Cast your vote on VoxDex.";
  const votes = input.totalVotes ?? 0;
  if (votes <= 0) return base;
  const agree = input.agreePercent ?? 0;
  const neutral = input.neutralPercent ?? 0;
  const disagree = input.disagreePercent ?? 0;
  if (agree + neutral + disagree <= 0) return base;
  return `${base} ${sentimentPollResultsSpokenSplit({
    agreePercent: agree,
    neutralPercent: neutral,
    disagreePercent: disagree,
  })}.`;
}
