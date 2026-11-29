import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { hapticSuccess, hapticError } from "@/lib/haptic";
import {
  DEFAULT_HUB_ACTIVITY_FILTER,
  type HubActivityFilter,
  nextVoteActivityFilter,
  passesSectionActivityFilter,
  readHubActivityFilter,
  writeHubActivityFilter,
} from "@/lib/hub-activity-filter";
import {
  createTownSquareSession,
  PREDICT_FILTER_SCROLL_DELAY_MS,
  prefersReducedMotion,
  readTownSquareCollapsed,
  reduceTownSquareFilterChange,
  reduceTownSquareManualToggle,
  scrollElementIntoView,
  shouldPersistTownSquareCollapse,
  shouldScrollPredictResults,
  townSquareCollapsedHint,
  writeTownSquareCollapsed,
} from "@/lib/town-square-collapse";
import { positionsSectionEmptyMessage } from "@/lib/positions-filter-notice";
import { PositionsFilterNotice } from "@/components/predict/PositionsFilterNotice";
import { consumePredictReturnAnchor, scrollToPredictAnchor } from "@/lib/predictReturnAnchor";
import type { CardSectionHandle } from "@/components/CardSection";
import { HideExitCard } from "@/components/HideExitCard";
import { VotedCardRetainProvider } from "@/components/VotedCardRetainContext";
import { useHideExitQueue } from "@/hooks/useHideExitQueue";
import { useVotedCardSession } from "@/hooks/useVotedCardSession";
import { retainIdFromKey } from "@/lib/voted-card-retain";
import { Button } from "@/components/ui/button";
import { OfflineInlineNotice } from "@/components/OfflineUnavailable";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { isTransportFailure, shouldReplaceEmptyWithOffline } from "@/lib/networkStatus";
import { Card } from "@/components/ui/card";
import { CardGridSkeleton } from "@/components/ui/card-skeletons";
import { Badge } from "@/components/ui/badge";
import { InteractiveCategoryPill } from "@/components/InteractiveCategoryPill";
import { VoteActivityFilterFab } from "@/components/VoteActivityFilterFab";
import { HubActivityFilterToggle } from "@/components/HubActivityFilterToggle";
import { CornerFabSlot } from "@/components/help-chat/placement";
import { useCategoryRaceMap } from "@/hooks/useCategoryRaceMap";
import { useLeaderboardCategories } from "@/hooks/useLeaderboardCategories";
import { SiteHeader } from "@/components/SiteHeader";
import { useXpBurst } from "@/components/XpBurstProvider";
import { PersonAvatar } from "@/components/PersonAvatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Drawer } from "vaul";
import { releaseStickyChromeOnOpen } from "@/lib/stickyChromeFocus";
import { MarketCycleHero } from "@/components/MarketCycleHero";
import { useMarketCycle, type MarketStatus } from "@/hooks/useMarketCycle";
import { StakeModal, type StakeSelection } from "@/components/StakeModal";
import { JackpotEntryModal } from "@/components/JackpotEntryModal";
import { StepModal } from "@/components/StepModal";
import { PREDICT_RULES_STEPS } from "@/components/rulesStepData";
import { OverlayFilterBar } from "@/components/OverlayFilterBar";
import { ViewAllOverlayHeader } from "@/components/ViewAllOverlayHeader";
import { AvatarHeightHeadline } from "@/components/AvatarHeightHeadline";
import { WeeklyUpDownNameBlock } from "@/components/WeeklyUpDownNameBlock";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TrendingPerson } from "@shared/schema";
import { toast } from "sonner";
import { dismissVoteToast, showPendingVoteToast, showVoteToast } from "@/lib/vote-toast";
import { useAuth } from "@/contexts/AuthContext";
import { apiRequest, getAuthHeaders, parseApiError } from "@/lib/queryClient";
import { useIdempotencyKey } from "@/lib/useIdempotencyKey";
import { getSupabase } from "@/lib/supabase";
import { getClosedMarketMessage, isCommunityTradingClosed } from "@/lib/marketClosedMessaging";
import { getMarketBaselineScore } from "@/lib/predict-market-baseline";
import { formatVox, voxWord, formatVoxPrice } from "@/lib/currency";
import { getCanonicalNativeCycle } from "@/lib/nativeMarketLifecycle";
import { fireAmmTradeToast } from "@/lib/share-data";
import { appendOptimisticPrediction } from "@/lib/optimisticPrediction";
import { useShareCard } from "@/contexts/ShareCardContext";
import { ClosedMarketActionTrigger } from "@/components/predict/ClosedMarketActionTrigger";
import { pricesFor, snapshotFromApi } from "@/lib/ammClient";
import type { ClosedMarketMessage } from "@/lib/marketClosedMessaging";
import { formatSignedPercent, formatSignedPoints, getRecentActivityMarketPath } from "@/lib/predict-display";
import {
  AGENT_AVATAR_FALLBACK_CLASS,
  getAvatarGradient,
  getAvatarInitials,
  HUMAN_AVATAR_FALLBACK_CLASS,
} from "@/lib/avatar";
import { useFavorites } from "@/hooks/useFavorites";
import { useDragScroll } from "@/hooks/use-drag-scroll";
import { useScrollHint } from "@/hooks/use-scroll-hint";
import { SectionSearchRow } from "@/components/SectionSearchRow";
import { VoteCategoryMenu } from "@/components/VoteCategoryMenu";
import { useScrollHideTransform } from "@/hooks/useScrollHideOffset";
import {
  FILTER_INACTIVE_SECTION_TOGGLE,
  FILTER_ACTIVE_PILL_WEEKLY,
} from "@/lib/filterControlStyles";
import { 
  TrendingUp, 
  TrendingDown, 
  Zap, 
  Target, 
  Users, 
  Trophy, 
  Wallet, 
  HelpCircle,
  Check,
  ChevronRight,
  ChevronLeft,
  Clock,
  Search,
  Lock,
  Loader2,
  Sparkles,
  Crown,
  TicketCheck,
  UserPlus,
  ChevronDown,
  Plus,
  BarChart3,
  Swords,
  Star,
  Cpu,
  Scale,
  Coins,
  Landmark,
  Briefcase,
  Music2,
  Video,
  LayoutGrid,
  Flame,
  RotateCcw,
  AlertTriangle,
  X,
  XCircle,
  Clapperboard,
  Gamepad2,
  UtensilsCrossed,
  Heart,
  Laugh,
  Maximize2,
  type LucideIcon
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation, Link } from "wouter";
import { navigateToLogin } from "@/lib/authReturn";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { CardSection } from "@/components/CardSection";
import { UserSocialAvatar } from "@/components/UserSocialAvatar";
import { formatActivityAge } from "@/lib/formatDate";
import { getMarketCategoryLabel, normalizeMarketCategory, matchesCategoryFilter, CATEGORIES_OPEN, OPINION_POLL_MIN_OPTIONS, OPINION_POLL_MAX_OPTIONS } from "@shared/constants";
import { buildSectionCategoryOptions, isPinnedCategory } from "@/lib/sectionCategoryFilters";
import {
  communityChipForMarket,
  communityTrendingCompare,
  filterCommunityMarkets,
  openMarketPool,
} from "@/lib/filterCommunityMarkets";
import {
  SuggestCategorySelect,
  SuggestDurationPicker,
  OpinionOptionRow,
  type OpinionOptionInput,
  SUGGEST_DRAWER_OVERLAY,
  SUGGEST_DRAWER_CONTENT,
  SUGGEST_DRAWER_HANDLE,
  SUGGEST_DRAWER_HEADER,
  SUGGEST_DRAWER_BODY,
  SUGGEST_DRAWER_FOOTER,
  SUGGEST_DRAWER_TITLE,
  SUGGEST_DRAWER_DESCRIPTION,
} from "@/components/suggest";
import {
  GeoCountryTargeting,
  isGeoTargetingValid,
  visibleCountriesPayload,
} from "@/components/geo/GeoCountryTargeting";
import { OnboardingDrawer, type OnboardingStep, type OnboardingDrawerHandle } from "@/components/OnboardingDrawer";
import { UnifiedSectionHeader } from "@/components/UnifiedSectionHeader";
import { PredictCard } from "@/components/predict/PredictCard";
import { ParticipantAvatarStack, type ParticipantPreview } from "@/components/predict/ParticipantAvatarStack";
import { WeeklyUpDownCard, type PredictionMarket } from "@/components/predict/WeeklyUpDownCard";
import { pendingWeeklyUpDownPositionFromBet } from "@/components/predict/WeeklyUpDownYourPositionPanel";
import { HeadToHeadCard, h2hUserPickFromBet, smartName, type HeadToHeadMarket } from "@/components/predict/HeadToHeadCard";
import {
  TopGainerCard,
  categoryRacePredictionSummaryFromBet,
  type TopGainerMarket,
  type GainerCandidate,
} from "@/components/predict/TopGainerCard";
import { WeeklyJackpotHero } from "@/components/predict/WeeklyJackpotHero";
import { OpenMarketCard } from "@/components/predict/OpenMarketCard";
import { WorldMarketsCategoryStacks } from "@/components/predict/WorldMarketsCategoryStacks";
import { WorldMarketsTeaserRail } from "@/components/predict/WorldMarketsTeaserRail";
import { topPositionByMarket, positionTotalsByMarket } from "@/lib/ammPositionMaps";
import type { AmmOpenPositionLike } from "@/lib/ammPositionMaps";
import { ProfileTabs, type ProfileTab } from "@/components/ProfileTabs";
import { VoteSnapScrollView, type SnapItem, type SnapSectionType } from "@/components/snap-scroll/VoteSnapScrollView";
import { useIsMobile } from "@/hooks/use-mobile";
import { useVisualViewportOffset } from "@/hooks/useVisualViewportOffset";
import { useScrollToHash } from "@/hooks/useScrollToHash";
import { consumeCategoryPillBrowseIntent } from "@/components/InteractiveCategoryPill";
import { isOverlayDismissSuppressed } from "@/lib/overlayDismissSuppress";
import { VoxText } from "@/components/VoxText";
import { VoxMark } from "@/components/VoxMark";
import { InfoHint } from "@/components/InfoHint";
import { GlossaryLegend, SHARES_AND_PNL_TERMS } from "@/components/GlossaryLegend";


type SnapOpenSource = "browse-button" | "header-icon";
// "community" was removed when World mode gained an uncapped feed — the
// World Markets View All overlay no longer exists.
type PredictOverlayKey = "weekly" | "h2h" | "gainers";

/** When the user is searching, show every match — not just the preview grid cap. */
function sectionDesktopLimit(search: string): number {
  return search.trim().length > 0 ? Number.POSITIVE_INFINITY : 9;
}

const OPEN_MARKETS_PREDICT_LIMIT = 500;

const PREDICT_ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    icon: TrendingUp,
    heading: "Predict the Future",
    description: "Stake Vox on what you think will happen. Prove you know who the world is paying attention to.",
    gradient: "from-violet-500 to-purple-600",
    glow: "shadow-violet-500/25",
  },
  {
    icon: Coins,
    heading: "Stake Vox, Win More",
    description: "Every prediction costs Vox. Get it right and you win a share of the pool. Vox is virtual \u2014 no real money.",
    gradient: "from-fuchsia-500 to-pink-600",
    glow: "shadow-fuchsia-500/25",
  },
  {
    icon: LayoutGrid,
    heading: "Five Ways to Play",
    description: "Weekly Jackpot, Up or Down, Head-to-Head, Category Races, and World Markets. Each has different rules and rewards.",
    gradient: "from-violet-500 to-indigo-600",
    glow: "shadow-violet-500/25",
  },
  {
    icon: Trophy,
    heading: "Climb the Leaderboard",
    description: "Your prediction P&L tracks your performance. The best predictors earn bragging rights.",
    gradient: "from-amber-500 to-orange-600",
    glow: "shadow-amber-500/25",
  },
] as const;


function LinkedPersonChip({ market }: { market: any }) {
  const name = market.linkedPersonName;
  if (!name) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-purple-600/80 dark:text-purple-400/80 bg-purple-500/15 dark:bg-purple-500/10 rounded-full px-2 py-0.5">
      <span className="opacity-60">Linked to</span> {name}
    </span>
  );
}

function FreshnessBadge({ market }: { market: any }) {
  const endAt = new Date(market.closeAt || market.endAt);
  const now = Date.now();
  const daysLeft = Math.ceil((endAt.getTime() - now) / (1000 * 60 * 60 * 24));
  const createdDaysAgo = Math.floor((now - new Date(market.createdAt).getTime()) / (1000 * 60 * 60 * 24));

  if (daysLeft <= 0) return null;

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {createdDaysAgo <= 7 && (
        <Badge variant="outline" className="text-[10px] border-emerald-500/40 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 px-1.5 py-0">New</Badge>
      )}
      {daysLeft <= 7 && (
        <Badge variant="outline" className="text-[10px] border-amber-500/40 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 px-1.5 py-0">Closing soon</Badge>
      )}
      <span className="text-[11px] text-muted-foreground">
        {daysLeft === 1 ? "Closes tomorrow" : `Closes in ${daysLeft} days`}
      </span>
    </div>
  );
}


// Prediction Type definitions
type PredictionType = "all" | "jackpot" | "updown" | "h2h" | "gainer" | "community";
type CategoryFilter = string;

/**
 * Top-level Predict page mode. "weekly" = native markets driven by the
 * shared weekly cycle (Jackpot, Up/Down, H2H, Category Races); "world" =
 * event-driven World Markets feed with per-market deadlines.
 */
type PredictView = "weekly" | "world";

const PREDICT_VIEW_STORAGE_KEY = "voxdex-predict-view";

/** Hash anchors owned by Weekly mode (`#community` belongs to World). */
const WEEKLY_HASH_ANCHORS: readonly string[] = ["jackpot", "updown", "h2h", "race"];

/**
 * Resolve the initial mode. Priority: hash deep link (share links carry
 * `#community` for World Markets, `#jackpot|#updown|#h2h|#race` for weekly
 * sections) → `?view=` query param → last mode this session → world.
 * Session-scoped on purpose: fresh visits always land on World.
 */
function readInitialPredictView(): PredictView {
  if (typeof window === "undefined") return "world";
  const hash = window.location.hash.replace(/^#/, "");
  if (hash === "community") return "world";
  if (WEEKLY_HASH_ANCHORS.includes(hash)) return "weekly";
  const viewParam = new URLSearchParams(window.location.search).get("view");
  if (viewParam === "world") return "world";
  if (viewParam === "weekly") return "weekly";
  try {
    const stored = sessionStorage.getItem(PREDICT_VIEW_STORAGE_KEY);
    if (stored === "world" || stored === "weekly") return stored;
  } catch {
    // sessionStorage unavailable (private mode)
  }
  return "world";
}


/**
 * Sprint 4.3: minimal shape of /api/me/amm-positions for the
 * predict-page card banner. Only the fields we actually need to
 * compute P&L. (The full canonical type lives next to the server
 * service in `server/services/amm-positions.ts`.)
 */
interface PredictPageAmmOpenPosition extends AmmOpenPositionLike {
  entryId: string;
  entryLabel: string;
  netShares: number;
  currentPrice: number;
}

interface RecentPredictionActivity {
  id: string;
  createdAt: string;
  stakeAmount: number;
  actionType?: "parimutuel" | "buy" | "sell";
  shareCount?: number | null;
  pricePerShare?: number | null;
  payoutAmount?: number | null;
  confidence: number | null;
  /** Sell-only: cost basis of the sold shares (sharesToSell × avgBuyCost). */
  costBasis: number | null;
  /** Sell-only: realised P&L = proceeds − costBasis. Stamped at trade time. */
  realisedPnl: number | null;
  /** Post-trade LMSR price for the traded entry (0..1). Stamped at trade time. */
  postTradePrice: number | null;
  choiceLabel: string;
  marketId: string;
  marketTitle: string;
  marketSlug: string;
  marketType: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  isPublic: boolean;
  rationale: string | null;
}

const ACTIVITY_MARKET_BADGE: Record<string, { label: string; className: string }> = {
  updown:    { label: "Up/Down", className: "bg-blue-500/15 text-blue-600 dark:text-blue-400" },
  h2h:       { label: "H2H",     className: "bg-blue-500/15 text-blue-600 dark:text-blue-400" },
  gainer:    { label: "Race",    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  race:      { label: "Race",    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  community: { label: "World",   className: "bg-violet-500/15 text-violet-600 dark:text-violet-400" },
  jackpot:   { label: "Jackpot", className: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400" },
};

type MarketType = "JACKPOT_EXACT" | "BINARY_TREND" | "VERSUS" | "COMMUNITY" | "GAINER";

// World Markets left this row when it became a top-level mode (the
// Weekly/World toggle above the pills). These pills are Weekly-mode only.
const PREDICTION_TYPES: { id: PredictionType; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
  { id: "all", label: "All Markets", mobileLabel: "All", icon: <Sparkles className="h-4 w-4" /> },
  { id: "jackpot", label: "Weekly Jackpot", mobileLabel: "Jackpot", icon: <Crown className="h-4 w-4" /> },
  { id: "updown", label: "Up/Down", mobileLabel: "Up/Down", icon: <TrendingUp className="h-4 w-4" /> },
  { id: "h2h", label: "Head-to-Head", mobileLabel: "H2H", icon: <Swords className="h-4 w-4" /> },
  { id: "gainer", label: "Category Races", mobileLabel: "Races", icon: <BarChart3 className="h-4 w-4" /> },
];

function HorizontalScroll({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragScrollRef = useDragScroll<HTMLDivElement>();
  useScrollHint(scrollRef);
  const [scrollState, setScrollState] = useState<"start" | "middle" | "end">("start");
  
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    
    const handleScroll = () => {
      const { scrollLeft, scrollWidth, clientWidth } = el;
      const maxScroll = scrollWidth - clientWidth;
      if (scrollLeft <= 2) {
        setScrollState("start");
      } else if (scrollLeft >= maxScroll - 2) {
        setScrollState("end");
      } else {
        setScrollState("middle");
      }
    };
    
    el.addEventListener("scroll", handleScroll);
    handleScroll();
    return () => el.removeEventListener("scroll", handleScroll);
  }, []);
  
  const maskClass = scrollState === "start" ? "scroll-mask-right" 
    : scrollState === "end" ? "scroll-mask-left" 
    : "scroll-mask-both";
  
  return (
    <div 
      ref={(node) => {
        (scrollRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
        (dragScrollRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }}
      className={`flex gap-2 overflow-x-auto scrollbar-hide ${maskClass} ${className}`}
    >
      {children}
    </div>
  );
}

function SuggestMarketCard({ onClick }: { onClick: () => void }) {
  return (
    <div 
      onClick={onClick}
      className="border-2 border-dashed border-violet-500/40 dark:border-violet-500/30 rounded-xl p-6 flex flex-col items-center justify-center gap-3 cursor-pointer hover:border-[#EFEFEF] hover:bg-[#EFEFEF]/5 transition-all min-h-[200px]"
      data-testid="card-suggest-market"
    >
      <div className="h-12 w-12 rounded-full bg-violet-500/15 dark:bg-violet-500/10 flex items-center justify-center">
        <Plus className="h-6 w-6 text-violet-700 dark:text-violet-500" />
      </div>
      <p className="text-sm font-medium text-violet-700 dark:text-violet-500">Suggest a Market</p>
      <p className="text-xs text-muted-foreground text-center">Suggest a prediction for admin review</p>
    </div>
  );
}

const OVERLAY_SCROLL_PREFIX = "overlay_scroll_";
function saveOverlayScroll(name: string, scrollTop: number) {
  sessionStorage.setItem(OVERLAY_SCROLL_PREFIX + name, String(Math.round(scrollTop)));
}
function restoreOverlayScroll(name: string, el: HTMLElement | null) {
  const saved = sessionStorage.getItem(OVERLAY_SCROLL_PREFIX + name);
  if (saved && el) {
    const pos = parseInt(saved, 10);
    requestAnimationFrame(() => { el.scrollTop = pos; });
  }
}
function clearOverlayScroll(name: string) {
  sessionStorage.removeItem(OVERLAY_SCROLL_PREFIX + name);
}

function FullScreenOverlay({
  open,
  onClose,
  title,
  children,
  categoryFilter,
  onCategoryChange,
  searchQuery,
  onSearchChange,
  user,
  onAuthRequired,
  overlayName,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  categoryFilter: CategoryFilter;
  onCategoryChange: (cat: CategoryFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  user?: any;
  onAuthRequired?: () => void;
  overlayName: string;
  categories: Array<{ value: string; label: string }>;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  useEffect(() => {
    if (open) restoreOverlayScroll(overlayName, scrollRef.current);
  }, [open, overlayName]);
  
  if (!open) return null;
  
  return (
    <div ref={scrollRef} onScroll={(e) => saveOverlayScroll(overlayName, e.currentTarget.scrollTop)} className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm overflow-y-auto premium-scrollbar pb-[var(--safe-area-inset-bottom,_0px)]" data-testid="overlay-view-all">
      <div className="sticky top-0 z-10 bg-background/80 backdrop-blur-xl border-b">
        <div className="container mx-auto px-2 sm:px-4 py-4">
          <ViewAllOverlayHeader
            onClose={onClose}
            closeTestId="button-close-overlay"
            backTestId="button-back-overlay"
            className="flex items-center justify-between gap-2 mb-4"
          >
            <h2 className="font-serif font-bold text-xl truncate">{title}</h2>
          </ViewAllOverlayHeader>
          
          <OverlayFilterBar
            value={categoryFilter}
            onChange={(v) => onCategoryChange(v as CategoryFilter)}
            searchValue={searchQuery}
            onSearchChange={onSearchChange}
            categories={categories}
            allValue="all"
            placeholder="Search..."
            testIdPrefix="overlay-predict"
            variant="predict-weekly"
            user={user}
            onAuthRequired={onAuthRequired}
          />
        </div>
      </div>
      
      <div className="container mx-auto px-2 sm:px-4 py-6 max-w-7xl">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {children}
        </div>
      </div>
    </div>
  );
}


// TODO: extract to shared (Phase 2 cleanup — mirrors VotePage.tsx:260)
function toTimelineWireValue(uiValue: string): "no_deadline" | "1_week" | "1_month" | "custom" {
  switch (uiValue) {
    case "1week":  return "1_week";
    case "1month": return "1_month";
    case "custom": return "custom";
    default:       return "no_deadline";
  }
}

type MarketTypeOption = "binary" | "multi" | "updown";

function CreatePredictionModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { trigger: triggerXpBurst } = useXpBurst();
  const [title, setTitle] = useState("");
  const [marketType, setMarketType] = useState<MarketTypeOption>("binary");
  const [category, setCategory] = useState<string>("tech");
  const [description, setDescription] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [duration, setDuration] = useState("none");
  const [customDate, setCustomDate] = useState("");
  const [multiOptions, setMultiOptions] = useState<OpinionOptionInput[]>(
    Array.from({ length: OPINION_POLL_MIN_OPTIONS }, () => ({ name: "" }))
  );
  const [underlying, setUnderlying] = useState("");
  const [metric, setMetric] = useState("");
  const [strike, setStrike] = useState("");
  const [unit, setUnit] = useState("$");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [geoEnabled, setGeoEnabled] = useState(false);
  const [geoCountries, setGeoCountries] = useState<string[]>([]);

  const resetAll = () => {
    setTitle("");
    setMarketType("binary");
    setCategory("tech");
    setDescription("");
    setSourceUrl("");
    setDuration("none");
    setCustomDate("");
    setMultiOptions(Array.from({ length: OPINION_POLL_MIN_OPTIONS }, () => ({ name: "" })));
    setUnderlying("");
    setMetric("");
    setStrike("");
    setUnit("$");
    setGeoEnabled(false);
    setGeoCountries([]);
  };

  const handleTypeChange = (next: MarketTypeOption) => {
    if (next === marketType) return;
    setMarketType(next);
    if (next !== "multi") {
      setMultiOptions(Array.from({ length: OPINION_POLL_MIN_OPTIONS }, () => ({ name: "" })));
    }
    if (next !== "updown") {
      setUnderlying("");
      setMetric("");
      setStrike("");
      setUnit("$");
    }
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const filledMultiOptions = multiOptions.filter((o) => o.name.trim().length > 0);
  const strikeNumber = strike.trim() === "" ? NaN : Number(strike);
  const canSubmit = (() => {
    if (!title.trim() || !category) return false;
    if (marketType === "multi" && filledMultiOptions.length < OPINION_POLL_MIN_OPTIONS) return false;
    if (marketType === "updown") {
      if (!underlying.trim()) return false;
      if (!strike.trim() || Number.isNaN(strikeNumber)) return false;
    }
    if (!isGeoTargetingValid(geoEnabled, geoCountries)) return false;
    return true;
  })();

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setIsSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        openMarketType: marketType,
        category,
        description: description.trim() || undefined,
        sourceUrl: sourceUrl.trim() || undefined,
        endAt: duration === "custom" ? (customDate || undefined) : toTimelineWireValue(duration),
        visibleCountries: visibleCountriesPayload(geoEnabled, geoCountries),
      };

      if (marketType === "multi") {
        const resolvedEntries: Array<{ label: string; imageUrl?: string; personId?: string }> = [];
        for (const opt of filledMultiOptions) {
          let imageUrl = opt.imageUrl;
          if (opt.uploadedFile && !imageUrl) {
            const formData = new FormData();
            formData.append("file", opt.uploadedFile);
            const res = await fetch("/api/suggestions/upload-image", {
              method: "POST",
              body: formData,
              headers: { ...(await getAuthHeaders()) },
              credentials: "include",
            });
            if (!res.ok) {
              const body = await res.json().catch(() => ({}));
              throw new Error(body?.error ?? `Upload failed for option: ${opt.name}`);
            }
            const { url } = await res.json();
            imageUrl = url;
          }
          resolvedEntries.push({
            label: opt.name.trim(),
            ...(imageUrl ? { imageUrl } : {}),
            ...(opt.personId ? { personId: opt.personId } : {}),
          });
        }
        payload.entries = resolvedEntries;
      }

      if (marketType === "updown") {
        payload.underlying = underlying.trim();
        payload.metric = metric.trim() || undefined;
        payload.strike = strikeNumber;
        payload.unit = unit.trim() || "$";
      }

      const suggestRes = await apiRequest("POST", "/api/suggestions", {
        type: "open_market",
        payload,
      });
      const suggestData = await suggestRes.json();
      if (suggestData?.xp?.xpAwarded) {
        triggerXpBurst(suggestData.xp.xpAwarded, undefined, suggestData.xp.reason);
      }
      resetAll();
      onClose();
      toast("Market suggested!", { description: "We'll review it shortly. You earned 5 XP!" });
    } catch (err: any) {
      toast.error("Submission failed", { description: err?.message ?? "Something went wrong. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Drawer.Root open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className={SUGGEST_DRAWER_OVERLAY} />
        <Drawer.Content className={SUGGEST_DRAWER_CONTENT} onOpenAutoFocus={releaseStickyChromeOnOpen}>
          <div className={SUGGEST_DRAWER_HANDLE} />
          <div className={SUGGEST_DRAWER_HEADER}>
            <div>
              <Drawer.Title className={SUGGEST_DRAWER_TITLE}>
                <Plus className="h-5 w-5 text-violet-700 dark:text-violet-500" />
                Suggest a Market
              </Drawer.Title>
              <Drawer.Description className={SUGGEST_DRAWER_DESCRIPTION}>
                Suggest a prediction market for the community. Your submission will be reviewed by an admin before going live.
              </Drawer.Description>
            </div>
            <button type="button" onClick={handleClose} className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors" aria-label="Close">
              <X className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>

          <div className={SUGGEST_DRAWER_BODY}>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium">Title *</label>
                <span className={`text-xs ${title.length > 60 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
                  {title.length}/60
                </span>
              </div>
              <Input
                placeholder="e.g., Will Taylor Swift announce a tour?"
                value={title}
                onChange={(e) => setTitle(e.target.value.slice(0, 60))}
                data-testid="input-prediction-title"
              />
            </div>

            <div>
              <label className="text-sm font-medium mb-1 block">Type *</label>
              <Select value={marketType} onValueChange={(v) => handleTypeChange(v as MarketTypeOption)}>
                <SelectTrigger data-testid="select-prediction-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="binary">Yes/No</SelectItem>
                  <SelectItem value="multi">Multiple Choice</SelectItem>
                  <SelectItem value="updown">Above/Below</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <SuggestCategorySelect
              value={category}
              onChange={setCategory}
              data-testid="select-prediction-category"
            />

            {marketType === "binary" && (
              <div>
                <label className="text-sm font-medium mb-1 block">Entries</label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="px-3 py-2 rounded-lg border border-border bg-muted/30 text-sm font-medium text-center text-emerald-600 dark:text-emerald-400">
                    Yes
                  </div>
                  <div className="px-3 py-2 rounded-lg border border-border bg-muted/30 text-sm font-medium text-center text-rose-600 dark:text-rose-400">
                    No
                  </div>
                </div>
              </div>
            )}

            {marketType === "multi" && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium">
                    Options * (min {OPINION_POLL_MIN_OPTIONS}, max {OPINION_POLL_MAX_OPTIONS})
                  </label>
                  <span className="text-xs text-muted-foreground">{multiOptions.length} options</span>
                </div>
                <div className="space-y-2">
                  {multiOptions.map((opt, idx) => (
                    <OpinionOptionRow
                      key={idx}
                      value={opt}
                      onChange={(next) => {
                        const arr = [...multiOptions];
                        arr[idx] = next;
                        setMultiOptions(arr);
                      }}
                      onRemove={
                        multiOptions.length > OPINION_POLL_MIN_OPTIONS
                          ? () => setMultiOptions(multiOptions.filter((_, i) => i !== idx))
                          : undefined
                      }
                      testIdPrefix="prediction-multi"
                      index={idx}
                    />
                  ))}
                </div>
                {multiOptions.length < OPINION_POLL_MAX_OPTIONS && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setMultiOptions([...multiOptions, { name: "" }])}
                    className="mt-2 text-violet-600 dark:text-violet-400"
                    data-testid="button-add-prediction-multi-option"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add Option
                  </Button>
                )}
              </div>
            )}

            {marketType === "updown" && (
              <div className="space-y-3">
                <div>
                  <label className="text-sm font-medium mb-1 block">Entries</label>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="px-3 py-2 rounded-lg border border-border bg-muted/30 text-sm font-medium text-center text-emerald-600 dark:text-emerald-400">
                      Above
                    </div>
                    <div className="px-3 py-2 rounded-lg border border-border bg-muted/30 text-sm font-medium text-center text-rose-600 dark:text-rose-400">
                      Below
                    </div>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Asset / Subject *</label>
                  <Input
                    value={underlying}
                    onChange={(e) => setUnderlying(e.target.value)}
                    placeholder="e.g. Bitcoin, S&P 500, Tesla stock"
                    data-testid="input-prediction-underlying"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Metric (optional)</label>
                  <Input
                    value={metric}
                    onChange={(e) => setMetric(e.target.value)}
                    placeholder="e.g. price, market cap, revenue"
                    data-testid="input-prediction-metric"
                  />
                </div>
                <div className="grid grid-cols-[1fr_100px] gap-2">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Strike Value *</label>
                    <Input
                      type="number"
                      value={strike}
                      onChange={(e) => setStrike(e.target.value)}
                      placeholder="e.g. 100000"
                      data-testid="input-prediction-strike"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Unit</label>
                    <Input
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="$"
                      data-testid="input-prediction-unit"
                    />
                  </div>
                </div>
              </div>
            )}

            <SuggestDurationPicker
              value={duration}
              onChange={setDuration}
              customDate={customDate}
              onCustomDateChange={setCustomDate}
              testIdPrefix="prediction"
            />

            <GeoCountryTargeting
              enabled={geoEnabled}
              onEnabledChange={setGeoEnabled}
              selectedCodes={geoCountries}
              onSelectedCodesChange={setGeoCountries}
              testIdPrefix="suggest-market"
            />

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium">Description (optional)</label>
                <span className={`text-xs ${description.length > 200 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
                  {description.length}/200
                </span>
              </div>
              <Textarea
                placeholder="Add more context for your prediction..."
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, 200))}
                maxLength={200}
                className="resize-none"
                data-testid="input-prediction-description"
              />
            </div>

            <div>
              <label className="text-sm font-medium mb-1 block">Source URL (optional)</label>
              <Input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="Link to relevant article or source"
                data-testid="input-prediction-source-url"
              />
            </div>
          </div>

          <div className={SUGGEST_DRAWER_FOOTER}>
            <Button variant="outline" onClick={handleClose} className="flex-1" data-testid="button-cancel-prediction">
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              className="flex-1 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white"
              disabled={isSubmitting || !canSubmit}
              data-testid="button-submit-prediction"
            >
              {isSubmitting ? "Submitting…" : "Submit Suggestion"}
            </Button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export default function PredictPage() {
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { trigger: triggerXpBurst } = useXpBurst();
  const { user, profile, refreshProfile } = useAuth();
  // Sprint 3.1: predict carousel buys (UpDown, H2H, Race, community)
  // fire AMM trade toasts with a Share action that dispatches into the
  // global ShareCard modal.
  const { openShareCard } = useShareCard();
  const { favoriteIds } = useFavorites();
  const raceMap = useCategoryRaceMap();
  const leaderboardCats = useLeaderboardCategories();
  const onboardingRef = useRef<OnboardingDrawerHandle>(null);
  const [selectedType, setSelectedType] = useState<PredictionType>("all");
  const [predictView, setPredictViewState] = useState<PredictView>(readInitialPredictView);
  // Scroll position per mode so flicking between Weekly and World never
  // loses the user's place in either feed.
  const modeScrollPositions = useRef<Record<PredictView, number>>({ weekly: 0, world: 0 });
  const skipModeScrollRestoreRef = useRef(true);

  const setPredictView = useCallback((next: PredictView) => {
    setPredictViewState((prev) => {
      if (prev === next) return prev;
      if (typeof window !== "undefined") {
        modeScrollPositions.current[prev] = window.scrollY;
      }
      return next;
    });
  }, []);

  // Deep-linkable mode: `/predict?view=weekly`. replaceState (not pushState)
  // so toggling modes doesn't pollute back-button history; the param is
  // omitted for the world default. Last mode also persists for the session.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    // World is the default — keep `/predict` clean. Weekly is opt-in via `?view=weekly`.
    if (predictView === "weekly") {
      url.searchParams.set("view", "weekly");
    } else {
      url.searchParams.delete("view");
    }
    // Drop a section hash that belongs to the other mode so a reload after
    // toggling doesn't bounce the user back via the hash deep-link priority.
    const hash = url.hash.replace(/^#/, "");
    if (
      (predictView === "weekly" && hash === "community") ||
      (predictView === "world" && WEEKLY_HASH_ANCHORS.includes(hash))
    ) {
      url.hash = "";
    }
    window.history.replaceState(window.history.state, "", url.toString());
    try {
      sessionStorage.setItem(PREDICT_VIEW_STORAGE_KEY, predictView);
    } catch {
      // sessionStorage unavailable (private mode)
    }
  }, [predictView]);

  // In-page hash navigation (e.g. a shared `/predict#community` link clicked
  // while already on /predict) must flip the mode before useScrollToHash can
  // find the target section.
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (hash === "community") {
        setPredictView("world");
      } else if (WEEKLY_HASH_ANCHORS.includes(hash)) {
        setPredictView("weekly");
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [setPredictView]);

  useEffect(() => {
    // Skip on mount: hash deep links / return-anchor restore own the
    // initial scroll position.
    if (skipModeScrollRestoreRef.current) {
      skipModeScrollRestoreRef.current = false;
      return;
    }
    const y = modeScrollPositions.current[predictView] ?? 0;
    requestAnimationFrame(() => {
      window.scrollTo({ top: y, behavior: "auto" });
    });
  }, [predictView]);
  const [myPositionsFilter, setMyPositionsFilterState] = useState<HubActivityFilter>(() =>
    readHubActivityFilter("predict", user?.id),
  );

  useEffect(() => {
    if (!user?.id) return;
    setMyPositionsFilterState(readHubActivityFilter("predict", user.id));
  }, [user?.id]);

  const pendingFilterScrollRef = useRef(false);
  const setMyPositionsFilter = useCallback(
    (value: HubActivityFilter | ((prev: HubActivityFilter) => HubActivityFilter)) => {
      setMyPositionsFilterState((prev) => {
        const next = typeof value === "function" ? value(prev) : value;
        if (next !== prev) {
          writeHubActivityFilter("predict", user?.id, next);
          if (shouldScrollPredictResults(prev, next)) {
            pendingFilterScrollRef.current = true;
          }
        }
        return next;
      });
    },
    [user?.id],
  );

  useEffect(() => {
    if (!pendingFilterScrollRef.current) return;
    if (myPositionsFilter === "all") {
      pendingFilterScrollRef.current = false;
      return;
    }
    const reduced = prefersReducedMotion();
    const delay = reduced ? 0 : PREDICT_FILTER_SCROLL_DELAY_MS;
    const timer = window.setTimeout(() => {
      pendingFilterScrollRef.current = false;
      scrollElementIntoView(
        document.querySelector("[data-testid='predict-filter-results'], [data-predict-market-card]"),
        reduced,
      );
    }, delay);
    return () => window.clearTimeout(timer);
  }, [myPositionsFilter]);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  const handleCategoryPillFilter = useCallback((category: string) => {
    setCategoryFilter(normalizeMarketCategory(category) as CategoryFilter);
  }, []);

  /**
   * Sprint 5 / Phase 0: back-button anchor restore.
   *
   * Earlier sprints stored a single `data-testid` in sessionStorage and
   * scrolled the window to it on Back-navigation. That works on the
   * desktop grid (all cards rendered) but fails on the mobile carousel,
   * which runs Swiper in `virtual` mode — only the active slide is in
   * the DOM, so the testId we want to scroll to literally doesn't exist
   * yet. Symptom the user reported: "I swiped to card 4, tapped, hit
   * Back, and the page snapped to the top of /predict."
   *
   * The fix is a two-step restore:
   *   1. Parse the testId prefix to figure out which CardSection the
   *      target card lives in.
   *   2. Imperatively `slideToKey` on that section (CardSection now
   *      exposes a `forwardRef` handle for exactly this), THEN scroll
   *      the window so the section sits below the sticky header stack.
   *
   * Polls with rAF for up to 2.5 s because the section's children may
   * not have hydrated yet on first mount (react-query refetch race).
   */
  const updownSectionRef = useRef<CardSectionHandle | null>(null);
  const h2hSectionRef = useRef<CardSectionHandle | null>(null);
  const gainerSectionRef = useRef<CardSectionHandle | null>(null);
  const communitySectionRef = useRef<CardSectionHandle | null>(null);

  useEffect(() => {
    if (location !== "/predict") return;
    const anchor = consumePredictReturnAnchor();
    if (!anchor) return;

    const match = anchor.match(/^card-(weekly|h2h|gainer|community)-(.+)$/);
    if (!match) {
      scrollToPredictAnchor(anchor);
      return;
    }
    const [, section, marketId] = match;
    if (section === "community" && predictView === "weekly") {
      // Community card opened from the Weekly-mode teaser rail: the World
      // section (and its category-pager handle) isn't mounted, but the same
      // card testid exists in the rail — scroll straight to it instead of
      // polling a ref that will never hydrate.
      scrollToPredictAnchor(anchor);
      return;
    }
    const sectionRef =
      section === "weekly"
        ? updownSectionRef
        : section === "h2h"
          ? h2hSectionRef
          : section === "gainer"
            ? gainerSectionRef
            : communitySectionRef;

    let cancelled = false;
    let scrollFired = false;
    const start = performance.now();
    // Fires `scrollToPredictAnchor` exactly once across the lifetime
    // of this effect. Without this guard we'd spawn a fresh internal
    // poll loop on every outer rAF tick (each of which snaps window
    // scrollY to 0 before re-polling), producing a visible top-snap
    // flicker until either the slide lands or the 2.5s timeout fires.
    const fireScrollOnce = () => {
      if (scrollFired) return;
      scrollFired = true;
      scrollToPredictAnchor(anchor);
    };
    const tick = () => {
      if (cancelled) return;
      const succeeded = sectionRef.current?.slideToKey(marketId) ?? false;
      if (succeeded) {
        // Slide landed; let CardSection's drain effect render the
        // target slide on the next paint and THEN run the DOM scroll
        // restore. scrollToPredictAnchor itself polls for the testid
        // so a slightly late paint is tolerated.
        fireScrollOnce();
        return;
      }
      if (performance.now() - start < 2500) {
        requestAnimationFrame(tick);
        return;
      }
      // Polling window elapsed without a successful slide (e.g. the
      // section never hydrated or the user navigated away). Fall back
      // to a single DOM-testid scroll so users at least land on the
      // section header rather than the top of /predict.
      fireScrollOnce();
    };
    requestAnimationFrame(tick);
    return () => {
      cancelled = true;
    };
    // predictView listed for completeness; re-runs are no-ops because the
    // anchor is consumed (removed from sessionStorage) on first read.
  }, [location, predictView]);

  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [weeklyOverlaySearchQuery, setWeeklyOverlaySearchQuery] = useState("");
  const [weeklyOverlayCategoryFilter, setWeeklyOverlayCategoryFilter] = useState<CategoryFilter>("all");
  const [h2hOverlaySearchQuery, setH2hOverlaySearchQuery] = useState("");
  const [h2hOverlayCategoryFilter, setH2hOverlayCategoryFilter] = useState<CategoryFilter>("all");
  const [gainersOverlaySearchQuery, setGainersOverlaySearchQuery] = useState("");
  const [gainersOverlayCategoryFilter, setGainersOverlayCategoryFilter] = useState<CategoryFilter>("all");
  
  // Section-specific filters
  /** Single Weekly-wide category filter — drives Up/Down, H2H and Category Races. */
  const [weeklyCategory, setWeeklyCategory] = useState<CategoryFilter>("all");
  const [updownSearch, setUpdownSearch] = useState("");
  const [h2hSearch, setH2hSearch] = useState("");
  const [gainerSearch, setGainerSearch] = useState("");
  const [communityCategory, setCommunityCategory] = useState<CategoryFilter>("all");
  const [communitySearch, setCommunitySearch] = useState("");
  const predictHideExit = useHideExitQueue();
  const predictCardInListRef = useRef<(key: string) => boolean>(() => false);
  const predictRevealRef = useRef<(id: string | null) => void>(() => {});
  const predictSession = useVotedCardSession({
    filter: myPositionsFilter,
    categoryKey: `${weeklyCategory}|${communityCategory}`,
    hideExit: predictHideExit,
    cardInList: (key) => predictCardInListRef.current(key),
    prepare: (key) => {
      const id = retainIdFromKey(key);
      updownSectionRef.current?.slideToKey(id);
      h2hSectionRef.current?.slideToKey(id);
      gainerSectionRef.current?.slideToKey(id);
      communitySectionRef.current?.slideToKey(id);
      predictRevealRef.current(id);
    },
    sticky: () => {
      const header = document.querySelector("header.sticky");
      const band = document.querySelector("[data-testid='predict-section-filter-bar']");
      return {
        stickyTop: header instanceof HTMLElement ? header.offsetHeight : 64,
        bandHeight: band instanceof HTMLElement ? band.offsetHeight : 0,
      };
    },
  });
  predictRevealRef.current = predictSession.setRevealId;
  const [viewAllCategory, setViewAllCategory] = useState<PredictOverlayKey | null>(() => {
    const overlay = window.history.state?.overlay;
    return overlay === "weekly" || overlay === "h2h" || overlay === "gainers"
      ? overlay
      : null;
  });
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState<string | null>(null);

  // Scroll-linked hide/reveal (tracks scroll 1:1, Voices-style; pure transform,
  // no reflow jitter). The contextual bar (weekly type pills / world category
  // chips) and, in Weekly, the countdown hero with its docked category chips
  // all slide away on scroll down and return on swipe down.
  const contextualBarRef = useRef<HTMLDivElement>(null);
  useScrollHideTransform(
    contextualBarRef,
    `${predictView}|${selectedType}|${communityCategory}`,
  );
  const weeklyHeroRef = useRef<HTMLDivElement>(null);
  useScrollHideTransform(weeklyHeroRef, `${selectedType}|${weeklyCategory}`);

  const isMobile = useIsMobile();
  const viewportOffset = useVisualViewportOffset();
  const playInactivePredictionAdvance = useCallback(
    (section: "updown" | "h2h" | "gainer", marketId: string) => {
      if (!isMobile || myPositionsFilter !== "all") return;
      const ref =
        section === "updown"
          ? updownSectionRef
          : section === "h2h"
            ? h2hSectionRef
            : gainerSectionRef;
      ref.current?.playVoteAdvance(marketId);
    },
    [isMobile, myPositionsFilter],
  );
  const [snapScrollOpen, setSnapScrollOpen] = useState(false);
  const [snapScrollSection, setSnapScrollSection] = useState<SnapSectionType>("world-markets");
  const [snapScrollInitialId, setSnapScrollInitialId] = useState<string | undefined>();
  const [snapScrollStartOnAll, setSnapScrollStartOnAll] = useState(false);
  const savedSnapWindowScrollRef = useRef<number | null>(null);

  const openSuggestModal = (open: () => void) => {
    if (!user) {
      toast.error("Sign in required", { description: "Please sign in to suggest content." });
      return;
    }
    open();
  };

  const openSnapScroll = useCallback((section: SnapSectionType, itemId?: string, source: SnapOpenSource = "browse-button") => {
    if (!isMobile) return;
    if (isOverlayDismissSuppressed()) return;
    if (source === "browse-button") {
      if (!consumeCategoryPillBrowseIntent()) return;
    }
    savedSnapWindowScrollRef.current = window.scrollY;
    setSnapScrollSection(section);
    setSnapScrollInitialId(itemId);
    setSnapScrollStartOnAll(source === "header-icon");
    setSnapScrollOpen(true);
    window.history.pushState({ overlay: `snap-${section}` }, "");
  }, [isMobile]);

  const closeSnapScroll = useCallback(() => {
    setSnapScrollOpen(false);
    setSnapScrollStartOnAll(false);
    window.history.back();
  }, []);

  useEffect(() => {
    if (!snapScrollOpen && savedSnapWindowScrollRef.current !== null) {
      const y = savedSnapWindowScrollRef.current;
      savedSnapWindowScrollRef.current = null;
      requestAnimationFrame(() => {
        window.scrollTo({ top: y, behavior: "auto" });
      });
    }
  }, [snapScrollOpen]);

  const [pendingSelection, setPendingSelection] = useState<StakeSelection | null>(null);
  const [stakeModalOpen, setStakeModalOpen] = useState(false);
  /**
   * Client-supplied `Idempotency-Key` for AMM trade requests. See
   * `client/src/lib/useIdempotencyKey.ts` for the full contract. The
   * dep tuple here means: modal close+reopen or swap selection each
   * spawn a fresh key; retries within the same intent reuse it so the
   * server can short-circuit the duplicate.
   */
  const tradeIdempotencyKey = useIdempotencyKey(stakeModalOpen, [
    pendingSelection?.marketId,
    pendingSelection?.entryId,
  ]);
  // Town Square defaults open so new visitors see live activity. A manual
  // toggle on Show all is persisted. A positions filter collapses it for
  // the view, then restores the previous state — unless the visitor toggles
  // the header while filtered, which wins for the rest of the session.
  const [townSquareSession, setTownSquareSession] = useState(() =>
    createTownSquareSession(
      readTownSquareCollapsed(typeof window === "undefined" ? null : window.localStorage),
      readHubActivityFilter("predict", user?.id),
    ),
  );
  const townSquareCollapsed = townSquareSession.collapsed;
  const prevPositionsFilterRef = useRef(myPositionsFilter);
  useEffect(() => {
    if (prevPositionsFilterRef.current === myPositionsFilter) return;
    prevPositionsFilterRef.current = myPositionsFilter;
    setTownSquareSession((session) => reduceTownSquareFilterChange(session, myPositionsFilter));
  }, [myPositionsFilter]);
  const toggleTownSquare = () => {
    setTownSquareSession((session) => {
      const next = reduceTownSquareManualToggle(session, myPositionsFilter);
      if (shouldPersistTownSquareCollapse(myPositionsFilter)) {
        writeTownSquareCollapsed(window.localStorage, next.collapsed);
      }
      return next;
    });
  };
  const townSquareFeedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = townSquareFeedRef.current;
    if (!node) return;
    // React 18's DOM types omit `inert`; set it directly so the clipped feed
    // is not keyboard-focusable while collapsed.
    if (townSquareCollapsed) node.setAttribute("inert", "");
    else node.removeAttribute("inert");
  }, [townSquareCollapsed]);
  
  const { data: trendingResponse, isLoading: isLoadingPeople, error: trendingError, refetch: refetchTrending } = useQuery<{ data: TrendingPerson[], totalCount: number, hasMore: boolean }>({
    queryKey: ['/api/trending?sort=rank'],
  });
  /* `useQuery`'s `data` returns `undefined` until the first response,
   * and the `?? []` fallback otherwise produces a fresh empty array on
   * every render — defeating any downstream `useMemo` that lists this
   * as a dep. Memoize so the array reference is stable until the
   * fetched data actually changes. */
  const trendingPeople = useMemo(
    () => trendingResponse?.data || [],
    [trendingResponse],
  );
  
  const { data: openMarketsData, isLoading: isLoadingOpenMarkets, error: openMarketsError, refetch: refetchOpenMarkets, status: openMarketsStatus, fetchStatus: openMarketsFetchStatus } = useQuery<any[]>({
    queryKey: ["/api/open-markets", "predict-page"],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/open-markets?limit=${OPEN_MARKETS_PREDICT_LIMIT}`);
      return res.json();
    },
  });
  const openMarkets = useMemo(() => openMarketsData || [], [openMarketsData]);

  // All list polls are visibility-gated (same pattern as the positions
  // query below) so a backgrounded Predict tab costs zero requests.
  const pollWhenVisible = (intervalMs: number) => () =>
    typeof document !== "undefined" && document.hidden ? false : intervalMs;

  const { data: nativeUpdownData, isLoading: updownLoading, error: updownError, refetch: refetchUpdown } = useQuery<any[]>({
    queryKey: ['/api/native-markets/updown'],
    staleTime: 30_000,
    refetchInterval: pollWhenVisible(60_000),
    refetchOnWindowFocus: true,
  });
  const { data: nativeH2hData, isLoading: h2hLoading, error: h2hError, refetch: refetchH2h } = useQuery<any[]>({
    queryKey: ['/api/native-markets/h2h'],
    staleTime: 30_000,
    refetchInterval: pollWhenVisible(60_000),
    refetchOnWindowFocus: true,
  });
  const { data: nativeGainerData, isLoading: gainerLoading, error: gainerError, refetch: refetchGainers } = useQuery<any[]>({
    queryKey: ['/api/native-markets/gainer'],
    staleTime: 30_000,
    refetchInterval: pollWhenVisible(60_000),
    refetchOnWindowFocus: true,
  });
  // Sprint 4.3: pull the current user's AMM open positions so each
  // Up/Down card can render a live "+13.41 cr" P&L next to the
  // existing Stake / Your position banner. Mirrors the query already
  // in `client/src/pages/me/PredictionsPage.tsx`. Auth-gated and
  // tab-aware (pauses when the tab is hidden) so we don't waste
  // requests on logged-out browsing or background tabs.
  const { data: ammPositionsData } = useQuery<{ positions: PredictPageAmmOpenPosition[] }>({
    queryKey: ["/api/me/amm-positions"],
    enabled: !!user,
    refetchInterval: () => (typeof document !== "undefined" && document.hidden ? false : 60_000),
  });
  const ammPositionByMarket = useMemo(
    () => topPositionByMarket(ammPositionsData?.positions ?? []),
    [ammPositionsData],
  );
  const ammPositionTotalsByMarket = useMemo(
    () => positionTotalsByMarket(ammPositionsData?.positions ?? []),
    [ammPositionsData],
  );

  const { data: nativeJackpotData, error: jackpotError, refetch: refetchJackpot } = useQuery<any[]>({
    queryKey: ['/api/native-markets/jackpot'],
    staleTime: 30_000,
    refetchInterval: pollWhenVisible(60_000),
    refetchOnWindowFocus: true,
  });

  /* Hash deep-linking: a "share this jackpot" / "share Up/Down" link
   * carries a fragment like `/predict#jackpot`. Browsers don't honour
   * fragments on SPA route transitions, so this hook scrolls the
   * matching `<section id="…" data-hash-anchor>` into view once it
   * mounts. Re-runs whenever the four data slices arrive so the scroll
   * lands on the section AFTER it has rendered (rather than where the
   * skeleton used to live). */
  useScrollToHash([
    nativeJackpotData,
    nativeUpdownData,
    nativeH2hData,
    nativeGainerData,
    openMarketsData,
    // Sections mount per mode, so a hash target may only appear after the
    // Weekly/World toggle flips — re-attempt the scroll when it does.
    predictView,
  ]);

  const { serverBettingCutoff, serverResolutionDeadline } = useMemo(() => {
    const allNative = [
      ...(nativeUpdownData || []),
      ...(nativeH2hData || []),
      ...(nativeGainerData || []),
      ...(nativeJackpotData || []),
    ];
    const canonical = getCanonicalNativeCycle(allNative);
    return { serverBettingCutoff: canonical.bettingCutoff, serverResolutionDeadline: canonical.resolutionDeadline };
  }, [nativeUpdownData, nativeH2hData, nativeGainerData, nativeJackpotData]);

  const marketCycle = useMarketCycle({ bettingCutoff: serverBettingCutoff, resolutionDeadline: serverResolutionDeadline });
  const isMarketClosed = marketCycle.status !== "OPEN";
  useEffect(() => {
    if (marketCycle.status !== "RESOLVED") return;

    const isAfterMondayStartUtc = () => {
      const now = new Date();
      return now.getUTCDay() !== 0;
    };
    if (!isAfterMondayStartUtc()) return;

    const refreshNativeMarkets = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void Promise.all([
        refetchUpdown(),
        refetchH2h(),
        refetchGainers(),
        refetchJackpot(),
      ]);
    };

    refreshNativeMarkets();
    window.addEventListener("focus", refreshNativeMarkets);
    document.addEventListener("visibilitychange", refreshNativeMarkets);
    return () => {
      window.removeEventListener("focus", refreshNativeMarkets);
      document.removeEventListener("visibilitychange", refreshNativeMarkets);
    };
  }, [marketCycle.status, refetchUpdown, refetchH2h, refetchGainers, refetchJackpot]);

  const closedMarketMessage = useMemo(() => {
    return getClosedMarketMessage({
      bettingCutoff: serverBettingCutoff,
      resolutionDeadline: serverResolutionDeadline,
    });
  }, [serverBettingCutoff, serverResolutionDeadline]);
  const { data: userBetsData, error: userBetsError, refetch: refetchUserBets } = useQuery<any>({
    queryKey: ['/api/me/predictions'],
    enabled: !!user,
  });
  const {
    data: recentActivity,
    isPending: recentActivityPending,
    error: recentActivityError,
    refetch: refetchRecentActivity,
  } = useQuery<RecentPredictionActivity[]>({
    queryKey: ['/api/predict/recent-activity'],
    staleTime: 60_000,
    refetchInterval: pollWhenVisible(90_000),
  });
  const activityItems = recentActivity ?? [];

  const userBetsByMarket = useMemo(() => {
    const map = new Map<
      string,
      { result: string; payout: number; entryLabel: string; stakeAmount: number; marketId: string; entryId?: string }
    >();
    const grouped = new Map<string, any[]>();
    const betsArray = Array.isArray(userBetsData) ? userBetsData : (userBetsData as any)?.predictions ?? [];
    (betsArray).forEach((b: any) => {
      const mid = String(b.marketId);
      const arr = grouped.get(mid) || [];
      arr.push(b);
      grouped.set(mid, arr);
    });
    grouped.forEach((bets, marketId) => {
      const totalStake = bets.reduce((s: number, b: any) => s + b.stakeAmount, 0);
      const totalPayout = bets.reduce((s: number, b: any) => s + (b.payout || 0), 0);
      const uniqueEntries = new Set(bets.map((b: any) => b.entryLabel));
      const entryLabel = uniqueEntries.size === 1 ? bets[0].entryLabel : "Multiple positions";
      const uniqueEntryIds = new Set(bets.map((b: any) => b.entryId).filter(Boolean));
      const entryId = uniqueEntryIds.size === 1 ? ([...uniqueEntryIds][0] as string) : undefined;
      const results = new Set(bets.map((b: any) => b.result));
      let result = 'pending';
      if (results.has('won') && !results.has('lost')) result = 'won';
      else if (results.has('lost') && !results.has('won')) result = 'lost';
      else if (results.has('won') && results.has('lost')) result = 'won';
      else if (results.has('refunded') && results.size === 1) result = 'refunded';
      else result = bets[0].result;
      const key = String(marketId);
      map.set(key, { result, payout: totalPayout, entryLabel, stakeAmount: totalStake, marketId: key, entryId });
    });
    return map;
  }, [userBetsData]);

  /**
   * Sprint 4.3 self-review fix: compose the predict-page card's
   * `pendingPosition` from BOTH the raw bet aggregate and the AMM
   * position summary.
   *
   * `userBetsByMarket.stakeAmount` is `Σ buy bet stakeAmounts` — for
   * AMM markets after a partial sell, this is the gross credits the
   * user has spent over the week, which is misleading because the
   * actual cost basis (the credits currently at risk) is lower.
   * The AMM position's `netCreditsIn` is `gross_buys - sell_proceeds`,
   * which matches the detail-page Sell receipt and the "Position cost"
   * shown elsewhere.
   *
   * When we have both, we keep the bet-derived `pick`/`pending` flag
   * but swap in `netCreditsIn` (rounded to whole credits to match the
   * existing "Stake 100" formatting) for the displayed stake.
   * Parimutuel cards (no AMM position) fall through unchanged.
   */
  const buildCardPendingPosition = useCallback(
    (marketId: string) => {
      const pending = pendingWeeklyUpDownPositionFromBet(userBetsByMarket.get(marketId));
      if (!pending) return null;
      const ammPos = ammPositionByMarket.get(marketId);
      if (ammPos && Number.isFinite(ammPos.netCreditsIn) && ammPos.netCreditsIn >= 0) {
        return { ...pending, stakeAmount: Math.round(ammPos.netCreditsIn) };
      }
      return pending;
    },
    [userBetsByMarket, ammPositionByMarket],
  );

  // Per-(market, entry) aggregate of the user's active stakes split by
  // direction. Keyed by direction so the no-hedging guard can detect
  // opposite-side picks correctly — the previous shape collapsed both
  // directions into a single record and silently lost the "user is
  // already on the No side of this entry" signal we need to block
  // hedges. With the rule enforced, only one side will be > 0 for any
  // (market, entry) on new bets, but legacy hedge holders may still
  // have both populated; consumers handle that gracefully.
  const userBetsPerEntry = useMemo(() => {
    const map = new Map<string, Map<string, { yesStake: number; noStake: number }>>();
    const betsArray = Array.isArray(userBetsData) ? userBetsData : (userBetsData as any)?.predictions ?? [];
    for (const b of betsArray as any[]) {
      if (!b.marketId || !b.entryId) continue;
      const mId = String(b.marketId);
      const eId = String(b.entryId);
      let inner = map.get(mId);
      if (!inner) { inner = new Map(); map.set(mId, inner); }
      const dir = b.direction === "no" ? "no" : "yes";
      const prev = inner.get(eId) ?? { yesStake: 0, noStake: 0 };
      inner.set(eId, {
        yesStake: prev.yesStake + (dir === "yes" ? (b.stakeAmount || 0) : 0),
        noStake: prev.noStake + (dir === "no" ? (b.stakeAmount || 0) : 0),
      });
    }
    return map;
  }, [userBetsData]);
  const walletCredits = profile?.predictCredits ?? 0;
  const visibleMarketIds = useMemo(() => {
    const ids = new Set<string>();
    openMarkets.forEach((m: any) => ids.add(String(m.id)));
    (nativeUpdownData || []).forEach((m: any) => ids.add(String(m.id)));
    (nativeH2hData || []).forEach((m: any) => ids.add(String(m.id)));
    (nativeGainerData || []).forEach((m: any) => ids.add(String(m.id)));
    return ids;
  }, [openMarkets, nativeUpdownData, nativeH2hData, nativeGainerData]);

  const activePredictions = useMemo(
    () => Array.from(userBetsByMarket.values()).filter(
      (bet) => bet.result === "pending" && visibleMarketIds.has(bet.marketId)
    ).length,
    [userBetsByMarket, visibleMarketIds]
  );
  useEffect(() => {
    if (activePredictions === 0 && myPositionsFilter === "show-mine") {
      setMyPositionsFilter(DEFAULT_HUB_ACTIVITY_FILTER);
    }
  }, [activePredictions, myPositionsFilter, setMyPositionsFilter]);

  const cycleMyPositionsFilter = useCallback(() => {
    setMyPositionsFilter((prev) => nextVoteActivityFilter(prev, activePredictions));
  }, [activePredictions, setMyPositionsFilter]);

  const predictedMarkets = useMemo(() => new Set(Array.from(userBetsByMarket.keys())), [userBetsByMarket]);
  const hydratedMarkets = useMemo((): PredictionMarket[] => {
    const dbMarkets = (nativeUpdownData || []).filter((m: any) => m.visibility === "live");
    if (dbMarkets.length > 0) {
      return dbMarkets.map((m: any) => {
        const person = m.person || {};
        const entries = m.entries || [];
        const upEntry = entries.find((e: any) => e.label?.toLowerCase() === "up");
        const downEntry = entries.find((e: any) => e.label?.toLowerCase() === "down");
        const upStake = Number(upEntry?.totalStake || 0);
        const downStake = Number(downEntry?.totalStake || 0);
        const total = upStake + downStake || 1;
        const upPercent = Math.round((upStake / total) * 100);
        const currentScore = Number(person.trendScore || person.fameIndex || 0);
        const baselineScore = getMarketBaselineScore(m, currentScore) ?? currentScore;
        return {
          id: m.id,
          personId: m.personId || "",
          personName: person.name || m.title?.replace(/: Up or Down\?$/, "") || "Unknown",
          personAvatar: person.avatar || "",
          currentScore,
          baselineScore,
          startScore: baselineScore,
          change7d: Number(person.change7d || 0),
          endTime: "",
          upPoolPercent: upPercent || 50,
          category: normalizeMarketCategory(m.category || person.category || "misc") as CategoryFilter,
          secondaryCategories: [
            ...(Array.isArray(m.secondaryCategories) ? m.secondaryCategories : []),
            ...(Array.isArray(person.secondaryCategories) ? person.secondaryCategories : []),
          ],
          upEntryId: upEntry?.id,
          downEntryId: downEntry?.id,
          cadence: m.cadence || "weekly",
          startAt: m.startAt,
          endAt: m.endAt,
          totalBets: Number(m.activeParticipantCount || 0) || 0,
          featured: m.featured || false,
          activeParticipantCount: Number(m.activeParticipantCount || 0),
          recentParticipants: m.recentParticipants || [],
          bettingCutoff: m.bettingCutoff || null,
          engine: "amm",
          ammState: m.ammState ?? null,
          volume: Number(m.volume ?? m.ammState?.totalUserCreditsIn ?? 0) || 0,
        } as PredictionMarket;
      });
    }
    return [];
  }, [nativeUpdownData]);

  const hydratedH2H = useMemo((): HeadToHeadMarket[] => {
    const dbMarkets = (nativeH2hData || []).filter((m: any) => m.visibility === "live");
    if (dbMarkets.length > 0) {
      return dbMarkets.map((m: any) => {
        const entries = m.entries || [];
        const e1 = entries[0] || {};
        const e2 = entries[1] || {};
        const p1 = e1.person || {};
        const p2 = e2.person || {};
        const s1 = Number(e1.totalStake || 0);
        const s2 = Number(e2.totalStake || 0);
        const total = s1 + s2 || 1;
        return {
          id: m.id,
          title: m.title || `${p1.name || "?"} vs ${p2.name || "?"}`,
          person1: { name: p1.name || e1.label || "?", avatar: p1.avatar || "", currentScore: Number(p1.trendScore || 0) },
          person2: { name: p2.name || e2.label || "?", avatar: p2.avatar || "", currentScore: Number(p2.trendScore || 0) },
          person1EntryId: e1.id,
          person2EntryId: e2.id,
          person1EntryLabel: typeof e1.label === "string" ? e1.label : undefined,
          person2EntryLabel: typeof e2.label === "string" ? e2.label : undefined,
          person1Id: e1.personId || "",
          person2Id: e2.personId || "",
          category: normalizeMarketCategory(m.category || "misc") as CategoryFilter,
          secondaryCategories: [
            ...(Array.isArray(m.secondaryCategories) ? m.secondaryCategories : []),
            ...(Array.isArray(p1.secondaryCategories) ? p1.secondaryCategories : []),
            ...(Array.isArray(p2.secondaryCategories) ? p2.secondaryCategories : []),
          ],
          endTime: "",
          endAt: m.endAt || null,
          startAt: m.startAt || null,
          person1Percent: (s1 + s2) === 0 ? 50 : Math.round((s1 / total) * 100),
          totalBets: Number(m.activeParticipantCount || 0) || 0,
          activeParticipantCount: Number(m.activeParticipantCount || 0),
          recentParticipants: m.recentParticipants || [],
          bettingCutoff: m.bettingCutoff || null,
          modelP1Percent: typeof m.modelP1Percent === "number" ? m.modelP1Percent : undefined,
          modelConfidence: m.modelConfidence ?? undefined,
          engine: "amm",
          ammState: m.ammState ?? null,
          volume: Number(m.volume ?? m.ammState?.totalUserCreditsIn ?? 0) || 0,
        } as HeadToHeadMarket;
      });
    }
    return [];
  }, [nativeH2hData]);

  const hydratedGainers = useMemo((): TopGainerMarket[] => {
    const dbMarkets = (nativeGainerData || []).filter((m: any) => m.visibility === "live");
    if (dbMarkets.length > 0) {
      return dbMarkets.map((m: any) => {
        const entries = m.entries || [];
        const openingScoresMap = new Map<string, number>();
        const rawOpeningScores = (m.metadata as any)?.openingScores;
        if (Array.isArray(rawOpeningScores)) {
          for (const os of rawOpeningScores) {
            if (os.personId && os.score > 0) openingScoresMap.set(os.personId, os.score);
          }
        }

        const allCandidates: GainerCandidate[] = entries.map((e: any) => {
          const p = e.person || {};
          const currentScore = Number(p.trendScore || 0);
          const openScore = openingScoresMap.get(e.personId || "");
          const pctGain = openScore && openScore > 0
            ? ((currentScore - openScore) / openScore) * 100
            : Number(p.change7d || 0);
          const ptsAdded = openScore && openScore > 0
            ? currentScore - openScore
            : pctGain * currentScore / 100;
          return {
            name: p.name || e.label || "?",
            avatar: p.avatar || "",
            currentGain: ptsAdded,
            percentGain: Math.round(pctGain * 10) / 10,
            rank: Number(p.rank || 0),
            entryId: e.id,
            personId: e.personId || "",
            totalStake: Number(e.totalStake || 0),
          };
        }).sort((a: GainerCandidate, b: GainerCandidate) => b.percentGain - a.percentGain);

        return {
          id: m.id,
          category: normalizeMarketCategory(m.category || "misc") as CategoryFilter,
          secondaryCategories: [
            ...(Array.isArray(m.secondaryCategories) ? m.secondaryCategories : []),
            ...entries.flatMap((e: any) =>
              Array.isArray(e.person?.secondaryCategories) ? e.person.secondaryCategories : [],
            ),
          ],
          leaders: allCandidates.slice(0, 3),
          allCandidates,
          endTime: "",
          endAt: m.endAt || null,
          startAt: m.startAt || null,
          totalBets: Number(m.activeParticipantCount || 0) || 0,
          totalEntries: entries.length,
          candidateCount: allCandidates.length,
          activeParticipantCount: Number(m.activeParticipantCount || 0),
          recentParticipants: m.recentParticipants || [],
          bettingCutoff: m.bettingCutoff || null,
          teaser: typeof m.teaser === "string" && m.teaser.trim() ? m.teaser.trim() : null,
          engine: "amm",
          ammState: m.ammState ?? null,
          volume: Number(m.volume ?? m.ammState?.totalUserCreditsIn ?? 0) || 0,
        } as TopGainerMarket;
      });
    }
    return [];
  }, [nativeGainerData]);
  
  const [selectedJackpotPerson, setSelectedJackpotPerson] = useState<TrendingPerson | null>(null);
  const [jackpotModalOpen, setJackpotModalOpen] = useState(false);

  const predictLoadErrors = useMemo(
    () =>
      [
        trendingError,
        openMarketsError,
        updownError,
        h2hError,
        gainerError,
        jackpotError,
        recentActivityError,
      ].filter(Boolean),
    [
      trendingError,
      openMarketsError,
      updownError,
      h2hError,
      gainerError,
      jackpotError,
      recentActivityError,
    ],
  );

  const showPredictMultiFailureBanner = predictLoadErrors.length >= 2;
  const firstPredictErrorMessage =
    predictLoadErrors[0] instanceof Error ? predictLoadErrors[0].message : "";

  const refetchAllPredictData = useCallback(() => {
    return Promise.all([
      refetchTrending(),
      refetchOpenMarkets(),
      refetchUpdown(),
      refetchH2h(),
      refetchGainers(),
      refetchJackpot(),
      refetchRecentActivity(),
      ...(user ? [refetchUserBets()] : []),
    ]);
  }, [
    user,
    refetchTrending,
    refetchOpenMarkets,
    refetchUpdown,
    refetchH2h,
    refetchGainers,
    refetchJackpot,
    refetchRecentActivity,
    refetchUserBets,
  ]);

  const jackpotMarketForPerson = useMemo(() => {
    if (!selectedJackpotPerson || !nativeJackpotData) return null;
    return nativeJackpotData.find(
      (m: any) => m.personId === selectedJackpotPerson.id && m.status === "OPEN" && m.visibility === "live"
    ) || null;
  }, [selectedJackpotPerson, nativeJackpotData]);

  // Server picks a weekly anchored field (top-10 anchors + momentum movers +
  // lower-rank wildcards), frozen at Monday generation. The picker mirrors that —
  // anyone without an active OPEN/live jackpot market is filtered out.
  // Eligibility is derived from this week's jackpot market rows, not the live leaderboard.
  const jackpotEligiblePeople = useMemo(() => {
    if (!nativeJackpotData) return [];
    const eligibleIds = new Set(
      nativeJackpotData
        .filter((m: any) => m.status === "OPEN" && m.visibility === "live")
        .map((m: any) => m.personId)
        .filter(Boolean),
    );
    return (trendingPeople || []).filter((p) => eligibleIds.has(p.id));
  }, [nativeJackpotData, trendingPeople]);

  // Keep jackpot selection in sync with the anchored weekly field. Both
  // `/api/trending` and `/api/native-markets/jackpot` must resolve first —
  // picking from the full leaderboard before jackpot markets load, then
  // clearing ineligible picks, caused a visible dropdown flicker.
  useEffect(() => {
    if (nativeJackpotData === undefined || trendingPeople.length === 0) return;

    if (selectedJackpotPerson) {
      const stillEligible = jackpotEligiblePeople.find((p) => p.id === selectedJackpotPerson.id);
      if (stillEligible) {
        if (
          stillEligible.rank !== selectedJackpotPerson.rank ||
          stillEligible.trendScore !== selectedJackpotPerson.trendScore ||
          stillEligible.avatar !== selectedJackpotPerson.avatar ||
          stillEligible.name !== selectedJackpotPerson.name
        ) {
          setSelectedJackpotPerson(stillEligible);
        }
        return;
      }
    }

    if (jackpotEligiblePeople.length === 0) {
      if (selectedJackpotPerson !== null) setSelectedJackpotPerson(null);
      return;
    }

    const defaultPerson =
      jackpotEligiblePeople.find((p) => p.rank === 1) ?? jackpotEligiblePeople[0];
    setSelectedJackpotPerson(defaultPerson);
  }, [nativeJackpotData, trendingPeople, jackpotEligiblePeople, selectedJackpotPerson]);

  // Sync global category filter to all section filters
  useEffect(() => {
    setWeeklyCategory(categoryFilter);
    setCommunityCategory(categoryFilter);
  }, [categoryFilter]);

  const openPredictOverlay = useCallback((category: PredictOverlayKey) => {
    switch (category) {
      case "weekly":
        setWeeklyOverlaySearchQuery(updownSearch);
        setWeeklyOverlayCategoryFilter(weeklyCategory);
        break;
      case "h2h":
        setH2hOverlaySearchQuery(h2hSearch);
        setH2hOverlayCategoryFilter(weeklyCategory);
        break;
      case "gainers":
        setGainersOverlaySearchQuery(gainerSearch);
        setGainersOverlayCategoryFilter(weeklyCategory);
        break;
    }
    window.history.pushState({ overlay: category }, "");
    setViewAllCategory(category);
  }, [
    updownSearch,
    h2hSearch,
    gainerSearch,
    weeklyCategory,
  ]);

  const closePredictOverlay = useCallback(() => {
    ["weekly", "h2h", "gainers"].forEach(clearOverlayScroll);
    setViewAllCategory(null);
    window.history.back();
  }, []);

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const overlayName = e.state?.overlay || null;
      if (overlayName?.startsWith("snap-")) {
        setSnapScrollOpen(true);
        setSnapScrollSection(overlayName.replace("snap-", "") as SnapSectionType);
      } else {
        setSnapScrollOpen(false);
        setViewAllCategory(
          overlayName === "weekly" ||
            overlayName === "h2h" ||
            overlayName === "gainers"
            ? overlayName
            : null,
        );
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handleEnterJackpot = () => {
    if (!selectedJackpotPerson) return;
    if (!user) {
      // Phase 4 — direct redirect with predict_signup reason. Variant B
      // SignupReasonModal renders on /login. No toast (D7 — no Vote-page
      // toast for the redirect path; predict mirrors that).
      navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" });
      return;
    }
    setJackpotModalOpen(true);
  };

  const nativeUpdownBetMutation = useMutation({
    mutationFn: async ({
      marketId,
      entryId,
      stakeAmount,
      maxPricePerShare,
    }: {
      marketId: string;
      entryId: string;
      stakeAmount: number;
      maxPricePerShare?: number;
    }) => {
      const res = await apiRequest(
        "POST",
        `/api/native-markets/updown/${marketId}/bet`,
        { entryId, stakeAmount, ...(maxPricePerShare != null ? { maxPricePerShare } : {}) },
        { idempotencyKey: tradeIdempotencyKey },
      );
      return res.json();
    },
    onMutate: () => {
      const toastId = showPendingVoteToast("updown", "Prediction submitted!");
      return { toastId };
    },
    onSuccess: async (data, variables, context) => {
      const marketId = String(variables.marketId);
      const hadPositionBefore = userBetsByMarket.has(marketId);
      hapticSuccess();
      if (data?.xp?.xpAwarded) {
        triggerXpBurst(data.xp.xpAwarded, undefined, data.xp.reason);
      }

      const market = hydratedMarkets.find((m) => String(m.id) === String(variables.marketId));
      let entryLabel = "Up";
      if (market) {
        if (variables.entryId === market.downEntryId) entryLabel = "Down";
        else if (variables.entryId === market.upEntryId) entryLabel = "Up";
      }

      if (market) {
        const origin =
          typeof window !== "undefined" ? window.location.origin : "";
        fireAmmTradeToast({
          response: data,
          actionType: "buy",
          username: profile?.username || "you",
          personName: market.personName ?? null,
          personAvatar: market.personAvatar ?? null,
          marketTitle: `${market.personName}: Up or Down?`,
          category: market.category,
          entryLabel: entryLabel.toUpperCase(),
          direction: entryLabel.toLowerCase() === "down" ? "down" : "up",
          marketKind: "updown",
          openShareCard,
          fallbackShareUrl: `${origin}/predict/updown/${market.id}`,
          toastId: context?.toastId,
        });
      } else {
        showVoteToast("updown", "Prediction placed!", {
          id: context?.toastId,
          description: "Your weekly up/down prediction has been recorded.",
        });
      }
      setStakeModalOpen(false);
      setPendingSelection(null);

      if (!hadPositionBefore && myPositionsFilter === "hide-mine") {
        predictHideExit.beginExit(`market:${marketId}`);
        predictSession.note(`market:${marketId}`);
      }
      appendOptimisticPrediction(queryClient, {
        marketId,
        entryId: variables.entryId,
        entryLabel,
        stakeAmount: variables.stakeAmount,
      });

      void Promise.all([
        refreshProfile(),
        queryClient.invalidateQueries({ queryKey: ["/api/native-markets/updown"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/me/predictions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/me/amm-positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/profile/me"] }),
      ]).catch(() => {});
      if (!hadPositionBefore) {
        playInactivePredictionAdvance("updown", marketId);
      }
    },
    onError: (err: Error, _variables, context) => {
      dismissVoteToast(context?.toastId);
      hapticError();
      const { title, description } = parseApiError(err, "Failed to place prediction");
      toast.error(title, { description });
    },
  });

  const nativeMarketBetMutation = useMutation({
    mutationFn: async ({
      marketId,
      entryId,
      stakeAmount,
      marketType,
      maxPricePerShare,
    }: {
      marketId: string;
      entryId: string;
      stakeAmount: number;
      marketType: string;
      maxPricePerShare?: number;
    }) => {
      const res = await apiRequest(
        "POST",
        `/api/native-markets/${marketId}/bet`,
        { entryId, stakeAmount, ...(maxPricePerShare != null ? { maxPricePerShare } : {}) },
        { idempotencyKey: tradeIdempotencyKey },
      );
      return res.json();
    },
    onMutate: (variables) => {
      const kind = variables.marketType === "h2h" ? "h2h" : "gainer";
      const toastId = showPendingVoteToast(kind, "Prediction submitted!");
      return { toastId };
    },
    onSuccess: async (data, variables, context) => {
      const marketId = String(variables.marketId);
      const hadPositionBefore = userBetsByMarket.has(marketId);
      hapticSuccess();
      if (data?.xp?.xpAwarded) {
        triggerXpBurst(data.xp.xpAwarded, undefined, data.xp.reason);
      }

      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      let entryLabel = "Your pick";
      if (variables.marketType === "h2h") {
        const market = hydratedH2H.find(
          (m) => String(m.id) === String(variables.marketId),
        );
        if (market) {
          const pickedFirst = variables.entryId === market.person1EntryId;
          const picked = pickedFirst ? market.person1 : market.person2;
          entryLabel =
            (pickedFirst ? market.person1EntryLabel : market.person2EntryLabel) ??
            picked.name;
          fireAmmTradeToast({
            response: data,
            actionType: "buy",
            username: profile?.username || "you",
            personName: picked.name ?? null,
            personAvatar: picked.avatar ?? null,
            marketTitle: market.title,
            category: market.category,
            entryLabel,
            direction: "other",
            marketKind: "h2h",
            openShareCard,
            fallbackShareUrl: `${origin}/predict/h2h/${market.id}`,
            toastId: context?.toastId,
          });
        } else {
          showVoteToast("h2h", "Prediction placed!", {
            id: context?.toastId,
            description: "Your head-to-head prediction has been recorded.",
          });
        }
      } else {
        const market = hydratedGainers.find(
          (m) => String(m.id) === String(variables.marketId),
        );
        const candidate = market?.allCandidates?.find(
          (c) => c.entryId === variables.entryId,
        );
        if (market && candidate) {
          entryLabel = candidate.name;
          const categoryLabel = getMarketCategoryLabel(market.category);
          fireAmmTradeToast({
            response: data,
            actionType: "buy",
            username: profile?.username || "you",
            personName: candidate.name ?? null,
            personAvatar: candidate.avatar ?? null,
            marketTitle: `Category Race: ${categoryLabel}`,
            category: categoryLabel,
            entryLabel: candidate.name,
            direction: "other",
            marketKind: "gainer",
            openShareCard,
            fallbackShareUrl: `${origin}/predict/gainer/${market.id}`,
            toastId: context?.toastId,
          });
        } else {
          showVoteToast("gainer", "Prediction placed!", {
            id: context?.toastId,
            description: "Your top gainer prediction has been recorded.",
          });
        }
      }
      setStakeModalOpen(false);
      setPendingSelection(null);

      if (!hadPositionBefore && myPositionsFilter === "hide-mine") {
        predictHideExit.beginExit(`market:${marketId}`);
        predictSession.note(`market:${marketId}`);
      }
      appendOptimisticPrediction(queryClient, {
        marketId,
        entryId: variables.entryId,
        entryLabel,
        stakeAmount: variables.stakeAmount,
      });

      void Promise.all([
        refreshProfile(),
        queryClient.invalidateQueries({ queryKey: [`/api/native-markets/${variables.marketType}`] }),
        queryClient.invalidateQueries({ queryKey: ["/api/me/predictions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/me/amm-positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/profile/me"] }),
      ]).catch(() => {});
      if (!hadPositionBefore) {
        playInactivePredictionAdvance(
          variables.marketType === "h2h" ? "h2h" : "gainer",
          marketId,
        );
      }
    },
    onError: (err: Error, _variables, context) => {
      dismissVoteToast(context?.toastId);
      hapticError();
      const { title, description } = parseApiError(err, "Failed to place prediction");
      toast.error(title, { description });
    },
  });

  const openStakeModal = () => {
    refreshProfile?.();
    setStakeModalOpen(true);
  };

  // World/community market betting via StakeModal (mirrors native markets).
  // Replaces the previous "Yes/No on the card → URL hop → inline form" flow,
  // which lacked the credits-banner UX and produced an ugly toast on
  // insufficient funds. Now the same StakeModal that powers H2H/UpDown/Gainer
  // also handles community markets — single source of truth for the credits
  // affordance, idempotent retry path, and confetti.
  const communityMarketBetMutation = useMutation({
    mutationFn: async ({
      slug,
      entryId,
      stakeAmount,
      direction,
      maxPricePerShare,
    }: {
      slug: string;
      entryId: string;
      stakeAmount: number;
      direction: "yes" | "no";
      maxPricePerShare?: number;
    }) => {
      const res = await apiRequest(
        "POST",
        `/api/open-markets/${slug}/bet`,
        { entryId, stakeAmount, direction, ...(maxPricePerShare != null ? { maxPricePerShare } : {}) },
        { idempotencyKey: tradeIdempotencyKey },
      );
      return res.json();
    },
    onMutate: () => {
      const toastId = showPendingVoteToast("world", "Prediction submitted!");
      return { toastId };
    },
    onSuccess: async (data: any, variables, context) => {
      hapticSuccess();
      if (data?.xp?.xpAwarded) {
        triggerXpBurst(data.xp.xpAwarded, undefined, data.xp.reason);
      }
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const market = openMarkets.find(
        (m: any) => String(m.slug) === String(variables.slug),
      );
      const entry =
        market?.entries?.find(
          (e: any) => String(e.id) === String(variables.entryId),
        ) ?? null;
      const person = entry?.person ?? null;
      const isBinary = market?.openMarketType === "binary";
      const entryLabel = isBinary
        ? variables.direction === "no"
          ? "No"
          : "Yes"
        : entry?.label ?? person?.name ?? variables.direction.toUpperCase();
      const direction: "up" | "down" | "other" = isBinary
        ? variables.direction === "no"
          ? "down"
          : "up"
        : "other";
      fireAmmTradeToast({
        response: data,
        actionType: "buy",
        username: profile?.username || "you",
        personName: person?.name ?? null,
        personAvatar: person?.avatar ?? null,
        marketTitle: market?.title ?? "Community market",
        category: market?.category ?? null,
        entryLabel: String(entryLabel),
        direction,
        marketKind: "world",
        openShareCard,
        fallbackShareUrl: market?.slug
          ? `${origin}/markets/${market.slug}`
          : origin,
        toastId: context?.toastId,
      });
      setStakeModalOpen(false);
      setPendingSelection(null);

      if (market?.id) {
        const marketId = String(market.id);
        if (!userBetsByMarket.has(marketId) && myPositionsFilter === "hide-mine") {
          predictHideExit.beginExit(`market:${marketId}`);
          predictSession.note(`market:${marketId}`);
        }
        appendOptimisticPrediction(queryClient, {
          marketId,
          entryId: variables.entryId,
          entryLabel: String(entryLabel),
          stakeAmount: variables.stakeAmount,
          direction: variables.direction,
        });
      }

      void Promise.all([
        refreshProfile(),
        queryClient.invalidateQueries({ queryKey: ["/api/open-markets"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/me/predictions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/me/amm-positions"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/profile/me"] }),
      ]).catch(() => {});
    },
    onError: (err: Error, _variables, context) => {
      dismissVoteToast(context?.toastId);
      hapticError();
      const { title, description } = parseApiError(err, "Failed to place prediction");
      toast.error(title, { description });
    },
  });

  const handleCommunityPickEntry = (market: any, entry: any, direction: "yes" | "no") => {
    if (isCommunityTradingClosed(market) || market.visibility !== "live") {
      return;
    }
    if (!user) {
      // Phase 4 — direct redirect with predict_signup reason. Variant B
      // SignupReasonModal renders on /login. No toast (D7 — no Vote-page
      // toast for the redirect path; predict mirrors that).
      navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" });
      return;
    }

    // No-hedging rule for community markets:
    //   - multi:  per entry, only one direction. Same direction = top-up,
    //             opposite direction on same entry = blocked. Other entries
    //             remain independent.
    //   - binary / updown: only one entry per market. Same entry = top-up,
    //             different entry = blocked.
    // Server enforces this too (POST /api/open-markets/:slug/bet); the
    // client guard is purely UX so the user sees a toast instead of a
    // 409 round-trip.
    const isBinary = market.openMarketType === "binary";
    const isDualOutcome =
      isBinary || market.openMarketType === "updown";
    const marketBets = userBetsPerEntry.get(String(market.id));

    if (isDualOutcome && marketBets) {
      for (const [eId, bets] of marketBets) {
        if (eId !== String(entry.id) && (bets.yesStake > 0 || bets.noStake > 0)) {
          hapticError();
          toast("Stick with your pick", {
            description: "You've already backed the other side. Top up your existing pick instead.",
          });
          return;
        }
      }
    }

    const sameEntryBets = marketBets?.get(String(entry.id));
    const sameDirStake = direction === "yes" ? sameEntryBets?.yesStake ?? 0 : sameEntryBets?.noStake ?? 0;
    const oppositeStake = direction === "yes" ? sameEntryBets?.noStake ?? 0 : sameEntryBets?.yesStake ?? 0;

    if (oppositeStake > 0) {
      hapticError();
      toast("Stick with your pick", {
        description: "You've already taken the other direction on this option. Top up your existing pick instead.",
      });
      return;
    }

    const isTopUp = sameDirStake > 0;

    const oppositeEntry =
      isDualOutcome
        ? (market.entries ?? []).find((e: any) => String(e.id) !== String(entry.id))
        : null;

    setPendingSelection({
      type: "community",
      choice: entry.label,
      marketName: market.title,
      marketId: market.id,
      entryId: entry.id,
      endAt: market.endAt,
      bettingCutoff: market.closeAt ?? market.endAt ?? null,
      direction: "yes",
      openMarketType: market.openMarketType ?? null,
      opponentName: oppositeEntry?.label,
      isTopUp,
      existingStake: isTopUp ? sameDirStake : undefined,
      engine: "amm",
      ammState: market.ammState ?? null,
    });
    openStakeModal();
  };

  const handleUpDownSelect = (market: PredictionMarket, choice: "up" | "down") => {
    if (isMarketClosed) {
      return;
    }
    if (!user) {
      // Phase 4 — direct redirect with predict_signup reason. Variant B
      // SignupReasonModal renders on /login. No toast (D7 — no Vote-page
      // toast for the redirect path; predict mirrors that).
      navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" });
      return;
    }

    const entryId = choice === "up" ? market.upEntryId : market.downEntryId;
    if (!entryId) {
      toast.error("Market unavailable", { description: "This market is missing required entries. Please try another market." });
      return;
    }

    // Same-side top-ups allowed; opposite-side hedges blocked at the
    // call site (mirrors detail pages). The position panel taps can
    // technically only fire onSelect with the user's existing pick,
    // so this guard is the safety net for any other entry point that
    // ends up routed through here.
    const existing = userBetsByMarket.get(String(market.id));
    const userPick = existing && existing.result === "pending"
      ? (existing.entryLabel || "").toLowerCase() as "up" | "down" | string
      : null;
    if (userPick && (userPick === "up" || userPick === "down") && choice !== userPick) {
      hapticError();
      toast("Stick with your pick", {
        description: `You already picked ${userPick.toUpperCase()}. We don't allow switching sides — top up your existing pick instead.`,
      });
      return;
    }
    const isTopUp = userPick === choice;

    setPendingSelection({
      type: "updown",
      choice: choice === "up" ? "Trend Score UP" : "Trend Score DOWN",
      marketName: market.personName,
      marketId: market.id,
      entryId,
      startScore: market.baselineScore,
      currentScore: market.currentScore,
      crowdSentiment: choice === "up" ? market.upPoolPercent : 100 - market.upPoolPercent,
      baselineScore: market.baselineScore,
      baselineTimestamp: market.startAt,
      endAt: market.endAt,
      bettingCutoff: market.bettingCutoff,
      isTopUp,
      existingStake: isTopUp ? existing?.stakeAmount : undefined,
      engine: "amm",
      ammState: market.ammState ?? null,
    });
    openStakeModal();
  };

  const handleH2HSelect = (market: HeadToHeadMarket, person: 1 | 2) => {
    if (isMarketClosed) {
      return;
    }
    if (!user) {
      // Phase 4 — direct redirect with predict_signup reason. Variant B
      // SignupReasonModal renders on /login. No toast (D7 — no Vote-page
      // toast for the redirect path; predict mirrors that).
      navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" });
      return;
    }

    const entryId = person === 1 ? market.person1EntryId : market.person2EntryId;
    if (!entryId) {
      toast.error("Market unavailable", { description: "This market is missing required entries. Please try another market." });
      return;
    }

    const picked = person === 1 ? market.person1 : market.person2;
    const opponent = person === 1 ? market.person2 : market.person1;
    const sentiment = person === 1 ? market.person1Percent : 100 - market.person1Percent;

    // Same-side top-up vs opposite-side hedge guard. Mirrors the detail
    // page logic — opposite-side hedges are blocked everywhere users
    // can predict on H2H.
    const existing = userBetsByMarket.get(String(market.id));
    const userPickSide = existing && existing.result === "pending"
      ? h2hUserPickFromBet(market, { entryLabel: existing.entryLabel, entryId: existing.entryId })
      : null;
    if (userPickSide && person !== userPickSide) {
      const myName = userPickSide === 1 ? market.person1.name : market.person2.name;
      hapticError();
      toast("Stick with your pick", {
        description: `You already backed ${myName}. We don't allow backing both sides — top up your existing pick instead.`,
      });
      return;
    }
    const isTopUp = userPickSide === person;

    setPendingSelection({
      type: "h2h",
      choice: picked.name,
      marketName: market.title,
      personName: picked.name,
      opponentName: opponent.name,
      marketId: market.id,
      entryId,
      currentScore: picked.currentScore,
      opponentScore: opponent.currentScore,
      crowdSentiment: sentiment,
      endAt: serverResolutionDeadline ?? undefined,
      bettingCutoff: market.bettingCutoff,
      isTopUp,
      existingStake: isTopUp ? existing?.stakeAmount : undefined,
      engine: "amm",
      ammState: market.ammState ?? null,
    });
    openStakeModal();
  };

  const handleGainerSelect = (market: TopGainerMarket, candidate: GainerCandidate) => {
    if (isMarketClosed) {
      return;
    }
    if (!user) {
      // Phase 4 — direct redirect with predict_signup reason. Variant B
      // SignupReasonModal renders on /login. No toast (D7 — no Vote-page
      // toast for the redirect path; predict mirrors that).
      navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" });
      return;
    }

    if (!candidate.entryId) {
      toast.error("Market unavailable", { description: "This market is missing required entries. Please try another market." });
      return;
    }

    const categoryLabel = getMarketCategoryLabel(market.category);

    // Crowd sentiment on AMM races derives from the live LMSR price,
    // not pool share. We compute it client-side from `ammState` when
    // present and fall back to 0 otherwise.
    const ammSnapshot = market.ammState ? snapshotFromApi(market.ammState as any) : null;
    const livePrices = ammSnapshot ? pricesFor(ammSnapshot) : {};
    const livePrice = Number(livePrices[String(candidate.entryId)] ?? 0);
    const crowdSentiment = Math.round(Math.max(0, Math.min(1, livePrice)) * 100);

    // Race lets users back any candidate at any time; if they re-pick
    // one they've already backed we treat it as a same-side top-up so
    // the StakeModal subline shows their existing position.
    const priorStake = userBetsPerEntry.get(String(market.id))?.get(String(candidate.entryId))?.yesStake ?? 0;
    const isTopUp = priorStake > 0;

    setPendingSelection({
      type: "gainer",
      choice: candidate.name,
      marketName: `Category Race: ${categoryLabel}`,
      marketId: market.id,
      entryId: candidate.entryId,
      currentScore: candidate.currentGain,
      candidateRank: candidate.rank,
      candidatePercentGain: candidate.percentGain,
      candidatePointsAdded: candidate.currentGain,
      crowdSentiment,
      endAt: serverResolutionDeadline ?? undefined,
      bettingCutoff: market.bettingCutoff,
      isTopUp,
      existingStake: isTopUp ? priorStake : undefined,
      engine: "amm",
      ammState: (market.ammState as any) ?? null,
    });
    openStakeModal();
  };

  const gainerHighlightedEntryId = useCallback(
    (marketId: string) => {
      if (
        stakeModalOpen &&
        pendingSelection?.type === "gainer" &&
        pendingSelection.marketId === marketId
      ) {
        return pendingSelection.entryId ?? null;
      }
      return userBetsByMarket.get(marketId)?.entryId ?? null;
    },
    [stakeModalOpen, pendingSelection, userBetsByMarket],
  );

  const handleConfirmStake = async (
    amount: number,
    meta?: { maxPricePerShare?: number },
  ) => {
    if (!pendingSelection || !pendingSelection.marketId) {
      setStakeModalOpen(false);
      setPendingSelection(null);
      return;
    }

    if (pendingSelection.type === "h2h" || pendingSelection.type === "gainer") {
      if (!pendingSelection.entryId) {
        toast.error("Selection unavailable", { description: "This market selection is not available right now." });
        return;
      }
      await nativeMarketBetMutation.mutateAsync({
        marketId: pendingSelection.marketId,
        entryId: pendingSelection.entryId,
        stakeAmount: amount,
        marketType: pendingSelection.type,
        maxPricePerShare: meta?.maxPricePerShare,
      });
      return;
    }

    if (pendingSelection.type === "community") {
      if (!pendingSelection.entryId) {
        toast.error("Selection unavailable", { description: "This market selection is not available right now." });
        return;
      }
      // Community markets aren't in `hydratedMarkets` (which is upDown-only);
      // look them up in the openMarkets list to recover the slug.
      const market = openMarkets.find((m: any) => String(m.id) === String(pendingSelection.marketId));
      if (!market?.slug) {
        toast.error("Market unavailable", { description: "Could not find the selected market. Please refresh and try again." });
        setStakeModalOpen(false);
        setPendingSelection(null);
        return;
      }
      await communityMarketBetMutation.mutateAsync({
        slug: market.slug,
        entryId: pendingSelection.entryId,
        stakeAmount: amount,
        direction: pendingSelection.direction === "no" ? "no" : "yes",
        maxPricePerShare: meta?.maxPricePerShare,
      });
      return;
    }

    if (pendingSelection.type !== "updown") {
      setStakeModalOpen(false);
      setPendingSelection(null);
      return;
    }

    const market = hydratedMarkets.find((m) => m.id === pendingSelection.marketId);
    if (!market) {
      toast.error("Market unavailable", { description: "Could not find the selected market. Please refresh and try again." });
      setStakeModalOpen(false);
      setPendingSelection(null);
      return;
    }

    const isDownPick = pendingSelection.choice.toUpperCase().includes("DOWN");
    const entryId = isDownPick ? market.downEntryId : market.upEntryId;
    if (!entryId) {
      toast.error("Selection unavailable", { description: "This market selection is not available right now." });
      return;
    }

    await nativeUpdownBetMutation.mutateAsync({
      marketId: market.id,
      entryId,
      stakeAmount: amount,
      maxPricePerShare: meta?.maxPricePerShare,
    });
  };

  // Section-specific filtering logic
  const matchesCategory = (
    cat: CategoryFilter,
    marketCategory: string,
    personId?: string,
    secondaryCategories?: string[] | null,
  ) => {
    if (cat === "all") return true;
    if (cat === "trending") return true;
    if (cat === "favorites") return !!personId && favoriteIds.has(personId);
    return matchesCategoryFilter(marketCategory, secondaryCategories, cat);
  };

  const passesMyPositionsFilter = (marketId: string) => {
    const id = String(marketId);
    const acted = userBetsByMarket.has(id);
    const key = `market:${id}`;
    if (myPositionsFilter === "all") return true;
    if (myPositionsFilter === "show-mine") return acted;
    if (predictHideExit.isRetained(key)) return true;
    if (acted) return false;
    if (predictHideExit.isHidden(key)) return false;
    return true;
  };

  const passesPredictSectionFilter = (marketId: string, search: string) =>
    passesSectionActivityFilter(marketId, search, passesMyPositionsFilter);

  // Trending sort: most bet-on first, then fall back to the subject's popularity
  // (fame / trend score). Without the fallback, early-week cards with 0 bets all
  // tie and the Trending tab becomes a no-op.
  const trendingCompare = (
    aBets: number | undefined,
    bBets: number | undefined,
    aFame: number,
    bFame: number,
  ): number => {
    const betDiff = (bBets ?? 0) - (aBets ?? 0);
    if (betDiff !== 0) return betDiff;
    return bFame - aFame;
  };
  const h2hFame = (m: HeadToHeadMarket): number =>
    (m.person1?.currentScore ?? 0) + (m.person2?.currentScore ?? 0);
  const updownFame = (m: PredictionMarket): number =>
    Number(m.currentScore ?? 0);
  const gainerFame = (m: TopGainerMarket): number =>
    (m.allCandidates || m.leaders || []).reduce(
      (best, l) => Math.max(best, Number((l as any).currentScore ?? 0)),
      0,
    );
  /* The four filteredX lists are wrapped in useMemo not because the
   * filter+sort itself is expensive (markets are O(few-dozen)), but
   * because they feed downstream snap-item useMemos and section
   * mappers — recreating these arrays on every parent render forced
   * those memos to recompute too, defeating their purpose. With stable
   * references, the snap-scroll modal and its grid skip re-renders
   * unless filters / data actually change. */
  const filteredUpDown = useMemo(
    () =>
      hydratedMarkets
        .filter(
          (m) =>
            matchesCategory(weeklyCategory, m.category, m.personId, (m as any).secondaryCategories) &&
            (!updownSearch ||
              m.personName.toLowerCase().includes(updownSearch.toLowerCase())) &&
            passesPredictSectionFilter(m.id, updownSearch),
        )
        .sort((a, b) =>
          weeklyCategory === "trending"
            ? trendingCompare(
                a.totalBets,
                b.totalBets,
                updownFame(a),
                updownFame(b),
              )
            : 0,
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helper closures (matchesCategory, passesMyPositionsFilter, trendingCompare, updownFame) capture state already covered below; listing every helper would be noise
    [
      hydratedMarkets,
      weeklyCategory,
      updownSearch,
      myPositionsFilter,
      userBetsByMarket,
      favoriteIds,
      predictHideExit.snapshot,
    ],
  );

  const filteredH2H = useMemo(
    () =>
      hydratedH2H
        .filter(
          (m) =>
            (weeklyCategory === "all" ||
              weeklyCategory === "trending" ||
              (weeklyCategory === "favorites"
                ? favoriteIds.has(m.person1Id || "") ||
                  favoriteIds.has(m.person2Id || "")
                : matchesCategory(weeklyCategory, m.category, undefined, (m as any).secondaryCategories))) &&
            (!h2hSearch ||
              m.title.toLowerCase().includes(h2hSearch.toLowerCase()) ||
              m.person1.name.toLowerCase().includes(h2hSearch.toLowerCase()) ||
              m.person2.name.toLowerCase().includes(h2hSearch.toLowerCase())) &&
            passesPredictSectionFilter(m.id, h2hSearch),
        )
        .sort((a, b) =>
          weeklyCategory === "trending"
            ? trendingCompare(a.totalBets, b.totalBets, h2hFame(a), h2hFame(b))
            : 0,
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      hydratedH2H,
      weeklyCategory,
      h2hSearch,
      myPositionsFilter,
      userBetsByMarket,
      favoriteIds,
      predictHideExit.snapshot,
    ],
  );

  const filteredGainers = useMemo(
    () =>
      hydratedGainers
        .filter(
          (m) =>
            (weeklyCategory === "all" ||
              weeklyCategory === "trending" ||
              (weeklyCategory === "favorites"
                ? m.leaders.some((l) => l.personId && favoriteIds.has(l.personId))
                : matchesCategory(weeklyCategory, m.category, undefined, (m as any).secondaryCategories))) &&
            (!gainerSearch ||
              getMarketCategoryLabel(m.category)
                .toLowerCase()
                .includes(gainerSearch.toLowerCase()) ||
              (m.allCandidates || m.leaders).some((l) =>
                l.name.toLowerCase().includes(gainerSearch.toLowerCase()),
              )) &&
            passesPredictSectionFilter(m.id, gainerSearch),
        )
        .sort((a, b) =>
          weeklyCategory === "trending"
            ? trendingCompare(
                a.totalBets,
                b.totalBets,
                gainerFame(a),
                gainerFame(b),
              )
            : 0,
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      hydratedGainers,
      weeklyCategory,
      gainerSearch,
      myPositionsFilter,
      userBetsByMarket,
      favoriteIds,
      predictHideExit.snapshot,
    ],
  );

  const hasLiveGainers = hydratedGainers.length > 0;
  const hasInactiveOnlyGainers = (nativeGainerData || []).length > 0 && !hasLiveGainers;
  const filteredOverlayGainers = hydratedGainers
    .filter(m =>
      (gainersOverlayCategoryFilter === "all" || gainersOverlayCategoryFilter === "trending" ||
       (gainersOverlayCategoryFilter === "favorites"
         ? m.leaders.some(l => l.personId && favoriteIds.has(l.personId))
         : matchesCategory(gainersOverlayCategoryFilter, m.category, undefined, (m as any).secondaryCategories))) &&
      (!gainersOverlaySearchQuery || getMarketCategoryLabel(m.category).toLowerCase().includes(gainersOverlaySearchQuery.toLowerCase()) ||
       (m.allCandidates || m.leaders).some(l => l.name.toLowerCase().includes(gainersOverlaySearchQuery.toLowerCase())))
    )
    .sort((a, b) => gainersOverlayCategoryFilter === "trending"
      ? trendingCompare(a.totalBets, b.totalBets, gainerFame(a), gainerFame(b))
      : 0);
  const gainerEmptyMessage = positionsSectionEmptyMessage(myPositionsFilter, "gainer")
    ?? (hasInactiveOnlyGainers
      ? "No live Category Races are open right now"
      : hasLiveGainers
        ? "No gainers match your filters"
        : "No Category Races are available right now");

  const communityEmptyMessage =
    communitySearch.trim().length > 0 || communityCategory !== "all"
      ? "No markets match your filters"
      : "No markets available yet";
  const network = useNetworkStatus();
  const communityOfflineKind = shouldReplaceEmptyWithOffline({
    status: openMarketsStatus,
    fetchStatus: openMarketsFetchStatus,
    transportError: isTransportFailure(openMarketsError),
    offline: network.reachability === "offline",
  });

  const filteredCommunity = useMemo(
    () =>
      filterCommunityMarkets(
        openMarkets,
        communityCategory,
        communitySearch,
        favoriteIds,
        passesMyPositionsFilter,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      openMarkets,
      communityCategory,
      communitySearch,
      myPositionsFilter,
      userBetsByMarket,
      favoriteIds,
      predictHideExit.snapshot,
    ],
  );

  const getCommunityMarketsForCategory = useCallback(
    (categoryId: string) =>
      filterCommunityMarkets(
        openMarkets,
        categoryId,
        communitySearch,
        favoriteIds,
        passesMyPositionsFilter,
      ),
    [openMarkets, communitySearch, favoriteIds, passesMyPositionsFilter],
  );

  const resolveCommunityChipForMarketId = useCallback(
    (marketId: string) => {
      const market = openMarkets.find((m: any) => String(m.id) === marketId);
      if (!market) return null;
      return communityChipForMarket(market, favoriteIds);
    },
    [openMarkets, favoriteIds],
  );

  const showCommunityMobileStacks = isMobile;

  const updownFilterOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: hydratedMarkets.map((m) => m.category),
        secondaryCategories: hydratedMarkets.flatMap((m) => (m as any).secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: weeklyCategory,
      }).map((c) => ({ id: c.value, label: c.label })),
    [hydratedMarkets, weeklyCategory],
  );

  const h2hFilterOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: hydratedH2H.map((m) => m.category),
        secondaryCategories: hydratedH2H.flatMap((m) => (m as any).secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: weeklyCategory,
      }).map((c) => ({ id: c.value, label: c.label })),
    [hydratedH2H, weeklyCategory],
  );

  const gainerFilterOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: hydratedGainers.map((m) => m.category),
        secondaryCategories: hydratedGainers.flatMap((m) => (m as any).secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: weeklyCategory,
      }).map((c) => ({ id: c.value, label: c.label })),
    [hydratedGainers, weeklyCategory],
  );

  const communityCategoryFilters = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: openMarkets.map((m: any) => m.category),
        secondaryCategories: openMarkets.flatMap((m: any) => m.secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: communityCategory,
      }).map((c) => ({ id: c.value, label: c.label })),
    [openMarkets, communityCategory],
  );

  /** Weekly global chip row: union of categories across Up/Down, H2H and Gainer markets. */
  const weeklyCategoryOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: [
          ...hydratedMarkets.map((m) => m.category),
          ...hydratedH2H.map((m) => m.category),
          ...hydratedGainers.map((m) => m.category),
        ],
        secondaryCategories: [
          ...hydratedMarkets.flatMap((m) => (m as any).secondaryCategories || []),
          ...hydratedH2H.flatMap((m) => (m as any).secondaryCategories || []),
          ...hydratedGainers.flatMap((m) => (m as any).secondaryCategories || []),
        ],
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: weeklyCategory,
      }),
    [hydratedMarkets, hydratedH2H, hydratedGainers, weeklyCategory],
  );

  useEffect(() => {
    // Skip while data is still loading (only pinned chips present) so the
    // selection isn't clobbered before the market payloads arrive.
    if (!weeklyCategoryOptions.some((c) => !isPinnedCategory(c.value))) return;
    if (!weeklyCategoryOptions.some((c) => c.value === weeklyCategory)) setWeeklyCategory("all");
  }, [weeklyCategory, weeklyCategoryOptions]);

  useEffect(() => {
    if (!communityCategoryFilters.some((c) => c.id === communityCategory)) setCommunityCategory("all");
  }, [communityCategory, communityCategoryFilters]);

  useEffect(() => {
    if (!updownFilterOptions.some((c) => c.id === weeklyOverlayCategoryFilter)) {
      setWeeklyOverlayCategoryFilter("all");
    }
  }, [weeklyOverlayCategoryFilter, updownFilterOptions]);

  useEffect(() => {
    if (!h2hFilterOptions.some((c) => c.id === h2hOverlayCategoryFilter)) {
      setH2hOverlayCategoryFilter("all");
    }
  }, [h2hOverlayCategoryFilter, h2hFilterOptions]);

  useEffect(() => {
    if (!gainerFilterOptions.some((c) => c.id === gainersOverlayCategoryFilter)) {
      setGainersOverlayCategoryFilter("all");
    }
  }, [gainersOverlayCategoryFilter, gainerFilterOptions]);

  // Weekly-mode section pills (World Markets is a top-level mode now).
  const showSection = (type: PredictionType) => selectedType === "all" || selectedType === type;
  const showNativePredictScope = predictView === "weekly";
  const showWorldPredictScope = predictView === "world";
  const resetPositionsFilter = () => setMyPositionsFilter(DEFAULT_HUB_ACTIVITY_FILTER);
  const weeklyPositionSections =
    (showSection("updown") ? 1 : 0) +
    (showSection("h2h") ? 1 : 0) +
    (showSection("gainer") ? 1 : 0);
  const weeklyVisiblePositionCards =
    (showSection("updown") ? filteredUpDown.length : 0) +
    (showSection("h2h") ? filteredH2H.length : 0) +
    (showSection("gainer") ? filteredGainers.length : 0);
  const weeklyResultsReady =
    (!showSection("updown") || !updownLoading) &&
    (!showSection("h2h") || !h2hLoading) &&
    (!showSection("gainer") || !gainerLoading);
  const weeklyNarrowed =
    weeklyCategory !== "all" ||
    (showSection("updown") && updownSearch.trim().length > 0) ||
    (showSection("h2h") && h2hSearch.trim().length > 0) ||
    (showSection("gainer") && gainerSearch.trim().length > 0);
  const weeklyPositionsEmpty =
    myPositionsFilter !== "all" &&
    weeklyPositionSections > 0 &&
    weeklyResultsReady &&
    !weeklyNarrowed &&
    weeklyVisiblePositionCards === 0;
  const communityNarrowed = communitySearch.trim().length > 0 || communityCategory !== "all";
  const worldResultsReady = !isLoadingOpenMarkets && !openMarketsError && !communityOfflineKind;
  const worldPositionsEmpty =
    myPositionsFilter !== "all" &&
    worldResultsReady &&
    !communityNarrowed &&
    filteredCommunity.length === 0;

  // Open+live only, matching the teaser rail and feed filters — the raw
  // array could disagree if the API ever returns a non-open row.
  const liveWorldMarketCount = useMemo(
    () =>
      openMarkets.filter(
        (m: any) => m.status === "OPEN" && m.visibility === "live",
      ).length,
    [openMarkets],
  );

  const predictModeTabs = useMemo<ProfileTab[]>(
    () => [
      {
        id: "world",
        label: "World",
        icon: Scale,
        accent: "#8B5CF6",
        badge: liveWorldMarketCount > 0 ? liveWorldMarketCount : undefined,
      },
      { id: "weekly", label: "Weekly", icon: TrendingUp, accent: "#3B82F6" },
    ],
    [liveWorldMarketCount],
  );

  // Teaser rail (Weekly mode): hottest / soonest-closing world markets.
  // Soonest close first so urgency surfaces; trending as the tie-breaker.
  // Markets closing within the hour are excluded so the rail never
  // showcases a market that locks mid-session.
  const worldTeaserMarkets = useMemo(() => {
    const minClose = Date.now() + 60 * 60 * 1000;
    const closeTime = (m: any) => new Date(m.closeAt || m.endAt || 0).getTime();
    return openMarkets
      .filter(
        (m: any) =>
          m.status === "OPEN" && m.visibility === "live" && closeTime(m) > minClose,
      )
      .sort((a: any, b: any) => {
        const closeDiff = closeTime(a) - closeTime(b);
        if (closeDiff !== 0) return closeDiff;
        return communityTrendingCompare(a, b, openMarketPool(a), openMarketPool(b));
      })
      .slice(0, 4);
  }, [openMarkets]);

  // Snap view shows the full category chip row, so it must receive items
  // across every category — not the main page's category-filtered list.
  // getCommunityMarketsForCategory("all") keeps search + my-positions but
  // drops the category chip filter.
  const worldMarketSnapItems: SnapItem[] = useMemo(
    () =>
      getCommunityMarketsForCategory("all").map((m: any) => ({
        id: String(m.id),
        slug: m.slug || String(m.id),
        category: m.category || "misc",
        secondaryCategories: m.secondaryCategories,
        title: m.title || "",
      })),
    [getCommunityMarketsForCategory],
  );

  const renderCommunityMarketCard = useCallback(
    (market: any) => {
      const marketId = String(market.id);
      const totals = ammPositionTotalsByMarket.get(marketId);
      const top = ammPositionByMarket.get(marketId);
      return (
          <div
            key={market.id}
            className="max-md:h-auto max-md:self-start w-full"
            data-testid={`card-community-${market.id}`}
          data-predict-market-card=""
        >
          <HideExitCard cardKey={`market:${market.id}`}>
          <OpenMarketCard
            market={market}
            onNavigate={(slug, pick, direction) =>
              setLocation(
                `/markets/${slug}${pick ? `?pick=${pick}${direction ? `&direction=${direction}` : ""}` : ""}`,
              )
            }
            onPickEntry={handleCommunityPickEntry}
            isMarketClosed={market.status !== "OPEN"}
            userBetResult={userBetsByMarket.get(marketId)}
            userBetsPerEntry={userBetsPerEntry.get(marketId)}
            onFilterCategory={handleCategoryPillFilter}
            categoryRaceMap={raceMap}
            leaderboardCategories={leaderboardCats}
            onBrowseFullScreen={
              isMobile ? () => openSnapScroll("world-markets", marketId, "browse-button") : undefined
            }
            unrealisedPnl={totals?.unrealisedPnl ?? top?.unrealisedPnl ?? null}
            netCreditsIn={totals?.netCreditsIn ?? top?.netCreditsIn ?? null}
            positionCount={totals?.count ?? (top ? 1 : 0)}
          />
          </HideExitCard>
        </div>
      );
    },
    [
      ammPositionByMarket,
      ammPositionTotalsByMarket,
      handleCategoryPillFilter,
      handleCommunityPickEntry,
      isMobile,
      leaderboardCats,
      openSnapScroll,
      raceMap,
      setLocation,
      userBetsByMarket,
      userBetsPerEntry,
    ],
  );

  // Category-unfiltered source for snap view: same search + my-positions
  // filters as filteredUpDown, but without the active category chip so the
  // snap category row is always complete.
  const updownSnapSource = useMemo(
    () =>
      hydratedMarkets.filter(
        (m) =>
          (!updownSearch ||
            m.personName.toLowerCase().includes(updownSearch.toLowerCase())) &&
          passesPredictSectionFilter(m.id, updownSearch),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- passesMyPositionsFilter closes over myPositionsFilter/userBetsByMarket which are listed
    [hydratedMarkets, updownSearch, myPositionsFilter, userBetsByMarket, predictHideExit.snapshot],
  );

  const updownSnapItems: SnapItem[] = useMemo(
    () =>
      updownSnapSource.map((m: any) => ({
        id: String(m.id),
        slug: String(m.id),
        category: m.category || "misc",
        secondaryCategories: m.secondaryCategories,
        title: m.personName || "",
        personId: m.personId,
        personName: m.personName,
      })),
    [updownSnapSource],
  );

  useEffect(() => {
    if (snapScrollOpen || viewAllCategory) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [snapScrollOpen, viewAllCategory]);

  // Live AMM state to feed the StakeModal. Recomputes whenever the
  // underlying poll-refetched arrays update — so the modal's shares
  // / avg price / price-impact estimate tracks reality instead of
  // freezing on the snapshot captured at `handleSelect` time
  // (round-2 polish; root cause of the 879→898 surprise during
  // smoke testing). Scans across all four native-market sources so
  // any AMM market type (updown / h2h / gainer / community) picks
  // up the freshest state available.
  const liveAmmStateForPending = useMemo(() => {
    if (!pendingSelection || pendingSelection.engine !== "amm") return null;
    const id = pendingSelection.marketId;
    const sources: any[][] = [
      nativeUpdownData ?? [],
      nativeH2hData ?? [],
      nativeGainerData ?? [],
      openMarkets ?? [],
    ];
    for (const list of sources) {
      const m = list.find((entry: any) => String(entry?.id) === String(id));
      if (m && m.ammState) return m.ammState;
    }
    return null;
  }, [pendingSelection, nativeUpdownData, nativeH2hData, nativeGainerData, openMarkets]);

  predictCardInListRef.current = (key) => {
    const id = retainIdFromKey(key);
    const lists = [hydratedMarkets, hydratedH2H, hydratedGainers, openMarkets];
    return lists.some((list) => list.some((market: { id?: string }) => String(market?.id) === id));
  };

  const predictRetainValue = useMemo(
    () => ({
      watching: (key: string) =>
        myPositionsFilter === "hide-mine" && predictHideExit.isRetained(key) && !predictHideExit.isExiting(key),
      collapsing: (key: string) => predictHideExit.isExiting(key),
      onLeave: (key: string, options?: { immediate?: boolean }) => predictHideExit.release(key, options),
      highlightKey: predictSession.highlightKey,
      accent: "blue" as const,
    }),
    [
      myPositionsFilter,
      predictHideExit.isRetained,
      predictHideExit.isExiting,
      predictHideExit.release,
      predictHideExit.snapshot,
      predictSession.highlightKey,
    ],
  );

  return (
    <VotedCardRetainProvider value={predictRetainValue}>
    <div className="min-h-screen pb-20 md:pb-0 overflow-x-clip">
      <SiteHeader
        active="predict"
        logoVariant="predict"
        backButton="none"
        mobileExtras={(
          <div className="flex items-center gap-1.5 md:hidden">
            {user && (
              <button
                type="button"
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  predictView === "weekly"
                    ? "bg-blue-500/15 dark:bg-blue-500/10 border-blue-500/40 dark:border-blue-500/30 hover:bg-blue-500/20 dark:hover:bg-blue-500/15"
                    : "bg-violet-500/15 dark:bg-violet-500/10 border-violet-500/40 dark:border-violet-500/30 hover:bg-violet-500/20 dark:hover:bg-violet-500/15"
                }`}
                onClick={() => setLocation("/me/credits")}
                data-testid="predict-mobile-credits-pill"
              >
                <Wallet
                  className={`hidden [@media(min-width:360px)]:inline-block h-[14px] w-[14px] ${
                    predictView === "weekly"
                      ? "text-blue-700 dark:text-blue-500"
                      : "text-violet-700 dark:text-violet-500"
                  }`}
                />
                <span className="font-mono font-bold text-sm"><VoxText text={formatVox(walletCredits)} /></span>
              </button>
            )}
          </div>
        )}
      />
      {/* In World mode the wrapper becomes display:contents so the contextual
          bar's sticky containing block is the full-height page root (it sticks
          for the whole page, like Vote). In Weekly the wrapper's short box is
          deliberate: the bar un-sticks early and the countdown hero takes over
          the sticky slot. */}
      <div
        data-testid="pre-timer-sticky-scope"
        className={predictView === "world" ? "contents" : undefined}
      >
      {/* Weekly / World mode toggle. Deliberately NOT sticky: the weekly
          countdown hero and world chips own the scrolled sticky slot, so the
          toggle adds zero permanent chrome. Full-width split — each mode
          takes half the content width, same height either selection. */}
      <div className="container mx-auto px-2 sm:px-4 pt-3 pb-2 max-w-7xl" data-testid="predict-mode-toggle">
        <ProfileTabs
          activeTab={predictView}
          onTabChange={(tab) => setPredictView(tab as PredictView)}
          noBottomMargin
          variant="ink"
          tabs={predictModeTabs}
        />
      </div>
      <div
        ref={contextualBarRef}
        className="sticky top-16 z-40 bg-background/80 backdrop-blur-xl border-b will-change-transform"
        data-testid="predict-section-filter-bar"
      >
        <div
          className="container mx-auto px-2 sm:px-4 py-3 max-w-7xl flex items-center gap-3"
          data-testid="predict-contextual-filter-row"
        >
          {user && !userBetsError ? (
            <HubActivityFilterToggle
              scope="predict"
              accent={predictView === "weekly" ? "weekly" : "world"}
              value={myPositionsFilter}
              count={activePredictions}
              onCycle={cycleMyPositionsFilter}
            />
          ) : null}
          {predictView === "weekly" ? (
            <>
              {selectedType !== "jackpot" && (
                <div className="shrink-0 self-start">
                  <VoteCategoryMenu
                    theme="predict"
                    options={weeklyCategoryOptions}
                    value={weeklyCategory}
                    onChange={(next) => setWeeklyCategory(next as CategoryFilter)}
                    user={user}
                    onAuthRequired={() => navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" })}
                  />
                </div>
              )}
              <HorizontalScroll className="pb-1 flex-1 min-w-0">
                {PREDICTION_TYPES.map((type) => (
                  <button
                    key={type.id}
                    onClick={() => setSelectedType(type.id)}
                    className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all min-w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                      selectedType === type.id
                        ? FILTER_ACTIVE_PILL_WEEKLY
                        : FILTER_INACTIVE_SECTION_TOGGLE
                    }`}
                    data-testid={`toggle-type-${type.id}`}
                  >
                    {type.icon}
                    <span className="sm:hidden">{type.mobileLabel}</span>
                    <span className="hidden sm:inline">{type.label}</span>
                  </button>
                ))}
              </HorizontalScroll>
            </>
          ) : (
            <div className="flex flex-1 min-w-0 items-center gap-2" data-testid="world-mode-filter-bar">
              <div className="shrink-0">
                <VoteCategoryMenu
                  theme="predict"
                  options={communityCategoryFilters.map((cat) => ({ value: cat.id, label: cat.label }))}
                  value={communityCategory}
                  onChange={(next) => setCommunityCategory(next as CategoryFilter)}
                  user={user}
                  onAuthRequired={() => navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" })}
                />
              </div>
              <div className="min-w-0 flex-1">
                <SectionSearchRow
                  value={communitySearch}
                  onChange={setCommunitySearch}
                  placeholder="Search predictions..."
                  testId="community-search"
                />
              </div>
            </div>
          )}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                className={`flex items-center gap-1.5 px-3 min-h-8 rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  predictView === "weekly"
                    ? "bg-blue-500/20 dark:bg-blue-500/15 border-blue-500/40 dark:border-blue-500/30 hover:bg-blue-500/25 dark:hover:bg-blue-500/20"
                    : "bg-violet-500/20 dark:bg-violet-500/15 border-violet-500/40 dark:border-violet-500/30 hover:bg-violet-500/25 dark:hover:bg-violet-500/20"
                }`}
                onClick={() => setLocation("/me/credits")}
                data-testid="predict-desktop-credits-pill"
              >
                <Wallet
                  className={`h-[14px] w-[14px] ${
                    predictView === "weekly"
                      ? "text-blue-700 dark:text-blue-500"
                      : "text-violet-700 dark:text-violet-500"
                  }`}
                />
                <span
                  className={`font-mono font-bold text-xs ${
                    predictView === "weekly"
                      ? "text-blue-700 dark:text-blue-500"
                      : "text-violet-700 dark:text-violet-500"
                  }`}
                >
                  <VoxText text={formatVox(walletCredits)} />
                </span>
              </button>
            )}
          </div>
          {user && userBetsError && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetchUserBets()}
              className="shrink-0 text-destructive border-destructive/50"
              data-testid="button-retry-user-bets"
            >
              Retry loading bets
            </Button>
          )}
        </div>
      </div>
      <div className="container mx-auto px-3 sm:px-4 max-w-7xl pt-3 pb-1">
        <p
          className="mx-auto flex w-fit max-w-full items-center justify-center gap-1.5 rounded-full border border-border/70 bg-muted/50 px-3 py-1.5 text-center text-xs leading-snug text-muted-foreground"
          data-testid="vox-virtual-currency-note"
        >
          <VoxMark className="text-foreground/80" />
          <span>Vox is a virtual currency. It has no cash value.</span>
          <InfoHint term="vox" side="bottom" />
        </p>
      </div>
      <div className="container mx-auto px-2 sm:px-4 py-8 max-w-7xl pt-[5px] pb-[5px]">
        {showPredictMultiFailureBanner && (
          <div
            className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            role="alert"
            data-testid="predict-connection-banner"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  Can&apos;t load prediction data right now
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Several requests failed at once—usually the app is restarting or there was a brief network issue.
                </p>
                {firstPredictErrorMessage ? (
                  <p className="text-xs font-mono text-muted-foreground/90 mt-2 break-all">
                    {firstPredictErrorMessage}
                  </p>
                ) : null}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 border-destructive/50"
              onClick={() => void refetchAllPredictData()}
              data-testid="button-retry-all-predict-data"
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              Retry all
            </Button>
          </div>
        )}
      </div>
      </div>

      <div className="container mx-auto px-2 sm:px-4 py-8 max-w-7xl pt-[5px] pb-[5px]">
        {showNativePredictScope && (
        <div data-testid="native-predict-sticky-scope">
        <MarketCycleHero
          marketState={marketCycle}
          rootRef={weeklyHeroRef}
        />

        {showSection("jackpot") && (
          <section id="jackpot" data-hash-anchor className="mb-10 scroll-mt-16">
            {trendingError ? (
              <Card className="p-8 text-center mb-8">
                <p className="text-destructive mb-2">Couldn&apos;t load trending data</p>
                <p className="text-muted-foreground text-sm mb-4">Please try again in a moment.</p>
                <Button onClick={() => refetchTrending()} data-testid="button-retry-trending">Retry</Button>
              </Card>
            ) : jackpotError ? (
              <Card className="p-8 text-center mb-8">
                <p className="text-destructive mb-2">Couldn&apos;t load this week&apos;s Jackpot</p>
                <p className="text-muted-foreground text-sm mb-4">Please try again in a moment.</p>
                <Button onClick={() => refetchJackpot()} data-testid="button-retry-jackpot">Retry</Button>
              </Card>
            ) : (
              <WeeklyJackpotHero 
                onEnterJackpot={handleEnterJackpot}
                trendingPeople={jackpotEligiblePeople}
                selectedPerson={selectedJackpotPerson}
                onSelectPerson={setSelectedJackpotPerson}
                isLoading={isLoadingPeople || nativeJackpotData === undefined}
                jackpotMarket={jackpotMarketForPerson}
                onRulesClick={() => setRulesModalOpen("jackpot")}
              />
            )}
          </section>
        )}

        {myPositionsFilter !== "all" && weeklyPositionSections > 0 && (
          <PositionsFilterNotice
            filter={myPositionsFilter}
            visibleCount={weeklyVisiblePositionCards}
            empty={weeklyPositionsEmpty}
            onShowAll={resetPositionsFilter}
          />
        )}

        {showSection("updown") && !weeklyPositionsEmpty && (
          <section id="updown" data-hash-anchor className="mb-10">
            <UnifiedSectionHeader
              title="Weekly Up / Down"
              subtitle="Will their Trend Score be higher / lower"
              icon={<TrendingUp className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
              accent="blue"
              testId="section-header-updown"
              actions={
                <>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => setRulesModalOpen("updown")}
                        className="text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300"
                        aria-label="How it works"
                        data-testid="button-rules-weekly-up-/-down"
                      >
                        <HelpCircle className="h-5 w-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">How it works</TooltipContent>
                  </Tooltip>
                  <button
                    type="button"
                    onClick={() => openSnapScroll("updown", filteredUpDown[0]?.id ? String(filteredUpDown[0].id) : undefined, "header-icon")}
                    className="md:hidden inline-flex shrink-0 items-center justify-center rounded-md p-1 text-blue-600 dark:text-blue-400 transition-colors hover:text-blue-500 dark:hover:text-blue-300 hover:bg-muted/40 active:opacity-80"
                    aria-label="Open immersive browse"
                    data-testid="button-snap-updown"
                  >
                    <Maximize2 className="h-5 w-5" aria-hidden />
                  </button>
                </>
              }
            >
              <SectionSearchRow
                value={updownSearch}
                onChange={setUpdownSearch}
                placeholder="Search celebrities..."
                testId="updown-search"
              />
            </UnifiedSectionHeader>
            {updownError ? (
              <Card className="p-8 text-center">
                <p className="text-destructive mb-2">Couldn&apos;t load Up/Down markets</p>
                <p className="text-muted-foreground text-sm mb-4">Please try again in a moment.</p>
                <Button onClick={() => refetchUpdown()} data-testid="button-retry-updown">Retry</Button>
              </Card>
            ) : updownLoading ? (
              <CardGridSkeleton count={3} />
            ) : filteredUpDown.length > 0 ? (
              <CardSection ref={updownSectionRef} desktopLimit={sectionDesktopLimit(updownSearch)} gap="gap-4" testIdPrefix="section-updown" dotActiveColor="bg-blue-500" revealKey={predictSession.revealId}>
                {filteredUpDown.map((market) => (
                  <div key={market.id} data-predict-market-card="">
                    <HideExitCard cardKey={`market:${market.id}`}>
                    <WeeklyUpDownCard 
                      market={market} 
                      isMarketClosed={isMarketClosed}
                      closedMessage={closedMarketMessage}
                      onSelect={(choice) => handleUpDownSelect(market, choice)}
                      onAdd={() => {
                        const pos = buildCardPendingPosition(String(market.id));
                        if (pos?.pick) handleUpDownSelect(market, pos.pick);
                      }}
                      onFilterCategory={handleCategoryPillFilter}
                      categoryRaceMap={raceMap}
                      leaderboardCategories={leaderboardCats}
                      pendingPosition={buildCardPendingPosition(String(market.id))}
                      onBrowseFullScreen={isMobile ? () => openSnapScroll("updown", String(market.id), "browse-button") : undefined}
                      unrealisedPnl={ammPositionByMarket.get(String(market.id))?.unrealisedPnl ?? null}
                    />
                    </HideExitCard>
                  </div>
                ))}
              </CardSection>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                {(weeklyCategory !== "all" || updownSearch.trim().length > 0) ? (
                  <div className="space-y-3">
                    <p>No markets match your filters</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setWeeklyCategory("all");
                        setUpdownSearch("");
                      }}
                      data-testid="button-reset-updown-filters"
                    >
                      Reset filters
                    </Button>
                  </div>
                ) : myPositionsFilter !== "all" ? (
                  <p>{positionsSectionEmptyMessage(myPositionsFilter, "updown")}</p>
                ) : (
                  <p>No Up/Down markets right now &mdash; check back soon.</p>
                )}
              </div>
            )}
            <div className="text-center mt-2 md:mt-6">
              <Button 
                variant="ghost" 
                size="sm" 
                className="text-blue-700 dark:text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-[14px]"
                onClick={() => openPredictOverlay("weekly")}
                data-testid="button-view-all-updown"
              >
                View All Markets
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </section>
        )}

        {showSection("h2h") && !weeklyPositionsEmpty && (
          <section id="h2h" data-hash-anchor className="mb-10">
            <UnifiedSectionHeader
              title="Head-to-Head Battles"
              titleAddon={<InfoHint term="h2h" side="bottom" align="start" />}
              subtitle="Who will finish with the higher Trend Score?"
              icon={<Swords className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
              accent="blue"
              testId="section-header-h2h"
              actions={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => setRulesModalOpen("h2h")}
                      className="text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300"
                      aria-label="How it works"
                      data-testid="button-rules-head-to-head-battles"
                    >
                      <HelpCircle className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">How it works</TooltipContent>
                </Tooltip>
              }
            >
              <SectionSearchRow
                value={h2hSearch}
                onChange={setH2hSearch}
                placeholder="Search matchups..."
                testId="h2h-search"
              />
            </UnifiedSectionHeader>
            {h2hError ? (
              <Card className="p-8 text-center">
                <p className="text-destructive mb-2">Couldn&apos;t load Head-to-Head markets</p>
                <p className="text-muted-foreground text-sm mb-4">Please try again in a moment.</p>
                <Button onClick={() => refetchH2h()} data-testid="button-retry-h2h">Retry</Button>
              </Card>
            ) : h2hLoading ? (
              <CardGridSkeleton count={3} />
            ) : filteredH2H.length > 0 ? (
              <CardSection ref={h2hSectionRef} desktopLimit={sectionDesktopLimit(h2hSearch)} gap="gap-4" testIdPrefix="section-h2h" dotActiveColor="bg-blue-500" mobileSlideMinHeight="min-h-[420px]" revealKey={predictSession.revealId}>
                {filteredH2H.map((market) => {
                  const bet = userBetsByMarket.get(String(market.id));
                  const ammPos = ammPositionByMarket.get(String(market.id));
                  const h2hUserPick = h2hUserPickFromBet(
                    market,
                    bet ? { entryLabel: bet.entryLabel, entryId: bet.entryId } : undefined
                  );
                  const h2hStake =
                    ammPos && Number.isFinite(ammPos.netCreditsIn) && ammPos.netCreditsIn >= 0
                      ? Math.round(ammPos.netCreditsIn)
                      : bet?.stakeAmount;
                  return (
                    <div key={market.id} data-predict-market-card="">
                    <HideExitCard cardKey={`market:${market.id}`}>
                    <HeadToHeadCard
                      market={market} 
                      isMarketClosed={isMarketClosed}
                      closedMessage={closedMarketMessage}
                      onSelect={(person) => handleH2HSelect(market, person)}
                      userPick={h2hUserPick}
                      userStake={h2hStake}
                      unrealisedPnl={ammPos?.unrealisedPnl ?? null}
                      onFilterCategory={handleCategoryPillFilter}
                      categoryRaceMap={raceMap}
                      leaderboardCategories={leaderboardCats}
                    />
                    </HideExitCard>
                    </div>
                  );
                })}
              </CardSection>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                {(weeklyCategory !== "all" || h2hSearch.trim().length > 0) ? (
                  <div className="space-y-3">
                    <p>No matchups match your filters</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setWeeklyCategory("all");
                        setH2hSearch("");
                      }}
                      data-testid="button-reset-h2h-filters"
                    >
                      Reset filters
                    </Button>
                  </div>
                ) : myPositionsFilter !== "all" ? (
                  <p>{positionsSectionEmptyMessage(myPositionsFilter, "h2h")}</p>
                ) : (
                  <p>No Head-to-Head matchups right now &mdash; check back soon.</p>
                )}
              </div>
            )}
            <div className="text-center mt-2 md:mt-6">
              <Button 
                variant="ghost" 
                size="sm" 
                className="text-blue-700 dark:text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-[14px]"
                onClick={() => openPredictOverlay("h2h")}
                data-testid="button-view-all-h2h"
              >
                View All Markets
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </section>
        )}

        {showSection("gainer") && !weeklyPositionsEmpty && (
          <section id="race" data-hash-anchor className="mb-10">
            <UnifiedSectionHeader
              title="Category Races"
              subtitle="Pick the biggest mover in each category"
              icon={<Trophy className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
              accent="blue"
              testId="section-header-gainer"
              actions={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      onClick={() => setRulesModalOpen("gainer")}
                      className="text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300"
                      aria-label="How it works"
                      data-testid="button-rules-category-races"
                    >
                      <HelpCircle className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">How it works</TooltipContent>
                </Tooltip>
              }
            >
              <SectionSearchRow
                value={gainerSearch}
                onChange={setGainerSearch}
                placeholder="Search gainers..."
                testId="gainer-search"
              />
            </UnifiedSectionHeader>
            {gainerError ? (
              <Card className="p-8 text-center">
                <p className="text-destructive mb-2">Couldn&apos;t load Category Race markets</p>
                <p className="text-muted-foreground text-sm mb-4">Please try again in a moment.</p>
                <Button onClick={() => refetchGainers()} data-testid="button-retry-gainers">Retry</Button>
              </Card>
            ) : gainerLoading ? (
              <CardGridSkeleton count={3} />
            ) : filteredGainers.length > 0 ? (
              <CardSection ref={gainerSectionRef} desktopLimit={sectionDesktopLimit(gainerSearch)} gap="gap-4" testIdPrefix="section-gainer" dotActiveColor="bg-blue-500" autoHeight revealKey={predictSession.revealId}>
                {filteredGainers.map((market) => {
                  const marketId = String(market.id);
                  const totals = ammPositionTotalsByMarket.get(marketId);
                  const top = ammPositionByMarket.get(marketId);
                  const summary = categoryRacePredictionSummaryFromBet(
                    userBetsByMarket.get(marketId),
                    totals?.netCreditsIn ?? top?.netCreditsIn,
                  );
                  const isMultiPick = summary?.pickLabel === "Multiple picks";
                  return (
                  <div key={market.id} data-predict-market-card="">
                  <HideExitCard cardKey={`market:${market.id}`}>
                  <TopGainerCard
                    market={market} 
                    isMarketClosed={isMarketClosed}
                    closedMessage={closedMarketMessage}
                    onSelectCandidate={handleGainerSelect}
                    highlightedEntryId={gainerHighlightedEntryId(marketId)}
                    entryStakes={userBetsPerEntry.get(marketId)}
                    isPredicted={predictedMarkets.has(market.id)}
                    predictionSummary={summary}
                    isShimmering={false}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    unrealisedPnl={
                      isMultiPick
                        ? (totals?.unrealisedPnl ?? null)
                        : (top?.unrealisedPnl ?? null)
                    }
                  />
                  </HideExitCard>
                  </div>
                  );
                })}
              </CardSection>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                {gainerEmptyMessage}
              </div>
            )}
            <div className="text-center mt-2 md:mt-6">
              <Button 
                variant="ghost" 
                size="sm" 
                className="text-blue-700 dark:text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-[14px]"
                onClick={() => openPredictOverlay("gainers")}
                data-testid="button-view-all-gainer"
              >
                View All Markets
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </section>
        )}

        {/* World Markets discovery funnel: compact teaser rail inside the
            default Weekly view. The CTA flips the mode toggle to World. */}
        {selectedType === "all" && (
          <WorldMarketsTeaserRail
            markets={worldTeaserMarkets}
            liveCount={liveWorldMarketCount}
            renderMarket={renderCommunityMarketCard}
            onSeeAll={() => setPredictView("world")}
          />
        )}
        </div>
        )}

        {showWorldPredictScope && (
          <div data-testid="world-markets-sticky-scope">
            <section id="community" data-hash-anchor className="mb-12 mt-[5px]">
              {myPositionsFilter !== "all" && worldResultsReady && (
                <PositionsFilterNotice
                  filter={myPositionsFilter}
                  visibleCount={filteredCommunity.length}
                  empty={worldPositionsEmpty}
                  onShowAll={resetPositionsFilter}
                />
              )}
              {worldPositionsEmpty ? null : communityOfflineKind ? (
                <OfflineInlineNotice
                  kind={communityOfflineKind}
                  onRetry={communityOfflineKind === "unreachable" ? () => { void refetchOpenMarkets(); } : undefined}
                />
              ) : openMarketsError ? (
                <Card className="p-8 text-center">
                  <p className="text-destructive mb-2">Couldn&apos;t load World Markets</p>
                  <p className="text-muted-foreground text-sm mb-4">Please try again in a moment.</p>
                  <Button onClick={() => refetchOpenMarkets()} data-testid="button-retry-open-markets">
                    Retry
                  </Button>
                </Card>
              ) : isLoadingOpenMarkets ? (
                showCommunityMobileStacks ? (
                  <div className="md:hidden flex flex-col gap-4">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <Card key={i} className="p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <Skeleton className="h-5 w-16 rounded-md" />
                          <Skeleton className="h-5 w-20 rounded-md" />
                        </div>
                        <Skeleton className="h-5 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                        <div className="flex items-center justify-between pt-2">
                          <Skeleton className="h-8 w-24 rounded-md" />
                          <Skeleton className="h-8 w-24 rounded-md" />
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Card key={i} className="p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <Skeleton className="h-5 w-16 rounded-md" />
                          <Skeleton className="h-5 w-20 rounded-md" />
                        </div>
                        <Skeleton className="h-5 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                        <div className="flex items-center justify-between pt-2">
                          <Skeleton className="h-8 w-24 rounded-md" />
                          <Skeleton className="h-8 w-24 rounded-md" />
                        </div>
                      </Card>
                    ))}
                  </div>
                )
              ) : filteredCommunity.length > 0 ? (
                showCommunityMobileStacks ? (
                  <WorldMarketsCategoryStacks
                    ref={communitySectionRef}
                    categoryFilters={communityCategoryFilters}
                    activeCategory={communityCategory}
                    onCategoryChange={setCommunityCategory}
                    getMarketsForCategory={getCommunityMarketsForCategory}
                    resolveChipForMarketId={resolveCommunityChipForMarketId}
                    renderMarket={renderCommunityMarketCard}
                    testIdPrefix="section-community"
                  />
                ) : (
                  <CardSection
                    ref={communitySectionRef}
                    /* World mode owns the page — show the full feed, no preview cap. */
                    desktopLimit={Number.POSITIVE_INFINITY}
                    gap="gap-4"
                    testIdPrefix="section-community"
                    dotActiveColor="bg-violet-500"
                  >
                    {filteredCommunity.map((market: any) => renderCommunityMarketCard(market))}
                  </CardSection>
                )
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  {communitySearch.trim().length > 0 || communityCategory !== "all" ? (
                    <div className="space-y-3">
                      <p>{communityEmptyMessage}</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCommunityCategory("all");
                          setCommunitySearch("");
                        }}
                        data-testid="button-reset-community-filters"
                      >
                        Reset filters
                      </Button>
                    </div>
                  ) : (
                    <p>{communityEmptyMessage}</p>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

      {((predictView === "weekly" && selectedType === "all") || predictView === "world") && (
        <div className="container mx-auto px-2 sm:px-4 max-w-7xl pt-[15px] pb-[5px]">
          {/* Town Square - below the market cards */}
          <div
            className="mb-[17px] mt-[5px] min-w-0 shrink-0 rounded-xl pulse-card-blue"
            data-testid="town-square-card"
            data-collapsed={townSquareCollapsed ? "true" : "false"}
          >
            <div className={`px-3 sm:px-4 ${townSquareCollapsed ? "py-2.5" : "pt-5 pb-4"}`}>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-lg border-0 bg-transparent p-0 text-left font-inherit text-inherit select-none group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                onClick={toggleTownSquare}
                aria-expanded={!townSquareCollapsed}
                aria-controls="town-square-feed"
                data-testid="town-square-header"
              >
                <div className={`rounded-lg flex items-center justify-center pulse-icon-blue shrink-0 ${townSquareCollapsed ? "h-7 w-7" : "h-9 w-9"}`}>
                  <Users className="h-4 w-4 text-slate-300" />
                </div>
                <div className="flex-1 min-w-0">
                  {townSquareCollapsed ? (
                    <p className="truncate text-sm font-semibold text-foreground dark:text-slate-100">
                      Town Square
                      <span className="font-normal text-muted-foreground dark:text-slate-400">
                        {" · "}
                        {townSquareCollapsedHint({
                          pending: recentActivityPending,
                          failed: !!recentActivityError,
                          count: Math.min(activityItems.length, 8),
                          latestName: activityItems[0]?.displayName,
                        })}
                      </span>
                    </p>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-foreground dark:text-slate-100">Town Square</p>
                      <p className="text-[10px] text-muted-foreground dark:text-slate-500 uppercase tracking-wider">Recent prediction activity across live markets</p>
                    </>
                  )}
                </div>
                <div className={`h-6 w-6 rounded-md flex items-center justify-center bg-muted/50 dark:bg-slate-700/30 transition-transform duration-200 ease-out motion-reduce:transition-none shrink-0 ${townSquareCollapsed ? "" : "rotate-180"}`}>
                  <ChevronDown className="h-4 w-4 text-muted-foreground dark:text-slate-400 group-hover:text-foreground dark:group-hover:text-slate-200 transition-colors" aria-hidden />
                </div>
              </button>
              {!townSquareCollapsed && (
                <GlossaryLegend
                  terms={SHARES_AND_PNL_TERMS}
                  testId="town-square-glossary"
                  className="mt-2 pl-12"
                />
              )}
              <div
                id="town-square-feed"
                data-testid="town-square-feed"
                className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${townSquareCollapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]"}`}
              >
                <div
                  ref={townSquareFeedRef}
                  className="min-h-0 overflow-hidden"
                  aria-hidden={townSquareCollapsed}
                >
                <div className={townSquareCollapsed ? undefined : "mt-4"}>
                  <Card className="border-border/50 dark:border-slate-700/50 bg-muted/30 dark:bg-slate-800/30">
                    {recentActivityError ? (
                      <div className="p-6 text-center">
                        <p className="text-destructive mb-2">Couldn&apos;t load Town Square</p>
                        <p className="text-muted-foreground text-sm mb-4">Please try again in a moment.</p>
                        <Button onClick={() => refetchRecentActivity()} size="sm">
                          Retry
                        </Button>
                      </div>
                    ) : recentActivityPending ? (
                      <div className="divide-y divide-border/50">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="flex items-start gap-3 px-4 py-3">
                            <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                            <div className="min-w-0 flex-1 space-y-2">
                              <Skeleton className="h-4 w-2/3" />
                              <Skeleton className="h-3 w-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : activityItems.length === 0 ? (
                      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                        No recent activity yet
                      </p>
                    ) : (
                      <>
                      <div className="divide-y divide-border/50">
                        {activityItems.slice(0, 8).map((item) => {
                          const actionType = item.actionType ?? "parimutuel";
                          const isAmmBuy = actionType === "buy";
                          const isAmmSell = actionType === "sell";
                          const pricePerShareLabel =
                            item.pricePerShare != null
                              ? formatVoxPrice(item.pricePerShare, 2)
                              : null;
                          const shareCountLabel =
                            item.shareCount != null
                              ? Math.round(item.shareCount).toLocaleString()
                              : null;
                          const badge = ACTIVITY_MARKET_BADGE[item.marketType];
                          const showPostTradeArrow =
                            item.postTradePrice != null &&
                            item.pricePerShare != null &&
                            Math.abs(item.postTradePrice - item.pricePerShare) >= 0.01;
                          const dotColor = isAmmBuy
                            ? "bg-emerald-500"
                            : isAmmSell
                              ? "bg-amber-500"
                              : "bg-muted-foreground/50";
                          const proceeds =
                            isAmmSell && item.payoutAmount != null
                              ? Math.round(item.payoutAmount)
                              : null;
                          return (
                            <div
                              key={item.id}
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30 cursor-pointer focus-within:bg-muted/30"
                              data-testid={`recent-activity-${item.id}`}
                              role="button"
                              tabIndex={0}
                              onClick={() => {
                                setLocation(getRecentActivityMarketPath(item.marketSlug, item.marketType, item.marketId));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setLocation(getRecentActivityMarketPath(item.marketSlug, item.marketType, item.marketId));
                                }
                              }}
                            >
                              <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                                <UserSocialAvatar
                                  displayName={item.displayName}
                                  avatarUrl={item.avatarUrl}
                                  className="h-9 w-9 shrink-0"
                                  onClick={item.username && item.isPublic ? () => setLocation(`/u/${item.username}`) : undefined}
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="mb-1 flex items-center gap-2 flex-wrap">
                                  <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
                                  <button
                                    className={`text-sm font-medium ${item.username && item.isPublic ? "hover:underline cursor-pointer" : "cursor-default"}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      item.username && item.isPublic && setLocation(`/u/${item.username}`);
                                    }}
                                    aria-disabled={!(item.username && item.isPublic)}
                                  >
                                    {item.displayName}
                                  </button>
                                  <span className="text-[11px] text-muted-foreground">{formatActivityAge(item.createdAt)}</span>
                                </div>
                                <p className="text-sm text-foreground line-clamp-1 hover:underline">
                                  {isAmmBuy && shareCountLabel ? (
                                    <>
                                      bought <span className="font-semibold">{shareCountLabel} shares</span> of{" "}
                                      <span className="font-semibold">{item.choiceLabel}</span>
                                      {pricePerShareLabel ? <> for {pricePerShareLabel}/share</> : null}
                                      {showPostTradeArrow && item.postTradePrice != null && (
                                        <span className="text-muted-foreground/70"> → {Math.round(item.postTradePrice * 100)}%</span>
                                      )} on {item.marketTitle}
                                    </>
                                  ) : isAmmSell && shareCountLabel ? (
                                    <>
                                      sold <span className="font-semibold">{shareCountLabel} shares</span> of{" "}
                                      <span className="font-semibold">{item.choiceLabel}</span>
                                      {pricePerShareLabel ? <> for {pricePerShareLabel}/share</> : null}
                                      {showPostTradeArrow && item.postTradePrice != null && (
                                        <span className="text-muted-foreground/70"> → {Math.round(item.postTradePrice * 100)}%</span>
                                      )} on {item.marketTitle}
                                    </>
                                  ) : (
                                    <>
                                      backed <span className="font-semibold">{item.choiceLabel}</span> on {item.marketTitle}
                                    </>
                                  )}
                                  {badge && (
                                    <span className={`ml-1 text-[10px] font-medium uppercase px-1.5 py-0.5 rounded ${badge.className}`}>
                                      {badge.label}
                                    </span>
                                  )}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  {isAmmSell && proceeds != null ? (
                                    <>
                                      Received <span className="font-medium">{voxWord(proceeds)}</span>
                                      {item.realisedPnl != null && (
                                        <span className={item.realisedPnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
                                          {" · "}{item.realisedPnl >= 0 ? "+" : "−"}<VoxText text={formatVox(Math.abs(item.realisedPnl))} /> P&L
                                        </span>
                                      )}
                                    </>
                                  ) : isAmmBuy ? (
                                    <>Spent <span className="font-medium">{voxWord(item.stakeAmount)}</span></>
                                  ) : (
                                    <>Staked <span className="font-medium">{voxWord(item.stakeAmount)}</span></>
                                  )}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="border-t border-border/50 px-4 py-2.5 text-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setLocation("/predict/activity");
                          }}
                          className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-500 dark:hover:text-blue-300 transition-colors"
                        >
                          Show more activity →
                        </button>
                      </div>
                      </>
                    )}
                  </Card>
                </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

        <div className="text-center pb-8">
          <button 
            onClick={() => onboardingRef.current?.open()}
            className="text-sm text-muted-foreground hover:text-violet-700 dark:hover:text-violet-500 transition-colors"
          >
            <HelpCircle className="h-4 w-4 inline mr-1" />
            How it works
          </button>
        </div>
      </div>
      <OnboardingDrawer
        ref={onboardingRef}
        storageKey="authoridex_predict_first_visit"
        steps={PREDICT_ONBOARDING_STEPS}
        toastLabel="New to predictions?"
        lastStepCta="Make Your First Prediction"
        disableAutoToast={!!user}
      />
      <FullScreenOverlay
        open={viewAllCategory === "weekly"}
        onClose={closePredictOverlay}
        title="All Weekly Up/Down Markets"
        overlayName="weekly"
        categoryFilter={weeklyOverlayCategoryFilter}
        onCategoryChange={setWeeklyOverlayCategoryFilter}
        searchQuery={weeklyOverlaySearchQuery}
        onSearchChange={setWeeklyOverlaySearchQuery}
        user={user}
        onAuthRequired={() => navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" })}
        categories={updownFilterOptions.map((c) => ({ value: c.id, label: c.label }))}
      >
        {hydratedMarkets
          .filter(m => 
            matchesCategory(weeklyOverlayCategoryFilter, m.category, m.personId, (m as any).secondaryCategories) &&
            (!weeklyOverlaySearchQuery || m.personName.toLowerCase().includes(weeklyOverlaySearchQuery.toLowerCase()))
          )
          .sort((a, b) => weeklyOverlayCategoryFilter === "trending"
            ? trendingCompare(a.totalBets, b.totalBets, updownFame(a), updownFame(b))
            : 0)
          .map((market) => (
            <WeeklyUpDownCard 
              key={market.id} 
              market={market} 
              isMarketClosed={isMarketClosed}
              closedMessage={closedMarketMessage}
              onSelect={(choice) => handleUpDownSelect(market, choice)}
              onAdd={() => {
                const pos = buildCardPendingPosition(String(market.id));
                if (pos?.pick) handleUpDownSelect(market, pos.pick);
              }}
              onFilterCategory={(cat) => setWeeklyOverlayCategoryFilter(normalizeMarketCategory(cat) as CategoryFilter)}
              categoryRaceMap={raceMap}
              leaderboardCategories={leaderboardCats}
              pendingPosition={buildCardPendingPosition(String(market.id))}
              unrealisedPnl={ammPositionByMarket.get(String(market.id))?.unrealisedPnl ?? null}
            />
          ))}
      </FullScreenOverlay>
      <FullScreenOverlay
        open={viewAllCategory === "h2h"}
        onClose={closePredictOverlay}
        title="All Head-to-Head Battles"
        overlayName="h2h"
        categoryFilter={h2hOverlayCategoryFilter}
        onCategoryChange={setH2hOverlayCategoryFilter}
        searchQuery={h2hOverlaySearchQuery}
        onSearchChange={setH2hOverlaySearchQuery}
        user={user}
        onAuthRequired={() => navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" })}
        categories={h2hFilterOptions.map((c) => ({ value: c.id, label: c.label }))}
      >
        {hydratedH2H
          .filter(m => 
            (h2hOverlayCategoryFilter === "all" || h2hOverlayCategoryFilter === "trending" ||
              (h2hOverlayCategoryFilter === "favorites"
                ? (favoriteIds.has(m.person1Id || "") || favoriteIds.has(m.person2Id || ""))
                : matchesCategoryFilter(m.category, (m as any).secondaryCategories, h2hOverlayCategoryFilter))) &&
            (!h2hOverlaySearchQuery ||
              m.title.toLowerCase().includes(h2hOverlaySearchQuery.toLowerCase()) ||
              m.person1.name.toLowerCase().includes(h2hOverlaySearchQuery.toLowerCase()) ||
              m.person2.name.toLowerCase().includes(h2hOverlaySearchQuery.toLowerCase()))
          )
          .sort((a, b) => h2hOverlayCategoryFilter === "trending"
            ? trendingCompare(a.totalBets, b.totalBets, h2hFame(a), h2hFame(b))
            : 0)
          .map((market) => {
            const bet = userBetsByMarket.get(String(market.id));
            const ammPos = ammPositionByMarket.get(String(market.id));
            const h2hUserPick = h2hUserPickFromBet(
              market,
              bet ? { entryLabel: bet.entryLabel, entryId: bet.entryId } : undefined
            );
            const h2hStake =
              ammPos && Number.isFinite(ammPos.netCreditsIn) && ammPos.netCreditsIn >= 0
                ? Math.round(ammPos.netCreditsIn)
                : bet?.stakeAmount;
            return (
              <HeadToHeadCard 
                key={market.id} 
                market={market} 
                isMarketClosed={isMarketClosed}
                closedMessage={closedMarketMessage}
                onSelect={(person) => handleH2HSelect(market, person)}
                userPick={h2hUserPick}
                userStake={h2hStake}
                unrealisedPnl={ammPos?.unrealisedPnl ?? null}
                onFilterCategory={(cat) => setH2hOverlayCategoryFilter(normalizeMarketCategory(cat) as CategoryFilter)}
                categoryRaceMap={raceMap}
                leaderboardCategories={leaderboardCats}
              />
            );
          })}
      </FullScreenOverlay>
      <FullScreenOverlay
        open={viewAllCategory === "gainers"}
        onClose={closePredictOverlay}
        title="All Category Races"
        overlayName="gainers"
        categoryFilter={gainersOverlayCategoryFilter}
        onCategoryChange={setGainersOverlayCategoryFilter}
        searchQuery={gainersOverlaySearchQuery}
        onSearchChange={setGainersOverlaySearchQuery}
        user={user}
        onAuthRequired={() => navigateToLogin(setLocation, { mode: "signup", reason: "predict_signup" })}
        categories={gainerFilterOptions.map((c) => ({ value: c.id, label: c.label }))}
      >
        {filteredOverlayGainers.length > 0 ? (
          filteredOverlayGainers.map((market) => {
            const marketId = String(market.id);
            const totals = ammPositionTotalsByMarket.get(marketId);
            const top = ammPositionByMarket.get(marketId);
            const summary = categoryRacePredictionSummaryFromBet(
              userBetsByMarket.get(marketId),
              totals?.netCreditsIn ?? top?.netCreditsIn,
            );
            const isMultiPick = summary?.pickLabel === "Multiple picks";
            return (
            <TopGainerCard 
              key={market.id} 
              market={market} 
              isMarketClosed={isMarketClosed}
              closedMessage={closedMarketMessage}
              onSelectCandidate={handleGainerSelect}
              highlightedEntryId={gainerHighlightedEntryId(marketId)}
              entryStakes={userBetsPerEntry.get(marketId)}
              isPredicted={predictedMarkets.has(market.id)}
              predictionSummary={summary}
              isShimmering={false}
              onFilterCategory={(cat) => setGainersOverlayCategoryFilter(normalizeMarketCategory(cat) as CategoryFilter)}
              categoryRaceMap={raceMap}
              leaderboardCategories={leaderboardCats}
              unrealisedPnl={
                isMultiPick
                  ? (totals?.unrealisedPnl ?? null)
                  : (top?.unrealisedPnl ?? null)
              }
            />
            );
          })
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            {gainerEmptyMessage}
          </div>
        )}
      </FullScreenOverlay>
      <StakeModal
        open={stakeModalOpen}
        onClose={() => {
          setStakeModalOpen(false);
          setPendingSelection(null);
        }}
        selection={pendingSelection}
        onConfirm={handleConfirmStake}
        walletBalance={walletCredits}
        liveAmmState={liveAmmStateForPending}
        onChangePick={pendingSelection?.type === "gainer" ? () => {
          setStakeModalOpen(false);
          setPendingSelection(null);
        } : undefined}
        onDirectionChange={(dir) => {
          if (!pendingSelection) return;

          if (pendingSelection.type === "updown" && (dir === "up" || dir === "down")) {
            const market = hydratedMarkets.find(m => m.id === pendingSelection.marketId);
            if (!market) return;
            // entryId MUST flip with `choice` or the StakeModal's hero
            // tiles will keep reading `ammPriceMap[oldEntryId]` and the
            // displayed % travels under the wrong label. engine + ammState
            // are re-threaded for parity with HomePage / PredictTab so
            // server-side price drift between open & toggle is picked up.
            const entryId = dir === "up" ? market.upEntryId : market.downEntryId;
            if (!entryId) return;
            setPendingSelection({
              ...pendingSelection,
              choice: dir === "up" ? "Trend Score UP" : "Trend Score DOWN",
              entryId,
              crowdSentiment: dir === "up" ? market.upPoolPercent : 100 - market.upPoolPercent,
              engine: "amm",
              ammState: market.ammState ?? null,
            });
            return;
          }

          if (pendingSelection.type === "community" && (dir === "yes" || dir === "no")) {
            const market = openMarkets.find((m: any) => String(m.id) === String(pendingSelection.marketId));
            if (!market) return;

            // World binary / Above-Below: hero-tile flip swaps to the other
            // entry (each side is its own LMSR outcome). Multi keeps
            // direction-only and leaves choice as the raw option label.
            if (
              pendingSelection.openMarketType === "binary" ||
              pendingSelection.openMarketType === "updown"
            ) {
              const other = (market.entries ?? []).find(
                (e: any) => String(e.id) !== String(pendingSelection.entryId),
              );
              if (!other) return;
              setPendingSelection({
                ...pendingSelection,
                choice: other.label,
                entryId: other.id,
                direction: "yes",
                opponentName: pendingSelection.choice,
                engine: "amm",
                ammState: market.ammState ?? null,
              });
              return;
            }

            const entry = market?.entries?.find((e: any) => String(e.id) === String(pendingSelection.entryId));
            if (!entry) return;
            // Multi: AMM buys the outcome only — ignore Yes/No flips.
            setPendingSelection({
              ...pendingSelection,
              choice: entry.label,
              direction: "yes",
            });
          }
        }}
      />
      <CreatePredictionModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
      />
      {(["community", "jackpot", "updown", "h2h", "gainer"] as const).map((key) => {
        const cfg = PREDICT_RULES_STEPS[key];
        return (
          <StepModal
            key={key}
            open={rulesModalOpen === key}
            onClose={() => setRulesModalOpen(null)}
            steps={cfg.steps}
            ctaLabel={cfg.ctaLabel}
            accent={cfg.accent}
          />
        );
      })}
      {selectedJackpotPerson && (
        <JackpotEntryModal
          open={jackpotModalOpen}
          onClose={() => setJackpotModalOpen(false)}
          person={selectedJackpotPerson}
          marketId={jackpotMarketForPerson?.id || null}
          userCredits={walletCredits}
          bettingCutoff={jackpotMarketForPerson?.bettingCutoff || null}
          resolveAt={jackpotMarketForPerson?.endAt || null}
          isCutoffPassed={jackpotMarketForPerson?.isCutoffPassed || false}
        />
      )}

      {/* Snap Scroll Overlays (mobile only) */}
      {isMobile && (
        <>
          <VoteSnapScrollView
            open={snapScrollOpen && snapScrollSection === "world-markets"}
            onClose={closeSnapScroll}
            sectionType="world-markets"
            commentMode="card"
            items={worldMarketSnapItems}
            initialItemId={snapScrollInitialId}
            initialCategoryAll={snapScrollStartOnAll}
            onSuggest={() => openSuggestModal(() => setCreateModalOpen(true))}
            renderCard={(item, _ctx) => {
              const market = openMarkets.find((m: any) => String(m.id) === item.id);
              if (!market) return null;
              return (
                <OpenMarketCard
                  market={market}
                  onNavigate={(slug, pick, direction) => setLocation(`/markets/${slug}${pick ? `?pick=${pick}${direction ? `&direction=${direction}` : ''}` : ''}`)}
                  onPickEntry={handleCommunityPickEntry}
                  isMarketClosed={market.status !== 'OPEN'}
                  userBetResult={userBetsByMarket.get(String(market.id))}
                  userBetsPerEntry={userBetsPerEntry.get(String(market.id))}
                  onFilterCategory={handleCategoryPillFilter}
                  categoryRaceMap={raceMap}
                  leaderboardCategories={leaderboardCats}
                  unrealisedPnl={
                    ammPositionTotalsByMarket.get(String(market.id))?.unrealisedPnl
                    ?? ammPositionByMarket.get(String(market.id))?.unrealisedPnl
                    ?? null
                  }
                  netCreditsIn={
                    ammPositionTotalsByMarket.get(String(market.id))?.netCreditsIn
                    ?? ammPositionByMarket.get(String(market.id))?.netCreditsIn
                    ?? null
                  }
                  positionCount={
                    ammPositionTotalsByMarket.get(String(market.id))?.count
                    ?? (ammPositionByMarket.has(String(market.id)) ? 1 : 0)
                  }
                  categoryMenuDisabled
                />
              );
            }}
          />
          <VoteSnapScrollView
            open={snapScrollOpen && snapScrollSection === "updown"}
            onClose={closeSnapScroll}
            sectionType="updown"
            commentMode="person"
            items={updownSnapItems}
            initialItemId={snapScrollInitialId}
            initialCategoryAll={snapScrollStartOnAll}
            onSuggest={() => openSuggestModal(() => setCreateModalOpen(true))}
            renderCard={(item, _ctx) => {
              const market = filteredUpDown.find((m: any) => String(m.id) === item.id);
              if (!market) return null;
              return (
                <WeeklyUpDownCard
                  market={market}
                  isMarketClosed={isMarketClosed}
                  closedMessage={closedMarketMessage}
                  onSelect={(choice) => handleUpDownSelect(market, choice)}
                  onAdd={() => {
                    const pos = buildCardPendingPosition(String(market.id));
                    if (pos?.pick) handleUpDownSelect(market, pos.pick);
                  }}
                  onFilterCategory={handleCategoryPillFilter}
                  categoryRaceMap={raceMap}
                  leaderboardCategories={leaderboardCats}
                  pendingPosition={buildCardPendingPosition(String(market.id))}
                  unrealisedPnl={ammPositionByMarket.get(String(market.id))?.unrealisedPnl ?? null}
                  categoryMenuDisabled
                />
              );
            }}
          />
        </>
      )}

      {user && !userBetsError && (
        <CornerFabSlot
          className="pointer-events-none fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-[55] md:bottom-6"
          style={{
            transform: viewportOffset !== 0 ? `translateY(${viewportOffset}px)` : undefined,
            willChange: "transform",
          }}
        >
          <VoteActivityFilterFab
            scope="predict"
            value={myPositionsFilter}
            count={activePredictions}
            onCycle={cycleMyPositionsFilter}
          />
        </CornerFabSlot>
      )}
    </div>
    </VotedCardRetainProvider>
  );
}
