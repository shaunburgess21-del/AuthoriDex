import { VoxText } from "@/components/VoxText";
import { lazy, Suspense, useState, useMemo, useCallback, useEffect } from "react";
import { useRoute, useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { dismissVoteToast, showPendingVoteToast, showVoteToast } from "@/lib/vote-toast";
import { hapticSuccess, hapticError } from "@/lib/haptic";
import { PREDICTION_DOCK_CLASS } from "@/lib/safeAreaChrome";
import { useMarketCycle } from "@/hooks/useMarketCycle";
import { useAuth } from "@/contexts/AuthContext";
import { useXpBurst } from "@/components/XpBurstProvider";
import { StakeModal, type StakeSelection } from "@/components/StakeModal";
import { CashOutSheet, type CashOutSelection } from "@/components/CashOutSheet";
import { PersonAvatar } from "@/components/PersonAvatar";
import { CategoryPill } from "@/components/CategoryPill";
import { HeaderUserActions } from "@/components/HeaderUserActions";
import { OutcomePathChart } from "@/components/predict/OutcomePathChart";
import { WhatNeedsToHappen } from "@/components/predict/WhatNeedsToHappen";
import { NativeMarketDetailSkeleton } from "@/components/predict/MarketDetailSkeleton";
import { AmmPriceHistoryChart } from "@/components/predict/AmmPriceHistoryChart";
import { MarketActivityFeed } from "@/components/predict/MarketActivityFeed";
import { MarketResolutionInfo } from "@/components/predict/MarketResolutionInfo";
import { MarketCycleStrip } from "@/components/predict/MarketCycleStrip";
import { SettlementReceipt, type NativeResolution } from "@/components/predict/SettlementReceipt";
import { MyPositionCard } from "@/components/predict/MyPositionCard";
import { ClosedMarketActionTrigger } from "@/components/predict/ClosedMarketActionTrigger";
import { ShareIconButton } from "@/components/predict/ShareIconButton";
import { useShareCard } from "@/contexts/ShareCardContext";
import { buildTradeShareData, buildPositionShareData } from "@/lib/share-data";
import { RelatedMarkets } from "@/components/predict/RelatedMarkets";
import { MuteMarketToggle } from "@/components/predict/MuteMarketToggle";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { normalizeMarketCategory } from "@shared/constants";
import { apiRequest, parseApiError } from "@/lib/queryClient";
import { useIdempotencyKey } from "@/lib/useIdempotencyKey";
import { getClosedMarketMessage } from "@/lib/marketClosedMessaging";
import { getMarketBaselineScore } from "@/lib/predict-market-baseline";
import { getUpDownWinningState, UP_DOWN_STATE_LABELS } from "@/lib/updownState";
import { predictDetailSectionCardClass } from "@/lib/predict-detail-ui";
import { formatVox, formatVoxCompact, formatVoxDelta, formatVoxPrice, voxWord } from "@/lib/currency";
import { FIRST_TO_PREDICT } from "@/lib/market-trust-copy";
import { goBack } from "@/lib/goBack";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { useNativeMarketDetail } from "@/hooks/useNativeMarketDetail";
import {
  type ApiAmmStateBlock,
  pricesFor,
  priceToPercent,
  snapshotFromApi,
} from "@/lib/ammClient";
import {

  ArrowLeft,
  TrendingUp,
  TrendingDown,
  Clock,
  BarChart3,
  ListChecks,
  Activity,
  Plus,
  Share2,
  Banknote,
} from "lucide-react";

interface AmmPositionRow {
  entryId: string;
  entryLabel: string;
  netShares: number;
  netCreditsIn: number;
  avgEntryPrice: number;
  currentPrice: number;
  currentValue: number;
}

const LazyCommunityInsights = lazy(() =>
  import("@/components/CommunityInsights").then((m) => ({ default: m.CommunityInsights })),
);

function InsightsLazyFallback() {
  return (
    <div className="flex items-center justify-center py-12">
      <div className="h-8 w-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export default function UpDownDetailPage() {
  const [, params] = useRoute("/predict/updown/:marketId");
  const [, setLocation] = useLocation();
  const marketId = params?.marketId || "";

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [marketId]);

  const { user, profile, refreshProfile } = useAuth();
  const walletCredits = profile?.predictCredits ?? 0;
  const queryClient = useQueryClient();
  const { trigger: triggerXpBurst } = useXpBurst();
  const { openShareCard } = useShareCard();

  const [stakeModalOpen, setStakeModalOpen] = useState(false);
  const [pendingSelection, setPendingSelection] = useState<StakeSelection | null>(null);
  // Idempotency key for the open trade modal — fresh UUID per intent.
  // See `client/src/lib/useIdempotencyKey.ts`.
  const tradeIdempotencyKey = useIdempotencyKey(stakeModalOpen, [
    pendingSelection?.entryId,
    pendingSelection?.choice,
  ]);
  // Cash-out flow lives in its own sheet (CashOutSheet), not the
  // StakeModal — buy and sell are fully separate surfaces now.
  const [cashOutOpen, setCashOutOpen] = useState(false);
  const [cashOutSelection, setCashOutSelection] = useState<CashOutSelection | null>(null);
  const cashOutIdempotencyKey = useIdempotencyKey(cashOutOpen, [
    cashOutSelection?.entryId,
  ]);

  const handleGoBack = useCallback(() => {
    goBack(setLocation, "/predict");
  }, [setLocation]);

  const { market, isLoading, notFound } = useNativeMarketDetail(
    marketId,
    "/api/native-markets/updown",
    {
      refetchInterval: (query: { state: { data?: unknown } }) => {
        if (typeof document !== "undefined" && document.hidden) return false;
        const list = query.state.data as any[] | undefined;
        const found = list?.find((m: any) => m.id === marketId);
        if (found && found.status && found.status !== "OPEN") return false;
        return 60_000;
      },
    },
  );

  const serverCutoff = useMemo(() => {
    if (!market) return null;
    return (market as { bettingCutoff?: string | null }).bettingCutoff || null;
  }, [market]);

  const serverResolutionDeadline = useMemo(() => {
    if (!market) return null;
    return (market as { endAt?: string | null }).endAt || null;
  }, [market]);

  const marketState = useMarketCycle({ bettingCutoff: serverCutoff, resolutionDeadline: serverResolutionDeadline });
  const isMarketClosed = marketState.status !== "OPEN";
  const closedMarketMessage = useMemo(() => {
    return getClosedMarketMessage({
      bettingCutoff: serverCutoff,
      resolutionDeadline: serverResolutionDeadline,
    });
  }, [serverCutoff, serverResolutionDeadline]);

  const { data: userBetsData } = useQuery<any>({
    queryKey: ["/api/me/predictions"],
    enabled: !!user,
  });

  const hydrated = useMemo(() => {
    if (!market) return null;
    const person = market.person || {};
    const entries = market.entries || [];
    const upEntry = entries.find((e: any) => e.label?.toLowerCase() === "up");
    const downEntry = entries.find((e: any) => e.label?.toLowerCase() === "down");
    const currentScore = Number(person.trendScore || person.fameIndex || 0);
    const baselineScore = getMarketBaselineScore(market, currentScore) ?? currentScore;
    const totalParticipants = Number(market.activeParticipantCount || 0) || 0;
    const volume = Number((market as { volume?: number }).volume ?? market.ammState?.totalUserCreditsIn ?? 0) || 0;

    // Parimutuel sunset: every native Up/Down market is AMM. Prices
    // come from the LMSR snapshot.
    const ammState: ApiAmmStateBlock | null = market.ammState ?? null;

    let resolvedUpPercent = 50;
    if (ammState) {
      const snap = snapshotFromApi(ammState);
      const prices = snap ? pricesFor(snap) : null;
      const upPrice = prices && upEntry?.id ? Number(prices[upEntry.id] ?? 0) : 0;
      const downPrice = prices && downEntry?.id ? Number(prices[downEntry.id] ?? 0) : 0;
      const sumP = upPrice + downPrice;
      resolvedUpPercent = sumP > 0 ? Math.round((upPrice / sumP) * 100) : 50;
    }

    return {
      personName: person.name || market.title?.replace(/: Up or Down\?$/, "") || "Unknown",
      personAvatar: person.avatar || "",
      personId: market.personId || "",
      currentScore,
      baselineScore,
      category: normalizeMarketCategory(market.category || person.category || "misc"),
      upEntryId: upEntry?.id,
      downEntryId: downEntry?.id,
      upPercent: resolvedUpPercent,
      totalParticipants,
      volume,
      tieRule: market.tieRule || "refund",
      startAt: market.startAt,
      endAt: market.endAt,
      bettingCutoff: market.bettingCutoff || null,
      engine: "amm" as const,
      ammState,
    };
  }, [market]);

  const { data: ammPositionData } = useQuery<{ positions: AmmPositionRow[]; marketStatus?: string }>({
    queryKey: ["/api/markets", marketId, "amm-position"],
    enabled: !!user && !!marketId,
    refetchInterval: (query) => {
      if (typeof document !== "undefined" && document.hidden) return false;
      const status = (query.state.data as any)?.marketStatus;
      if (status && status !== "OPEN") return false;
      return 30_000;
    },
  });

  const ammPositionByEntry = useMemo(() => {
    const map = new Map<string, AmmPositionRow>();
    for (const p of ammPositionData?.positions ?? []) {
      map.set(p.entryId, p);
    }
    return map;
  }, [ammPositionData]);

  const ammNetSharesFor = useCallback(
    (entryId: string | undefined) => {
      if (!entryId) return 0;
      return Number(ammPositionByEntry.get(entryId)?.netShares ?? 0);
    },
    [ammPositionByEntry],
  );

  const userMarketBets = useMemo(() => {
    if (!userBetsData || !marketId) return [] as any[];
    const betsArray = Array.isArray(userBetsData)
      ? userBetsData
      : (userBetsData as any)?.predictions ?? [];
    return betsArray.filter((b: any) => b.marketId === marketId);
  }, [userBetsData, marketId]);

  const userBet = useMemo(() => userMarketBets[0] || null, [userMarketBets]);

  const userPick = useMemo((): "up" | "down" | null => {
    if (!userBet) return null;
    const label = (userBet.entryLabel || "").toLowerCase();
    if (label === "up") return "up";
    if (label === "down") return "down";
    return null;
  }, [userBet]);

  // Sum across every prior same-side bet on this market so the StakeModal
  // top-up subline shows the user's actual cumulative position (not just
  // the most recent ticket) when adding more Vox to an existing pick.
  const userPickTotalStake = useMemo(() => {
    if (!userPick) return 0;
    return userMarketBets
      .filter((b: any) => (b.entryLabel || "").toLowerCase() === userPick)
      .reduce((sum: number, b: any) => sum + Number(b.stakeAmount || 0), 0);
  }, [userMarketBets, userPick]);

  const handleSelect = useCallback(
    (choice: "up" | "down") => {
      if (!hydrated) return;
      if (isMarketClosed) return;
      // Same-side top-ups allowed. Opposite-side hedges are blocked —
      // we honour the user's first commitment and prompt them to top
      // up rather than create a contradictory ticket on the other side.
      if (userPick && choice !== userPick) {
        hapticError();
        toast("Stick with your pick", {
          description: `You already picked ${userPick.toUpperCase()}. We don't allow switching sides — top up your existing pick instead.`,
        });
        return;
      }
      const isTopUp = !!userPick;
      const entryId = choice === "up" ? hydrated.upEntryId : hydrated.downEntryId;
      setPendingSelection({
        type: "updown",
        marketId,
        entryId,
        choice: choice.toUpperCase(),
        marketName: `${hydrated.personName}: Up or Down?`,
        personName: hydrated.personName,
        startScore: hydrated.baselineScore,
        currentScore: hydrated.currentScore,
        baselineScore: hydrated.baselineScore,
        baselineTimestamp: hydrated.startAt,
        crowdSentiment: choice === "up" ? hydrated.upPercent : 100 - hydrated.upPercent,
        tieRule: hydrated.tieRule,
        endAt: hydrated.endAt,
        bettingCutoff: hydrated.bettingCutoff,
        isTopUp,
        existingStake: isTopUp ? userPickTotalStake : undefined,
        engine: hydrated.engine,
        ammState: hydrated.ammState,
        ammNetShares: ammNetSharesFor(entryId),
      });
      setStakeModalOpen(true);
    },
    [hydrated, isMarketClosed, userPick, marketId, userPickTotalStake, ammNetSharesFor]
  );

  const invalidateAfterTrade = useCallback(async () => {
    await Promise.all([
      refreshProfile?.(),
      queryClient.invalidateQueries({ queryKey: ["/api/native-markets/updown"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/me/predictions"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/profile/me"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/markets", marketId, "my-position"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/markets", marketId, "amm-position"] }),
    ]);
  }, [queryClient, refreshProfile, marketId]);

  const betMutation = useMutation({
    mutationFn: async ({
      entryId,
      stakeAmount,
      maxPricePerShare,
    }: {
      entryId: string;
      stakeAmount: number;
      maxPricePerShare?: number;
    }) => {
      const res = await apiRequest(
        "POST",
        `/api/native-markets/${marketId}/bet`,
        {
          entryId,
          stakeAmount,
          maxPricePerShare,
        },
        { idempotencyKey: tradeIdempotencyKey },
      );
      return res.json();
    },
    onMutate: () => {
      const toastId = showPendingVoteToast("updown", "Prediction submitted!");
      return { toastId };
    },
    onSuccess: async (data, _variables, context) => {
      hapticSuccess();
      if (data?.xp?.xpAwarded) {
        triggerXpBurst(data.xp.xpAwarded, undefined, data.xp.reason);
      }
      // Share moment is LMSR-specific (shares + fill price) and every
      // native Up/Down trade is AMM after the parimutuel sunset.
      if (hydrated && pendingSelection) {
        const choice = pendingSelection.choice.toLowerCase();
        const direction: "up" | "down" | "other" =
          choice === "up" ? "up" : choice === "down" ? "down" : "other";
        const shares = Number(data?.sharesPurchased) || 0;
        const chargeCredits = Number(data?.chargeCredits) || 0;
        const pricePerShare = Number(data?.pricePerShareAvg) || 0;
        const tradeData = buildTradeShareData({
          actionType: "buy",
          username: profile?.username || "you",
          personName: hydrated.personName,
          personAvatar: hydrated.personAvatar || null,
          marketTitle: `${hydrated.personName}: Up or Down?`,
          category: hydrated.category,
          entryLabel: pendingSelection.choice,
          direction,
          shares,
          pricePerShare,
          stakeAmount: chargeCredits,
        });
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const pathname = typeof window !== "undefined" ? window.location.pathname : "";
        // Sprint 3: prefer the per-bet share URL so link previews
        // render a trade-flavoured OG image. Fall back to the market
        // page if `betId` is missing (defensive — every AMM trade has
        // a betId, but pari rows during the legacy window may not).
        const shareUrl = data?.betId
          ? `${origin}/share/prediction/${data.betId}`
          : `${origin}${pathname}`;
        const fallbackText = `I just backed ${pendingSelection.choice} on "${hydrated.personName}: Up or Down?" on VoxDex!\n${shareUrl}`;
        showVoteToast("updown", "Prediction placed!", {
          id: context?.toastId,
          description: `${Math.round(shares).toLocaleString()} ${pendingSelection.choice} shares · ${formatVox(chargeCredits)}`,
          action: {
            label: "Share",
            onClick: () =>
              openShareCard({
                data: tradeData,
                fallbackText,
                shareUrl,
                filenameBase: `voxdex-trade-${(data?.betId ?? "buy").toString().slice(0, 8)}`,
              }),
          },
        });
      }
      setStakeModalOpen(false);
      setPendingSelection(null);
      await invalidateAfterTrade();
    },
    onError: (err: Error, _variables, context) => {
      dismissVoteToast(context?.toastId);
      hapticError();
      const { title, description } = parseApiError(err, "Failed to place prediction");
      toast.error(title, { description });
    },
  });

  const sellMutation = useMutation({
    mutationFn: async ({
      entryId,
      shares,
      minPricePerShare,
    }: {
      entryId: string;
      shares: number;
      minPricePerShare?: number;
    }) => {
      const res = await apiRequest(
        "POST",
        `/api/native-markets/${marketId}/bet`,
        {
          entryId,
          actionType: "sell",
          shares,
          minPricePerShare,
        },
        { idempotencyKey: cashOutIdempotencyKey },
      );
      return res.json();
    },
    onMutate: () => {
      const toastId = showPendingVoteToast("updown", "Cashing out…");
      return { toastId };
    },
    onSuccess: async (data, _variables, context) => {
      hapticSuccess();
      // share card with actionType="sell" — same headline DNA as the
      // buy card, but emphasises proceeds-out instead of stake-in.
      if (hydrated && cashOutSelection) {
        const choice = cashOutSelection.sideLabel.toLowerCase();
        const direction: "up" | "down" | "other" =
          choice === "up" ? "up" : choice === "down" ? "down" : "other";
        const shares = Number(data?.sharesSold) || 0;
        const proceeds = Number(data?.proceeds) || 0;
        const pricePerShare = Number(data?.pricePerShareAvg) || 0;
        const tradeData = buildTradeShareData({
          actionType: "sell",
          username: profile?.username || "you",
          personName: hydrated.personName,
          personAvatar: hydrated.personAvatar || null,
          marketTitle: `${hydrated.personName}: Up or Down?`,
          category: hydrated.category,
          entryLabel: cashOutSelection.sideLabel,
          direction,
          shares,
          pricePerShare,
          stakeAmount: proceeds,
        });
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const pathname = typeof window !== "undefined" ? window.location.pathname : "";
        // Sprint 3: per-bet share URL for sells too. `data.betId` here
        // refers to the *sell* bet row that executeSell wrote, so the
        // preview renders the amber "SOLD" variant.
        const shareUrl = data?.betId
          ? `${origin}/share/prediction/${data.betId}`
          : `${origin}${pathname}`;
        const fallbackText = `Just took ${voxWord(proceeds)} off the table on "${hydrated.personName}: Up or Down?" on VoxDex!\n${shareUrl}`;
        showVoteToast("updown", "Cashed out", {
          id: context?.toastId,
          description: `Sold ${Math.round(shares).toLocaleString()} ${cashOutSelection.sideLabel} shares · +${formatVox(proceeds)}`,
          action: {
            label: "Share",
            onClick: () =>
              openShareCard({
                data: tradeData,
                fallbackText,
                shareUrl,
                filenameBase: `voxdex-trade-${(data?.betId ?? "sell").toString().slice(0, 8)}`,
              }),
          },
        });
      } else {
        showVoteToast("updown", "Cashed out", {
          id: context?.toastId,
          description: "Proceeds have been credited to your wallet.",
        });
      }
      setCashOutOpen(false);
      setCashOutSelection(null);
      await invalidateAfterTrade();
    },
    onError: (err: Error, _variables, context) => {
      dismissVoteToast(context?.toastId);
      hapticError();
      const { title, description } = parseApiError(err, "Failed to cash out position");
      toast.error(title, { description });
    },
  });

  const handleConfirmStake = useCallback(
    async (amount: number, meta?: { maxPricePerShare?: number }) => {
      if (!pendingSelection?.entryId) return;
      await betMutation.mutateAsync({
        entryId: pendingSelection.entryId,
        stakeAmount: amount,
        maxPricePerShare: meta?.maxPricePerShare,
      });
    },
    [pendingSelection, betMutation]
  );

  const handleConfirmCashOut = useCallback(
    async (shares: number, meta?: { minPricePerShare?: number }) => {
      if (!cashOutSelection?.entryId) return;
      await sellMutation.mutateAsync({
        entryId: cashOutSelection.entryId,
        shares,
        minPricePerShare: meta?.minPricePerShare,
      });
    },
    [cashOutSelection, sellMutation]
  );

  const openCashOut = useCallback(
    (choice: "up" | "down") => {
      if (!hydrated) return;
      const entryId = choice === "up" ? hydrated.upEntryId : hydrated.downEntryId;
      if (!entryId) return;
      const pos = ammPositionByEntry.get(entryId);
      if (!pos || pos.netShares <= 1e-6) return;
      const state = getUpDownWinningState({
        pick: choice,
        currentScore: hydrated.currentScore,
        baselineScore: hydrated.baselineScore,
        tieRule: hydrated.tieRule,
      });
      setCashOutSelection({
        marketId,
        entryId,
        sideLabel: choice.toUpperCase(),
        sideTone: choice,
        marketName: `${hydrated.personName}: Up or Down?`,
        netShares: pos.netShares,
        netCreditsIn: pos.netCreditsIn,
        avgEntryPrice: pos.avgEntryPrice,
        bettingCutoff: hydrated.bettingCutoff,
        endAt: hydrated.endAt,
        ammState: hydrated.ammState,
        statusLabel: UP_DOWN_STATE_LABELS[state],
        statusTone:
          state === "winning" ? "positive" : state === "behind" ? "negative" : "warning",
      });
      setCashOutOpen(true);
    },
    [hydrated, marketId, ammPositionByEntry],
  );

  const handleDirectionChange = useCallback(
    // Widened to match the StakeModal signature now that community markets
    // can pass "yes" | "no". UpDownDetailPage only ever fires for upDown so
    // we narrow back here.
    (dir: "up" | "down" | "yes" | "no") => {
      if (!hydrated) return;
      if (dir !== "up" && dir !== "down") return;
      setPendingSelection((prev) =>
        prev
          ? {
              ...prev,
              entryId: dir === "up" ? hydrated.upEntryId : hydrated.downEntryId,
              choice: dir.toUpperCase(),
              crowdSentiment: dir === "up" ? hydrated.upPercent : 100 - hydrated.upPercent,
            }
          : null
      );
    },
    [hydrated]
  );

  const { timeRemaining } = marketState;
  const pad = (n: number) => String(n).padStart(2, "0");

  const upDownCardTitle = hydrated ? `${hydrated.personName}: Up or Down?` : "Up or Down?";
  const upDownLive = hydrated?.ammState != null && Number.isFinite(hydrated.upPercent);
  const upDownPrices = upDownLive
    ? `&prices=${encodeURIComponent(`Up:${Math.round(hydrated.upPercent)}:up,Down:${Math.round(100 - hydrated.upPercent)}:down`)}`
    : "";
  const upDownImage = `/api/og/image/market.png?title=${encodeURIComponent(upDownCardTitle)}&subtitle=${encodeURIComponent(
    upDownLive
      ? `UP ${Math.round(hydrated.upPercent)}% · DOWN ${Math.round(100 - hydrated.upPercent)}%`
      : "Up or down this week?",
  )}&badge=${encodeURIComponent("Up / Down")}${upDownPrices}`;
  /* Dynamic meta. Middleware writes the Railway payload into the first
   * HTML response; this keeps the tab aligned after hydration. */
  useDocumentMeta({
    title: `${upDownCardTitle} | VoxDex`,
    description: upDownLive
      ? `UP ${Math.round(hydrated.upPercent)}% · DOWN ${Math.round(100 - hydrated.upPercent)}% · Live market on ${hydrated.personName}`
      : hydrated
        ? `Will ${hydrated.personName}'s Trend Score close above or below baseline this week? Predict on VoxDex.`
        : "Predict whether a person's weekly Trend Score closes above or below baseline.",
    image: upDownImage,
  });

  if (isLoading && !market) {
    return <NativeMarketDetailSkeleton onBack={handleGoBack} />;
  }

  if (notFound || !market || !hydrated) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-4">
        <TrendingUp className="h-12 w-12 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Market not found</h2>
        <Button variant="outline" onClick={handleGoBack}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Predict
        </Button>
      </div>
    );
  }

  const delta = hydrated.currentScore - hydrated.baselineScore;
  const pctDelta =
    hydrated.baselineScore > 0
      ? ((delta / hydrated.baselineScore) * 100).toFixed(1)
      : "0";
  const firstName = hydrated.personName.split(" ")[0];

  // Settlement receipt data — only present on the /api/markets/:id
  // nativeDetail fallback path (resolved / past-week markets). Open
  // markets from the list feed carry status "OPEN" and no resolution.
  const marketStatus: string | undefined = (market as { status?: string }).status;
  const isSettled = marketStatus === "RESOLVED" || marketStatus === "VOID";
  const resolution = ((market as { resolution?: NativeResolution | null }).resolution ?? null);
  // Settled outcome for the sticky bar: live Winning/Behind state can
  // contradict the actual result once the market has resolved.
  const settledPickResult: "won" | "lost" | "refunded" | null = !isSettled
    ? null
    : marketStatus === "VOID"
      ? "refunded"
      : userPick && resolution?.outcomeLabel
        ? resolution.outcomeLabel.toLowerCase() === userPick
          ? "won"
          : "lost"
        : null;

  return (
    <div className="min-h-screen bg-background pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:pb-24">
      {/* Sticky Header */}
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur-md border-b border-border/50">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={handleGoBack}
            className="p-1.5 rounded-lg hover:bg-muted transition-colors"
            aria-label="Go back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-sm font-semibold truncate">
              {hydrated.personName}: Up or Down?
            </h1>
          </div>
          <Badge variant="outline" className="text-[10px] shrink-0">
            <Clock className="h-3 w-3 mr-1" />
            {pad(timeRemaining.days)}d {pad(timeRemaining.hours)}h{" "}
            {pad(timeRemaining.minutes)}m
          </Badge>
          <MuteMarketToggle marketId={marketId} />
          <ShareIconButton title={`${hydrated.personName}: Up or Down? | VoxDex`} imagePath={upDownImage} />
          <HeaderUserActions />
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
        <MarketCycleStrip
          bettingCutoff={hydrated.bettingCutoff}
          resolveAt={hydrated.endAt}
          variant="full"
          engine="amm"
          marketKind="updown"
        />

        {/* Settlement receipt + settled position — resolved/void only */}
        {isSettled && (
          <>
            <SettlementReceipt resolution={resolution} marketStatus={marketStatus} />
            <MyPositionCard
              marketId={marketId}
              marketType="updown"
              marketStatus={marketStatus}
              hideCta
              className="mb-0"
            />
          </>
        )}

        {/* Hero */}
        <Card className="relative overflow-hidden border-green-500/30 dark:border-green-500/20">
          <div className="absolute inset-0 bg-gradient-to-r from-green-500/5 via-transparent to-red-500/5" />
          <div className="relative p-4 md:p-5">
            <div className="flex items-center gap-4 mb-4">
              <PersonAvatar
                name={hydrated.personName}
                avatar={hydrated.personAvatar}
                className="h-20 w-20 md:h-24 md:w-24"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <h2 className="text-lg font-bold">{hydrated.personName}</h2>
                  <CategoryPill category={hydrated.category} />
                </div>
                <Badge
                  variant="outline"
                  className={`mt-1.5 ${
                    delta >= 0
                      ? "text-green-700 dark:text-green-500 border-green-500/40 dark:border-green-500/30"
                      : "text-red-700 dark:text-red-500 border-red-500/40 dark:border-red-500/30"
                  }`}
                >
                  {delta >= 0 ? "+" : ""}
                  {pctDelta}% from baseline
                </Badge>
              </div>
            </div>

            {(() => {
              const volText = formatVoxCompact(hydrated.volume);
              const columns = volText ? "grid-cols-4" : "grid-cols-3";
              return (
                <div className={`grid ${columns} gap-3 text-center`}>
                  <div>
                    <p className="text-sm md:text-base font-bold font-mono">
                      {hydrated.baselineScore.toLocaleString("en-US")}
                    </p>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                      Baseline
                    </p>
                  </div>
                  <div>
                    <p className="text-sm md:text-base font-bold font-mono">
                      {hydrated.currentScore.toLocaleString("en-US")}
                    </p>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                      Current
                    </p>
                  </div>
                  {volText && (
                    <div>
                      <p className="text-sm md:text-base font-bold font-mono text-violet-600 dark:text-violet-400">
                        <VoxText text={volText} />
                      </p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                        Volume
                      </p>
                    </div>
                  )}
                  <div>
                    {hydrated.totalParticipants > 0 ? (
                      <>
                        <p className="text-sm md:text-base font-bold">
                          {hydrated.totalParticipants}
                        </p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                          Traders
                        </p>
                      </>
                    ) : (
                      <p className="text-xs font-medium leading-snug">{FIRST_TO_PREDICT}</p>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </Card>

        {/* AMM live probability + per-side position card. Surfaces
            netShares + avg entry price + current value, plus an
            inline "Cash out" button so users can close out without
            hunting through MyPredictions. */}
        {(() => {
          const ammSnap = snapshotFromApi(hydrated.ammState);
          const ammPriceMap = ammSnap ? pricesFor(ammSnap) : null;
          const upPrice = ammPriceMap && hydrated.upEntryId ? Number(ammPriceMap[hydrated.upEntryId] ?? 0) : 0;
          const downPrice = ammPriceMap && hydrated.downEntryId ? Number(ammPriceMap[hydrated.downEntryId] ?? 0) : 0;
          const upPos = hydrated.upEntryId ? ammPositionByEntry.get(hydrated.upEntryId) : undefined;
          const downPos = hydrated.downEntryId ? ammPositionByEntry.get(hydrated.downEntryId) : undefined;
          const hasAnyPosition = (upPos && upPos.netShares > 1e-6) || (downPos && downPos.netShares > 1e-6);

          return (
            <Card className={predictDetailSectionCardClass()}>
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold flex items-center gap-1.5">
                    <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    Live Market
                  </h2>
                  <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400 border-emerald-500/40 dark:border-emerald-500/30 text-[10px]">
                    LIVE
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Up</p>
                    <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                      {priceToPercent(upPrice, 0)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      <VoxText text={formatVoxPrice(upPrice, 3)} /> / share
                    </p>
                  </div>
                  <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Down</p>
                    <p className="text-2xl font-bold text-red-600 dark:text-red-400">
                      {priceToPercent(downPrice, 0)}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      <VoxText text={formatVoxPrice(downPrice, 3)} /> / share
                    </p>
                  </div>
                </div>

                {hasAnyPosition && (
                  <div className="space-y-2 pt-2 border-t border-border/40">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Your position</p>
                    {[
                      { label: "UP", pos: upPos, side: "up" as const, sidePrice: upPrice },
                      { label: "DOWN", pos: downPos, side: "down" as const, sidePrice: downPrice },
                    ].map(({ label, pos, side, sidePrice }) => {
                      if (!pos || pos.netShares <= 1e-6) return null;
                      // Unrealised PnL = current mark-to-market value minus
                      // net Vox paid in. Buy = positive netCreditsIn.
                      // We label both gain/loss explicitly so the user
                      // doesn't have to do the arithmetic in their head.
                      const unrealisedPnl = pos.currentValue - pos.netCreditsIn;
                      const maxProfitIfWin = pos.netShares - pos.netCreditsIn;
                      const pnlColor =
                        unrealisedPnl >= 0
                          ? "text-green-700 dark:text-green-500"
                          : "text-red-700 dark:text-red-500";
                      // Per-row share handler. Builds the position share
                      // card off this specific row so users who hold both
                      // sides (rare; only via the buy-tab inside the
                      // sell-mode modal) get a distinct share for each.
                      const handleSharePosition = () => {
                        const direction: "up" | "down" | "other" =
                          side === "up" ? "up" : "down";
                        const data = buildPositionShareData({
                          username: profile?.username || "you",
                          personName: hydrated.personName,
                          personAvatar: hydrated.personAvatar || null,
                          marketTitle: `${hydrated.personName}: Up or Down?`,
                          category: hydrated.category,
                          entryLabel: pos.entryLabel,
                          direction,
                          netShares: pos.netShares,
                          avgEntryPrice: pos.avgEntryPrice,
                          currentPrice: pos.currentPrice,
                          costBasis: pos.netCreditsIn,
                          currentValue: pos.currentValue,
                          endAt: hydrated.endAt || "",
                        });
                        const origin =
                          typeof window !== "undefined" ? window.location.origin : "";
                        const pathname =
                          typeof window !== "undefined" ? window.location.pathname : "";
                        openShareCard({
                          data,
                          fallbackText: `I'm holding ${Math.floor(pos.netShares)} ${pos.entryLabel.toUpperCase()} shares on "${hydrated.personName}: Up or Down?" on VoxDex!\n${origin}${pathname}`,
                          shareUrl: `${origin}${pathname}`,
                          filenameBase: `voxdex-position-${marketId.slice(0, 8)}`,
                        });
                      };
                      return (
                        <div key={side} className="rounded-lg bg-muted/30 px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">{label} on {firstName}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {pos.netShares.toFixed(2)} shares · avg <VoxText text={formatVoxPrice(pos.avgEntryPrice, 3)} /> · cost <VoxText text={formatVoxPrice(pos.netCreditsIn, 0)} />
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Entered ~{priceToPercent(pos.avgEntryPrice, 0)} → now {priceToPercent(sidePrice, 0)}
                            </p>
                            {/* Round-3 rewrite: previous copy ("≈ Ꝟ64.64
                                now · −Ꝟ35.36" + "Pays Ꝟ173.82 if win
                                · +73.82 net") read like a spreadsheet.
                                New framing answers two natural questions
                                ("what if I sell?" vs "what if I hold?")
                                in plain language while keeping every
                                number. The {side.toUpperCase()} word in
                                the second line ties the resolution back
                                to the user's pick. */}
                            <p className="text-[11px] text-muted-foreground">
                              Cash out now: ~<VoxText text={formatVoxPrice(pos.currentValue)} />{" "}
                              <span className={`font-mono font-medium ${pnlColor}`}>
                                (<VoxText text={formatVoxDelta(unrealisedPnl)} />)
                              </span>
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              If {label} wins: <VoxText text={formatVoxPrice(pos.netShares)} />{" "}
                              <span className="font-mono font-medium text-green-700 dark:text-green-500">
                                (<VoxText text={formatVoxDelta(maxProfitIfWin)} />)
                              </span>
                            </p>
                          </div>
                          {/* Cash out is the primary action — value on
                              the button so users see money, not jargon.
                              Add + Share are secondary. Full-width row
                              below the numbers (same pattern as Race /
                              World rows) so nothing squeezes on narrow
                              phones. */}
                          <div className="mt-2 flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              disabled={isMarketClosed}
                              onClick={() => openCashOut(side)}
                              data-testid={`button-sell-${side}-position`}
                              className="gap-1 px-3 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white"
                            >
                              <Banknote className="h-3.5 w-3.5" />
                              <span>Cash out ~<VoxText text={formatVox(Math.round(pos.currentValue))} /></span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isMarketClosed}
                              onClick={() => handleSelect(side)}
                              data-testid={`button-add-${side}-position`}
                              className="gap-1 px-2.5"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={handleSharePosition}
                              aria-label={`Share your ${label} position`}
                              data-testid={`button-share-${side}-position`}
                              className="px-2"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                              <span className="sr-only">Share</span>
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                    <p className="text-[10px] text-muted-foreground text-center">
                      Live prices — these numbers shift as the market moves.
                    </p>
                  </div>
                )}
              </div>
            </Card>
          );
        })()}

        {/* AMM Price History — the market consensus over time, above
            the underlying Trend Score chart so users see the market's
            signal first, then the input data. */}
        {hydrated.upEntryId && hydrated.downEntryId && (() => {
          const ammSnap = snapshotFromApi(hydrated.ammState);
          const livePrices = ammSnap ? pricesFor(ammSnap) : {};
          return (
            <Card className={predictDetailSectionCardClass()}>
              <div className="p-4">
                <h2 className="text-sm font-semibold flex items-center gap-1.5 mb-3">
                  <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Market Price This Week
                </h2>
                <AmmPriceHistoryChart
                  marketId={marketId}
                  series={[
                    { entryId: hydrated.upEntryId!, label: "UP", color: "#10b981" },
                    { entryId: hydrated.downEntryId!, label: "DOWN", color: "#ef4444" },
                  ]}
                  livePrices={livePrices}
                  height={220}
                />
              </div>
            </Card>
          );
        })()}

        {/* Live trade feed — Up/Down trades flow heavily right around
            resolution windows, so seeing the late book matters here. */}
        <MarketActivityFeed
          marketId={marketId}
          traderCount={hydrated.totalParticipants}
          showLive={!isMarketClosed}
        />

        {/* Trend Score Chart */}
        <Card className="border-border/50">
          <div className="p-4">
            <h2 className="text-sm font-semibold flex items-center gap-1.5 mb-3">
              <BarChart3 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              Trend Score This Week
            </h2>
            <OutcomePathChart
              marketId={marketId}
              baselineScore={hydrated.baselineScore}
              currentScore={hydrated.currentScore}
              personName={hydrated.personName}
              height={280}
              userPick={userPick}
              ammUpEntryId={hydrated.upEntryId ?? null}
            />
          </div>
        </Card>

        {/* What Needs to Happen (full) */}
        {userPick && (
          <WhatNeedsToHappen
            pick={userPick}
            baselineScore={hydrated.baselineScore}
            currentScore={hydrated.currentScore}
            personName={hydrated.personName}
            timeRemaining={`${pad(timeRemaining.days)}d ${pad(timeRemaining.hours)}h ${pad(timeRemaining.minutes)}m`}
            tieRule={hydrated.tieRule}
          />
        )}

        {/* How This Resolves */}
        <MarketResolutionInfo
          baselineScore={hydrated.baselineScore}
          baselineTimestamp={hydrated.startAt}
          closeTime={hydrated.endAt ? new Date(hydrated.endAt).toUTCString().replace(/ GMT$/, " UTC") : "Sun 23:59 UTC"}
          bettingCutoff={hydrated.bettingCutoff}
          tieRule={hydrated.tieRule}
          personName={hydrated.personName}
          engine="amm"
        />

        {hydrated.personId.trim().length > 0 && (
          <section className="mb-8 pt-2">
            <Suspense fallback={<InsightsLazyFallback />}>
              <LazyCommunityInsights
                personId={hydrated.personId}
                personName={hydrated.personName}
                focusContextTitle={hydrated.personName}
              />
            </Suspense>
          </section>
        )}

        {/* Related markets — bottom of page so it's out of the way of
            the betting flow but discoverable once the user has read the
            resolution rules. Reuses the cached `/api/native-markets/updown`
            list so this costs zero extra requests. */}
        <RelatedMarkets
          type="updown"
          currentMarketId={marketId}
          category={hydrated.category}
          showAllMarkets
          className="pt-2"
        />
      </div>

      {/* Sticky Bottom CTA — lifted above the global mobile BottomNav
          (h-16, z-50) on phones; back to bottom-0 on md+ where the nav
          isn't rendered. */}
      <div className={PREDICTION_DOCK_CLASS}>
        <div className="max-w-3xl mx-auto px-4 py-3">
          {userBet && userPick ? (
            <div className="flex items-center gap-3">
              <div
                className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${
                  userPick === "up"
                    ? "bg-green-500/25 dark:bg-green-500/20 border border-green-500/50 dark:border-green-500/40"
                    : "bg-red-500/25 dark:bg-red-500/20 border border-red-500/50 dark:border-red-500/40"
                }`}
              >
                {userPick === "up" ? (
                  <TrendingUp className="h-5 w-5 text-green-700 dark:text-green-500" />
                ) : (
                  <TrendingDown className="h-5 w-5 text-red-700 dark:text-red-500" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">Your position</p>
                <p className="text-sm font-semibold truncate">
                  {userPick.toUpperCase()} on {firstName}
                </p>
              </div>
              {(() => {
                // Post-resolution the live "Winning/Behind" state can
                // contradict the settled result (the score keeps
                // moving) — show the receipt outcome instead.
                if (isSettled) {
                  const label =
                    settledPickResult === "won"
                      ? "Won"
                      : settledPickResult === "lost"
                        ? "Lost"
                        : settledPickResult === "refunded"
                          ? "Refunded"
                          : "Settled";
                  const className =
                    settledPickResult === "won"
                      ? "bg-green-600/20 text-green-700 dark:text-green-500 border-green-500/40 dark:border-green-500/30"
                      : settledPickResult === "lost"
                        ? "bg-red-600/20 text-red-700 dark:text-red-500 border-red-500/40 dark:border-red-500/30"
                        : "bg-amber-600/20 text-amber-700 dark:text-amber-500 border-amber-500/40 dark:border-amber-500/30";
                  return <Badge className={className}>{label}</Badge>;
                }
                const state = getUpDownWinningState({
                  pick: userPick,
                  currentScore: hydrated.currentScore,
                  baselineScore: hydrated.baselineScore,
                  tieRule: hydrated.tieRule,
                });
                const className =
                  state === "winning"
                    ? "bg-green-600/20 text-green-700 dark:text-green-500 border-green-500/40 dark:border-green-500/30"
                    : state === "behind"
                    ? "bg-red-600/20 text-red-700 dark:text-red-500 border-red-500/40 dark:border-red-500/30"
                    : "bg-amber-600/20 text-amber-700 dark:text-amber-500 border-amber-500/40 dark:border-amber-500/30";
                return <Badge className={className}>{UP_DOWN_STATE_LABELS[state]}</Badge>;
              })()}
              {/* Cash-out entry on the best real estate on the page —
                  the bar is fixed for the entire visit. Only when the
                  user actually holds live AMM shares on their pick and
                  trading is still open. */}
              {!isMarketClosed &&
                ammNetSharesFor(
                  userPick === "up" ? hydrated.upEntryId : hydrated.downEntryId,
                ) > 1e-6 && (
                  <Button
                    size="sm"
                    onClick={() => openCashOut(userPick)}
                    data-testid="button-sticky-cashout"
                    className="gap-1 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    Cash out
                  </Button>
                )}
            </div>
          ) : userBet && !userPick ? (
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full flex items-center justify-center shrink-0 bg-violet-500/25 dark:bg-violet-500/20 border border-violet-500/50 dark:border-violet-500/40">
                <ListChecks className="h-5 w-5 text-violet-700 dark:text-violet-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">Your position</p>
                <p className="text-sm font-semibold">Open stake on this market</p>
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                <VoxText text={formatVox(Number(userBet.stakeAmount || 0))} />
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <ClosedMarketActionTrigger isClosed={isMarketClosed} message={closedMarketMessage} side="top" align="center">
                  <Button
                    className="bg-[#00C853]/10 border border-[#00C853]/50 text-[#00C853] hover:border-[#00C853]/80 hover:bg-[#00C853]/20 py-3 h-auto text-base font-semibold"
                    onClick={() => handleSelect("up")}
                  >
                    <TrendingUp className="h-5 w-5 mr-2" />
                    UP
                  </Button>
                </ClosedMarketActionTrigger>
                <ClosedMarketActionTrigger isClosed={isMarketClosed} message={closedMarketMessage} side="top" align="center">
                  <Button
                    className="bg-[#FF0000]/10 border border-[#FF0000]/50 text-[#FF0000] hover:border-[#FF0000]/80 hover:bg-[#FF0000]/20 py-3 h-auto text-base font-semibold"
                    onClick={() => handleSelect("down")}
                  >
                    <TrendingDown className="h-5 w-5 mr-2" />
                    DOWN
                  </Button>
                </ClosedMarketActionTrigger>
              </div>
              {!isMarketClosed && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 text-center mt-2 flex items-center justify-center gap-1">
                  <Activity className="h-3.5 w-3.5" />
                  Live LMSR pricing — trade until 5 minutes before resolution
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Stake Modal — buy only; cash-out lives in CashOutSheet below. */}
      <StakeModal
        selection={pendingSelection}
        open={stakeModalOpen}
        onClose={() => {
          setStakeModalOpen(false);
          setPendingSelection(null);
        }}
        onConfirm={handleConfirmStake}
        walletBalance={walletCredits}
        onDirectionChange={handleDirectionChange}
        // Detail page polls /api/native-markets/updown every 60 s so
        // the modal can lean on the parent's refreshed state instead
        // of the snapshot frozen at `handleSelect` time.
        liveAmmState={hydrated.ammState ?? null}
      />

      <CashOutSheet
        selection={cashOutSelection}
        open={cashOutOpen}
        onClose={() => {
          setCashOutOpen(false);
          setCashOutSelection(null);
        }}
        onConfirmSell={handleConfirmCashOut}
        liveAmmState={hydrated.ammState ?? null}
      />
    </div>
  );
}
