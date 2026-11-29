export type MatchupNeutralVoteOption = "option_a" | "option_b" | "neutral";

interface StoredMatchupNeutralVotes {
  votesByMatchupId: Record<string, MatchupNeutralVoteOption>;
  behavioralReminderUsed: boolean;
}

const INITIAL_MORPH_LIFETIME_KEY = "voxdex_matchup_neutral_morph_lifetime_count";
const SESSION_MORPH_IDS_KEY = "voxdex_matchup_neutral_morph_session_ids";
const SESSION_MORPH_COUNT_KEY = "voxdex_matchup_neutral_morph_session_count";
const SESSION_REMINDER_ACTIVE_KEY = "voxdex_matchup_neutral_reminder_session_active";
const SESSION_REMINDER_MORPH_COUNT_KEY = "voxdex_matchup_neutral_reminder_morph_session_count";
/**
 * Recorded matchup picks. A stored `"neutral"` value retires the hint bubble
 * even if `NEUTRAL_HINT_RETIRED_KEY` was cleared, until this blob is edited too.
 */
export const MATCHUP_NEUTRAL_VOTE_STATS_KEY = "voxdex_matchup_neutral_vote_stats_v1";

/**
 * "Can't decide? Tap VS to stay neutral" — how often the bubble may appear.
 *
 * - Show it on the first head-to-head the user actually sees. The show is
 *   written only after the rendered bubble has stayed fully on screen for
 *   NEUTRAL_HINT_VISIBLE_DWELL_MS. A fast swipe, the welcome tour, and the
 *   post-tour quiet period defer it and do not write the show.
 * - After that, at most once per browser session, and only once this cooldown
 *   has passed since the bubble was last shown.
 * - A neutral VS tap retires the bubble permanently.
 * - Swiping to another card in the same session never shows it again.
 *
 * Last-shown time and the retired flag are localStorage. The once-per-session
 * latch is sessionStorage (`NEUTRAL_HINT_SESSION_KEY`), so a tab that stays
 * open past the cooldown still does not show the bubble on every swipe.
 *
 * Reset while testing (then reload):
 *   localStorage.removeItem("voxdex_matchup_neutral_hint_last_shown_at")
 *   localStorage.removeItem("voxdex_matchup_neutral_hint_retired")
 *   sessionStorage.removeItem("voxdex_matchup_neutral_hint_session_shown")
 * If a neutral tap is already stored, also remove
 * "voxdex_matchup_neutral_vote_stats_v1" (or delete its neutral entries).
 */
export const NEUTRAL_HINT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/**
 * How long the rendered bubble must stay fully inside the viewport before
 * the show is stored. Anything that hides it before this — the tour, the
 * quiet period, a swipe — drops the attempt and leaves the cap unused.
 */
export const NEUTRAL_HINT_VISIBLE_DWELL_MS = 1500;

export const NEUTRAL_HINT_LAST_SHOWN_KEY = "voxdex_matchup_neutral_hint_last_shown_at";
export const NEUTRAL_HINT_RETIRED_KEY = "voxdex_matchup_neutral_hint_retired";
export const NEUTRAL_HINT_SESSION_KEY = "voxdex_matchup_neutral_hint_session_shown";

/** Lifetime cap spreads the education phase across ~3 sessions instead of one. */
const LIFETIME_MORPH_LIMIT = 9;
const SESSION_MORPH_LIMIT = 3;
const REMINDER_MORPH_LIMIT = 2;
const BEHAVIORAL_REMINDER_MIN_VOTES = 15;

/** Relaxed caps for mobile where scroll/dwell education needs higher frequency. */
const MOBILE_LIFETIME_MORPH_LIMIT = 20;
const MOBILE_SESSION_MORPH_LIMIT = 10;

/**
 * Per-card session bookkeeping for the mobile Tie? re-entry path.
 * The hint bubble does not use this cap — see NEUTRAL_HINT_COOLDOWN_MS.
 */
const SESSION_HESITATION_IDS_KEY = "voxdex_matchup_neutral_hesitation_session_ids";
const SESSION_HESITATION_COUNT_KEY = "voxdex_matchup_neutral_hesitation_session_count";
const HESITATION_NUDGE_LIMIT = 2;
const MOBILE_HESITATION_NUDGE_LIMIT = 10;

function getLifetimeMorphLimit(isMobile = false): number {
  return isMobile ? MOBILE_LIFETIME_MORPH_LIMIT : LIFETIME_MORPH_LIMIT;
}

function getSessionMorphLimit(isMobile = false): number {
  return isMobile ? MOBILE_SESSION_MORPH_LIMIT : SESSION_MORPH_LIMIT;
}

function getHesitationNudgeLimit(isMobile = false): number {
  return isMobile ? MOBILE_HESITATION_NUDGE_LIMIT : HESITATION_NUDGE_LIMIT;
}

/**
 * Single-morph lock: while one card's VS button is morphing, other visible
 * cards must not consume budget (they may morph on a later view entry).
 * Covers the 2s hold plus both crossfades with a little buffer.
 */
const MORPH_LOCK_MS = 2600;
let morphLockUntil = 0;

function getLocalStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

function getSessionStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage;
}

function readNumber(storage: Storage | null, key: string): number {
  if (!storage) return 0;
  try {
    const value = Number(storage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeNumber(storage: Storage | null, key: string, value: number): void {
  if (!storage) return;
  try {
    storage.setItem(key, String(value));
  } catch {
    /* Storage is optional in private browsing. */
  }
}

function readFlag(storage: Storage | null, key: string): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(storage: Storage | null, key: string, on: boolean): void {
  if (!storage) return;
  try {
    if (on) storage.setItem(key, "1");
    else storage.removeItem(key);
  } catch {
    /* Storage is optional in private browsing. */
  }
}

function readStringSet(storage: Storage | null, key: string): Set<string> {
  if (!storage) return new Set();
  try {
    const parsed = JSON.parse(storage.getItem(key) ?? "[]");
    return new Set(
      Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [],
    );
  } catch {
    return new Set();
  }
}

function writeStringSet(storage: Storage | null, key: string, value: Set<string>): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify([...value]));
  } catch {
    /* Storage is optional in private browsing. */
  }
}

function isMatchupNeutralVoteOption(value: unknown): value is MatchupNeutralVoteOption {
  return value === "option_a" || value === "option_b" || value === "neutral";
}

function readStoredVotes(storage: Storage | null): StoredMatchupNeutralVotes {
  const fallback: StoredMatchupNeutralVotes = {
    votesByMatchupId: {},
    behavioralReminderUsed: false,
  };

  if (!storage) return fallback;

  try {
    const parsed = JSON.parse(storage.getItem(MATCHUP_NEUTRAL_VOTE_STATS_KEY) ?? "{}") as unknown;
    if (!parsed || typeof parsed !== "object") return fallback;

    const raw = parsed as {
      votesByMatchupId?: unknown;
      behavioralReminderUsed?: unknown;
    };
    const entries =
      raw.votesByMatchupId && typeof raw.votesByMatchupId === "object"
        ? Object.entries(raw.votesByMatchupId as Record<string, unknown>)
        : [];

    return {
      votesByMatchupId: Object.fromEntries(
        entries.filter((entry): entry is [string, MatchupNeutralVoteOption] =>
          typeof entry[0] === "string" && isMatchupNeutralVoteOption(entry[1]),
        ),
      ),
      behavioralReminderUsed: raw.behavioralReminderUsed === true,
    };
  } catch {
    return fallback;
  }
}

/**
 * In-memory state, hydrated from local/session storage once and written
 * through on mutation. Nudge checks fire from timers and intersection
 * callbacks, so they must never re-parse JSON blobs per call.
 */
interface NudgeCache {
  lifetimeMorphCount: number;
  sessionMorphCount: number;
  sessionMorphIds: Set<string>;
  reminderActive: boolean;
  reminderMorphCount: number;
  hesitationCount: number;
  hesitationIds: Set<string>;
  neutralHintLastShownAt: number;
  neutralHintRetired: boolean;
  neutralHintShownThisSession: boolean;
  voteStats: StoredMatchupNeutralVotes;
  sessionGuaranteedShimmerIds: Set<string>;
}

let cache: NudgeCache | null = null;

function getCache(): NudgeCache {
  if (cache) return cache;

  const local = getLocalStorage();
  const session = getSessionStorage();
  const voteStats = readStoredVotes(local);
  const retiredFromVotes = voteStatsIncludeNeutral(voteStats);
  const neutralHintRetired = readFlag(local, NEUTRAL_HINT_RETIRED_KEY) || retiredFromVotes;

  cache = {
    lifetimeMorphCount: readNumber(local, INITIAL_MORPH_LIFETIME_KEY),
    sessionMorphCount: readNumber(session, SESSION_MORPH_COUNT_KEY),
    sessionMorphIds: readStringSet(session, SESSION_MORPH_IDS_KEY),
    reminderActive: readNumber(session, SESSION_REMINDER_ACTIVE_KEY) > 0,
    reminderMorphCount: readNumber(session, SESSION_REMINDER_MORPH_COUNT_KEY),
    hesitationCount: readNumber(session, SESSION_HESITATION_COUNT_KEY),
    hesitationIds: readStringSet(session, SESSION_HESITATION_IDS_KEY),
    neutralHintLastShownAt: readNumber(local, NEUTRAL_HINT_LAST_SHOWN_KEY),
    neutralHintRetired,
    neutralHintShownThisSession: readFlag(session, NEUTRAL_HINT_SESSION_KEY),
    voteStats,
    sessionGuaranteedShimmerIds: new Set(),
  };

  // A neutral tap recorded before this flag existed still retires the bubble,
  // and removing that vote later must not bring the bubble back.
  if (neutralHintRetired && !readFlag(local, NEUTRAL_HINT_RETIRED_KEY)) {
    writeFlag(local, NEUTRAL_HINT_RETIRED_KEY, true);
  }

  return cache;
}

function persistVoteStats(state: NudgeCache): void {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(MATCHUP_NEUTRAL_VOTE_STATS_KEY, JSON.stringify(state.voteStats));
  } catch {
    /* Storage is optional in private browsing. */
  }
}

function canUseBehavioralReminder(state: NudgeCache): boolean {
  if (state.voteStats.behavioralReminderUsed) return false;
  const votes = Object.values(state.voteStats.votesByMatchupId);
  return (
    votes.length >= BEHAVIORAL_REMINDER_MIN_VOTES &&
    !votes.some((vote) => vote === "neutral")
  );
}

function voteStatsIncludeNeutral(stats: StoredMatchupNeutralVotes): boolean {
  return Object.values(stats.votesByMatchupId).some((vote) => vote === "neutral");
}

function retireNeutralHint(state: NudgeCache): void {
  if (state.neutralHintRetired) return;
  state.neutralHintRetired = true;
  writeFlag(getLocalStorage(), NEUTRAL_HINT_RETIRED_KEY, true);
}

export function trackMatchupNeutralVote(
  matchupId: string,
  option: MatchupNeutralVoteOption,
): void {
  const state = getCache();
  state.voteStats.votesByMatchupId[matchupId] = option;
  if (option === "neutral") {
    state.voteStats.behavioralReminderUsed = true;
    retireNeutralHint(state);
  }
  persistVoteStats(state);
}

export function removeTrackedMatchupNeutralVote(matchupId: string): void {
  const state = getCache();
  if (!(matchupId in state.voteStats.votesByMatchupId)) return;
  delete state.voteStats.votesByMatchupId[matchupId];
  persistVoteStats(state);
}

/**
 * Pure in-memory eligibility check — no consumption, no storage access after
 * first hydration. Ignores the transient morph lock (the card may still morph
 * on a later view entry). Lets the hook skip all observer/timer work for
 * cards that can never morph this session.
 */
export function isMorphPossible(matchupId: string, isMobile = false): boolean {
  const state = getCache();
  if (state.sessionMorphIds.has(matchupId)) return false;
  const lifetimeLimit = getLifetimeMorphLimit(isMobile);
  const sessionLimit = getSessionMorphLimit(isMobile);
  if (state.lifetimeMorphCount < lifetimeLimit && state.sessionMorphCount < sessionLimit) {
    return true;
  }
  return (
    (state.reminderActive || canUseBehavioralReminder(state)) &&
    state.reminderMorphCount < REMINDER_MORPH_LIMIT
  );
}

export interface NeutralHintFrequency {
  /** User has tapped VS to vote neutral. */
  retired: boolean;
  /** Epoch ms of the last bubble show. 0 means it has never been shown. */
  lastShownAt: number;
  /** Already shown during this browser tab session. */
  shownThisSession: boolean;
}

/** Whether the hint bubble may appear at `now`. Does not record a show. */
export function shouldShowNeutralHint(state: NeutralHintFrequency, now: number): boolean {
  if (state.retired || state.shownThisSession) return false;
  if (!(state.lastShownAt > 0)) return true;
  return now - state.lastShownAt >= NEUTRAL_HINT_COOLDOWN_MS;
}

function neutralHintFrequency(state: NudgeCache): NeutralHintFrequency {
  return {
    retired: state.neutralHintRetired,
    lastShownAt: state.neutralHintLastShownAt,
    shownThisSession: state.neutralHintShownThisSession,
  };
}

/** True when this card is allowed to show the hint bubble. */
export function isNeutralHintEligible(now = Date.now()): boolean {
  return shouldShowNeutralHint(neutralHintFrequency(getCache()), now);
}

/**
 * Record one bubble show if the frequency cap allows it.
 * Callers must already know the bubble was rendered and on screen.
 * Prefer beginNeutralHint + commitNeutralHint so a hidden attempt does not write.
 */
export function consumeNeutralHint(now = Date.now()): boolean {
  const state = getCache();
  if (!shouldShowNeutralHint(neutralHintFrequency(state), now)) return false;
  state.neutralHintLastShownAt = now;
  state.neutralHintShownThisSession = true;
  writeNumber(getLocalStorage(), NEUTRAL_HINT_LAST_SHOWN_KEY, now);
  writeFlag(getSessionStorage(), NEUTRAL_HINT_SESSION_KEY, true);
  return true;
}

/** In-memory claim while a bubble is attempting to become visible. Not stored. */
let hintHoldId: string | null = null;

export type NeutralHintHold = "ok" | "ineligible" | "busy";

/** Claim the one in-flight bubble. Does not write localStorage or sessionStorage. */
export function beginNeutralHint(matchupId: string, now = Date.now()): NeutralHintHold {
  if (!isNeutralHintEligible(now)) return "ineligible";
  if (hintHoldId && hintHoldId !== matchupId) return "busy";
  hintHoldId = matchupId;
  return "ok";
}

/** Drop the claim when the bubble never became visible. */
export function releaseNeutralHint(matchupId: string): void {
  if (hintHoldId === matchupId) hintHoldId = null;
}

/**
 * Store the show only for the card that is currently holding it.
 * A released or never-begun attempt writes nothing.
 */
export function commitNeutralHint(matchupId: string, now = Date.now()): boolean {
  if (hintHoldId !== matchupId) return false;
  hintHoldId = null;
  return consumeNeutralHint(now);
}

export interface NeutralHintRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

/** The bubble box is fully inside the viewport, not merely intersecting it. */
export function neutralHintRectOnScreen(
  rect: NeutralHintRect,
  viewport: { width: number; height: number },
): boolean {
  if (!(rect.width > 0) || !(rect.height > 0)) return false;
  if (!(viewport.width > 0) || !(viewport.height > 0)) return false;
  return rect.top >= 0 && rect.left >= 0 && rect.bottom <= viewport.height && rect.right <= viewport.width;
}

export interface NeutralHintCommitInput {
  held: boolean;
  rendered: boolean;
  onScreen: boolean;
  /** Welcome tour, or the quiet period after it. Defers; does not record. */
  deferred: boolean;
  dwellMet: boolean;
}

/** Persist only after a real, unobstructed view that lasted the dwell. */
export function shouldCommitNeutralHint(input: NeutralHintCommitInput): boolean {
  return input.held && input.rendered && input.onScreen && !input.deferred && input.dwellMet;
}

/** Tour and the post-tour quiet period hide the bubble. Neither one records a show. */
export function neutralHintDeferred(input: { tourActive: boolean; nudgeQuiet: boolean }): boolean {
  return input.tourActive || input.nudgeQuiet;
}

/** Test-only. The next read hydrates from storage again. */
export function resetMatchupNeutralNudgeForTests(): void {
  cache = null;
  morphLockUntil = 0;
  hintHoldId = null;
}

/** Pure in-memory check for the mobile Tie? re-entry bookkeeping. Not the bubble cap. */
export function isHesitationPossible(matchupId: string, isMobile = false): boolean {
  const state = getCache();
  return !state.hesitationIds.has(matchupId) && state.hesitationCount < getHesitationNudgeLimit(isMobile);
}

/** Advances the Tie? re-entry counter. Does not decide whether the bubble paints. */
export function consumeMatchupNeutralHesitation(matchupId: string, isMobile = false): boolean {
  const state = getCache();
  if (state.hesitationIds.has(matchupId)) return false;
  if (state.hesitationCount >= getHesitationNudgeLimit(isMobile)) return false;

  const session = getSessionStorage();
  state.hesitationCount += 1;
  state.hesitationIds.add(matchupId);
  writeNumber(session, SESSION_HESITATION_COUNT_KEY, state.hesitationCount);
  writeStringSet(session, SESSION_HESITATION_IDS_KEY, state.hesitationIds);
  return true;
}

/** Whether this card has received its guaranteed-once shimmer this session. */
export function hasGuaranteedShimmer(matchupId: string): boolean {
  return getCache().sessionGuaranteedShimmerIds.has(matchupId);
}

/** Mark guaranteed shimmer as shown for this card this session. */
export function markGuaranteedShimmer(matchupId: string): void {
  getCache().sessionGuaranteedShimmerIds.add(matchupId);
}

export function consumeMatchupNeutralMorph(matchupId: string, isMobile = false): boolean {
  // Another card is mid-morph: skip WITHOUT consuming budget or marking this
  // card as seen, so it may still morph on a later view entry.
  if (Date.now() < morphLockUntil) return false;

  const state = getCache();
  if (state.sessionMorphIds.has(matchupId)) return false;

  const session = getSessionStorage();
  const lifetimeLimit = getLifetimeMorphLimit(isMobile);
  const sessionLimit = getSessionMorphLimit(isMobile);

  if (state.lifetimeMorphCount < lifetimeLimit && state.sessionMorphCount < sessionLimit) {
    state.lifetimeMorphCount += 1;
    state.sessionMorphCount += 1;
    state.sessionMorphIds.add(matchupId);
    writeNumber(getLocalStorage(), INITIAL_MORPH_LIFETIME_KEY, state.lifetimeMorphCount);
    writeNumber(session, SESSION_MORPH_COUNT_KEY, state.sessionMorphCount);
    writeStringSet(session, SESSION_MORPH_IDS_KEY, state.sessionMorphIds);
    morphLockUntil = Date.now() + MORPH_LOCK_MS;
    return true;
  }

  if (
    (state.reminderActive || canUseBehavioralReminder(state)) &&
    state.reminderMorphCount < REMINDER_MORPH_LIMIT
  ) {
    if (!state.reminderActive) {
      state.reminderActive = true;
      state.voteStats.behavioralReminderUsed = true;
      persistVoteStats(state);
      writeNumber(session, SESSION_REMINDER_ACTIVE_KEY, 1);
    }
    state.reminderMorphCount += 1;
    state.sessionMorphIds.add(matchupId);
    writeNumber(session, SESSION_REMINDER_MORPH_COUNT_KEY, state.reminderMorphCount);
    writeStringSet(session, SESSION_MORPH_IDS_KEY, state.sessionMorphIds);
    morphLockUntil = Date.now() + MORPH_LOCK_MS;
    return true;
  }

  return false;
}

