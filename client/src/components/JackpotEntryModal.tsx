import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from "react";
import { useLocation } from "wouter";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PersonAvatar } from "@/components/PersonAvatar";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";
import { Crown, Check, X, Loader2, Lock, TicketCheck, HelpCircle, Gift, ArrowRight } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { RULES_CONTENT, RulesExplainer } from "@/components/predict/RulesContent";
import { MarketCycleStrip } from "@/components/predict/MarketCycleStrip";
import { getClosedMarketMessage } from "@/lib/marketClosedMessaging";
import { useIsMobile } from "@/hooks/use-mobile";
import { useReferralModal } from "@/components/referral/ReferralModalProvider";
import { useXpBurst } from "@/components/XpBurstProvider";
import { ChevronDown } from "lucide-react";
import type { TrendingPerson } from "@shared/schema";
import { formatVox, voxWord } from "@/lib/currency";
import { CREDIT_ACTIONS } from "@shared/credit-config";
import { useIdempotencyKey } from "@/lib/useIdempotencyKey";
import { hapticSuccess } from "@/lib/haptic";
import { VoxText } from "@/components/VoxText";
import { VoxMark } from "@/components/VoxMark";


// Referral reward derives from credit-config so the out-of-Vox nudge
// tracks the real award amount (same pattern as ReferAFriendCard).
const REFERRAL_REWARD =
  CREDIT_ACTIONS.find((a) => a.key === "referral_completed")
    ?.proposedCredits ?? 0;

interface JackpotEntry {
  betId: string;
  predictedScore: number;
  placedAt: string;
}

interface JackpotEntryModalProps {
  open: boolean;
  onClose: () => void;
  person: TrendingPerson;
  marketId: string | null;
  userCredits: number;
  bettingCutoff: string | null;
  /** Sunday 23:59 UTC resolution time so the cycle strip can show "Results …". */
  resolveAt?: string | null;
  isCutoffPassed: boolean;
}

const JACKPOT_TICKET_COST = 100;

// Recharts is a heavy dependency and the panel is only reachable once this
// modal is open, so keep it out of the Predict page's initial bundle.
const JackpotScoreHistory = lazy(() =>
  import("@/components/predict/JackpotScoreHistory").then((m) => ({
    default: m.JackpotScoreHistory,
  })),
);

function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

export function JackpotEntryModal({
  open,
  onClose,
  person,
  marketId,
  userCredits,
  bettingCutoff,
  resolveAt,
  isCutoffPassed,
}: JackpotEntryModalProps) {
  const { session, loading, refreshProfile, isLoggedIn } = useAuth();
  const [, setLocation] = useLocation();
  const { open: openReferralModal } = useReferralModal();
  const queryClient = useQueryClient();
  const { trigger: triggerXpBurst } = useXpBurst();
  const [scoreInput, setScoreInput] = useState("");
  const [availabilityStatus, setAvailabilityStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [suggestions, setSuggestions] = useState<number[]>([]);
  const [showSuccess, setShowSuccess] = useState(false);
  const [lastPrediction, setLastPrediction] = useState<number | null>(null);
  const [showAllEntries, setShowAllEntries] = useState(false);
  const isMobile = useIsMobile();

  const parsedScore = useMemo(() => {
    const cleaned = scoreInput.replace(/,/g, "");
    const num = parseInt(cleaned, 10);
    return isNaN(num) || num <= 0 ? null : num;
  }, [scoreInput]);

  // Settlement reads `fameIndex` off the closing snapshot (see
  // `getCloseSnapshot`), so show that rather than `trendScore` — the two track
  // each other to within a point, but this is the number being graded.
  const displayScore = useMemo(() => {
    const fame = person.fameIndex;
    return typeof fame === "number" && fame > 0 ? fame : Math.round(person.trendScore);
  }, [person.fameIndex, person.trendScore]);

  // One key per (market, score) intent: a network-failure retry with the
  // same score replays server-side instead of double-charging; changing
  // the score is a new intent and gets a fresh key.
  const idempotencyKey = useIdempotencyKey(open && parsedScore != null, [
    marketId,
    parsedScore,
  ]);

  const isAuthReady = !!session?.access_token && !loading;
  const closedMarketMessage = useMemo(() => {
    return getClosedMarketMessage({
      bettingCutoff,
    });
  }, [bettingCutoff]);

  const { data: takenData } = useQuery({
    // Auth-scoped cache key: use a stable flag (isAuthReady) rather than the
    // raw access_token. Including the token makes the cache churn on every
    // token refresh and leaks it into React DevTools/cache snapshots.
    queryKey: ["/api/native-markets", marketId, "jackpot-taken-numbers", isAuthReady],
    queryFn: async () => {
      if (!marketId) return { takenNumbers: [] };
      const sb = await getSupabase();
      const { data: { session: currentSession } } = await sb.auth.getSession();
      const headers: Record<string, string> = {};
      if (currentSession?.access_token) headers["Authorization"] = `Bearer ${currentSession.access_token}`;
      const res = await fetch(`/api/native-markets/${marketId}/jackpot-taken-numbers`, {
        headers,
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Failed to load taken numbers: ${res.status}`);
      return res.json();
    },
    enabled: open && !!marketId && isAuthReady,
    refetchInterval: 30000,
  });

  const { data: userEntries, refetch: refetchEntries } = useQuery({
    queryKey: ["/api/native-markets", marketId, "jackpot-entries", isAuthReady],
    queryFn: async () => {
      if (!marketId) return { entries: [], totalPool: 0, totalEntries: 0 };
      const sb = await getSupabase();
      const { data: { session } } = await sb.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;
      const res = await fetch(`/api/native-markets/${marketId}/jackpot-entries`, { headers, credentials: "include" });
      if (!res.ok) throw new Error(`Failed to load entries: ${res.status}`);
      return res.json();
    },
    enabled: open && !!marketId && isAuthReady,
  });

  const takenNumbers = useMemo(() => new Set<number>(takenData?.takenNumbers || []), [takenData]);

  useEffect(() => {
    if (!parsedScore || !open) {
      setAvailabilityStatus("idle");
      setSuggestions([]);
      return;
    }
    setAvailabilityStatus("checking");
    const timeout = setTimeout(() => {
      if (takenNumbers.has(parsedScore)) {
        setAvailabilityStatus("taken");
        const nearby: number[] = [];
        for (const offset of [1, -1, 2, -2, 5, -5, 10, -10]) {
          const candidate = parsedScore + offset;
          if (candidate > 0 && !takenNumbers.has(candidate)) {
            nearby.push(candidate);
            if (nearby.length >= 3) break;
          }
        }
        setSuggestions(nearby);
      } else {
        setAvailabilityStatus("available");
        setSuggestions([]);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [parsedScore, takenNumbers, open]);

  const betMutation = useMutation({
    mutationFn: async (predictedScore: number) => {
      const sb = await getSupabase();
      const { data: { session } } = await sb.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;
      if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

      const res = await fetch(`/api/native-markets/${marketId}/jackpot-bet`, {
        method: "POST",
        headers,
        body: JSON.stringify({ predictedScore }),
        credentials: "include",
      });

      const data = await res.json();
      if (!res.ok) {
        const err: any = new Error(data.message || "Failed to place entry");
        err.code = data.error;
        err.suggestions = data.suggestions;
        throw err;
      }
      return data;
    },
    onSuccess: (data) => {
      hapticSuccess();
      setLastPrediction(data.predictedScore);
      setShowSuccess(true);
      setScoreInput("");
      setAvailabilityStatus("idle");
      setSuggestions([]);
      queryClient.invalidateQueries({ queryKey: ["/api/native-markets", marketId, "jackpot-taken-numbers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/native-markets", marketId, "jackpot-entries"] });
      // Profile/Vox balance lives in AuthContext, not in a React Query
      // cache — the previous `["/api/user/profile"]` invalidation did
      // nothing. Pull a fresh profile so the user's balance reflects
      // the ticket cost.
      refreshProfile().catch((err) => console.warn("[JackpotEntryModal] refreshProfile failed", err));
      if (data?.xp?.xpAwarded) {
        triggerXpBurst(data.xp.xpAwarded, undefined, data.xp.reason);
      }
    },
    onError: (error: any) => {
      if (error.code === "NUMBER_TAKEN") {
        setAvailabilityStatus("taken");
        if (error.suggestions?.length) setSuggestions(error.suggestions);
        queryClient.invalidateQueries({ queryKey: ["/api/native-markets", marketId, "jackpot-taken-numbers"] });
        return;
      }
      toast.error("Entry failed", { description: error.message || "Could not save your Community Prize entry" });
    },
  });

  const handleSubmit = () => {
    if (!parsedScore || !marketId || availabilityStatus === "taken") return;
    betMutation.mutate(parsedScore);
  };

  const handleScoreChange = (value: string) => {
    const digits = value.replace(/[^0-9]/g, "");
    if (digits === "") {
      setScoreInput("");
      return;
    }
    const num = parseInt(digits, 10);
    setScoreInput(formatNumber(num));
  };

  const handleClose = useCallback(() => {
    setShowSuccess(false);
    setLastPrediction(null);
    setScoreInput("");
    setAvailabilityStatus("idle");
    onClose();
  }, [onClose]);

  const handleEnterAnother = () => {
    setShowSuccess(false);
    setLastPrediction(null);
    setScoreInput("");
    setAvailabilityStatus("idle");
  };

  const canSubmit = parsedScore && marketId && availabilityStatus === "available" && userCredits >= JACKPOT_TICKET_COST && !betMutation.isPending && !isCutoffPassed;

  const existingEntries = userEntries?.entries || [];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      {/* DialogContent is a fixed centred grid with no height cap, so the
          score-history panel can push the form past a short viewport. Scope the
          scroll to this modal rather than changing the shared primitive. */}
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-amber-500" />
            Community Prize Entry
            <Popover>
              <PopoverTrigger asChild>
                <button className="ml-auto inline-flex items-center justify-center rounded-full h-6 w-6 hover:bg-muted transition-colors" aria-label="How the Community Prize works">
                  <HelpCircle className="h-4 w-4 text-amber-500/60" />
                </button>
              </PopoverTrigger>
              {/* onWheel: Radix Dialog wraps its content in
                  react-remove-scroll, which preventDefaults wheel
                  events on anything outside its allowed scroll
                  tree. PopoverContent is portaled to <body>, so it
                  falls outside that tree and native wheel scroll is
                  blocked — only the scrollbar drag works. We
                  manually advance scrollTop here so the wheel still
                  scrolls the rules content even though the native
                  scroll is suppressed. */}
              <PopoverContent
                className="w-80 max-h-[70vh] overflow-y-auto"
                side="bottom"
                align="end"
                onWheel={(e) => {
                  e.currentTarget.scrollTop += e.deltaY;
                }}
              >
                <RulesExplainer {...RULES_CONTENT.jackpot} />
              </PopoverContent>
            </Popover>
          </DialogTitle>
          <DialogDescription>
            Closest guess to {person.name}'s closing Trend Score wins
          </DialogDescription>
        </DialogHeader>

        {!marketId ? (
          <div className="text-center py-6">
            <Crown className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="font-semibold mb-1">No Community Prize Available</p>
            <p className="text-sm text-muted-foreground">
              There is no active Community Prize for {person.name} this week. Check back soon!
            </p>
          </div>
        ) : isCutoffPassed ? (
          <div className="text-center py-6">
            <Lock className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
            <p className="font-semibold mb-1">{closedMarketMessage.title}</p>
            <div className="text-sm text-muted-foreground mb-4 space-y-2">
              {closedMarketMessage.lines.map((line, idx) => (
                <p key={`jackpot-closed-line-${idx}`}>{line}</p>
              ))}
            </div>
            {existingEntries.length > 0 && (
              <div className="mt-4 p-3 rounded-lg bg-amber-500/5 border border-amber-500/20">
                <p className="text-xs font-medium text-amber-500 mb-2">Your predictions</p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {existingEntries.map((e: JackpotEntry) => (
                    <Badge key={e.betId} variant="outline" className="border-amber-500/40 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 font-mono">
                      {formatNumber(e.predictedScore)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : showSuccess && lastPrediction ? (
          <div className="text-center py-4">
            <div className="w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center mx-auto mb-4">
              <TicketCheck className="h-8 w-8 text-green-500" />
            </div>
            <p className="font-semibold text-lg mb-1">Entry Confirmed!</p>
            <p className="text-muted-foreground text-sm mb-3">
              You predicted <span className="font-bold text-foreground">{formatNumber(lastPrediction)}</span> for {person.name}
            </p>
            <p className="text-xs text-muted-foreground mb-4">
              Results announced Sunday at 23:59 UTC.
            </p>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={handleEnterAnother}>
                Enter Another
              </Button>
              <Button onClick={handleClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="px-3 py-2 rounded-lg bg-muted/50">
              <MarketCycleStrip
                bettingCutoff={bettingCutoff}
                resolveAt={resolveAt ?? null}
                variant="modal"
                engine="parimutuel"
              />
            </div>

            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
              <PersonAvatar name={person.name} avatar={person.avatar || ""} size="md" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{person.name}</p>
                {typeof person.rank === "number" && person.rank > 0 && (
                  <p className="text-xs text-muted-foreground">Rank #{person.rank}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Current Score</p>
                <p className="text-lg font-bold font-mono text-amber-500">
                  {formatNumber(displayScore)}
                </p>
              </div>
            </div>

            {(userEntries?.totalPool > 0 || userEntries?.totalEntries > 0) && (
              <p className="text-xs text-muted-foreground text-center" data-testid="text-jackpot-pool">
                {userEntries.totalPool > 0 && (
                  <>
                    Total Vox:{" "}
                    <span className="font-mono font-medium text-foreground">
                      <VoxText text={formatVox(userEntries.totalPool)} />
                    </span>
                  </>
                )}
                {userEntries.totalPool > 0 && userEntries.totalEntries > 0 && (
                  <span className="text-muted-foreground/70"> · </span>
                )}
                {userEntries.totalEntries > 0 && (
                  <>
                    <span className="font-mono font-medium text-foreground">
                      {formatNumber(userEntries.totalEntries)}
                    </span>{" "}
                    {userEntries.totalEntries === 1 ? "entry" : "entries"}
                  </>
                )}
              </p>
            )}

            <p className="text-xs text-muted-foreground text-center">
              Closest guess to the score at{" "}
              <span className="font-medium text-foreground">Sunday 23:59 UTC</span> wins the pot.
              Ties split. Entries close Friday, so you&apos;re predicting 48 hours ahead.
            </p>

            <Suspense
              fallback={
                <div className="h-[168px] rounded-lg border bg-muted/30 flex items-center justify-center">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              }
            >
              <JackpotScoreHistory
                personId={person.id}
                personName={person.name}
                currentScore={displayScore}
                onPickScore={(score) => handleScoreChange(String(score))}
              />
            </Suspense>

            {/* Score input */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">
                Your predicted closing score
              </label>
              <div className="relative">
                <Input
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter a score"
                  value={scoreInput}
                  onChange={(e) => handleScoreChange(e.target.value)}
                  className={`bg-background/50 pr-10 text-lg font-mono ${
                    availabilityStatus === "taken"
                      ? "border-red-500/50 focus-visible:ring-red-500/30"
                      : availabilityStatus === "available"
                        ? "border-green-500/50 focus-visible:ring-green-500/30"
                        : ""
                  }`}
                  data-testid="input-jackpot-score"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {availabilityStatus === "checking" && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  {availabilityStatus === "available" && <Check className="h-4 w-4 text-green-500" />}
                  {availabilityStatus === "taken" && <X className="h-4 w-4 text-red-500" />}
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                What will their Trend Score be at Sunday 23:59 UTC?
              </p>
              {availabilityStatus === "taken" && (
                <div className="mt-2 p-2 rounded bg-red-500/5 border border-red-500/20">
                  <p className="text-xs text-red-600 dark:text-red-400 mb-1">That number is already claimed.</p>
                  {suggestions.length > 0 && (
                    <div className="flex gap-1 flex-wrap">
                      <span className="text-xs text-muted-foreground">Try:</span>
                      {suggestions.map((s) => (
                        <button
                          key={s}
                          className="text-xs text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 underline cursor-pointer"
                          onClick={() => handleScoreChange(String(s))}
                        >
                          {formatNumber(s)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {existingEntries.length > 0 && (() => {
              const collapsed = isMobile && !showAllEntries && existingEntries.length > 3;
              const visible = collapsed ? existingEntries.slice(0, 3) : existingEntries;
              return (
                <div className="pt-2 border-t" data-testid="section-jackpot-existing-entries">
                  <p className="text-xs font-medium text-muted-foreground mb-2">
                    Your predictions ({existingEntries.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {visible.map((e: JackpotEntry) => (
                      <Badge
                        key={e.betId}
                        variant="outline"
                        className="border-amber-500/40 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 font-mono"
                      >
                        {formatNumber(e.predictedScore)}
                      </Badge>
                    ))}
                  </div>
                  {isMobile && existingEntries.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllEntries((v) => !v)}
                      className="mt-2 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                      data-testid="button-jackpot-show-all-entries"
                    >
                      {collapsed ? `Show all (${existingEntries.length})` : "Show fewer"}
                      <ChevronDown className={`h-3 w-3 transition-transform ${collapsed ? "" : "rotate-180"}`} />
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Entry details */}
            <div className="space-y-2 p-3 rounded-lg bg-muted/30 border">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Entry cost</span>
                <span className="font-semibold"><VoxText text={formatVox(JACKPOT_TICKET_COST)} /></span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Your balance</span>
                <span className={`font-semibold ${userCredits < JACKPOT_TICKET_COST ? "text-red-600 dark:text-red-400" : ""}`}>
                  <VoxText text={formatVox(userCredits)} />
                </span>
              </div>
            </div>

            {/* Mirror StakeModal's out-of-Vox treatment: Phase 1 has no Vox
                sales, so we turn the shortfall into an earn moment —
                refer-and-earn (both sides get Vox) plus a link to the full
                earn guide. Only shown once authenticated; logged-out
                viewers need the Sign In path first. */}
            {isLoggedIn && userCredits < JACKPOT_TICKET_COST && (
              <div className="rounded-lg border border-violet-500/40 bg-violet-500/10 dark:border-violet-500/30 dark:bg-violet-500/8 p-3 space-y-2.5">
                <div className="flex items-start gap-3">
                  <Gift className="h-4 w-4 mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />
                  <p className="text-xs text-muted-foreground flex-1">
                    Need <VoxText text={formatVox(JACKPOT_TICKET_COST)} /> to enter. Invite a
                    friend — you both get {voxWord(REFERRAL_REWARD)}.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    className="flex-1 gap-1.5 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white"
                    onClick={() => {
                      handleClose();
                      openReferralModal("out_of_vox");
                    }}
                    data-testid="button-refer-earn-jackpot"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    Refer &amp; earn
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="gap-1 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      handleClose();
                      setLocation("/how-it-works?tab=credits#earn-vox");
                    }}
                    data-testid="button-earn-more-vox-jackpot"
                  >
                    How to earn more
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            )}

            {/* Submit */}
            <Button
              className="w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30"
              onClick={handleSubmit}
              disabled={!canSubmit}
              data-testid="button-submit-jackpot"
            >
              {betMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Crown className="h-4 w-4 mr-2" />
              )}
              Enter Community Prize — <VoxMark />100
            </Button>
            <p className="text-[10px] text-muted-foreground/60 text-center -mt-0.5">
              Vox is VoxDex&apos;s virtual currency — no cash value.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
