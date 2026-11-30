import { useSyncExternalStore } from "react";
import { isCardTypeTourActive } from "@/lib/cardTypeTour";
import { suppressSwipeTipSeenAfterTour } from "@/lib/swipeTrial";
import { VOTE_FEED_RELEASE_MATCHUP } from "@/lib/voteMixedFeed";

/**
 * New-user welcome tour on the vote hub. Frontend only, once per device.
 *
 * Auto-start opens it once for a visitor with no ballot, after the feed
 * has settled and sat idle. The seen flag is written when it opens, and
 * again on Skip and Done. Checklist, menu, and footer replays still open
 * when asked. A practice tap is a local choice: it does not call a vote
 * API, the anon budget, credits, XP, or scoring.
 *
 * The checklist row "Vote on a card" can tick from the anonymous budget
 * (`used >= 1`) or from GET /api/me/votes. A tick blocks auto-start.
 * Replays do not read it.
 */

export const WELCOME_TOUR_SEEN_KEY = "voxdex_welcome_tour_seen";

export const WELCOME_TOUR_PENDING_KEY = "voxdex_welcome_tour_pending";

/** Set when a tour starts, until the next real vote is logged. */
export const WELCOME_TOUR_REAL_VOTE_PENDING_KEY = "voxdex_welcome_tour_real_vote_pending";

/** Set after tour_first_real_vote so a replay cannot log it again. */
export const WELCOME_TOUR_REAL_VOTE_LOGGED_KEY = "voxdex_welcome_tour_real_vote_logged";

/** sessionStorage timestamp. Tie and hesitation nudges stay quiet until it passes. */
export const WELCOME_TOUR_NUDGE_QUIET_KEY = "voxdex_welcome_tour_nudge_quiet_until";

export const WELCOME_TOUR_NUDGE_QUIET_MS = 60_000;

export const WELCOME_TOUR_CARD_ATTR = "data-welcome-tour-h2h";

/** How long to wait for a head-to-head card before the quick tour. */
export const PRACTICE_CARD_WAIT_MS = 2500;

export const TOUR_SOURCES = ["preview", "link", "replay", "auto", "checklist", "menu", "footer"] as const;

export type TourSource = (typeof TOUR_SOURCES)[number];

/** Values stored on `tour_started`. Older request names fold into these. */
export const TOUR_TELEMETRY_SOURCES = ["auto", "checklist", "menu", "footer", "replay"] as const;

export type TourTelemetrySource = (typeof TOUR_TELEMETRY_SOURCES)[number];

/** Idle time after the target card has settled, before auto-start opens. */
export const TOUR_AUTOSTART_IDLE_MS = 1500;

/** Same settle budget the spotlight uses before it paints a hole. */
export const TOUR_SETTLED_BUDGET_MS = 1600;

export const TOUR_SETTLED_FRAMES = 4;

export const PRACTICE_STEPS = ["practice_tap", "practice_reveal", "your_turn"] as const;

export const QUICK_TOUR_STEPS = ["categories", "predict", "rankings", "ready"] as const;

export const TOUR_STEPS = [...PRACTICE_STEPS, ...QUICK_TOUR_STEPS] as const;

export type TourStepId = (typeof TOUR_STEPS)[number];

export const PREDICT_NAV_TEST_IDS = ["nav-predict", "nav-predict-desktop"] as const;

export const RANKINGS_NAV_TEST_IDS = ["nav-rankings", "nav-rankings-desktop"] as const;

export const CATEGORY_BAND_TEST_ID = "vote-sticky-band";

export interface TourStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PracticeSplit {
  a: number;
  b: number;
}

export interface RunningTour {
  status: "running";
  source: TourSource;
  steps: readonly TourStepId[];
  index: number;
  side: "a" | "b" | null;
  split: PracticeSplit | null;
}

export type TourPhase =
  | { status: "idle" }
  | { status: "seeking"; source: TourSource }
  | RunningTour
  | { status: "done" };

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface BubblePlacement {
  top: number;
  left: number;
  width: number;
  side: "top" | "bottom";
}

const activeListeners = new Set<() => void>();
const requestListeners = new Set<() => void>();

let tourActive = false;
let queuedSource: TourSource | null = null;

export function isTourSource(value: unknown): value is TourSource {
  return typeof value === "string" && (TOUR_SOURCES as readonly string[]).includes(value);
}

export function tourTelemetrySource(source: TourSource): TourTelemetrySource {
  if (source === "auto") return "auto";
  if (source === "menu") return "menu";
  if (source === "footer") return "footer";
  if (source === "replay") return "replay";
  return "checklist";
}

/** A loaded yes/no, or unknown because the read has not settled or failed. */
export type LoadedVote = boolean | "unknown";

export interface TourAutoStartInput {
  /** `voxdex_welcome_tour_seen`. Opening, Skip, and completion set it. */
  seen?: boolean;
  /**
   * Checklist "Vote on a card" is ticked. True blocks auto-start.
   * Null and false are not a tick; other probes still have to be known.
   */
  hasPriorVote?: boolean | null;
  /** Device storage already has a ballot. Unknown when storage cannot be read. */
  localHasVote?: LoadedVote;
  /**
   * Signed-in GET /api/me/votes has a row. `skip` when the visitor is signed out.
   * Unknown while auth or the query has not settled, or the query failed.
   */
  signedInVotes?: boolean | "unknown" | "skip";
  /** GET /api/matchups/user-votes is a non-empty map. */
  matchupVotes?: LoadedVote;
  /** Anonymous budget `used >= 1`. An authenticated payload is a loaded false. */
  anonBudgetVote?: LoadedVote;
}

export type TourAutostartBlock = "seen" | "has_vote" | "data_unavailable";

export type TourAutostartDecision =
  | { start: true }
  | { start: false; reason: TourAutostartBlock };

/**
 * Auto-start only for a brand-new visitor. No argument fails closed.
 * A known ballot blocks even when another probe is still loading.
 * Any required probe that is missing or failed blocks with no start.
 */
export function decideTourAutostart(input: TourAutoStartInput = {}): TourAutostartDecision {
  if (input.seen) return { start: false, reason: "seen" };
  const local = input.localHasVote ?? "unknown";
  const signedIn = input.signedInVotes ?? "unknown";
  const matchup = input.matchupVotes ?? "unknown";
  const budget = input.anonBudgetVote ?? "unknown";
  if (
    input.hasPriorVote === true
    || local === true
    || signedIn === true
    || matchup === true
    || budget === true
  ) {
    return { start: false, reason: "has_vote" };
  }
  if (local === "unknown" || signedIn === "unknown" || matchup === "unknown" || budget === "unknown") {
    return { start: false, reason: "data_unavailable" };
  }
  return { start: true };
}

export function shouldAutoStartTour(input?: TourAutoStartInput): boolean {
  if (!input) return false;
  return decideTourAutostart(input).start;
}

export interface TourQuerySnapshot {
  status: "pending" | "success" | "error";
  fetchStatus: "fetching" | "paused" | "idle";
  data: unknown;
}

export interface TourAutostartGate {
  /** True while auth or a required query is still in flight. Do not log yet. */
  pending: boolean;
  signals: TourAutoStartInput;
}

function probeFromQuery(
  query: TourQuerySnapshot,
  read: (data: unknown) => LoadedVote,
): { pending: boolean; value: LoadedVote } {
  if (query.status === "success") return { pending: false, value: read(query.data) };
  if (query.status === "error") return { pending: false, value: "unknown" };
  return { pending: true, value: "unknown" };
}

/** Matchup user-votes payload. A non-object is unknown, not an empty ballot. */
export function matchupVotesFromPayload(data: unknown): LoadedVote {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "unknown";
  return Object.keys(data).length > 0;
}

/** Anonymous budget payload. Authenticated responses have no anon ballot. */
export function anonBudgetVoteFromPayload(data: unknown): LoadedVote {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "unknown";
  const row = data as { authenticated?: unknown; used?: unknown };
  if (row.authenticated === true) return false;
  if (row.authenticated === false && typeof row.used === "number" && Number.isFinite(row.used)) {
    return row.used >= 1;
  }
  return "unknown";
}

/** Signed-in votes list. A non-array is unknown, not proof the list is empty. */
export function signedInVotesFromPayload(data: unknown): LoadedVote {
  if (!Array.isArray(data)) return "unknown";
  return data.some((row) => row != null && typeof row === "object");
}

const EVER_VOTED_KEY = "authoridex-has-ever-voted";
const LIFETIME_VOTE_KEY = "voxdex_lifetime_vote_count";
const SESSION_VOTE_KEY = "voxdex_funnel_session_votes";

export interface ListableVoteStorage {
  getItem(key: string): string | null;
  readonly length: number;
  key(index: number): string | null;
}

/** Device ballots. A thrown read is unknown so auto-start fails closed. */
export function readLocalHasVote(
  local: ListableVoteStorage | null,
  session: Pick<TourStorage, "getItem"> | null,
): LoadedVote {
  try {
    if (session) {
      const sessionVotes = Number(session.getItem(SESSION_VOTE_KEY));
      if (Number.isFinite(sessionVotes) && sessionVotes >= 1) return true;
    }
  } catch {
    return "unknown";
  }
  if (!local) return "unknown";
  try {
    if (local.getItem(EVER_VOTED_KEY) === "1") return true;
    const lifetime = Number(local.getItem(LIFETIME_VOTE_KEY));
    if (Number.isFinite(lifetime) && lifetime >= 1) return true;
    for (let index = 0; index < local.length; index += 1) {
      const key = local.key(index);
      if (!key) continue;
      if (!key.startsWith("sentiment-vote-") && !key.startsWith("vote_")) continue;
      const value = local.getItem(key);
      if (value) return true;
    }
    return false;
  } catch {
    return "unknown";
  }
}

/**
 * Fold the queries the vote page already runs into auto-start signals.
 * This does not fetch. A known ballot wins over a query that is still loading.
 */
export function tourSignalsFromQueries(input: {
  seen: boolean;
  authPending: boolean;
  signedIn: boolean;
  localHasVote: LoadedVote;
  checklistTicked: boolean;
  matchupVotes: TourQuerySnapshot;
  anonBudget: TourQuerySnapshot;
  meVotes: TourQuerySnapshot;
}): TourAutostartGate {
  const matchup = probeFromQuery(input.matchupVotes, matchupVotesFromPayload);
  const budget = probeFromQuery(input.anonBudget, anonBudgetVoteFromPayload);
  const me = input.authPending
    ? { pending: true, value: "unknown" as const }
    : input.signedIn
      ? probeFromQuery(input.meVotes, signedInVotesFromPayload)
      : { pending: false, value: "skip" as const };
  const signals: TourAutoStartInput = {
    seen: input.seen,
    hasPriorVote: input.checklistTicked || me.value === true || (budget.value === true && !input.signedIn),
    localHasVote: input.localHasVote,
    signedInVotes: me.value,
    matchupVotes: matchup.value,
    anonBudgetVote: budget.value,
  };
  const decision = decideTourAutostart(signals);
  if (!decision.start && decision.reason !== "data_unavailable") {
    return { pending: false, signals };
  }
  const loading = input.authPending || matchup.pending || budget.pending || me.pending;
  return { pending: loading, signals };
}

export type AutostartMachine =
  | { status: "pending"; settled: boolean }
  | { status: "open" }
  | { status: "cancelled" };

export type AutostartEvent =
  | { type: "settled" }
  | { type: "idle_elapsed" }
  | { type: "scroll" | "tap" | "vote" | "menu" | "dialog" | "leave" };

/** Pending auto-start. Interaction cancels it. Idle only opens after settle. */
export function stepAutostart(state: AutostartMachine, event: AutostartEvent): AutostartMachine {
  if (state.status !== "pending") return state;
  if (event.type === "settled") return { status: "pending", settled: true };
  if (event.type === "idle_elapsed") return state.settled ? { status: "open" } : state;
  return { status: "cancelled" };
}

export interface TourPromptBlock {
  dialogOpen: boolean;
  helpChatOpen: boolean;
  firstVoteNudgeOpen: boolean;
  authSurface: boolean;
  quickVoteNudgeOpen: boolean;
}

/** Other first-visit or modal UI. Auto-start must not paint over these. */
export function tourBlockedByOtherPrompt(input: TourPromptBlock): boolean {
  return input.dialogOpen
    || input.helpChatOpen
    || input.firstVoteNudgeOpen
    || input.authSurface
    || input.quickVoteNudgeOpen;
}

export interface ProgrammaticScrollState {
  depth: number;
  until: number;
}

export function emptyProgrammaticScroll(): ProgrammaticScrollState {
  return { depth: 0, until: 0 };
}

/** Instant jumps settle in a frame. Smooth scrolls keep the flag until they finish. */
export function programmaticScrollHoldMs(behavior: unknown): number {
  return behavior === "smooth" ? 900 : 48;
}

export function programmaticScrollBehavior(args: readonly unknown[]): unknown {
  for (const arg of args) {
    if (arg && typeof arg === "object" && "behavior" in arg) {
      return (arg as { behavior?: unknown }).behavior;
    }
  }
  return undefined;
}

export function noteProgrammaticScroll(
  state: ProgrammaticScrollState,
  now: number,
  holdMs: number,
): ProgrammaticScrollState {
  return {
    depth: state.depth + 1,
    until: Math.max(state.until, now + Math.max(0, holdMs)),
  };
}

export function endProgrammaticScroll(state: ProgrammaticScrollState): ProgrammaticScrollState {
  return { depth: Math.max(0, state.depth - 1), until: state.until };
}

export function programmaticScrollActive(state: ProgrammaticScrollState, now: number): boolean {
  return state.depth > 0 || now < state.until;
}

/**
 * A user moved the page. Programmatic scrollTo / scrollBy / scrollIntoView
 * and sub-pixel noise do not count. A scrollbar drag is a user scroll.
 */
export function userScrollCancelsAutostart(input: {
  programmatic: boolean;
  deltaY: number;
}): boolean {
  if (input.programmatic) return false;
  return Math.abs(input.deltaY) >= 1;
}

/** Wheel and trackpad input, including a horizontal flick. */
export function wheelCancelsAutostart(deltaX: number, deltaY: number): boolean {
  return Math.abs(deltaX) >= 1 || Math.abs(deltaY) >= 1;
}

const TOUR_SKIP_SELECTOR = "[data-testid='welcome-tour-skip'], [data-welcome-tour-skip]";

/** True when the event is on Skip, including a text node inside the button. */
export function eventTargetsTourSkip(target: EventTarget | null): boolean {
  const el = elementFromTarget(target);
  if (!el || typeof el.closest !== "function") return false;
  return Boolean(el.closest(TOUR_SKIP_SELECTOR));
}

function elementFromTarget(target: EventTarget | null): { closest(selector: string): unknown } | null {
  if (!target || typeof target !== "object") return null;
  if (typeof Element !== "undefined" && target instanceof Element) return target;
  if (typeof Node !== "undefined" && target instanceof Node) return target.parentElement;
  if ("closest" in target && typeof (target as { closest?: unknown }).closest === "function") {
    return target as { closest(selector: string): unknown };
  }
  return null;
}

type ScrollHost = Window & {
  scrollTo: Window["scrollTo"];
  scrollBy: Window["scrollBy"];
};

/**
 * From the moment the vote hub mounts. User scrolls cancel a pending
 * auto-start. scrollTo, scrollBy, and scrollIntoView are marked so the
 * tour's own reveal and scroll restoration do not.
 */
export function bindAutostartScrollWatch(win: Window, onUserScroll: () => void): () => void {
  let state = emptyProgrammaticScroll();
  let lastY = win.scrollY;
  let fired = false;
  const fire = () => {
    if (fired) return;
    fired = true;
    onUserScroll();
  };
  const consider = () => {
    const nextY = win.scrollY;
    const deltaY = nextY - lastY;
    lastY = nextY;
    if (userScrollCancelsAutostart({
      programmatic: programmaticScrollActive(state, Date.now()),
      deltaY,
    })) {
      fire();
    }
  };
  const begin = (behavior: unknown) => {
    state = noteProgrammaticScroll(state, Date.now(), programmaticScrollHoldMs(behavior));
    const release = () => {
      state = endProgrammaticScroll(state);
    };
    win.setTimeout(release, 0);
  };

  const host = win as ScrollHost;
  const originalTo = host.scrollTo.bind(host);
  const originalBy = host.scrollBy.bind(host);
  const proto = typeof Element !== "undefined" ? Element.prototype : null;
  const originalInto = proto ? proto.scrollIntoView : null;

  const wrappedTo = function (this: Window, ...args: unknown[]) {
    begin(programmaticScrollBehavior(args));
    return originalTo.apply(this, args as never);
  } as Window["scrollTo"];
  const wrappedBy = function (this: Window, ...args: unknown[]) {
    begin(programmaticScrollBehavior(args));
    return originalBy.apply(this, args as never);
  } as Window["scrollBy"];
  const wrappedInto = function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
    begin(arg && typeof arg === "object" ? arg.behavior : undefined);
    return originalInto?.call(this, arg);
  };

  try {
    host.scrollTo = wrappedTo;
    host.scrollBy = wrappedBy;
    if (proto && originalInto) proto.scrollIntoView = wrappedInto;
  } catch {
    /* non-writable in this environment */
  }

  const onScroll = () => consider();
  const onWheel = (event: Event) => {
    if (!("deltaX" in event) || !("deltaY" in event)) return;
    const wheel = event as WheelEvent;
    if (wheelCancelsAutostart(Number(wheel.deltaX) || 0, Number(wheel.deltaY) || 0)) fire();
  };
  const onTouch = () => fire();
  win.addEventListener("scroll", onScroll, { capture: true, passive: true });
  win.addEventListener("wheel", onWheel, { capture: true, passive: true });
  win.addEventListener("touchmove", onTouch, { capture: true, passive: true });

  return () => {
    win.removeEventListener("scroll", onScroll, true);
    win.removeEventListener("wheel", onWheel, true);
    win.removeEventListener("touchmove", onTouch, true);
    try {
      if (host.scrollTo === wrappedTo) host.scrollTo = originalTo;
      if (host.scrollBy === wrappedBy) host.scrollBy = originalBy;
      if (proto && originalInto && proto.scrollIntoView === wrappedInto) proto.scrollIntoView = originalInto;
    } catch {
      /* already restored */
    }
  };
}

function readFlag(storage: Pick<TourStorage, "getItem">, key: string): boolean {
  try {
    return storage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(storage: Pick<TourStorage, "setItem">, key: string): void {
  try {
    storage.setItem(key, "1");
  } catch {
    /* private mode / quota */
  }
}

function clearFlag(storage: Pick<TourStorage, "removeItem">, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    /* private mode */
  }
}

export function readTourSeen(storage: Pick<TourStorage, "getItem">): boolean {
  return readFlag(storage, WELCOME_TOUR_SEEN_KEY);
}

/** Skip and completion both count as seen. */
export function writeTourSeen(storage: Pick<TourStorage, "setItem">): void {
  writeFlag(storage, WELCOME_TOUR_SEEN_KEY);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("voxdex-welcome-tour-seen"));
  }
}

/** Done, Skip, Escape, and unmount share this. Cards read it even if they mount later. */
export function writeTourNudgeQuiet(storage: Pick<TourStorage, "setItem">, now = Date.now()): void {
  try {
    storage.setItem(WELCOME_TOUR_NUDGE_QUIET_KEY, String(now + WELCOME_TOUR_NUDGE_QUIET_MS));
  } catch {
    /* private mode */
  }
}

/** Milliseconds-since-epoch when the quiet period ends, or 0 when it is not active. */
export function readTourNudgeQuietUntil(storage: Pick<TourStorage, "getItem">, now = Date.now()): number {
  try {
    const raw = storage.getItem(WELCOME_TOUR_NUDGE_QUIET_KEY);
    const until = raw ? Number(raw) : 0;
    if (!Number.isFinite(until) || until <= now) return 0;
    return until;
  } catch {
    return 0;
  }
}

export function writeTourPending(storage: Pick<TourStorage, "setItem">, source: TourSource): void {
  try {
    storage.setItem(WELCOME_TOUR_PENDING_KEY, source);
  } catch {
    /* private mode */
  }
}

export function readTourPending(storage: Pick<TourStorage, "getItem">): TourSource | null {
  try {
    const value = storage.getItem(WELCOME_TOUR_PENDING_KEY);
    return isTourSource(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearTourPending(storage: Pick<TourStorage, "removeItem">): void {
  clearFlag(storage, WELCOME_TOUR_PENDING_KEY);
}

/**
 * Arm the one-time real-vote event. A replay after it has been logged
 * does not arm it again.
 */
export function armTourRealVote(storage: TourStorage): void {
  if (readFlag(storage, WELCOME_TOUR_REAL_VOTE_LOGGED_KEY)) return;
  writeFlag(storage, WELCOME_TOUR_REAL_VOTE_PENDING_KEY);
}

/**
 * True the first time a real vote should log tour_first_real_vote.
 * Practice taps must not call this.
 */
export function consumeTourRealVote(storage: TourStorage): boolean {
  if (readFlag(storage, WELCOME_TOUR_REAL_VOTE_LOGGED_KEY)) return false;
  if (!readFlag(storage, WELCOME_TOUR_REAL_VOTE_PENDING_KEY)) return false;
  writeFlag(storage, WELCOME_TOUR_REAL_VOTE_LOGGED_KEY);
  clearFlag(storage, WELCOME_TOUR_REAL_VOTE_PENDING_KEY);
  return true;
}

export function stepsForTour(hasPracticeCard: boolean): readonly TourStepId[] {
  return hasPracticeCard ? TOUR_STEPS : QUICK_TOUR_STEPS;
}

export function seekTour(source: TourSource): TourPhase {
  return { status: "seeking", source };
}

/** Drop the practice steps when the feed has no head-to-head card. */
export function withoutPractice(phase: RunningTour): RunningTour {
  if (!phase.steps.includes("practice_tap")) return phase;
  return { ...phase, steps: QUICK_TOUR_STEPS, index: 0, side: null, split: null };
}

export function startRunning(source: TourSource, hasPracticeCard: boolean): RunningTour {
  return {
    status: "running",
    source,
    steps: stepsForTour(hasPracticeCard),
    index: 0,
    side: null,
    split: null,
  };
}

export function currentTourStep(phase: TourPhase): TourStepId | null {
  if (phase.status !== "running") return null;
  return phase.steps[phase.index] ?? null;
}

export function advanceTour(phase: RunningTour): RunningTour | { status: "done" } {
  const next = phase.index + 1;
  if (next >= phase.steps.length) return { status: "done" };
  return { ...phase, index: next };
}

export function tourNextLabel(step: TourStepId): "Next" | "Done" | null {
  if (step === "practice_tap") return null;
  if (step === "ready") return "Done";
  return "Next";
}

/** The closing line has no target. Fixed bottom-nav items are skipped in the caller. */
export function tourTargetScrolls(step: TourStepId): boolean {
  return step !== "ready";
}

export function stepSpotlights(step: TourStepId): boolean {
  return step !== "ready";
}

/**
 * True when less than half of the target (capped at a short band) sits in
 * the comfortable viewport. A sticky chip row already under the header does
 * not need a scroll.
 */
export function targetNeedsScroll(
  rect: { top: number; bottom: number; height: number },
  viewportHeight: number,
  topInset: number,
  bottomInset = 0,
): boolean {
  const visibleTop = topInset + 8;
  const visibleBottom = viewportHeight - bottomInset - 8;
  const overlap = Math.min(rect.bottom, visibleBottom) - Math.max(rect.top, visibleTop);
  return overlap < Math.min(Math.max(rect.height, 1), 56) * 0.5;
}

/**
 * Live feed percents only. Missing or non-finite values stay missing
 * so the reveal copy does not invent a split.
 */
export function readPracticeSplit(
  rawA: string | null | undefined,
  rawB: string | null | undefined,
): PracticeSplit | null {
  if (rawA == null || rawB == null) return null;
  const aText = rawA.trim();
  const bText = rawB.trim();
  if (!aText || !bText) return null;
  const a = Number(aText);
  const b = Number(bText);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return { a, b };
}

/** Dataset attributes for a VersusCard. Omitted when either percent is missing. */
export function practicePercentDataset(
  a: number | null | undefined,
  b: number | null | undefined,
): { "data-option-a-percent": string; "data-option-b-percent": string } | null {
  if (typeof a !== "number" || typeof b !== "number") return null;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return {
    "data-option-a-percent": String(a),
    "data-option-b-percent": String(b),
  };
}

/** The feed's number, unchanged. Whole values stay whole; nothing is rounded in. */
export function formatLivePercent(value: number): string {
  if (!Number.isFinite(value)) return "";
  return String(value);
}

/**
 * Two feed percents as whole numbers that add to 100. Largest-remainder
 * rounding of their share of the pair. Missing or non-finite inputs stay null.
 */
export function roundSplitTo100(a: number, b: number): { a: number; b: number } | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0) return null;
  const sum = a + b;
  if (sum <= 0) return { a: 0, b: 0 };
  const exact = [(a / sum) * 100, (b / sum) * 100];
  const floors = exact.map((value) => Math.floor(value));
  let left = 100 - (floors[0] + floors[1]);
  const order = exact
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((leftSide, rightSide) => rightSide.frac - leftSide.frac || leftSide.index - rightSide.index);
  for (const item of order) {
    if (left <= 0) break;
    floors[item.index] += 1;
    left -= 1;
  }
  return { a: floors[0], b: floors[1] };
}

export function practiceRevealCopy(split: PracticeSplit | null): string {
  const rounded = split ? roundSplitTo100(split.a, split.b) : null;
  if (!rounded) {
    return "That's the live split on this card. This practice tap was not saved.";
  }
  return `That's the live split: ${rounded.a}% and ${rounded.b}%. This practice tap was not saved.`;
}

export interface TourStepCopy {
  title: string;
  body: string;
}

export function tourStepCopy(step: TourStepId, split: PracticeSplit | null): TourStepCopy {
  switch (step) {
    case "practice_tap":
      return {
        title: "Tap who you think wins",
        body: "This is practice. Nothing is saved.",
      };
    case "practice_reveal":
      return { title: "Practice", body: practiceRevealCopy(split) };
    case "your_turn":
      return {
        title: "Now it's your turn",
        body: "Vote on any card when you want. That practice tap stayed on this screen.",
      };
    case "categories":
      return {
        title: "Category chips",
        body: "Filter the feed. This band stays with you as you scroll.",
      };
    case "predict":
      return { title: "Predict", body: "Call what happens next." };
    case "rankings":
      return { title: "Rankings", body: "See who is leading the influence index." };
    case "ready":
      return { title: "You're set", body: "Vote on a card whenever you like." };
  }
}

export function tourAnnouncement(step: TourStepId, split: PracticeSplit | null): string {
  const copy = tourStepCopy(step, split);
  return `${copy.title}. ${copy.body}`;
}

export function shouldSkipPractice(input: {
  cardFound: boolean;
  waitedMs: number;
  feedEmpty: boolean;
  waitMs?: number;
}): boolean {
  if (input.cardFound) return false;
  if (input.feedEmpty) return true;
  const wait = input.waitMs ?? PRACTICE_CARD_WAIT_MS;
  return input.waitedMs >= wait;
}

export function pickVisibleId(ids: readonly string[], isVisible: (id: string) => boolean): string | null {
  for (const id of ids) {
    if (isVisible(id)) return id;
  }
  return null;
}

/** Voted, not voted, or the ballot query has not answered yet. */
export type PracticeVoteState = "unvoted" | "voted" | "unknown";

/** `unvoted` uses a card with no ballot. `overlay` practices on a card without saving. */
export type PracticeTargetPath = "unvoted" | "overlay";

export interface PracticeCandidate {
  id: string;
  vote: PracticeVoteState;
}

export function readCardVote(value: string | null | undefined): PracticeVoteState {
  if (value === "voted" || value === "unvoted" || value === "unknown") return value;
  return "unknown";
}

/** Map a matchup ballot to the practice selector. Unknown until the query succeeds. */
export function practiceVoteState(
  userVote: string | null | undefined,
  known: boolean,
): PracticeVoteState {
  if (!known) return "unknown";
  return typeof userVote === "string" && userVote !== "" ? "voted" : "unvoted";
}

/**
 * First head-to-head in list order that has no vote.
 * When every card is voted, or none is confirmed unvoted, practice on the
 * first card without saving (`overlay`).
 */
export function pickPracticeTarget(
  cards: readonly PracticeCandidate[],
): { id: string; path: PracticeTargetPath } | null {
  if (cards.length === 0) return null;
  for (const card of cards) {
    if (card.vote === "unvoted") return { id: card.id, path: "unvoted" };
  }
  return { id: cards[0].id, path: "overlay" };
}

/** Replay from another page opens the vote hub. `/` and `/vote` are already there. */
export function tourReplayDestination(pathname: string): "/vote" | null {
  if (pathname === "/" || pathname === "/vote") return null;
  return "/vote";
}

export function readSafeAreaInsets(style: { getPropertyValue(name: string): string }): SafeAreaInsets {
  const read = (name: string) => {
    const raw = style.getPropertyValue(name).trim();
    const value = Number.parseFloat(raw);
    return Number.isFinite(value) ? value : 0;
  };
  return {
    top: read("--safe-area-inset-top"),
    right: read("--safe-area-inset-right"),
    bottom: read("--safe-area-inset-bottom"),
    left: read("--safe-area-inset-left"),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Place the bubble in the viewport, clear of safe-area insets.
 * A missing target centers it. Otherwise it sits above or below the target,
 * whichever has room, then clamps so it cannot slide under a notch or home bar.
 */
function overlapArea(
  bubble: { top: number; left: number; width: number; height: number },
  avoid: RectBox,
): number {
  const width = Math.min(bubble.left + bubble.width, avoid.left + avoid.width) - Math.max(bubble.left, avoid.left);
  const height = Math.min(bubble.top + bubble.height, avoid.top + avoid.height) - Math.max(bubble.top, avoid.top);
  if (width <= 0 || height <= 0) return 0;
  return width * height;
}

export function placeBubble(args: {
  target: RectBox | null;
  viewportWidth: number;
  viewportHeight: number;
  bubbleWidth: number;
  bubbleHeight: number;
  insets: SafeAreaInsets;
  gap?: number;
  /** Keep the bubble off this rectangle when another side has more room. */
  avoid?: RectBox | null;
}): BubblePlacement {
  const gap = args.gap ?? 12;
  const minLeft = args.insets.left + 8;
  const minTop = args.insets.top + 8;
  const width = Math.max(
    160,
    Math.min(args.bubbleWidth, args.viewportWidth - args.insets.left - args.insets.right - 16),
  );
  const maxLeft = Math.max(minLeft, args.viewportWidth - args.insets.right - 8 - width);
  const maxTop = Math.max(minTop, args.viewportHeight - args.insets.bottom - 8 - args.bubbleHeight);

  if (!args.target) {
    return {
      top: clamp((args.viewportHeight - args.bubbleHeight) / 2, minTop, maxTop),
      left: clamp((args.viewportWidth - width) / 2, minLeft, maxLeft),
      width,
      side: "bottom",
    };
  }

  const left = clamp(args.target.left + args.target.width / 2 - width / 2, minLeft, maxLeft);
  const belowTop = args.target.top + args.target.height + gap;
  const aboveTop = args.target.top - gap - args.bubbleHeight;
  const roomBelow = args.viewportHeight - args.insets.bottom - 8 - belowTop;
  const roomAbove = args.target.top - gap - (args.insets.top + 8);
  let side: "top" | "bottom" =
    roomBelow >= args.bubbleHeight || roomBelow >= roomAbove ? "bottom" : "top";
  let top = clamp(side === "bottom" ? belowTop : aboveTop, minTop, maxTop);
  if (args.avoid) {
    const chosen = { top, left, width, height: args.bubbleHeight };
    const otherSide: "top" | "bottom" = side === "bottom" ? "top" : "bottom";
    const otherTop = clamp(otherSide === "bottom" ? belowTop : aboveTop, minTop, maxTop);
    const other = { top: otherTop, left, width, height: args.bubbleHeight };
    if (overlapArea(other, args.avoid) < overlapArea(chosen, args.avoid)) {
      side = otherSide;
      top = otherTop;
    }
  }
  return { top, left, width, side };
}

export function rectNeedsScroll(
  rect: { top: number; bottom: number },
  viewportHeight: number,
  topInset: number,
): boolean {
  return rect.top < topInset + 72 || rect.bottom > viewportHeight - 16;
}

/**
 * Block user scrolling without changing overflow or position. Setting
 * overflow:hidden pulls sticky headers and the chip band back to their
 * in-flow positions, which hides them when the page is scrolled.
 */
export function lockDocumentScroll(doc: Document): () => void {
  const blockPointer = (event: Event) => {
    const target = event.target;
    if (target instanceof Element && target.closest("[data-tour-allow-scroll]")) return;
    event.preventDefault();
  };
  const blockKeys = (event: Event) => {
    if (!(event instanceof KeyboardEvent)) return;
    const scrolls = event.key === " " || event.key === "PageUp" || event.key === "PageDown"
      || event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "Home" || event.key === "End";
    if (!scrolls) return;
    const target = event.target;
    if (target instanceof Element && target.closest("button, a, input, textarea, [data-tour-allow-scroll]")) return;
    event.preventDefault();
  };
  doc.addEventListener("wheel", blockPointer, { passive: false });
  doc.addEventListener("touchmove", blockPointer, { passive: false });
  doc.addEventListener("keydown", blockKeys);

  return () => {
    doc.removeEventListener("wheel", blockPointer);
    doc.removeEventListener("touchmove", blockPointer);
    doc.removeEventListener("keydown", blockKeys);
  };
}

function settledBox(node: HTMLElement | null): RectBox | null {
  if (!node) return null;
  const box = node.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return null;
  return { top: box.top, left: box.left, width: box.width, height: box.height };
}

function sameSettledBox(a: RectBox | null, b: RectBox | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return Math.abs(a.top - b.top) < 0.5
    && Math.abs(a.left - b.left) < 0.5
    && Math.abs(a.width - b.width) < 0.5
    && Math.abs(a.height - b.height) < 0.5;
}

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

/**
 * The spotlight and auto-start share this. The rect must sit still for
 * several frames. Resize and intersection reset that count when the feed
 * spacer, an image, or a swapped virtualized node moves the target.
 */
export async function waitForSettledNode(
  measureNode: () => HTMLElement | null,
  cancelled?: () => boolean,
): Promise<RectBox | null> {
  let last = settledBox(measureNode());
  let stable = 0;
  let dirty = false;
  const mark = () => {
    dirty = true;
  };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(mark) : null;
  const io = typeof IntersectionObserver !== "undefined"
    ? new IntersectionObserver(mark, { threshold: [0, 0.25, 0.5, 0.75, 1] })
    : null;
  let watching: HTMLElement | null = null;
  const watch = (node: HTMLElement | null) => {
    if (node === watching) return;
    ro?.disconnect();
    io?.disconnect();
    watching = node;
    if (!node) return;
    ro?.observe(node);
    if (node.parentElement) ro?.observe(node.parentElement);
    const feed = node.closest("[data-testid='vote-mixed-feed']");
    if (feed instanceof HTMLElement) ro?.observe(feed);
    io?.observe(node);
  };
  watch(measureNode());
  const started = performance.now();
  while (performance.now() - started < TOUR_SETTLED_BUDGET_MS && stable < TOUR_SETTLED_FRAMES) {
    if (cancelled?.()) break;
    await nextPaint();
    if (cancelled?.()) break;
    const node = measureNode();
    if (node !== watching) {
      watch(node);
      dirty = true;
    }
    const next = settledBox(node);
    if (dirty) {
      dirty = false;
      stable = 0;
      last = next;
      continue;
    }
    stable = sameSettledBox(last, next) && next ? stable + 1 : 0;
    last = next;
  }
  ro?.disconnect();
  io?.disconnect();
  return cancelled?.() ? null : last;
}

function browserSession(): TourStorage | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

export function tourNudgeQuietUntil(now = Date.now()): number {
  const session = browserSession();
  if (!session) return 0;
  return readTourNudgeQuietUntil(session, now);
}

export function isTourNudgeQuiet(now = Date.now()): boolean {
  return tourNudgeQuietUntil(now) > 0;
}

export function isWelcomeTourActive(): boolean {
  return tourActive;
}

/**
 * Set synchronously in requestWelcomeTour, before React paints the overlay.
 * The settle window used to leave the real card clickable, so VersusCard
 * reached useMatchupVotes and POSTed /api/matchups/:id/vote.
 */
let votesBlocked = false;
let practiceHandler: ((side: "a" | "b") => void) | null = null;
let practiceTargetId: string | null = null;
let practiceOverlayId: string | null = null;
let practiceCandidates: readonly PracticeCandidate[] | null = null;
const practiceListeners = new Set<() => void>();
let guardNode: HTMLElement | null = null;
let removePointerBlock: (() => void) | null = null;

export function isTourVoteBlocked(): boolean {
  return votesBlocked;
}

function emitPractice(): void {
  for (const listener of practiceListeners) listener();
}

function sameCandidates(
  left: readonly PracticeCandidate[] | null,
  right: readonly PracticeCandidate[] | null,
): boolean {
  if (left === right) return true;
  if (!left || !right || left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (left[index].id !== right[index].id || left[index].vote !== right[index].vote) return false;
  }
  return true;
}

/**
 * Ordered head-to-head cards for the surface that is on screen.
 * Null until the vote page knows whether the list is still loading.
 */
export function publishPracticeCandidates(cards: readonly PracticeCandidate[] | null): void {
  if (sameCandidates(practiceCandidates, cards)) return;
  practiceCandidates = cards ? cards.map((card) => ({ ...card })) : null;
}

export function readPracticeCandidates(): readonly PracticeCandidate[] | null {
  return practiceCandidates;
}

export function subscribeTourPractice(listener: () => void): () => void {
  practiceListeners.add(listener);
  return () => {
    practiceListeners.delete(listener);
  };
}

export function readTourPracticeTargetId(): string | null {
  return practiceTargetId;
}

/** The mounted card the scroll, settle, and live hole should follow. */
export function setTourPracticeTarget(id: string | null): void {
  if (practiceTargetId === id) return;
  practiceTargetId = id;
  emitPractice();
}

export function tourPracticeIgnoresVote(matchupId: string): boolean {
  return practiceOverlayId != null && practiceOverlayId === matchupId;
}

/**
 * Paint this card as if it had no ballot. Practice taps stay local.
 * The real vote hooks stay blocked for the whole tour.
 */
export function setTourPracticeOverlay(id: string | null): void {
  if (practiceOverlayId === id) return;
  practiceOverlayId = id;
  emitPractice();
}

export function clearTourPracticeSelection(): void {
  const changed = practiceTargetId !== null || practiceOverlayId !== null;
  practiceTargetId = null;
  practiceOverlayId = null;
  if (changed) emitPractice();
}

export function useTourPracticeTargetId(): string | null {
  return useSyncExternalStore(subscribeTourPractice, readTourPracticeTargetId, () => null);
}

export function useTourPracticeOverlay(matchupId: string): boolean {
  return useSyncExternalStore(
    subscribeTourPractice,
    () => tourPracticeIgnoresVote(matchupId),
    () => false,
  );
}

function onGuardedPointerUp(event: Event): void {
  if (!practiceHandler || !guardNode) return;
  event.preventDefault();
  event.stopPropagation();
  const rect = guardNode.getBoundingClientRect();
  const x = "clientX" in event ? Number((event as PointerEvent).clientX) : rect.left;
  practiceHandler(x < rect.left + rect.width / 2 ? "a" : "b");
}

function onGuardedClick(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}

/** Re-bind when the virtualized feed replaces the head-to-head node. */
export function bindTourPracticeGuard(node: HTMLElement | null): void {
  if (guardNode === node) return;
  if (guardNode) {
    guardNode.removeEventListener("pointerup", onGuardedPointerUp, true);
    guardNode.removeEventListener("click", onGuardedClick, true);
  }
  guardNode = node;
  if (!guardNode) return;
  guardNode.addEventListener("pointerup", onGuardedPointerUp, true);
  guardNode.addEventListener("click", onGuardedClick, true);
}

export function setTourPracticeHandler(handler: ((side: "a" | "b") => void) | null): void {
  practiceHandler = handler;
}

function clearPracticeGuard(): void {
  bindTourPracticeGuard(null);
}

function blockFeedPointer(event: Event): void {
  if (eventTargetsTourSkip(event.target)) return;
  const el = event.target instanceof Element ? event.target : null;
  if (el?.closest("[data-welcome-tour-overlay]")) return;
  // The practice listener has to be installed before a card tap is let
  // through. Otherwise the document blocker eats pointerdown and the
  // later card listener never sees a complete gesture.
  if (practiceHandler && guardNode && el && guardNode.contains(el)) return;
  event.preventDefault();
  event.stopPropagation();
}

function armVoteBlock(): void {
  votesBlocked = true;
  if (removePointerBlock || typeof document === "undefined") return;
  document.addEventListener("pointerdown", blockFeedPointer, true);
  document.addEventListener("pointerup", blockFeedPointer, true);
  document.addEventListener("click", blockFeedPointer, true);
  removePointerBlock = () => {
    document.removeEventListener("pointerdown", blockFeedPointer, true);
    document.removeEventListener("pointerup", blockFeedPointer, true);
    document.removeEventListener("click", blockFeedPointer, true);
    removePointerBlock = null;
  };
}

function clearVoteBlock(): void {
  votesBlocked = false;
  clearPracticeGuard();
  removePointerBlock?.();
}

const nudgeResetListeners = new Set<() => void>();

/** Cards listen so Done, Skip, Escape, and unmount clear tie / hesitation state. */
export function subscribeNudgeReset(listener: () => void): () => void {
  nudgeResetListeners.add(listener);
  return () => {
    nudgeResetListeners.delete(listener);
  };
}

export function resetTourCardState(): void {
  if (typeof document !== "undefined") {
    document.querySelectorAll("[data-welcome-tour-h2h]").forEach((node) => {
      node.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
      node.dispatchEvent(new PointerEvent("pointerleave", { bubbles: true }));
    });
  }
  for (const listener of nudgeResetListeners) listener();
}

export function setWelcomeTourActive(next: boolean): void {
  if (next) armVoteBlock();
  else {
    clearVoteBlock();
    clearTourPracticeSelection();
  }
  if (tourActive === next) return;
  tourActive = next;
  if (typeof document !== "undefined") {
    if (next) document.documentElement.dataset.welcomeTour = "on";
    else delete document.documentElement.dataset.welcomeTour;
  }
  if (!next) {
    const session = browserSession();
    if (session) writeTourNudgeQuiet(session);
    suppressSwipeTipSeenAfterTour();
    resetTourCardState();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(VOTE_FEED_RELEASE_MATCHUP));
    }
  }
  for (const listener of activeListeners) listener();
}

export function useWelcomeTourActive(): boolean {
  return useSyncExternalStore(subscribeWelcomeTourActive, isWelcomeTourActive, () => false);
}

export function subscribeWelcomeTourActive(listener: () => void): () => void {
  activeListeners.add(listener);
  return () => {
    activeListeners.delete(listener);
  };
}

export function subscribeTourRequest(listener: () => void): () => void {
  requestListeners.add(listener);
  return () => {
    requestListeners.delete(listener);
  };
}

/**
 * Queue a tour. Listeners run before the vote blocker so the host can
 * attach the practice handler first. A later /vote mount reads session storage.
 */
export function requestWelcomeTour(source: TourSource): void {
  // An open card tour keeps the screen. Queuing this tour used to paint
  // the main walkthrough over it a moment later.
  if (isCardTypeTourActive()) return;
  queuedSource = source;
  const session = browserSession();
  if (session) writeTourPending(session, source);
  for (const listener of requestListeners) listener();
  armVoteBlock();
}

export function takeTourRequest(): TourSource | null {
  const memory = queuedSource;
  queuedSource = null;
  const session = browserSession();
  const stored = session ? readTourPending(session) : null;
  if (session) clearTourPending(session);
  return memory ?? stored;
}

/** Test hook. Production code goes through request and take. */
export function resetWelcomeTourBus(): void {
  queuedSource = null;
  tourActive = false;
  clearVoteBlock();
  setTourPracticeHandler(null);
  clearTourPracticeSelection();
  practiceCandidates = null;
  activeListeners.clear();
  requestListeners.clear();
}
