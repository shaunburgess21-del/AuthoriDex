import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, Children, type ReactNode } from "react";
import { hapticSuccess, hapticError } from "@/lib/haptic";
import { getDisplayImageUrl } from "@/lib/imageTransform";
import {
  DEFAULT_HUB_ACTIVITY_FILTER,
  filterCardsByVoteActivity,
  type HubActivityFilter,
  nextVoteActivityFilter,
  readHubActivityFilter,
  voteEyeBadgeCount,
  writeHubActivityFilter,
} from "@/lib/hub-activity-filter";
import { hasOverallRatingVote } from "@/lib/quickVoteHideVoted";
import {
  clearOptimisticVote,
  noteOptimisticVote,
  reconcileVoteOverlay,
  votedWithOverlay,
  type VoteOverlay,
} from "@/lib/voteDeckOptimism";
import { useHiddenCardKeySet } from "@/hooks/useHideCard";
import {
  INDUCTION_VOTES_QUERY_KEY,
  mergeInductionVotedIds,
  stageInductionVote,
} from "@/lib/inductionVotedState";
import {
  CURATE_VOTED_PERSONS_KEY,
  type CurateVotedPersonsResponse,
} from "@/lib/curateVotedPeople";
import { handleImageError } from "@/lib/imageResolver";
import { Button } from "@/components/ui/button";
import { OfflineInlineNotice } from "@/components/OfflineUnavailable";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { isTransportFailure, shouldReplaceEmptyWithOffline } from "@/lib/networkStatus";
import { Card } from "@/components/ui/card";
import { CardGridSkeleton } from "@/components/ui/card-skeletons";
import {
  consumeCategoryPillBrowseIntent,
  InteractiveCategoryPill,
} from "@/components/InteractiveCategoryPill";
import { isOverlayDismissSuppressed } from "@/lib/overlayDismissSuppress";
import { InteractiveVotedPill } from "@/components/InteractiveVotedPill";
import { AvatarHeightHeadline } from "@/components/AvatarHeightHeadline";
import { useCategoryRaceMap } from "@/hooks/useCategoryRaceMap";
import { useLeaderboardCategories } from "@/hooks/useLeaderboardCategories";
import { SiteHeader } from "@/components/SiteHeader";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { VOTE_HOME_DESCRIPTION, VOTE_HOME_TITLE } from "@/lib/primaryNav";
import { useXpBurst } from "@/components/XpBurstProvider";
import { PersonAvatar } from "@/components/PersonAvatar";
import { useAuth } from "@/contexts/AuthContext";
import { useFavorites } from "@/hooks/useFavorites";
import { useUserStats } from "@/hooks/useGamification";
import { useOpinionPollVoteMutation } from "@/hooks/useOpinionPollVoteMutation";
import { CardCommentsFocusOverlay } from "@/components/comments/CardComments";
import { ImageLightbox } from "@/components/ImageLightbox";
import { CardVoteCount, DiscussionButton } from "@/components/comments/DiscussionButton";
import { PersonCommentsFocusOverlay } from "@/components/CommunityInsights";
import { 
  Plus, 
  Vote,
  Users,
  User,
  Sparkles,
  Camera,
  Crown,
  MessageSquare,
  ThumbsDown,
  ThumbsUp,
  Minus,
  Star,
  Check,
  X,
  ChevronRight,
  HelpCircle,
  Swords,
  UserPlus,
  ImageIcon,
  ListChecks,
  Upload,
  Cpu,
  Landmark,
  Briefcase,
  Music2,
  Trophy,
  Video,
  LayoutGrid,
  Flame,
  Clapperboard,
  Gamepad2,
  UtensilsCrossed,
  Heart,
  Laugh,
  Maximize2,
  type LucideIcon
} from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest, getAuthHeaders } from "@/lib/queryClient";
import { isUnauthorizedApiError, signInToVoteToastOptions, signInToVoteTitle } from "@/lib/signInToVoteToast";
import { toast } from "sonner";
import { SuggestionSentDialog, awardedSuggestionXp } from "@/components/suggest/SuggestionSentDialog";
import { showVoteToast } from "@/lib/vote-toast";
import { CountdownDescription } from "@/components/CountdownDescription";
import { useLocation, Link } from "wouter";
import { Drawer } from "vaul";
import { releaseStickyChromeOnOpen } from "@/lib/stickyChromeFocus";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Swiper, SwiperSlide } from "swiper/react";
import { A11y } from "swiper/modules";
import type { Swiper as SwiperType } from "swiper";
import "swiper/css";
import { motion, AnimatePresence } from "framer-motion";
import { type FilterCategory, matchesCategoryFilter, CATEGORIES_LEADERBOARD, CATEGORIES_OPEN, OPINION_POLL_MIN_OPTIONS, OPINION_POLL_MAX_OPTIONS } from "@shared/constants";
import { buildSectionCategoryOptions, involvesAnyFavorite, isPinnedCategory } from "@/lib/sectionCategoryFilters";
import { useCategoryRegistry } from "@/hooks/useCategoryRegistry";
import { CurateSection } from "@/components/curate";
import { CurateProfileCard as CurateProfileCardComponent, type CuratePerson } from "@/components/curate/CurateProfileCard";
import { OverallRatingCard } from "@/components/OverallRatingCard";
import { CardSection, type CardSectionHandle } from "@/components/CardSection";
import { HideExitCard } from "@/components/HideExitCard";
import { VotedCardRetainProvider } from "@/components/VotedCardRetainContext";
import { useHideExitQueue } from "@/hooks/useHideExitQueue";
import { useVotedCardSession } from "@/hooks/useVotedCardSession";
import { mixedFeedKeyForRetainKey, retainIdFromKey } from "@/lib/voted-card-retain";
import { VersusCard, type VersusCardMatchup } from "@/components/matchups/VersusCard";
import { OpinionPollCard } from "@/components/opinion-polls/OpinionPollCard";
import { FilterDropdown } from "@/components/FilterDropdown";
import { OverlayFilterBar } from "@/components/OverlayFilterBar";
import { ViewAllOverlayHeader } from "@/components/ViewAllOverlayHeader";
import { StepModal } from "@/components/StepModal";
import { CardTypeTourHost } from "@/components/vote/CardTypeTour";
import { WelcomeTourHost } from "@/components/vote/WelcomeTour";
import { cardTypeTourForSection, requestCardTypeTour } from "@/lib/cardTypeTour";
import { publishVoteTourSection } from "@/lib/showMeHow";
import {
  practiceVoteState,
  publishPracticeCandidates,
  requestWelcomeTour,
  useTourPracticeTargetId,
  type PracticeVoteState,
} from "@/lib/welcomeTour";
import { VOTE_RULES_STEPS } from "@/components/rulesStepData";
import { useIsMobile } from "@/hooks/use-mobile";
import { useScrollHideTransform } from "@/hooks/useScrollHideOffset";
import { UnifiedSectionHeader } from "@/components/UnifiedSectionHeader";
import { InfoHint } from "@/components/InfoHint";
import { WindowedDotIndicator } from "@/components/WindowedDotIndicator";
import { ScrollMaskedChipRow } from "@/components/ScrollMaskedChipRow";
import { SectionSearchRow } from "@/components/SectionSearchRow";
import { VoteCategoryMenu } from "@/components/VoteCategoryMenu";
import { HubActivityFilterToggle } from "@/components/HubActivityFilterToggle";
import { FILTER_INACTIVE_SECTION_TOGGLE } from "@/lib/filterControlStyles";
import { sentimentPollShare } from "@/lib/share";
import { VoteSnapScrollView, type SnapItem, type SnapSectionType } from "@/components/snap-scroll/VoteSnapScrollView";
import { DiscourseCard } from "@/components/sentiment/DiscourseCard";
import { useMatchupVotes } from "@/hooks/useMatchupVotes";
import { QuickVoteHost } from "@/components/quick-vote/QuickVoteHost";
import { trackVoteCast } from "@/lib/funnelTelemetry";
import { isNativeSurface } from "@/lib/nativeCopy";
import {
  categoryFilterPrimaryId,
  firstSwipableFeedKey,
  isSwipeTrialGateOpen,
  nearbyFeedCardIds,
  type SwipeTrialMatchup,
} from "@/lib/swipeTrial";
import { useSwipeTrialOverride } from "@/hooks/useSwipeTrialOverride";
import { ShapeVoxDexStickyHeader } from "@/components/vote/ShapeVoxDexStickyHeader";
import { VoteMixedFeed } from "@/components/vote/VoteMixedFeed";
import { MatchupCategorySwipe } from "@/components/vote/MatchupCategorySwipe";
import { VoteWelcomeSlot } from "@/components/vote/WelcomeChecklist";
import { voteSectionCueKind, VoteTypeCueIcon } from "@/components/vote/VoteTypeCue";
import { VoteChipLinkCuePill } from "@/components/vote/VoteChipLinkCue";
import {
  claimVoteChipLinkCue,
  shouldOfferVoteChipLinkCue,
  type VoteChipLinkCue,
} from "@/lib/voteChipLinkCue";
import {
  VOTE_ALL_SECTION_LAYOUT_MIN_PX,
  VOTE_ALL_SECTION_LAYOUT_QUERY,
  VOTE_SECTION_CUE_LABELS,
  applyVoteFeedFilters,
  dedupeVoteFeedEntries,
  interleaveVoteFeed,
  readVoteMixedFeedPlace,
  writeVoteMixedFeedPlace,
  type VoteFeedFilter,
  type VoteFeedFilterable,
  type VoteFeedKind,
} from "@/lib/voteMixedFeed";
import {
  navigateToLogin,
  AUTH_APPLY_VOTE_UI_ONCE_KEY,
  type VoteResumePayload,
} from "@/lib/authReturn";
import { useAnonBudget, applyBudgetFromVoteResponse } from "@/hooks/useAnonBudget";
import { checkVoteGate, VoteGateRedirectError } from "@/lib/voteGate";
import {
  firstUnvotedFeedKey,
  firstVisibleUnvotedCard,
  scrollTargetIntoView,
} from "@/lib/welcomeChecklist";
import { voteHubSectionFromHash } from "@/lib/voteHubDeepLinks";
import { useScrollToHash } from "@/hooks/useScrollToHash";
import {
  buildVoteListState,
  consumeHistoryPop,
  navigateToPersonFromVoteHub,
  navigateWithVoteList,
  readVoteHubReturnState,
  restoresMixedFeedCard,
  scrollToVoteHubAnchor,
  voteDetailFeedCardKey,
  voteDetailListSearch,
  voteHubRestoreScrollPending,
  voteHubRestoreScrollTop,
  voteHubSearchSection,
  votePersonListSearch,
  writeVoteHubReturnState,
  type VoteHubReturnState,
  type VoteHubSearchSection,
} from "@/lib/voteListNavigation";
import { isBudgetExhaustedVoteError, parseVoteError } from "@/lib/voteErrors";
import { sentimentPollVoteKey } from "@shared/lib/sentiment-poll-vote-target";
import {
  getSentimentPollChoiceColor,
  getSentimentPollChoiceLabel,
  getSentimentPollVotedPillStyle,
  SENTIMENT_POLL_SUPPORT_BUTTON_CLASS,
  SENTIMENT_POLL_SUPPORT_BADGE_BG_CLASS,
} from "@/lib/sentimentPollVoteDisplay";
import { SuggestCategorySelect } from "@/components/suggest/SuggestCategorySelect";
import {
  SUGGEST_DRAWER_OVERLAY,
  SUGGEST_DRAWER_CONTENT,
  SUGGEST_DRAWER_HANDLE,
  SUGGEST_DRAWER_HEADER,
  SUGGEST_DRAWER_BODY,
  SUGGEST_DRAWER_FOOTER,
  SUGGEST_DRAWER_TITLE,
  SUGGEST_DRAWER_DESCRIPTION,
} from "@/components/suggest/drawerStyles";
import { SuggestCandidateModal } from "@/components/suggest/SuggestCandidateModal";
import { SuggestDurationPicker } from "@/components/suggest/SuggestDurationPicker";
import {
  GeoCountryTargeting,
  geoStateFromAllowlist,
  isGeoTargetingValid,
  visibleCountriesPayload,
} from "@/components/geo/GeoCountryTargeting";
import { HybridSubjectCombobox } from "@/components/suggest/HybridSubjectCombobox";
import { OpinionOptionRow, type OpinionOptionInput } from "@/components/suggest/OpinionOptionRow";
import { ContenderSelector, type ContenderSelection } from "@/components/suggest/ContenderSelector";

interface InductionCandidate {
  id: string;
  name: string;
  initials: string;
  imageSlug: string | null;
  avatar: string | null;
  category: string;
  votes: number;
  /** Shadow tracked_people id — target of the dormant /person/:id profile page. */
  personId: string | null;
  /** Visible comments on that person's profile thread. */
  commentCount?: number;
}

interface CelebrityImage {
  id: string;
  personId: string;
  imageUrl: string;
  source: string | null;
  isPrimary: boolean;
  votesUp: number;
  votesDown: number;
  addedAt: string;
  currentUserDirection?: 'up' | 'down' | null;
}

type CurateImageVoteResponse = Partial<CelebrityImage> & {
  alreadyVoted?: boolean;
  swapped?: boolean;
};

function applyCurateVoteToImages(
  currentImages: CelebrityImage[] | undefined,
  imageId: string,
  voteData: CurateImageVoteResponse,
): CelebrityImage[] | undefined {
  if (!currentImages) return currentImages;

  const previousSelectedId = currentImages.find((img) => img.currentUserDirection === "up")?.id ?? null;

  return currentImages.map((img) => {
    if (img.id === imageId) {
      const defaultVotesUp = previousSelectedId === imageId ? img.votesUp : img.votesUp + (voteData.alreadyVoted ? 0 : 1);
      return {
        ...img,
        personId: voteData.personId ?? img.personId,
        imageUrl: voteData.imageUrl ?? img.imageUrl,
        source: voteData.source ?? img.source,
        isPrimary: typeof voteData.isPrimary === "boolean" ? voteData.isPrimary : img.isPrimary,
        addedAt: voteData.addedAt ?? img.addedAt,
        votesUp: typeof voteData.votesUp === "number" ? voteData.votesUp : defaultVotesUp,
        votesDown: typeof voteData.votesDown === "number" ? voteData.votesDown : img.votesDown,
        currentUserDirection: "up",
      };
    }

    if (img.id === previousSelectedId && previousSelectedId !== imageId) {
      return {
        ...img,
        votesUp: voteData.swapped ? Math.max(img.votesUp - 1, 0) : img.votesUp,
        currentUserDirection: null,
      };
    }

    return img.currentUserDirection === "up"
      ? { ...img, currentUserDirection: null }
      : img;
  });
}

interface CurateProfilePoll {
  id: string;
  personId: string;
  personName: string;
  category: string;
}

const curateProfilePolls: CurateProfilePoll[] = [
  { 
    id: "pp1", 
    personId: "852662d2-2b12-437f-ada7-1553bd5569b7",
    personName: "Taylor Swift", 
    category: "Music",
  },
  { 
    id: "pp2", 
    personId: "4fdd8495-87ba-4808-a0c8-0034f7240813",
    personName: "Elon Musk", 
    category: "Tech",
  },
  { 
    id: "pp3", 
    personId: "670e5278-f359-4558-abb8-ea0caa371395",
    personName: "BeyoncÃ©", 
    category: "Music",
  },
  { 
    id: "pp4", 
    personId: "ee953fcf-3f7f-4ed7-a94f-6338d49a952f",
    personName: "Mark Zuckerberg", 
    category: "Tech",
  },
  { 
    id: "pp5", 
    personId: "3a5bbf27-b9c2-4315-a4dc-7944d9878d0d",
    personName: "Bad Bunny", 
    category: "Music",
  },
  { 
    id: "pp6", 
    personId: "aad572b3-c66a-4cad-bfa0-78b41eb41dfd",
    personName: "Cristiano Ronaldo", 
    category: "Sports",
  },
  { 
    id: "pp7", 
    personId: "3417182d-d51a-4ff2-ae60-c35781ad9aff",
    personName: "Drake", 
    category: "Music",
  },
  { 
    id: "pp8", 
    personId: "0b9bd1d6-0f66-4665-8cec-05d87908e3a1",
    personName: "Kendrick Lamar", 
    category: "Music",
  },
];


const SECTION_TOGGLES = ["All", "Sentiment Polls", "Matchups", "Opinion Polls", "Overall Rating", "Induction Queue", "Curate Profile"] as const;
type SectionToggle = typeof SECTION_TOGGLES[number];

const isShapeVoxDexSection = (section: SectionToggle) =>
  section === "Overall Rating" ||
  section === "Induction Queue" ||
  section === "Curate Profile";

const OPTIMISTIC_VOTE_XP = 20;

const SECTION_RULES = {
  induction: {
    title: "Induction Queue Rules",
    content: "Voted candidates with the most support at the end of the cycle are officially inducted into the VoxDex Main Leaderboard. Your vote helps shape who defines the future of fame."
  },
  curate: {
    title: "Curate Profile Rules",
    content: "Which image best represents this celebrity? The winning look becomes the primary profile image across the entire platform. Only the highest quality looks make it to the index."
  },
  matchups: {
    title: "Matchups Rules",
    content: "Pick your side in head-to-head matchups! Vote for your favorite in classic A vs B showdowns. Each vote earns XP and contributes to the community consensus."
  },
  voice: {
    title: "Sentiment Polls Rules",
    content: "The ultimate community pulse check. Weigh in on current events and controversies. Evergreen polls remain open; timed polls resolve at the specified deadline."
  },
  rating: {
    title: "How It Works",
    content: "Rate each public figure from 1 (Hate) to 5 (Love). Your vote feeds the community approval rating shown across VoxDex. Compare your view with the community results — your vote updates the average in real time."
  }
};

// Map UI duration picker values → wire values expected by suggestionSchemas timeline enum.
// UI uses "none"/"1week"/"1month" for compactness; the schema uses the full underscore form.
function toTimelineWireValue(uiValue: string): "no_deadline" | "1_week" | "1_month" | "custom" {
  switch (uiValue) {
    case "1week":  return "1_week";
    case "1month": return "1_month";
    case "custom": return "custom";
    default:       return "no_deadline"; // covers "none" and any unexpected value
  }
}

function getRankBadgeStyle(rank: number) {
  if (rank === 1) return "bg-yellow-500/10 border-yellow-500/20 text-yellow-600 dark:text-yellow-300";
  if (rank === 2) return "bg-slate-400/10 border-slate-400/20 text-slate-600 dark:text-slate-300";
  if (rank === 3) return "bg-orange-500/10 border-orange-500/20 text-orange-600 dark:text-orange-300";
  return "bg-slate-500/10 border-slate-500/20 text-slate-500 dark:text-slate-400";
}

function InductionCandidateCard({ 
  candidate,
  rank,
  maxVotes,
  isVoted,
  onToggleVote,
  onXPGain,
  onFilterCategory,
  categoryRaceMap,
  leaderboardCategories,
  onBrowseFullScreen,
  onVisitProfile,
  categoryMenuDisabled = false,
  categoryDisplayLabel,
  categoryCanonicalId,
}: { 
  candidate: InductionCandidate;
  rank: number;
  maxVotes: number;
  isVoted: boolean;
  onToggleVote: (id: string) => void;
  onXPGain: (event: React.MouseEvent) => void;
  onFilterCategory: (category: string) => void;
  categoryRaceMap: Map<string, string>;
  leaderboardCategories?: Set<string>;
  onBrowseFullScreen?: () => void;
  /** When set, profile links stash Vote hub scroll before navigating. */
  onVisitProfile?: () => void;
  categoryMenuDisabled?: boolean;
  categoryDisplayLabel?: string;
  categoryCanonicalId?: string;
}) {
  const [showVoteAnimation, setShowVoteAnimation] = useState(false);
  const [discussionOpen, setDiscussionOpen] = useState(false);
  const animationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressPercent = rank === 1 ? 100 : (candidate.votes / maxVotes) * 100;

  useEffect(() => {
    return () => {
      if (animationTimeoutRef.current) {
        clearTimeout(animationTimeoutRef.current);
      }
    };
  }, []);

  const handleVoteClick = (e: React.MouseEvent) => {
    if (!isVoted) {
      setShowVoteAnimation(true);
      animationTimeoutRef.current = setTimeout(() => setShowVoteAnimation(false), 800);
      onXPGain(e);
    }
    onToggleVote(candidate.id);
  };

  return (
    <div className="hub-card-slot relative h-full">
    <Card 
      className="hub-card-hover lb-row-neutral relative p-4 sm:p-5 h-full min-h-[390px] md:min-h-[300px] flex flex-col shadow-none md:shadow-sm rounded-[12px] md:rounded-xl"
      data-testid={`card-induction-${candidate.id}`}
    >
      <AnimatePresence>
        {showVoteAnimation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-10 pointer-events-none"
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: '200%' }}
              transition={{ duration: 0.6, ease: 'easeInOut' }}
              className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent skew-x-12"
            />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex items-center justify-between gap-2 mb-4">
        {candidate.personId ? (
          <DiscussionButton
            count={candidate.commentCount}
            onClick={() => setDiscussionOpen(true)}
            testId={`button-discussion-induction-${candidate.id}`}
          />
        ) : (
          <span className="h-3.5 w-3.5 shrink-0" aria-hidden />
        )}
        <InteractiveCategoryPill
          category={candidate.category}
          displayLabel={categoryDisplayLabel}
          canonicalId={categoryCanonicalId}
          onFilter={() => onFilterCategory(candidate.category)}
          leaderboardCategories={leaderboardCategories}
          detailHref="/vote/induction"
          detailLabel="View Induction Queue"
          onBrowseFullScreen={onBrowseFullScreen}
          reactionTarget={{ surfaceType: "induction_candidate", targetId: String(candidate.id) }}
          menuDisabled={categoryMenuDisabled}
          data-testid={`badge-category-${candidate.id}`}
        />
      </div>

      <div className="flex flex-col items-center text-center mb-2 md:mb-4">
        {/* Avatar/name link to the candidate's dormant profile page when the
            shadow person row exists; otherwise fall back to the queue deep link. */}
        <Link
          href={candidate.personId ? `/person/${candidate.personId}` : `/vote/induction#induction-card-${candidate.id}`}
          className="relative rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          aria-label={candidate.personId ? `View ${candidate.name}'s profile` : `View ${candidate.name} in the Induction Queue`}
          data-testid={`link-induction-avatar-${candidate.id}`}
          onClick={(e) => {
            if (candidate.personId && onVisitProfile) {
              e.preventDefault();
              onVisitProfile();
            }
          }}
        >
          <PersonAvatar name={candidate.name} avatar={candidate.avatar} imageSlug={candidate.imageSlug} imageContext="induction" className="h-40 w-40 md:h-32 md:w-32" />
          {isVoted && (
            <div className={`absolute -top-1 -right-1 h-5 w-5 rounded-full flex items-center justify-center ${SENTIMENT_POLL_SUPPORT_BADGE_BG_CLASS}`}>
              <Check className="h-3 w-3 text-white" />
            </div>
          )}
        </Link>
        <div className="mt-2 md:mt-3 flex w-full min-w-0 items-center justify-center gap-2 px-1">
          <div
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium flex items-center gap-1 border ${getRankBadgeStyle(rank)}`}
            data-testid={`badge-rank-${candidate.id}`}
          >
            {rank === 1 && <Crown className="h-3 w-3" />}
            #{rank}
          </div>
          <Link
            href={candidate.personId ? `/person/${candidate.personId}` : `/vote/induction#induction-card-${candidate.id}`}
            className="min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors"
            data-testid={`link-induction-name-${candidate.id}`}
            onClick={(e) => {
              if (candidate.personId && onVisitProfile) {
                e.preventDefault();
                onVisitProfile();
              }
            }}
          >
            <h3 className="truncate font-semibold text-[16px] leading-[1.4]">{candidate.name}</h3>
          </Link>
        </div>
      </div>
      
      <div className="mt-auto mb-4">
        <div className="h-2.5 w-full bg-white/5 rounded-full overflow-hidden">
          <div 
            className="h-full bg-gradient-to-r from-cyan-500 to-cyan-400 rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        {isVoted && (
          <div className="mt-1.5">
            <CardVoteCount count={candidate.votes} testId={`text-votes-induction-${candidate.id}`} />
          </div>
        )}
      </div>
      
      {isVoted ? (
        <button
          type="button"
          onClick={handleVoteClick}
          className={SENTIMENT_POLL_SUPPORT_BUTTON_CLASS}
          data-card-tour="vote"
          data-testid={`button-induct-${candidate.id}`}
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>Voted</span>
        </button>
      ) : (
        <button
          onClick={handleVoteClick}
          className="group w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-md bg-muted/40 border border-border text-foreground dark:bg-white/5 dark:border-white/40 dark:text-white text-sm font-medium transition-all duration-300 hover:border-cyan-500/80 hover:bg-cyan-500/25 dark:hover:border-cyan-500/50 dark:hover:bg-cyan-500/20 hover:text-cyan-600 dark:hover:text-cyan-400"
          data-card-tour="vote"
          data-testid={`button-induct-${candidate.id}`}
        >
          <Vote className="h-4 w-4 shrink-0" />
          <span>Vote to Induct</span>
        </button>
      )}
    </Card>
    {candidate.personId ? (
      <PersonCommentsFocusOverlay
        open={discussionOpen}
        onClose={() => setDiscussionOpen(false)}
        personId={candidate.personId}
        personName={candidate.name}
      />
    ) : null}
    </div>
  );
}

function CurateProfileCard({ 
  poll, 
  onVote,
  onComplete,
  onViewResults,
  onFilterCategory,
  categoryRaceMap,
  leaderboardCategories,
}: { 
  poll: CurateProfilePoll; 
  onVote: () => void;
  onComplete: () => void;
  onViewResults: (poll: CurateProfilePoll) => void;
  onFilterCategory: (category: string) => void;
  categoryRaceMap: Map<string, string>;
  leaderboardCategories?: Set<string>;
}) {
  const [selectedChoice, setSelectedChoice] = useState<'a' | 'b' | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const [showShimmer, setShowShimmer] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const timeoutRef2 = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [, setLocation] = useLocation();
  const imageQueryKey = useMemo(() => ['/api/people', poll.personId, 'images'] as const, [poll.personId]);

  // Fetch celebrity images for this person
  const { data: images = [], isLoading } = useQuery<CelebrityImage[]>({
    queryKey: imageQueryKey,
  });

  // Pick two random images deterministically based on poll id
  const [imageA, imageB] = useMemo(() => {
    if (images.length < 2) return [null, null];
    // Use poll id as seed for consistent random selection
    const seed = poll.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const shuffled = [...images].sort((a, b) => {
      const hashA = (a.id.charCodeAt(0) + seed) % 100;
      const hashB = (b.id.charCodeAt(0) + seed) % 100;
      return hashA - hashB;
    });
    return [shuffled[0], shuffled[1]];
  }, [images, poll.id]);

  // Vote mutation
  const { trigger: triggerXpBurst } = useXpBurst();
  const voteMutation = useMutation({
    mutationFn: async ({ imageId }: { imageId: string }) => {
      const response = await apiRequest('POST', `/api/people/${poll.personId}/images/${imageId}/vote`, { direction: 'up' });
      return response.json();
    },
    onSuccess: (data) => {
      hapticSuccess();
      if (data?.xp?.xpAwarded) {
        triggerXpBurst(data.xp.xpAwarded, undefined, data.xp.reason);
      }
    },
    onError: (error: Error) => {
      if (isUnauthorizedApiError(error)) {
        toast(signInToVoteTitle, signInToVoteToastOptions(() => navigateToLogin(setLocation)));
      } else {
        const parsed = parseVoteError(error);
        toast.error("Couldn't record vote", { description: parsed.retryAfter ? <CountdownDescription seconds={parsed.retryAfter} text={parsed.message} /> : parsed.message });
      }
    },
  });

  useEffect(() => {
    return () => {
      if (timeoutRef2.current) clearTimeout(timeoutRef2.current);
    };
  }, []);

  const handlePick = async (choice: 'a' | 'b') => {
    if (!selectedChoice && imageA && imageB) {
      setSelectedChoice(choice);
      setShowShimmer(true);

      const selectedImage = choice === 'a' ? imageA : imageB;
      try {
        const voteData = await voteMutation.mutateAsync({ imageId: selectedImage.id }) as CurateImageVoteResponse;
        queryClient.setQueryData<CelebrityImage[]>(imageQueryKey, (currentImages) =>
          applyCurateVoteToImages(currentImages, selectedImage.id, voteData)
        );
        onVote();
        setShowShimmer(false);
        setShowResults(true);
        void queryClient.invalidateQueries({ queryKey: imageQueryKey });
      } catch {
        setSelectedChoice(null);
        setShowShimmer(false);
      }
    }
  };

  const handleContinue = () => {
    setIsExiting(true);
    timeoutRef2.current = setTimeout(onComplete, 300);
  };

  // Calculate total votes for this person's images
  const totalVotes = useMemo(() => {
    return images.reduce((sum, img) => sum + img.votesUp + img.votesDown, 0);
  }, [images]);

  return (
    <motion.div 
      className="px-1.5 md:px-0"
      initial={{ opacity: 1, x: 0 }}
      animate={{ opacity: isExiting ? 0 : 1, x: isExiting ? -100 : 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="relative">
      <Card 
        className="hub-card-hover lb-row-neutral relative p-4 rounded-[12px] md:rounded-xl"
        data-testid={`card-curate-${poll.id}`}
      >
        <AnimatePresence>
          {showShimmer && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-10 pointer-events-none"
            >
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '200%' }}
                transition={{ duration: 0.6, ease: 'easeInOut' }}
                className="absolute inset-0 bg-gradient-to-r from-transparent via-green-400/30 to-transparent skew-x-12"
              />
            </motion.div>
          )}
        </AnimatePresence>
        <div className="absolute top-3 right-3">
          <InteractiveCategoryPill
            category={poll.category}
            onFilter={() => onFilterCategory(poll.category)}
            leaderboardCategories={leaderboardCategories}
            data-testid={`badge-curate-${poll.id}`}
          />
        </div>
        <div className="mb-3">
          <h3 className="font-semibold text-sm">{poll.personName}</h3>
        </div>
        
        {isLoading ? (
          <CardGridSkeleton count={2} />
        ) : !imageA || !imageB ? (
          <div className="text-center py-8 text-muted-foreground">
            <Camera className="h-10 w-10 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No images available</p>
          </div>
        ) : showResults ? (
          <div className="text-center py-4">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className="h-12 w-12 rounded-full bg-green-500/25 dark:bg-green-500/20 flex items-center justify-center mx-auto mb-3"
            >
              <Check className="h-6 w-6 text-green-600 dark:text-green-400" />
            </motion.div>
            <p className="font-medium text-green-600 dark:text-green-400 mb-1">Vote recorded!</p>
            <p className="text-xs text-muted-foreground mb-4">{totalVotes.toLocaleString('en-US')} total votes</p>
            <div className="flex gap-2 justify-center">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onViewResults(poll)}
                className="border-cyan-500/60 dark:border-cyan-500/50 text-cyan-600 dark:text-cyan-400"
                data-testid={`button-view-results-${poll.id}`}
              >
                View Results
              </Button>
              <Button
                size="sm"
                onClick={handleContinue}
                className="bg-cyan-500 hover:bg-cyan-600 text-white"
                data-testid={`button-next-${poll.id}`}
              >
                Next
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-center text-lg font-serif font-bold text-cyan-600 dark:text-cyan-400 mb-4">Which look defines them?</p>
            
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => handlePick('a')}
                disabled={!!selectedChoice}
                className={`relative aspect-square rounded-lg overflow-hidden transition-all duration-300 group cursor-pointer ${
                  selectedChoice === 'a' 
                    ? 'border-green-500 ring-4 ring-green-500/30 scale-105' 
                    : selectedChoice === 'b'
                    ? 'border-muted opacity-40 scale-95'
                    : 'border border-slate-700/50 hover:border-slate-400/50 hover:scale-102'
                }`}
                data-testid={`button-photo-a-${poll.id}`}
              >
                <img 
                  src={getDisplayImageUrl(imageA.imageUrl, { width: 600 })} 
                  alt={`${poll.personName} Look A`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                  <span className="text-xs text-white font-medium">Look A</span>
                </div>
                {selectedChoice === 'a' && (
                  <motion.div 
                    className="absolute inset-0 bg-green-500/25 dark:bg-green-500/20 flex items-center justify-center"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3 }}
                  >
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.1, type: 'spring', stiffness: 300, damping: 20 }}
                      className="h-12 w-12 rounded-full bg-green-500 flex items-center justify-center shadow-lg shadow-green-500/40"
                    >
                      <Check className="h-6 w-6 text-white" />
                    </motion.div>
                  </motion.div>
                )}
              </button>
              
              <button
                onClick={() => handlePick('b')}
                disabled={!!selectedChoice}
                className={`relative aspect-square rounded-lg overflow-hidden transition-all duration-300 group cursor-pointer ${
                  selectedChoice === 'b' 
                    ? 'border-green-500 ring-4 ring-green-500/30 scale-105' 
                    : selectedChoice === 'a'
                    ? 'border-muted opacity-40 scale-95'
                    : 'border border-slate-700/50 hover:border-slate-400/50 hover:scale-102'
                }`}
                data-testid={`button-photo-b-${poll.id}`}
              >
                <img 
                  src={getDisplayImageUrl(imageB.imageUrl, { width: 600 })} 
                  alt={`${poll.personName} Look B`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                  <span className="text-xs text-white font-medium">Look B</span>
                </div>
                {selectedChoice === 'b' && (
                  <motion.div 
                    className="absolute inset-0 bg-green-500/25 dark:bg-green-500/20 flex items-center justify-center"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3 }}
                  >
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.1, type: 'spring', stiffness: 300, damping: 20 }}
                      className="h-12 w-12 rounded-full bg-green-500 flex items-center justify-center shadow-lg shadow-green-500/40"
                    >
                      <Check className="h-6 w-6 text-white" />
                    </motion.div>
                  </motion.div>
                )}
              </button>
            </div>
          </>
        )}
      </Card>
      </div>
    </motion.div>
  );
}

// DiscourseCard was extracted to client/src/components/sentiment/DiscourseCard.tsx
// so it can render outside the Vote hub (snap view, Quick Vote overlay).
// Imported at the top of this file.

// parseVoteError was extracted to client/src/lib/voteErrors.ts so other vote
// surfaces (PersonDetailPage, AnimatedSentimentVotingWidget) can share the
// same rate-limit-aware UX. Imported at the top of this file.

function CarouselSection({
  title,
  subtitle,
  children,
  icon: Icon
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  icon: typeof Vote;
}) {
  const slides = Children.toArray(children);
  const [activeIndex, setActiveIndex] = useState(0);
  const swiperRef = useRef<SwiperType | null>(null);

  useEffect(() => {
    setActiveIndex(0);
    swiperRef.current?.slideTo(0, 0);
  }, [slides.length]);

  return (
    <section className="mb-10">
      <div className="flex items-start gap-3 mb-4">
        <div className="h-10 w-10 rounded-lg bg-cyan-500/15 dark:bg-cyan-500/10 hidden sm:flex items-center justify-center shrink-0">
          <Icon className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
        </div>
        <div>
          <h2 className="text-xl font-serif font-bold">{title}</h2>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
      </div>

      <div className="predict-carousel w-screen relative left-1/2 -ml-[50vw] md:w-auto md:relative md:left-0 md:ml-0 md:-mx-2">
        <Swiper
          modules={[A11y]}
          spaceBetween={12}
          slidesPerView={3}
          threshold={10}
          touchAngle={45}
          resistanceRatio={0.85}
          speed={300}
          cssMode={false}
          breakpoints={{
            0: { spaceBetween: 0 },
            640: { slidesPerView: 1 },
            768: { spaceBetween: 12 },
            1024: { slidesPerView: 2 },
          }}
          pagination={false}
          onSwiper={(s) => {
            swiperRef.current = s;
          }}
          onSlideChange={(s) => setActiveIndex(s.activeIndex)}
          a11y={{ enabled: true, prevSlideMessage: "Previous slide", nextSlideMessage: "Next slide" }}
        >
          {slides.map((child, i) => (
            <SwiperSlide key={i}>
              {child}
            </SwiperSlide>
          ))}
        </Swiper>
        <div className="flex md:hidden justify-center">
          <WindowedDotIndicator
            totalSlides={slides.length}
            activeIndex={activeIndex}
            accent="cyan"
            testIdPrefix="carousel-section-dots"
            onDotClick={(idx) => swiperRef.current?.slideTo(idx)}
          />
        </div>
      </div>
    </section>
  );
}



const OVERLAY_SCROLL_PREFIX = "overlay_scroll_";
type SnapOpenSource = "browse-button" | "header-icon";

const overlayScrollPending = new Map<string, { rafId: number; scrollTop: number }>();

function saveOverlayScroll(name: string, scrollTop: number) {
  const existing = overlayScrollPending.get(name);
  if (existing) {
    existing.scrollTop = scrollTop;
    return;
  }
  const entry = { scrollTop, rafId: 0 };
  entry.rafId = requestAnimationFrame(() => {
    overlayScrollPending.delete(name);
    sessionStorage.setItem(OVERLAY_SCROLL_PREFIX + name, String(Math.round(entry.scrollTop)));
  });
  overlayScrollPending.set(name, entry);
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

function restoredSectionSearch(
  state: VoteHubReturnState | null,
  section: VoteHubSearchSection,
): string {
  if (!state?.listSearchQuery) return "";
  return voteHubSearchSection(state) === section ? state.listSearchQuery : "";
}

/** md and up. Initializes from matchMedia so the first paint is the right All layout. */
function useVoteDesktopSectionLayout(): boolean {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia(VOTE_ALL_SECTION_LAYOUT_QUERY).matches;
  });
  useEffect(() => {
    const media = window.matchMedia(VOTE_ALL_SECTION_LAYOUT_QUERY);
    const apply = () => setMatches(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  return matches;
}

function voteHubMaxScroll(): number {
  if (typeof document === "undefined") return 0;
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

export default function VotePage() {
  useDocumentMeta({
    title: VOTE_HOME_TITLE,
    description: VOTE_HOME_DESCRIPTION,
  });
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { favorites, favoriteIds, isAuthenticated } = useFavorites();
  const raceMap = useCategoryRaceMap();
  const leaderboardCats = useLeaderboardCategories();
  const registry = useCategoryRegistry();

  /** Match primary/secondary categories via registry ids so renamed labels
   *  (e.g. "Media" vs "Media & Podcast") collapse to one filter bucket. */
  const matchesRegistryCategoryFilter = useCallback(
    (
      primary: string | null | undefined,
      secondary: readonly string[] | null | undefined,
      filter: string,
    ): boolean => {
      if (filter === "all" || filter === "trending") return true;
      const filterId = registry.resolveCanonicalId(filter);
      if (registry.resolveCanonicalId(primary) === filterId) return true;
      if (!secondary || secondary.length === 0) return false;
      return secondary.some((s) => registry.resolveCanonicalId(s) === filterId);
    },
    [registry],
  );

  const [inductionSuggestOpen, setInductionSuggestOpen] = useState(false);
  const [matchupSuggestOpen, setMatchupSuggestOpen] = useState(false);
  const [curateSuggestOpen, setCurateSuggestOpen] = useState(false);
  const [curateCelebrity, setCurateCelebrity] = useState("");
  const [curateImageFile, setCurateImageFile] = useState<File | null>(null);
  const [curateImageSource, setCurateImageSource] = useState("");
  const [matchupHeadline, setMatchupHeadline] = useState("");
  const [matchupContenderA, setMatchupContenderA] = useState<ContenderSelection>({ type: null, name: '' });
  const [matchupContenderB, setMatchupContenderB] = useState<ContenderSelection>({ type: null, name: '' });
  const [matchupCategory, setMatchupCategory] = useState("");
  const [matchupGeoEnabled, setMatchupGeoEnabled] = useState(false);
  const [matchupGeoCountries, setMatchupGeoCountries] = useState<string[]>([]);
  const [isSuggestSubmitting, setIsSuggestSubmitting] = useState(false);
  const { data: userStats } = useUserStats(!!user);
  const xp = userStats?.xpPoints ?? 0;
  const rank = userStats?.rank?.name ?? "Citizen";
  const { trigger: triggerXpBurst } = useXpBurst();
  const { vote: voteOnOpinionPoll, removeVote: removeOpinionPollVote } = useOpinionPollVoteMutation();

  const [pendingInductionIds, setPendingInductionIds] = useState<Set<string>>(() => new Set());
  const inductionAuthUserRef = useRef<string | null>(null);

  /**
   * Current Vote hub UI state as a serializable snapshot. Read synchronously at click time
   * (via .current) to stash into the auth-return payload before navigating to /login.
   * Kept in sync with React state by the overlay/snap sync effect further below.
   */
  const voteLoginSnapshotRef = useRef<VoteResumePayload>({
    inductionOverlayOpen: false,
    topicsOverlayOpen: false,
    matchupsOverlayOpen: false,
    opinionPollsOverlayOpen: false,
    ratingOverlayOpen: false,
    snapScrollOpen: false,
  });

  interface InductionAPIResponse {
    data: Array<{
      id: string;
      displayName: string;
      category: string;
      imageSlug: string | null;
      avatar: string | null;
      seedVotes: number;
      wikiSlug: string | null;
      isActive: boolean;
      personId: string | null;
      commentCount?: number;
    }>;
  }
  
  const { data: inductionData, isLoading: inductionLoading } = useQuery<InductionAPIResponse>({
    queryKey: ['/api/vote/induction'],
    staleTime: 60 * 1000,
  });

  const { data: myInductionVoteIds, isFetched: inductionVotesFetched } = useQuery<string[]>({
    queryKey: INDUCTION_VOTES_QUERY_KEY,
    enabled: !!user,
    // The default 2 minute stale window kept a pre-vote id list on screen
    // after switching sections. This list is small; always treat it as stale.
    staleTime: 0,
  });

  const { data: curateVotedData, isFetched: curateVotesFetched } = useQuery<CurateVotedPersonsResponse>({
    queryKey: CURATE_VOTED_PERSONS_KEY,
    enabled: !!user,
    staleTime: 60 * 1000,
  });

  const curateVotedIds = useMemo(() => {
    if (!user) return new Set<string>();
    return new Set(curateVotedData?.data ?? []);
  }, [user, curateVotedData]);

  // Induction's onError runs before the hide-exit queue exists. The ref is
  // assigned once that queue is created, and the callback only fires later.
  const cancelHideExitRef = useRef<(key: string) => void>(() => {});
  const clearVotedAnchorRef = useRef<(key: string) => void>(() => {});

  const inductionAuthUserId = user?.id ?? null;
  useEffect(() => {
    if (inductionAuthUserRef.current === inductionAuthUserId) return;
    inductionAuthUserRef.current = inductionAuthUserId;
    setPendingInductionIds(new Set());
  }, [inductionAuthUserId]);

  // Server rows plus any optimistic add. Pending ids stay until the
  // account changes or the vote fails, so a stale refetch cannot paint
  // the card unvoted when the section remounts.
  const inductionVotedSet = useMemo(
    () => mergeInductionVotedIds(user ? myInductionVoteIds : undefined, pendingInductionIds),
    [user, myInductionVoteIds, pendingInductionIds],
  );

  const budget = useAnonBudget();

  const inductionVoteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest('POST', `/api/vote/induction/${id}/vote`);
      return res.json();
    },
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: INDUCTION_VOTES_QUERY_KEY });
      const previous = stageInductionVote(queryClient, id);
      return { previous };
    },
    onSuccess: (data) => {
      hapticSuccess();
      // Phase 4 — sync the anon-budget cache from the server-authoritative
      // snapshot in the response.
      applyBudgetFromVoteResponse(queryClient, data);
      queryClient.invalidateQueries({ queryKey: ['/api/vote/induction'] });
      queryClient.invalidateQueries({ queryKey: INDUCTION_VOTES_QUERY_KEY });
      if (data?.xp?.xpAwarded) {
        triggerXpBurst(data.xp.xpAwarded, undefined, data.xp.reason);
      }
    },
    onError: (err, candidateId, context) => {
      hapticError();
      cancelHideExitRef.current(`induction:${candidateId}`);
      clearVotedAnchorRef.current(`induction:${candidateId}`);
      setPendingInductionIds((prev) => {
        const next = new Set(prev);
        next.delete(candidateId);
        return next;
      });
      if (context && "previous" in context) {
        queryClient.setQueryData(INDUCTION_VOTES_QUERY_KEY, context.previous);
      }
      if (isUnauthorizedApiError(err)) {
        toast(signInToVoteTitle, signInToVoteToastOptions(() => navigateToLogin(setLocation, { voteUi: voteLoginSnapshotRef.current })));
      } else if (isBudgetExhaustedVoteError(err)) {
        navigateToLogin(setLocation, {
          mode: "signup",
          reason: "vote_limit_reached",
          voteUi: voteLoginSnapshotRef.current,
          resumeAction: {
            surfaceType: "induction",
            targetId: candidateId,
            cardRoute: window.location.pathname,
            pendingVote: { intent: "induct" },
          },
        });
      } else {
        const parsed = parseVoteError(err);
        toast.error("Couldn't record vote", { description: parsed.retryAfter ? <CountdownDescription seconds={parsed.retryAfter} text={parsed.message} /> : parsed.message });
      }
    },
  });

  const dbInductionCandidates: InductionCandidate[] = (inductionData?.data || []).map(c => ({
    id: c.id,
    name: c.displayName,
    initials: c.displayName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase(),
    imageSlug: c.imageSlug,
    avatar: c.avatar ?? null,
    category: c.category as InductionCandidate['category'],
    votes: c.seedVotes,
    personId: c.personId ?? null,
    commentCount: c.commentCount ?? 0,
  }));

  const [voteHubReturn] = useState<VoteHubReturnState | null>(() => readVoteHubReturnState());

  const [inductionSearchQuery, setInductionSearchQuery] = useState(() =>
    restoredSectionSearch(voteHubReturn, "induction"),
  );
  const [inductionOverlayOpen, setInductionOverlayOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("section") === "induction") return true;
    return window.history.state?.overlay === "induction";
  });
  const prevInductionOverlayOpenRef = useRef(inductionOverlayOpen);

  const [topicsSearchQuery, setTopicsSearchQuery] = useState(() =>
    restoredSectionSearch(voteHubReturn, "sentiment"),
  );
  const [topicsOverlayOpen, setTopicsOverlayOpen] = useState(() => window.history.state?.overlay === "topics");
  const prevTopicsOverlayOpenRef = useRef(topicsOverlayOpen);
  const [startPollModalOpen, setStartPollModalOpen] = useState(false);
  
  const [matchupsSearchQuery, setMatchupsSearchQuery] = useState(() =>
    restoredSectionSearch(voteHubReturn, "matchup"),
  );
  const [matchupsOverlayOpen, setMatchupsOverlayOpen] = useState(() => window.history.state?.overlay === "matchups");
  const prevMatchupsOverlayOpenRef = useRef(matchupsOverlayOpen);
  const [pollHeadline, setPollHeadline] = useState("");
  const [sentimentCategory, setSentimentCategory] = useState("misc");
  const [pollDescription, setPollDescription] = useState("");
  const [pollEntitySearch, setPollEntitySearch] = useState("");
  const [pollSubjectType, setPollSubjectType] = useState<'celebrity' | 'custom' | null>(null);
  const [pollSubjectImage, setPollSubjectImage] = useState<File | null>(null);
  const [pollSubjectImagePreview, setPollSubjectImagePreview] = useState<string | null>(null);
  const pollFileInputRef = useRef<HTMLInputElement>(null);
  const [curateLeaderboardOpen, setCurateLeaderboardOpen] = useState(false);
  const [selectedCuratePerson, setSelectedCuratePerson] = useState<CurateProfilePoll | null>(null);
  const [pollDuration, setPollDuration] = useState<string>("none");
  const [pollCustomDate, setPollCustomDate] = useState("");
  const [pollGeoEnabled, setPollGeoEnabled] = useState(false);
  const [pollGeoCountries, setPollGeoCountries] = useState<string[]>([]);
  
  const [activeSection, setActiveSection] = useState<SectionToggle>(() => {
    const section = voteHubReturn?.activeSection;
    return (section as SectionToggle) || "All";
  });
  useEffect(() => {
    publishVoteTourSection(activeSection);
  }, [activeSection]);
  useEffect(() => () => publishVoteTourSection("All"), []);
  const [mixedFeedSearch, setMixedFeedSearch] = useState(() => {
    if (voteHubReturn?.activeSection !== "All") return "";
    // Desktop All restores each section's own search box, not the mix field.
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(VOTE_ALL_SECTION_LAYOUT_QUERY).matches
    ) {
      return "";
    }
    return voteHubReturn.listSearchQuery ?? "";
  });
  const mixedFeedAnchorRef = useRef<string | null>(voteHubReturn?.feedCardKey ?? null);
  const [mixedFeedRestoreKey] = useState<string | null>(() => {
    if (voteHubReturn && voteHubReturn.activeSection !== "All") return null;
    if (voteHubReturn?.activeSection === "All") {
      return voteHubReturn.feedCardKey ?? readVoteMixedFeedPlace()?.cardKey ?? null;
    }
    // Browser Back does not run the in-app return writer. The scroll listener
    // already stored the card, and popstate says this mount is that Back.
    if (consumeHistoryPop()) return readVoteMixedFeedPlace()?.cardKey ?? null;
    return null;
  });
  const pinMixedFeedCard = useCallback((key: string) => {
    mixedFeedAnchorRef.current = key;
    writeVoteMixedFeedPlace(key);
  }, []);

  // Scroll-linked hide/reveal of the category chip bar only — the section
  // toggles row is a normal in-flow block that scrolls away with the page.
  // The chip bar pins below the site header and is driven imperatively
  // (direct style writes, no per-frame React re-renders) for smooth tracking.
  const chipBarRef = useRef<HTMLDivElement>(null);
  const [myVotesFilter, setMyVotesFilterState] = useState<HubActivityFilter>(() =>
    readHubActivityFilter("vote", user?.id),
  );

  useEffect(() => {
    if (!user?.id) return;
    setMyVotesFilterState(readHubActivityFilter("vote", user.id));
  }, [user?.id]);

  const setMyVotesFilter = useCallback(
    (value: HubActivityFilter | ((prev: HubActivityFilter) => HubActivityFilter)) => {
      setMyVotesFilterState((prev) => {
        const next = typeof value === "function" ? value(prev) : value;
        writeHubActivityFilter("vote", user?.id, next);
        return next;
      });
    },
    [user?.id],
  );

  // Overall Rating writes the voted key to localStorage before the list
  // refetch. Bump so the activity filter re-reads that signal.
  const [ratingVoteEpoch, setRatingVoteEpoch] = useState(0);
  const [voteOverlay, setVoteOverlay] = useState<VoteOverlay>({});
  useEffect(() => {
    const bump = (event: Event) => {
      setRatingVoteEpoch((n) => n + 1);
      const detail = (event as CustomEvent<{ personId?: string; value?: number | null }>).detail;
      const personId = detail?.personId;
      if (!personId) return;
      const value = detail.value;
      setVoteOverlay((prev) =>
        value != null && value >= 1 && value <= 5
          ? noteOptimisticVote(prev, `rating:${personId}`, true)
          : clearOptimisticVote(prev, `rating:${personId}`),
      );
    };
    window.addEventListener("sentiment-vote-updated", bump);
    return () => window.removeEventListener("sentiment-vote-updated", bump);
  }, []);

  const [rulesModalOpen, setRulesModalOpen] = useState<string | null>(null);
  const [infoModalOpen, setInfoModalOpen] = useState<"governance" | null>(null);
  const [curateSearchQuery, setCurateSearchQuery] = useState(() =>
    restoredSectionSearch(voteHubReturn, "curate"),
  );
  /** Single page-wide category filter — drives every Vote section + overlays. */
  const [globalCategoryFilter, setGlobalCategoryFilter] = useState<FilterCategory>("all");

  // Re-reveal the chip bar when the user switches sections or a category
  // is set (e.g. via a card's category pill) so the change is visible.
  useScrollHideTransform(chipBarRef, `${activeSection}|${globalCategoryFilter}`);

  const handleCategoryPillFilter = useCallback((category: string) => {
    setGlobalCategoryFilter(registry.resolveCanonicalId(category) as FilterCategory);
  }, [registry]);
  
  const [ratingOverlayOpen, setRatingOverlayOpen] = useState(() => window.history.state?.overlay === "overall-rating");
  const prevRatingOverlayOpenRef = useRef(ratingOverlayOpen);
  const [ratingSearchQuery, setRatingSearchQuery] = useState(() =>
    restoredSectionSearch(voteHubReturn, "rating"),
  );


  const [opinionPollsSearchQuery, setOpinionPollsSearchQuery] = useState(() =>
    restoredSectionSearch(voteHubReturn, "opinion"),
  );
  const [opinionPollsOverlayOpen, setOpinionPollsOverlayOpen] = useState(() => window.history.state?.overlay === "opinion-polls");
  const prevOpinionPollsOverlayOpenRef = useRef(opinionPollsOverlayOpen);
  const [opinionSuggestOpen, setOpinionSuggestOpen] = useState(false);
  const [suggestionSentXp, setSuggestionSentXp] = useState<number | null>(null);
  const [opinionSuggestTitle, setOpinionSuggestTitle] = useState("");
  const [opinionSuggestDescription, setOpinionSuggestDescription] = useState("");
  const [opinionSuggestCategory, setOpinionSuggestCategory] = useState("misc");
  const [opinionSuggestDuration, setOpinionSuggestDuration] = useState<string>("none");
  const [opinionSuggestCustomDate, setOpinionSuggestCustomDate] = useState("");
  const [opinionSuggestOptions, setOpinionSuggestOptions] = useState<OpinionOptionInput[]>(
    Array.from({ length: OPINION_POLL_MIN_OPTIONS }, () => ({ name: "" }))
  );
  const [opinionGeoEnabled, setOpinionGeoEnabled] = useState(false);
  const [opinionGeoCountries, setOpinionGeoCountries] = useState<string[]>([]);

  const inductionScrollRef = useRef<HTMLDivElement>(null);
  const topicsScrollRef = useRef<HTMLDivElement>(null);
  const matchupsScrollRef = useRef<HTMLDivElement>(null);
  const opinionPollsScrollRef = useRef<HTMLDivElement>(null);
  const ratingScrollRef = useRef<HTMLDivElement>(null);

  const isMobile = useIsMobile();
  const desktopSectionLayout = useVoteDesktopSectionLayout();
  const desktopSectionLayoutRef = useRef(desktopSectionLayout);
  desktopSectionLayoutRef.current = desktopSectionLayout;
  const showDesktopAllSections = activeSection === "All" && desktopSectionLayout;
  const [chipLinkCue, setChipLinkCue] = useState<{ nonce: number; cue: VoteChipLinkCue } | null>(null);
  const chipLinkCueNonce = useRef(0);

  const selectVoteSection = (section: SectionToggle) => {
    setActiveSection(section);
    const viewportWidth = desktopSectionLayoutRef.current
      ? VOTE_ALL_SECTION_LAYOUT_MIN_PX
      : VOTE_ALL_SECTION_LAYOUT_MIN_PX - 1;
    if (!shouldOfferVoteChipLinkCue({ section, viewportWidth, fromChipTap: true })) {
      setChipLinkCue(null);
      return;
    }
    let cue: VoteChipLinkCue | null = null;
    try {
      cue = claimVoteChipLinkCue(section, window.sessionStorage);
    } catch {
      cue = null;
    }
    if (!cue) {
      setChipLinkCue(null);
      return;
    }
    chipLinkCueNonce.current += 1;
    const nonce = chipLinkCueNonce.current;
    setChipLinkCue({ nonce, cue });
  };

  const chipCueHeaderProps = (section: string): { titleClassName?: string; overlay?: React.ReactNode } => {
    if (!chipLinkCue || chipLinkCue.cue.section !== section) return {};
    const nonce = chipLinkCue.nonce;
    return {
      titleClassName: "vote-section-heading-pulse",
      overlay: (
        <VoteChipLinkCuePill
          key={nonce}
          cue={chipLinkCue.cue}
          onDone={() => setChipLinkCue((current) => (current?.nonce === nonce ? null : current))}
        />
      ),
    };
  };
  const [snapScrollOpen, setSnapScrollOpen] = useState(false);
  const [welcomeFeedKey, setWelcomeFeedKey] = useState<string | null>(null);
  const [snapScrollSection, setSnapScrollSection] = useState<SnapSectionType>("matchups");
  const [snapScrollInitialId, setSnapScrollInitialId] = useState<string | undefined>();
  const [snapScrollStartOnAll, setSnapScrollStartOnAll] = useState(false);
  // Hoisted so handleAuthRequired / snapshot sync below can read the saved scroll Y.
  const savedSnapWindowScrollRef = useRef<number | null>(null);

  useEffect(() => {
    const syncSectionFromHash = () => {
      const sec = voteHubSectionFromHash(window.location.hash);
      if (sec) setActiveSection(sec as SectionToggle);
    };
    syncSectionFromHash();
    window.addEventListener("hashchange", syncSectionFromHash);
    return () => window.removeEventListener("hashchange", syncSectionFromHash);
  }, []);

  useEffect(() => {
    if (!voteHubReturn) return;
    setActiveSection(voteHubReturn.activeSection as SectionToggle);
    const searchSection = voteHubSearchSection(voteHubReturn);
    const query = voteHubReturn.listSearchQuery;
    if (voteHubReturn.activeSection === "All" && query && !desktopSectionLayoutRef.current) {
      setMixedFeedSearch(query);
    }
    if (searchSection && query) {
      if (searchSection === "sentiment") setTopicsSearchQuery(query);
      else if (searchSection === "matchup") setMatchupsSearchQuery(query);
      else if (searchSection === "opinion") setOpinionPollsSearchQuery(query);
      else if (searchSection === "rating") setRatingSearchQuery(query);
      else if (searchSection === "induction") setInductionSearchQuery(query);
      else setCurateSearchQuery(query);
    }
    const restoreMixedFeed = restoresMixedFeedCard({
      sectionLayout: desktopSectionLayoutRef.current,
      activeSection: voteHubReturn.activeSection,
      feedCardKey: voteHubReturn.feedCardKey,
      storedCardKey: readVoteMixedFeedPlace()?.cardKey,
    });
    // The mixed feed mounts the saved card and scrolls it into view.
    // A raw scrollY would clamp while only the first page of cards exists.
    if (restoreMixedFeed) return;

    const desired = voteHubReturn.scrollY ?? 0;
    const settleSections =
      desktopSectionLayoutRef.current && voteHubReturn.activeSection === "All" && desired > 0;
    let cancelled = false;
    const started = performance.now();
    let lastApplied = -1;

    const runScroll = () => {
      if (cancelled) return;
      // Prefer exact scrollY when available (person-profile Back, filtered sections).
      // Fall back to section anchor when scrollY is missing (legacy poll returns on "All").
      if (desired > 0) {
        const top = voteHubRestoreScrollTop(desired, voteHubMaxScroll());
        const userMoved = lastApplied >= 0 && Math.abs(window.scrollY - lastApplied) > 48;
        if (userMoved) return;
        if (Math.abs(window.scrollY - top) > 2) {
          window.scrollTo(0, top);
          lastApplied = top;
        }
        // Desktop All stacks every section, so the saved offset sits past the
        // first paint until those cards finish loading.
        if (
          settleSections &&
          voteHubRestoreScrollPending(desired, voteHubMaxScroll()) &&
          performance.now() - started < 2500
        ) {
          requestAnimationFrame(runScroll);
        }
        return;
      }
      scrollToVoteHubAnchor(voteHubReturn.anchorHashId);
    };
    requestAnimationFrame(() => requestAnimationFrame(runScroll));
    return () => {
      cancelled = true;
    };
  }, [voteHubReturn]);

  useScrollToHash([activeSection]);

  const enrichedCandidates = dbInductionCandidates;
  
  const filteredCandidates = enrichedCandidates.filter(c => {
    const matchesCategory =
      globalCategoryFilter === "all" ||
      globalCategoryFilter === "trending" ||
      (globalCategoryFilter === "favorites" && favoriteIds.has(c.id)) ||
      matchesRegistryCategoryFilter(c.category, (c as any).secondaryCategories, globalCategoryFilter);
    const matchesSearch = c.name.toLowerCase().includes(inductionSearchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  }).sort((a, b) => b.votes - a.votes);
  
  const sortedCandidates = [...enrichedCandidates].sort((a, b) => b.votes - a.votes);
  const candidateRankById = useMemo(
    () => new Map(sortedCandidates.map((candidate, index) => [candidate.id, index + 1])),
    [sortedCandidates],
  );
  const maxVotes = sortedCandidates[0]?.votes || 1;

  const {
    data: dbPolls = [],
    isLoading: pollsLoading,
    status: pollsStatus,
    fetchStatus: pollsFetchStatus,
    error: pollsError,
    refetch: refetchTopics,
  } = useQuery<any[]>({
    queryKey: ['/api/trending-polls'],
    staleTime: 60 * 1000,
  });

  const {
    data: opinionPolls = [],
    isLoading: opinionPollsLoading,
    status: opinionPollsStatus,
    fetchStatus: opinionPollsFetchStatus,
    error: opinionPollsError,
    refetch: refetchOpinionPolls,
  } = useQuery<any[]>({
    queryKey: ['/api/opinion-polls'],
    staleTime: 60 * 1000,
  });
  const network = useNetworkStatus();
  const topicsOfflineKind = shouldReplaceEmptyWithOffline({
    status: pollsStatus,
    fetchStatus: pollsFetchStatus,
    transportError: isTransportFailure(pollsError),
    offline: network.reachability === "offline",
  });
  const opinionOfflineKind = shouldReplaceEmptyWithOffline({
    status: opinionPollsStatus,
    fetchStatus: opinionPollsFetchStatus,
    transportError: isTransportFailure(opinionPollsError),
    offline: network.reachability === "offline",
  });

  const filteredTopics = dbPolls.filter((t: any) => {
    const matchesCategory =
      globalCategoryFilter === "all" ||
      globalCategoryFilter === "trending" ||
      (globalCategoryFilter === "favorites" &&
        involvesAnyFavorite(favoriteIds, [t.personId, ...(t.relatedPersonIds || [])])) ||
      matchesRegistryCategoryFilter(t.category, t.secondaryCategories, globalCategoryFilter);
    const matchesSearch = (t.headline ?? '').toLowerCase().includes(topicsSearchQuery.toLowerCase()) ||
                         (t.description || '').toLowerCase().includes(topicsSearchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  }).sort((a: any, b: any) => globalCategoryFilter === "trending" ? (b.totalVotes ?? 0) - (a.totalVotes ?? 0) : 0);

  const removeOpinionVote = useCallback(
    async (slug: string) => {
      const poll = (opinionPolls as any[]).find((p) => p.slug === slug);
      if (poll) setVoteOverlay((prev) => clearOptimisticVote(prev, `opinion:${poll.id}`));
      await removeOpinionPollVote(slug);
    },
    [opinionPolls, removeOpinionPollVote],
  );

  const filteredOpinionPolls = opinionPolls.filter((p: any) => {
    const matchesCategory =
      globalCategoryFilter === "all" ||
      globalCategoryFilter === "trending" ||
      (globalCategoryFilter === "favorites" &&
        involvesAnyFavorite(favoriteIds, [
          ...(p.options || []).map((o: any) => o.personId),
          ...(p.relatedPersonIds || []),
        ])) ||
      matchesRegistryCategoryFilter(p.category, p.secondaryCategories, globalCategoryFilter);
    const matchesSearch = (p.title || '').toLowerCase().includes(opinionPollsSearchQuery.toLowerCase()) ||
                         (p.description || '').toLowerCase().includes(opinionPollsSearchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  }).sort((a: any, b: any) => globalCategoryFilter === "trending" ? ((b.totalVotes ?? 0) - (a.totalVotes ?? 0)) : 0);

  const { data: detailImages = [] } = useQuery<CelebrityImage[]>({
    queryKey: ['/api/people', selectedCuratePerson?.personId, 'images'],
    enabled: !!selectedCuratePerson,
  });

  const detailTotalVotes = useMemo(() => {
    return detailImages.reduce((sum, img) => sum + img.votesUp + img.votesDown, 0);
  }, [detailImages]);

  const { data: matchups = [], isLoading: matchupsLoading } = useQuery<VersusCardMatchup[]>({
    queryKey: ['/api/matchups'],
    staleTime: 60 * 1000,
  });
  
  interface OverallRatingsResponse {
    data: Array<{
      id: string;
      name: string;
      avatar: string | null;
      category: string | null;
      secondaryCategories?: string[];
      fameIndex: number | null;
      trendScore: number;
      isInduction: boolean;
      approvalAvgRating: number | null;
      approvalPct: number | null;
      approvalVotesCount: number;
      userApprovalRating: number | null;
      ratingDistribution: number[];
      commentCount?: number;
    }>;
  }

  // Main-leaderboard people first, induction-queue people after (server order).
  const { data: ratingCelebritiesData, isLoading: ratingLoading } = useQuery<OverallRatingsResponse>({
    queryKey: ['/api/vote/overall-ratings'],
    staleTime: 60 * 1000,
  });
  
  const ratingCelebrities = ratingCelebritiesData?.data || [];
  
  const filteredRatingCelebrities = ratingCelebrities.filter(c => {
    const matchesCategory =
      globalCategoryFilter === "all" ||
      globalCategoryFilter === "trending" ||
      (globalCategoryFilter === "favorites" && favoriteIds.has(c.id)) ||
      matchesRegistryCategoryFilter(c.category, (c as any).secondaryCategories, globalCategoryFilter);
    const matchesSearch = !ratingSearchQuery || c.name.toLowerCase().includes(ratingSearchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  }).sort((a: any, b: any) => {
    if (globalCategoryFilter !== "trending") return 0;
    // Most-voted-on first; fall back to fameIndex so the Trending tab is still
    // meaningful when nobody has rated anyone yet.
    const votesDiff = (b.approvalVotesCount ?? 0) - (a.approvalVotesCount ?? 0);
    if (votesDiff !== 0) return votesDiff;
    return (Number(b.fameIndex ?? 0)) - (Number(a.fameIndex ?? 0));
  });
  
  // Matchup voted-state now lives in the query cache via useMatchupVotes
  // (shared with snap view / Quick Vote overlay) — see hook wiring below.

  // Hidden-mode card transition: defer removal of a just-voted card so it can
  // dwell on its results then fly into the Hidden toggle. Mobile carousels are
  // advanced imperatively via their section handle when a card starts exiting.
  const sentimentSectionRef = useRef<CardSectionHandle | null>(null);
  const matchupsSectionRef = useRef<CardSectionHandle | null>(null);
  const opinionSectionRef = useRef<CardSectionHandle | null>(null);
  const ratingSectionRef = useRef<CardSectionHandle | null>(null);
  const inductionSectionRef = useRef<CardSectionHandle | null>(null);
  const curateSectionRef = useRef<CardSectionHandle | null>(null);
  const playInactiveVoteAdvance = useCallback(
    (section: "sentiment" | "matchups" | "opinion", id: string) => {
      if (!isMobile || myVotesFilter !== "all" || snapScrollOpen) return;
      const ref =
        section === "sentiment"
          ? sentimentSectionRef
          : section === "matchups"
            ? matchupsSectionRef
            : opinionSectionRef;
      ref.current?.playVoteAdvance(id);
    },
    [isMobile, myVotesFilter, snapScrollOpen],
  );
  const showOptimisticVoteFeedback = useCallback(
    (
      section: "sentiment" | "matchups" | "opinion",
      id: string,
      toastTitle: string,
      toastDescription: string,
      xpReason: string,
    ) => {
      // Toast fires at click time on every device/filter. The haptic waits
      // for the server success path so a failed or offline vote stays
      // silent. The XP burst + carousel advance stay gated to the mobile
      // "All" flow (the return value keeps its original meaning so
      // onSuccess XP/advance fallbacks still run when this returns false).
      showVoteToast(section === "matchups" ? "matchup" : section, toastTitle, { description: toastDescription });
      if (!isMobile || myVotesFilter !== "all") return false;
      if (user) {
        triggerXpBurst(OPTIMISTIC_VOTE_XP, undefined, xpReason);
      }
      playInactiveVoteAdvance(section, id);
      return true;
    },
    [isMobile, myVotesFilter, playInactiveVoteAdvance, triggerXpBurst, user],
  );
  const hideExit = useHideExitQueue();
  const cardInListRef = useRef<(key: string) => boolean>(() => false);
  const revealSetterRef = useRef<(id: string | null) => void>(() => {});
  const focusSetterRef = useRef<(key: string | null) => void>(() => {});
  const votedSession = useVotedCardSession({
    filter: myVotesFilter,
    categoryKey: globalCategoryFilter,
    hideExit,
    cardInList: (key) => cardInListRef.current(key),
    prepare: (key) => {
      const id = retainIdFromKey(key);
      const kind = key.slice(0, key.indexOf(":"));
      const ref =
        kind === "sentiment"
          ? sentimentSectionRef
          : kind === "matchups"
            ? matchupsSectionRef
            : kind === "opinion"
              ? opinionSectionRef
              : kind === "rating"
                ? ratingSectionRef
                : kind === "induction"
                  ? inductionSectionRef
                  : kind === "curate"
                    ? curateSectionRef
                    : null;
      ref?.current?.slideToKey(id);
      revealSetterRef.current(id);
      const feedKey = mixedFeedKeyForRetainKey(key);
      focusSetterRef.current(
        feedKey && activeSection === "All" && !desktopSectionLayoutRef.current ? feedKey : null,
      );
    },
    sticky: () => {
      const header = document.querySelector("header.sticky");
      const band = document.querySelector("[data-testid='vote-sticky-band']");
      return {
        stickyTop: header instanceof HTMLElement ? header.offsetHeight : 64,
        bandHeight: band instanceof HTMLElement ? band.offsetHeight : 0,
      };
    },
  });
  revealSetterRef.current = votedSession.setRevealId;
  focusSetterRef.current = votedSession.setFeedFocusKey;
  const {
    beginExit: beginHideExit,
    cancelExit: cancelHideExit,
    isExiting: isHideExiting,
    isRetained: isHideRetained,
    isHidden: isHideHidden,
    pulseTick: hidePulseTick,
  } = hideExit;
  cancelHideExitRef.current = cancelHideExit;
  clearVotedAnchorRef.current = votedSession.clear;

  const beginShapeHideExit = useCallback(
    (key: string) => {
      if (myVotesFilter !== "hide-mine") return;
      beginHideExit(key);
      votedSession.note(key);
    },
    [myVotesFilter, beginHideExit, votedSession.note],
  );

  // Matchup voting via the shared query-cache-first hook (also used by the
  // Quick Vote overlay). The hook owns the anon-budget gate, optimistic cache
  // writes + rollback, shared error UX, and the success haptic. VotePage
  // keeps its click-time toast/XP, Hidden-mode hide-exit, and carousel advance.
  const {
    userVotes: matchupUserVotes,
    votesKnown: matchupVotesKnown,
    voteMatchup,
    removeMatchupVote,
  } = useMatchupVotes({
    getVoteUiSnapshot: () => voteLoginSnapshotRef.current,
    onVoteRolledBack: (matchupId, hadPreviousVote) => {
      // Abort any pending hide animation so the card returns to the grid.
      if (!hadPreviousVote) {
        cancelHideExit(`matchups:${matchupId}`);
        votedSession.clear(`matchups:${matchupId}`);
        setVoteOverlay((prev) => clearOptimisticVote(prev, `matchups:${matchupId}`));
      }
    },
    onVoteSuccess: (_data, variables) => {
      const isChange = !!variables.previousVote;
      if (!isChange && !variables.optimisticFeedbackShown) {
        playInactiveVoteAdvance("matchups", variables.matchupId);
      }
    },
  });
  const tourPracticeId = useTourPracticeTargetId();
  const tourVoteFor = useCallback(
    (id: string): PracticeVoteState => practiceVoteState(matchupUserVotes[id], matchupVotesKnown),
    [matchupUserVotes, matchupVotesKnown],
  );

  const handleMatchupVote = (matchupId: string, option: 'option_a' | 'option_b' | 'neutral') => {
    voteMatchup(matchupId, option, {
      onProceed: (previousVote) => {
        // Begin the Hidden-mode dwell/fly now (the vote is optimistic, so the
        // card would otherwise be filtered out instantly). Only newly-voted
        // cards animate out — a re-votable card is always visible, never hidden.
        if (!previousVote) {
          setVoteOverlay((prev) => noteOptimisticVote(prev, `matchups:${matchupId}`, true));
        }
        if (myVotesFilter === "hide-mine" && !previousVote) {
          beginHideExit(`matchups:${matchupId}`);
          votedSession.note(`matchups:${matchupId}`);
        }
        if (previousVote) {
          // Re-vote: instant toast with change copy; XP/advance stay onSuccess-gated.
          // The success haptic lives in useMatchupVotes.
          showVoteToast("matchup", "Vote changed!", { description: "Your Matchup vote has been updated." });
          return { optimisticFeedbackShown: false };
        }
        const optimisticFeedbackShown = showOptimisticVoteFeedback(
          "matchups",
          matchupId,
          "Vote recorded!",
          "Your Matchup vote has been counted.",
          "Matchup Vote",
        );
        return { optimisticFeedbackShown };
      },
    });
  };

  const handleMatchupRemoveVote = (matchupId: string) => {
    if (!matchupUserVotes[matchupId]) return;
    setVoteOverlay((prev) => clearOptimisticVote(prev, `matchups:${matchupId}`));
    showVoteToast("matchup", "Vote removed", { description: "Your Matchup vote has been removed." });
    removeMatchupVote(matchupId);
  };
  
  const filteredMatchups = matchups.filter(f => {
    const matchesCategory =
      globalCategoryFilter === "all" ||
      globalCategoryFilter === "trending" ||
      (globalCategoryFilter === "favorites" &&
        involvesAnyFavorite(favoriteIds, [
          f.personAId,
          f.personBId,
          ...(f.relatedPersonIds || []),
        ])) ||
      matchesRegistryCategoryFilter(f.category, (f as any).secondaryCategories, globalCategoryFilter);
    const matchesSearch = (f.title ?? '').toLowerCase().includes(matchupsSearchQuery.toLowerCase()) ||
                         (f.optionAText ?? '').toLowerCase().includes(matchupsSearchQuery.toLowerCase()) ||
                         (f.optionBText ?? '').toLowerCase().includes(matchupsSearchQuery.toLowerCase());
    return matchesCategory && matchesSearch && f.isActive;
  }).sort((a: any, b: any) => globalCategoryFilter === "trending" ? ((b.totalVotes ?? 0) - (a.totalVotes ?? 0)) : 0);

  const voteActivityLifecycle = useMemo(
    () => ({
      isRetained: isHideRetained,
      isHidden: isHideHidden,
    }),
    [isHideRetained, isHideHidden],
  );

  // In hide-mine mode a freshly-voted card is kept while it is dwelling/exiting
  // (so it can show results and fly into the Hidden toggle), then dropped once
  // its lifecycle completes (isHidden) — independent of refetch timing.
  const displayMatchups = useMemo(
    () =>
      filterCardsByVoteActivity(
        filteredMatchups,
        myVotesFilter,
        (m) => !!matchupUserVotes[m.id],
        { keyOf: (m) => `matchups:${m.id}`, ...voteActivityLifecycle },
      ),
    [filteredMatchups, matchupUserVotes, myVotesFilter, voteActivityLifecycle],
  );

  const displayTopics = useMemo(
    () =>
      filterCardsByVoteActivity(
        filteredTopics,
        myVotesFilter,
        (t: any) => !!t.userVote,
        { keyOf: (t: any) => `sentiment:${t.id}`, ...voteActivityLifecycle },
      ),
    [filteredTopics, myVotesFilter, voteActivityLifecycle],
  );

  const displayOpinionPolls = useMemo(
    () =>
      filterCardsByVoteActivity(
        filteredOpinionPolls,
        myVotesFilter,
        (p: any) => !!p.userVote,
        { keyOf: (p: any) => `opinion:${p.id}`, ...voteActivityLifecycle },
      ),
    [filteredOpinionPolls, myVotesFilter, voteActivityLifecycle],
  );

  const displayRatingCelebrities = useMemo(
    () =>
      filterCardsByVoteActivity(
        filteredRatingCelebrities,
        myVotesFilter,
        (person) => hasOverallRatingVote(person),
        { keyOf: (person) => `rating:${person.id}`, ...voteActivityLifecycle },
      ),
    [filteredRatingCelebrities, myVotesFilter, voteActivityLifecycle, ratingVoteEpoch],
  );

  const mixedFeedEntries = useMemo(() => {
    const filter: VoteFeedFilter = {
      category: globalCategoryFilter,
      search: mixedFeedSearch,
      activity: "all",
      matchesCategory: (primary, secondary, category) =>
        matchesRegistryCategoryFilter(
          primary,
          (secondary ?? []).filter((value): value is string => typeof value === "string"),
          category,
        ),
    };
    const trending = globalCategoryFilter === "trending";

    const matchupSource = matchups.filter((matchup) => matchup.isActive);
    if (trending) {
      matchupSource.sort((a, b) => (b.totalVotes ?? 0) - (a.totalVotes ?? 0));
    }
    const matchupRows = filterCardsByVoteActivity(
      applyVoteFeedFilters(
        matchupSource.map((item) => ({
          id: item.id,
          item,
          category: item.category,
          secondaryCategories: (item as { secondaryCategories?: string[] }).secondaryCategories,
          searchText: [item.title, item.optionAText, item.optionBText].filter(Boolean).join("\n"),
          voted: !!matchupUserVotes[item.id],
          favorite: involvesAnyFavorite(favoriteIds, [
            item.personAId,
            item.personBId,
            ...(item.relatedPersonIds || []),
          ]),
        })),
        filter,
      ),
      myVotesFilter,
      (row) => row.voted,
      { keyOf: (row) => `matchups:${row.id}`, ...voteActivityLifecycle },
    );

    const sentimentSource = [...dbPolls];
    if (trending) {
      sentimentSource.sort((a: any, b: any) => (b.totalVotes ?? 0) - (a.totalVotes ?? 0));
    }
    const sentimentRows = filterCardsByVoteActivity(
      applyVoteFeedFilters(
        sentimentSource.map((item: any) => ({
          id: String(item.id),
          item,
          category: item.category as string | null,
          secondaryCategories: item.secondaryCategories as string[] | undefined,
          searchText: [item.headline, item.description].filter(Boolean).join("\n"),
          voted: !!item.userVote,
          favorite: involvesAnyFavorite(favoriteIds, [item.personId, ...(item.relatedPersonIds || [])]),
        })),
        filter,
      ),
      myVotesFilter,
      (row) => row.voted,
      { keyOf: (row) => `sentiment:${row.id}`, ...voteActivityLifecycle },
    );

    const opinionSource = [...opinionPolls];
    if (trending) {
      opinionSource.sort((a: any, b: any) => (b.totalVotes ?? 0) - (a.totalVotes ?? 0));
    }
    const opinionRows = filterCardsByVoteActivity(
      applyVoteFeedFilters(
        opinionSource.map((item: any) => ({
          id: String(item.id),
          item,
          category: item.category as string | null,
          secondaryCategories: item.secondaryCategories as string[] | undefined,
          searchText: [item.title, item.description].filter(Boolean).join("\n"),
          voted: !!item.userVote,
          favorite: involvesAnyFavorite(favoriteIds, [
            ...(item.options || []).map((option: { personId?: string | null }) => option.personId),
            ...(item.relatedPersonIds || []),
          ]),
        })),
        filter,
      ),
      myVotesFilter,
      (row) => row.voted,
      { keyOf: (row) => `opinion:${row.id}`, ...voteActivityLifecycle },
    );

    const ratingSource = [...ratingCelebrities];
    if (trending) {
      ratingSource.sort((a, b) => {
        const votesDiff = (b.approvalVotesCount ?? 0) - (a.approvalVotesCount ?? 0);
        if (votesDiff !== 0) return votesDiff;
        return Number(b.fameIndex ?? 0) - Number(a.fameIndex ?? 0);
      });
    }
    const ratingRows = filterCardsByVoteActivity(
      applyVoteFeedFilters(
        ratingSource.map((item) => ({
          id: item.id,
          item,
          category: item.category,
          secondaryCategories: item.secondaryCategories,
          searchText: item.name,
          voted: hasOverallRatingVote(item),
          favorite: favoriteIds.has(item.id),
        })),
        filter,
      ),
      myVotesFilter,
      (row) => row.voted,
      { keyOf: (row) => `rating:${row.id}`, ...voteActivityLifecycle },
    );

    return dedupeVoteFeedEntries(
      interleaveVoteFeed(
        {
          matchup: matchupRows,
          sentiment: sentimentRows,
          opinion: opinionRows,
          rating: ratingRows,
        },
        { categoryOf: (row) => row.item.category },
      ).map((entry) => ({
        key: `${entry.kind}:${entry.id}`,
        kind: entry.kind,
        id: entry.id,
        item: entry.item.item,
        voted: entry.item.voted === true,
      })),
    );
  }, [
    dbPolls,
    favoriteIds,
    globalCategoryFilter,
    matchupUserVotes,
    matchups,
    matchesRegistryCategoryFilter,
    mixedFeedSearch,
    myVotesFilter,
    opinionPolls,
    ratingCelebrities,
    ratingVoteEpoch,
    voteActivityLifecycle,
  ]);

  const swipeTrialOverride = useSwipeTrialOverride();
  const swipeTrialNative = isNativeSurface();
  const swipeTrialOverlayOpen =
    snapScrollOpen ||
    inductionOverlayOpen ||
    topicsOverlayOpen ||
    matchupsOverlayOpen ||
    opinionPollsOverlayOpen ||
    ratingOverlayOpen ||
    startPollModalOpen ||
    inductionSuggestOpen ||
    matchupSuggestOpen ||
    curateSuggestOpen ||
    opinionSuggestOpen ||
    rulesModalOpen != null ||
    infoModalOpen != null;
  // The slot stays mounted while a snap view or overlay is open so a paged
  // card does not jump back to the feed anchor. Gestures stay off until it closes.
  // Crossing 768px flips `desktopSectionLayout`, which unmounts this feed
  // (and every pager) and shows the section grid. Nothing here locks a
  // desktop card's height.
  const swipeTrialSurface = isSwipeTrialGateOpen({
    native: swipeTrialNative,
    override: swipeTrialOverride,
    allSelected: activeSection === "All",
    mixedFeed: !desktopSectionLayout,
    snapOrOverlayOpen: false,
  });
  const swipeTrialOn = swipeTrialSurface && !swipeTrialOverlayOpen;
  const swipeTrialCards = useMemo(() => {
    const buckets: Record<VoteFeedKind, Array<SwipeTrialMatchup & { source: unknown }>> = {
      matchup: [],
      sentiment: [],
      opinion: [],
      rating: [],
    };
    for (const entry of mixedFeedEntries) {
      const source = entry.item as {
        category?: string | null;
        secondaryCategories?: readonly (string | null | undefined)[] | null;
      };
      buckets[entry.kind].push({
        id: entry.id,
        kind: entry.kind,
        category: source?.category ?? null,
        secondaryCategories: source?.secondaryCategories ?? null,
        source: entry.item,
      });
    }
    return buckets;
  }, [mixedFeedEntries]);
  const swipeTrialFilterKey = `${globalCategoryFilter}|${mixedFeedSearch}|${myVotesFilter}`;
  const swipeTrialPrimaryId = categoryFilterPrimaryId(
    globalCategoryFilter,
    registry.resolveCanonicalId,
  );
  const swipeTrialNearby = useMemo(() => {
    const map = new Map<string, ReadonlySet<string>>();
    for (const entry of mixedFeedEntries) {
      map.set(
        `${entry.kind}:${entry.id}`,
        nearbyFeedCardIds(mixedFeedEntries, entry.kind, entry.id),
      );
    }
    return map;
  }, [mixedFeedEntries]);
  const swipeTrialNudgeKey = useMemo(() => {
    if (!swipeTrialSurface) return null;
    return firstSwipableFeedKey(
      mixedFeedEntries,
      (kind) => swipeTrialCards[kind as VoteFeedKind] ?? [],
      registry.resolveCanonicalId,
      {
        restrictToPrimaryId: swipeTrialPrimaryId,
        excludeIdsFor: (kind, id) => swipeTrialNearby.get(`${kind}:${id}`),
      },
    );
  }, [mixedFeedEntries, registry, swipeTrialCards, swipeTrialNearby, swipeTrialPrimaryId, swipeTrialSurface]);

  const mixedFeedLoading =
    (matchupsLoading && matchups.length === 0) ||
    (pollsLoading && dbPolls.length === 0) ||
    (opinionPollsLoading && opinionPolls.length === 0) ||
    (ratingLoading && ratingCelebrities.length === 0);

  useLayoutEffect(() => {
    const mixed = activeSection === "All" && !desktopSectionLayout;
    const listReady = mixed
      ? !mixedFeedLoading || mixedFeedEntries.some((entry) => entry.kind === "matchup")
      : !matchupsLoading || matchups.length > 0;
    if (!listReady) {
      publishPracticeCandidates(null);
      return;
    }
    const ids = mixed
      ? mixedFeedEntries.filter((entry) => entry.kind === "matchup").map((entry) => entry.id)
      : displayMatchups.map((matchup) => matchup.id);
    publishPracticeCandidates(
      ids.map((id) => ({ id, vote: practiceVoteState(matchupUserVotes[id], matchupVotesKnown) })),
    );
    return () => publishPracticeCandidates(null);
  }, [
    activeSection,
    desktopSectionLayout,
    displayMatchups,
    matchupUserVotes,
    matchupVotesKnown,
    matchups.length,
    matchupsLoading,
    mixedFeedEntries,
    mixedFeedLoading,
  ]);

  useEffect(() => {
    if (!tourPracticeId) return;
    matchupsSectionRef.current?.slideToKey(tourPracticeId);
  }, [tourPracticeId]);

  const scrollToFirstUnvoted = useCallback(() => {
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (activeSection === "All" && !desktopSectionLayout) {
      const key = firstUnvotedFeedKey(mixedFeedEntries);
      if (key) {
        const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(key) : key;
        const mounted = document.querySelector<HTMLElement>(`[data-feed-key="${escaped}"]`);
        const inner = mounted?.querySelector<HTMLElement>('[data-welcome-unvoted="true"]');
        if (inner && inner.getClientRects().length > 0) {
          scrollTargetIntoView(inner, reduce);
          return;
        }
        setWelcomeFeedKey(key);
        return;
      }
    }
    const visible = firstVisibleUnvotedCard(document);
    if (visible) {
      scrollTargetIntoView(visible, reduce);
      return;
    }
    const fallback =
      document.getElementById("vote-sentiment") ??
      document.querySelector<HTMLElement>("[data-testid='vote-mixed-feed']");
    if (fallback) scrollTargetIntoView(fallback, reduce);
  }, [activeSection, desktopSectionLayout, mixedFeedEntries]);

  useEffect(() => {
    if (!welcomeFeedKey) return;
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frames = 0;
    let raf = 0;
    const tick = () => {
      frames += 1;
      const escaped =
        typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(welcomeFeedKey) : welcomeFeedKey;
      const mounted = document.querySelector<HTMLElement>(`[data-feed-key="${escaped}"]`);
      const target = mounted?.querySelector<HTMLElement>('[data-welcome-unvoted="true"]') ?? mounted;
      if (target && target.getClientRects().length > 0) {
        scrollTargetIntoView(target, reduce);
        setWelcomeFeedKey(null);
        return;
      }
      if (frames < 40) {
        raf = window.requestAnimationFrame(tick);
        return;
      }
      setWelcomeFeedKey(null);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [welcomeFeedKey]);

  const displayCandidates = useMemo(
    () =>
      filterCardsByVoteActivity(
        filteredCandidates,
        myVotesFilter,
        (candidate) => inductionVotedSet.has(candidate.id),
        { keyOf: (candidate) => `induction:${candidate.id}`, ...voteActivityLifecycle },
      ),
    [filteredCandidates, inductionVotedSet, myVotesFilter, voteActivityLifecycle],
  );

  const inductionVotesPending = !!user && myVotesFilter !== "all" && !inductionVotesFetched;

  const stashMixedFeedReturn = useCallback((section?: { anchorHashId: string; listSearchQuery?: string }) => {
    if (activeSection !== "All") return;
    if (desktopSectionLayout) {
      const query = section?.listSearchQuery?.trim();
      writeVoteHubReturnState({
        activeSection: "All",
        anchorHashId: section?.anchorHashId ?? "vote-sentiment",
        scrollY: window.scrollY,
        ...(query ? { listSearchQuery: section?.listSearchQuery } : {}),
      });
      return;
    }
    const feedCardKey = mixedFeedAnchorRef.current ?? undefined;
    const query = mixedFeedSearch.trim();
    writeVoteHubReturnState({
      activeSection: "All",
      anchorHashId: "vote-sentiment",
      scrollY: window.scrollY,
      ...(query ? { listSearchQuery: mixedFeedSearch } : {}),
      ...(feedCardKey ? { feedCardKey } : {}),
    });
  }, [activeSection, desktopSectionLayout, mixedFeedSearch]);

  const sentimentSlugList = useMemo(
    () => displayTopics.map((t: any) => sentimentPollVoteKey(t)).filter(Boolean) as string[],
    [displayTopics],
  );
  const matchupSlugList = useMemo(
    () => displayMatchups.map((m) => m.slug).filter((s): s is string => !!s),
    [displayMatchups],
  );
  const opinionSlugList = useMemo(
    () => displayOpinionPolls.map((p: any) => p.slug).filter(Boolean) as string[],
    [displayOpinionPolls],
  );

  const goSentimentDetail = useCallback(
    (slug: string) => {
      const listSearchQuery = voteDetailListSearch({
        activeSection,
        sectionLayout: desktopSectionLayout,
        mixedSearch: mixedFeedSearch,
        sectionSearch: topicsSearchQuery,
      });
      stashMixedFeedReturn({ anchorHashId: "vote-sentiment", listSearchQuery });
      navigateWithVoteList(
        setLocation,
        buildVoteListState({
          type: "sentiment",
          slugs: sentimentSlugList,
          currentSlug: slug,
          activeSection,
          listSearchQuery,
          feedCardKey: voteDetailFeedCardKey({
            activeSection,
            sectionLayout: desktopSectionLayout,
            cardKey: mixedFeedAnchorRef.current,
          }),
        }),
        `/polls/${encodeURIComponent(slug)}`,
      );
    },
    [sentimentSlugList, setLocation, activeSection, topicsSearchQuery, mixedFeedSearch, desktopSectionLayout, stashMixedFeedReturn],
  );
  const goMatchupDetail = useCallback(
    (slug: string) => {
      const listSearchQuery = voteDetailListSearch({
        activeSection,
        sectionLayout: desktopSectionLayout,
        mixedSearch: mixedFeedSearch,
        sectionSearch: matchupsSearchQuery,
      });
      stashMixedFeedReturn({ anchorHashId: "vote-matchups", listSearchQuery });
      navigateWithVoteList(
        setLocation,
        buildVoteListState({
          type: "matchup",
          slugs: matchupSlugList,
          currentSlug: slug,
          activeSection,
          listSearchQuery,
          feedCardKey: voteDetailFeedCardKey({
            activeSection,
            sectionLayout: desktopSectionLayout,
            cardKey: mixedFeedAnchorRef.current,
          }),
        }),
        `/vote/matchups/${encodeURIComponent(slug)}`,
      );
    },
    [matchupSlugList, setLocation, activeSection, matchupsSearchQuery, mixedFeedSearch, desktopSectionLayout, stashMixedFeedReturn],
  );
  const goOpinionDetail = useCallback(
    (slug: string) => {
      const listSearchQuery = voteDetailListSearch({
        activeSection,
        sectionLayout: desktopSectionLayout,
        mixedSearch: mixedFeedSearch,
        sectionSearch: opinionPollsSearchQuery,
      });
      stashMixedFeedReturn({ anchorHashId: "vote-opinion", listSearchQuery });
      navigateWithVoteList(
        setLocation,
        buildVoteListState({
          type: "opinion",
          slugs: opinionSlugList,
          currentSlug: slug,
          activeSection,
          listSearchQuery,
          feedCardKey: voteDetailFeedCardKey({
            activeSection,
            sectionLayout: desktopSectionLayout,
            cardKey: mixedFeedAnchorRef.current,
          }),
        }),
        `/vote/opinion-polls/${encodeURIComponent(slug)}`,
      );
    },
    [opinionSlugList, setLocation, activeSection, opinionPollsSearchQuery, mixedFeedSearch, desktopSectionLayout, stashMixedFeedReturn],
  );

  // Snap view always shows the full category chip row, so each snap source
  // applies the section's search + my-votes filters but NOT the active
  // category chip (otherwise the snap row collapses to All + selected).
  const matchupSnapSource = useMemo(() => {
    const base = matchups.filter((f) => {
      const matchesSearch =
        (f.title ?? "").toLowerCase().includes(matchupsSearchQuery.toLowerCase()) ||
        (f.optionAText ?? "").toLowerCase().includes(matchupsSearchQuery.toLowerCase()) ||
        (f.optionBText ?? "").toLowerCase().includes(matchupsSearchQuery.toLowerCase());
      return matchesSearch && f.isActive;
    });
    return myVotesFilter === "all"
      ? base
      : myVotesFilter === "show-mine"
        ? base.filter((m) => !!matchupUserVotes[m.id])
        : base.filter((m) => !matchupUserVotes[m.id]);
  }, [matchups, matchupsSearchQuery, myVotesFilter, matchupUserVotes]);

  const matchupSnapItems: SnapItem[] = useMemo(
    () =>
      matchupSnapSource.map((m) => ({
        id: m.id,
        slug: m.slug || m.id,
        category: m.category,
        secondaryCategories: (m as any).secondaryCategories,
        title: m.title,
      })),
    [matchupSnapSource],
  );

  const sentimentSnapSource = useMemo(() => {
    const base = dbPolls.filter((t: any) => {
      const matchesSearch =
        (t.headline ?? "").toLowerCase().includes(topicsSearchQuery.toLowerCase()) ||
        (t.description || "").toLowerCase().includes(topicsSearchQuery.toLowerCase());
      return matchesSearch;
    });
    return myVotesFilter === "all"
      ? base
      : myVotesFilter === "show-mine"
        ? base.filter((t: any) => !!t.userVote)
        : base.filter((t: any) => !t.userVote);
  }, [dbPolls, topicsSearchQuery, myVotesFilter]);

  const sentimentSnapItems: SnapItem[] = useMemo(
    () =>
      sentimentSnapSource.map((t: any) => ({
        id: t.id,
        slug: t.slug || t.id,
        category: t.category || "misc",
        secondaryCategories: t.secondaryCategories,
        title: t.headline || t.title || "",
      })),
    [sentimentSnapSource],
  );

  const opinionSnapSource = useMemo(() => {
    const base = opinionPolls.filter((p: any) => {
      const matchesSearch =
        (p.title || "").toLowerCase().includes(opinionPollsSearchQuery.toLowerCase()) ||
        (p.description || "").toLowerCase().includes(opinionPollsSearchQuery.toLowerCase());
      return matchesSearch;
    });
    return myVotesFilter === "all"
      ? base
      : myVotesFilter === "show-mine"
        ? base.filter((p: any) => !!p.userVote)
        : base.filter((p: any) => !p.userVote);
  }, [opinionPolls, opinionPollsSearchQuery, myVotesFilter]);

  const opinionSnapItems: SnapItem[] = useMemo(
    () =>
      opinionSnapSource.map((p: any) => ({
        id: p.id,
        slug: p.slug || p.id,
        category: p.category || "misc",
        secondaryCategories: p.secondaryCategories,
        title: p.title || "",
      })),
    [opinionSnapSource],
  );

  const ratingSnapSource = useMemo(
    () => {
      const base = ratingCelebrities.filter(
        (c) =>
          !ratingSearchQuery ||
          c.name.toLowerCase().includes(ratingSearchQuery.toLowerCase()),
      );
      return filterCardsByVoteActivity(base, myVotesFilter, (person) => hasOverallRatingVote(person));
    },
    [ratingCelebrities, ratingSearchQuery, myVotesFilter, ratingVoteEpoch],
  );

  const ratingSnapItems: SnapItem[] = useMemo(
    () =>
      ratingSnapSource.map((person: any) => ({
        id: person.id,
        slug: person.id,
        category: person.category || "misc",
        secondaryCategories: person.secondaryCategories,
        title: person.name || "",
        personId: person.id,
        personName: person.name,
      })),
    [ratingSnapSource],
  );

  const inductionSnapSource = useMemo(
    () => {
      const base = enrichedCandidates.filter((c) =>
        c.name.toLowerCase().includes(inductionSearchQuery.toLowerCase()),
      );
      return filterCardsByVoteActivity(base, myVotesFilter, (candidate) => inductionVotedSet.has(candidate.id));
    },
    [enrichedCandidates, inductionSearchQuery, myVotesFilter, inductionVotedSet],
  );

  const inductionSnapItems: SnapItem[] = useMemo(
    () =>
      inductionSnapSource.map((c: any) => ({
        id: c.id,
        slug: c.id,
        category: c.category || "misc",
        secondaryCategories: c.secondaryCategories,
        title: c.name || "",
      })),
    [inductionSnapSource],
  );

  const { data: curateTrendingData } = useQuery<{ data: Array<{ id: string; name: string; category: string }> } | Array<{ id: string; name: string; category: string }>>({
    queryKey: ['/api/trending?sort=rank&limit=100'],
    staleTime: 60 * 1000,
  });

  const curateTrendingCelebrities = useMemo(() => {
    if (!curateTrendingData) return [];
    const raw = Array.isArray(curateTrendingData) ? curateTrendingData : (curateTrendingData as any).data;
    return (Array.isArray(raw) ? raw : []).filter((p: any) => !!p?.id);
  }, [curateTrendingData]);

  // Same membership rules as CurateSection (category helper, not the registry
  // matcher) so the activity-filter badge counts the cards that carousel shows.
  const hiddenCardKeys = useHiddenCardKeySet();
  const filteredCurateCelebrities = useMemo(() => {
    const search = curateSearchQuery.trim().toLowerCase();
    return curateTrendingCelebrities.filter((p: any) => {
      if (hiddenCardKeys.has(`curate_person:${p.id}`)) return false;
      const matchesSearch = !search || String(p.name ?? "").toLowerCase().includes(search);
      if (!matchesSearch) return false;
      if (globalCategoryFilter === "favorites") return favoriteIds.has(p.id);
      return matchesCategoryFilter(p.category, p.secondaryCategories, globalCategoryFilter);
    });
  }, [curateTrendingCelebrities, globalCategoryFilter, curateSearchQuery, favoriteIds, hiddenCardKeys]);

  const myVotesCount = useMemo(() => {
    const matchupVoted = filteredMatchups.filter((m) => !!matchupUserVotes[m.id]).length;
    const sentimentVoted = filteredTopics.filter((t: any) => !!t.userVote).length;
    const opinionVoted = filteredOpinionPolls.filter((p: any) => !!p.userVote).length;
    const ratingVoted = filteredRatingCelebrities.filter((person) => hasOverallRatingVote(person)).length;
    const inductionVoted = filteredCandidates.filter((candidate) => inductionVotedSet.has(candidate.id)).length;
    const curateVoted = filteredCurateCelebrities.filter((person: { id: string }) => curateVotedIds.has(person.id)).length;
    return matchupVoted + sentimentVoted + opinionVoted + ratingVoted + inductionVoted + curateVoted;
  }, [
    filteredMatchups,
    filteredTopics,
    filteredOpinionPolls,
    filteredRatingCelebrities,
    filteredCandidates,
    filteredCurateCelebrities,
    matchupUserVotes,
    inductionVotedSet,
    curateVotedIds,
    ratingVoteEpoch,
  ]);

  // Not voted shows how many cards are still open (a vote lowers it).
  // Votes only shows how many are already cast (a vote raises it).
  // The same list feeds the desktop chip and the floating eye.
  // Rating rows can list the same person twice; one vote should move one card.
  // Optimistic keys cover the gap until this list includes the vote, including
  // a refetch that is still one vote behind.
  const deckCards = useMemo(() => {
    const seenRatings = new Set<string>();
    const cards: { key: string; voted: boolean }[] = [];
    for (const matchup of filteredMatchups) {
      cards.push({ key: `matchups:${matchup.id}`, voted: !!matchupUserVotes[matchup.id] });
    }
    for (const topic of filteredTopics) {
      cards.push({ key: `sentiment:${topic.id}`, voted: !!topic.userVote });
    }
    for (const poll of filteredOpinionPolls) {
      cards.push({ key: `opinion:${poll.id}`, voted: !!poll.userVote });
    }
    for (const person of filteredRatingCelebrities) {
      if (seenRatings.has(person.id)) continue;
      seenRatings.add(person.id);
      cards.push({ key: `rating:${person.id}`, voted: hasOverallRatingVote(person) });
    }
    for (const candidate of filteredCandidates) {
      cards.push({ key: `induction:${candidate.id}`, voted: inductionVotedSet.has(candidate.id) });
    }
    for (const person of filteredCurateCelebrities) {
      cards.push({ key: `curate:${person.id}`, voted: curateVotedIds.has(person.id) });
    }
    return cards;
  }, [
    filteredMatchups,
    filteredTopics,
    filteredOpinionPolls,
    filteredRatingCelebrities,
    filteredCandidates,
    filteredCurateCelebrities,
    matchupUserVotes,
    inductionVotedSet,
    curateVotedIds,
    ratingVoteEpoch,
  ]);

  useEffect(() => {
    setVoteOverlay((prev) => reconcileVoteOverlay(prev, deckCards));
  }, [deckCards]);

  const eyeBadge = useMemo(() => {
    const cards = deckCards.map((card) => ({
      voted: votedWithOverlay(card.key, card.voted, voteOverlay),
    }));
    return voteEyeBadgeCount(myVotesFilter, cards);
  }, [deckCards, myVotesFilter, voteOverlay]);

  cardInListRef.current = (key) => {
    const id = retainIdFromKey(key);
    const kind = key.slice(0, key.indexOf(":"));
    if (kind === "matchups") return filteredMatchups.some((matchup) => matchup.id === id);
    if (kind === "sentiment") return filteredTopics.some((topic: { id?: string }) => topic.id === id);
    if (kind === "opinion") return filteredOpinionPolls.some((poll: { id?: string }) => poll.id === id);
    if (kind === "rating") return filteredRatingCelebrities.some((person) => person.id === id);
    if (kind === "induction") return filteredCandidates.some((candidate) => candidate.id === id);
    if (kind === "curate") return filteredCurateCelebrities.some((person: { id: string }) => person.id === id);
    return false;
  };

  const shapeVotesPending = !!user && (!inductionVotesFetched || !curateVotesFetched);

  const cycleMyVotesFilter = useCallback(() => {
    const owned = shapeVotesPending ? Math.max(myVotesCount, 1) : myVotesCount;
    setMyVotesFilter((prev) => nextVoteActivityFilter(prev, owned));
  }, [myVotesCount, shapeVotesPending, setMyVotesFilter]);

  useEffect(() => {
    if (myVotesFilter !== "show-mine") return;
    if (shapeVotesPending) return;
    if (myVotesCount === 0) setMyVotesFilter(DEFAULT_HUB_ACTIVITY_FILTER);
  }, [myVotesCount, myVotesFilter, shapeVotesPending, setMyVotesFilter]);

  const topicsCategoryOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: dbPolls.map((t: any) => t.category),
        secondaryCategories: dbPolls.flatMap((t: any) => t.secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: globalCategoryFilter,
        resolveId: registry.resolveCanonicalId,
        getLabel: registry.getDisplayLabel,
      }),
    [dbPolls, globalCategoryFilter, registry],
  );

  const matchupsCategoryOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: matchups.filter((m) => m.isActive).map((m) => m.category),
        secondaryCategories: matchups.filter((m) => m.isActive).flatMap((m) => (m as any).secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: globalCategoryFilter,
        resolveId: registry.resolveCanonicalId,
        getLabel: registry.getDisplayLabel,
      }),
    [matchups, globalCategoryFilter, registry],
  );

  const opinionCategoryOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: opinionPolls.map((p: any) => p.category),
        secondaryCategories: opinionPolls.flatMap((p: any) => p.secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: globalCategoryFilter,
        resolveId: registry.resolveCanonicalId,
        getLabel: registry.getDisplayLabel,
      }),
    [opinionPolls, globalCategoryFilter, registry],
  );

  const ratingCategoryOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: ratingCelebrities.map((c) => c.category),
        secondaryCategories: ratingCelebrities.flatMap((c) => (c as any).secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: globalCategoryFilter,
        resolveId: registry.resolveCanonicalId,
        getLabel: registry.getDisplayLabel,
      }),
    [ratingCelebrities, globalCategoryFilter, registry],
  );

  const inductionCategoryOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: enrichedCandidates.map((c) => c.category),
        secondaryCategories: enrichedCandidates.flatMap((c) => (c as any).secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: globalCategoryFilter,
        resolveId: registry.resolveCanonicalId,
        getLabel: registry.getDisplayLabel,
      }),
    [enrichedCandidates, globalCategoryFilter, registry],
  );

  const curateCategoryOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: curateTrendingCelebrities.map((p: any) => p.category),
        secondaryCategories: curateTrendingCelebrities.flatMap((p: any) => p.secondaryCategories || []),
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: globalCategoryFilter,
        resolveId: registry.resolveCanonicalId,
        getLabel: registry.getDisplayLabel,
      }),
    [curateTrendingCelebrities, globalCategoryFilter, registry],
  );

  /** Global chip row options: union of categories present across all six sections. */
  const globalCategoryOptions = useMemo(
    () =>
      buildSectionCategoryOptions({
        categories: [
          ...dbPolls.map((t: any) => t.category),
          ...matchups.filter((m) => m.isActive).map((m) => m.category),
          ...opinionPolls.map((p: any) => p.category),
          ...ratingCelebrities.map((c) => c.category),
          ...enrichedCandidates.map((c) => c.category),
          ...curateTrendingCelebrities.map((p: any) => p.category),
        ],
        secondaryCategories: [
          ...dbPolls.flatMap((t: any) => t.secondaryCategories || []),
          ...matchups.filter((m) => m.isActive).flatMap((m) => (m as any).secondaryCategories || []),
          ...opinionPolls.flatMap((p: any) => p.secondaryCategories || []),
          ...ratingCelebrities.flatMap((c) => (c as any).secondaryCategories || []),
          ...enrichedCandidates.flatMap((c) => (c as any).secondaryCategories || []),
          ...curateTrendingCelebrities.flatMap((p: any) => p.secondaryCategories || []),
        ],
        includeFavorites: true,
        includeTrending: true,
        selectedCategory: globalCategoryFilter,
        resolveId: registry.resolveCanonicalId,
        getLabel: registry.getDisplayLabel,
      }),
    [
      dbPolls,
      matchups,
      opinionPolls,
      ratingCelebrities,
      enrichedCandidates,
      curateTrendingCelebrities,
      globalCategoryFilter,
      registry,
    ],
  );

  useEffect(() => {
    // Skip while data is still loading (only pinned chips present) so ?category=
    // deep links aren't clobbered before the section payloads arrive.
    if (!globalCategoryOptions.some((c) => !isPinnedCategory(c.value))) return;
    if (!globalCategoryOptions.some((c) => c.value === globalCategoryFilter)) {
      setGlobalCategoryFilter("all");
    }
  }, [globalCategoryFilter, globalCategoryOptions]);

  const curateSnapSource = useMemo(() => {
    const search = curateSearchQuery.trim().toLowerCase();
    const base = curateTrendingCelebrities.filter(
      (p: any) => !search || p.name.toLowerCase().includes(search),
    );
    return filterCardsByVoteActivity(base, myVotesFilter, (person: { id: string }) => curateVotedIds.has(person.id));
  }, [curateTrendingCelebrities, curateSearchQuery, myVotesFilter, curateVotedIds]);

  const curateSnapItems: SnapItem[] = useMemo(
    () =>
      curateSnapSource.map((person: any) => ({
        id: person.id,
        slug: person.id,
        category: person.category || "misc",
        secondaryCategories: person.secondaryCategories,
        title: person.name || "",
        personId: person.id,
        personName: person.name,
      })),
    [curateSnapSource],
  );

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

  // Restore the main-page scroll position after snap view closes. Covers both
  // the in-snap back button (closeSnapScroll) and OS/browser back (popstate →
  // applyOverlayState). body.overflow hidden → '' can drop the browser's
  // scroll-restoration on some mobile browsers, especially when the tap
  // originated from deep in the page (e.g. Opinion Polls section).
  useEffect(() => {
    if (!snapScrollOpen && savedSnapWindowScrollRef.current !== null) {
      const y = savedSnapWindowScrollRef.current;
      savedSnapWindowScrollRef.current = null;
      requestAnimationFrame(() => {
        window.scrollTo({ top: y, behavior: "auto" });
      });
    }
  }, [snapScrollOpen]);

  useEffect(() => {
    if (prevInductionOverlayOpenRef.current && !inductionOverlayOpen) {
      setInductionSearchQuery("");
    }
    prevInductionOverlayOpenRef.current = inductionOverlayOpen;
  }, [inductionOverlayOpen]);

  useEffect(() => {
    if (prevTopicsOverlayOpenRef.current && !topicsOverlayOpen) {
      setTopicsSearchQuery("");
    }
    prevTopicsOverlayOpenRef.current = topicsOverlayOpen;
  }, [topicsOverlayOpen]);

  useEffect(() => {
    if (prevMatchupsOverlayOpenRef.current && !matchupsOverlayOpen) {
      setMatchupsSearchQuery("");
    }
    prevMatchupsOverlayOpenRef.current = matchupsOverlayOpen;
  }, [matchupsOverlayOpen]);

  useEffect(() => {
    if (prevOpinionPollsOverlayOpenRef.current && !opinionPollsOverlayOpen) {
      setOpinionPollsSearchQuery("");
    }
    prevOpinionPollsOverlayOpenRef.current = opinionPollsOverlayOpen;
  }, [opinionPollsOverlayOpen]);

  useEffect(() => {
    if (prevRatingOverlayOpenRef.current && !ratingOverlayOpen) {
      setRatingSearchQuery("");
    }
    prevRatingOverlayOpenRef.current = ratingOverlayOpen;
  }, [ratingOverlayOpen]);

  useEffect(() => {
    if (inductionOverlayOpen || topicsOverlayOpen || startPollModalOpen || matchupsOverlayOpen || inductionSuggestOpen || matchupSuggestOpen || curateSuggestOpen || opinionSuggestOpen || ratingOverlayOpen || opinionPollsOverlayOpen || snapScrollOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [inductionOverlayOpen, topicsOverlayOpen, startPollModalOpen, matchupsOverlayOpen, inductionSuggestOpen, matchupSuggestOpen, curateSuggestOpen, opinionSuggestOpen, ratingOverlayOpen, opinionPollsOverlayOpen, snapScrollOpen]);

  const applyOverlayState = useCallback((name: string | undefined) => {
    setInductionOverlayOpen(name === "induction");
    setTopicsOverlayOpen(name === "topics");
    setMatchupsOverlayOpen(name === "matchups");
    setOpinionPollsOverlayOpen(name === "opinion-polls");
    setRatingOverlayOpen(name === "overall-rating");
    const isSnap = name?.startsWith("snap-") ?? false;
    setSnapScrollOpen(isSnap);
    if (isSnap && name) setSnapScrollSection(name.replace("snap-", "") as SnapSectionType);
  }, []);

  /** Profile exit from Vote: stash scroll, flatten snap/overlay history so Back restores the list. */
  const goPersonFromVote = useCallback(
    (personId: string, anchorHashId: string) => {
      const fromSnap = snapScrollOpen;
      const scrollY =
        fromSnap && savedSnapWindowScrollRef.current != null
          ? savedSnapWindowScrollRef.current
          : window.scrollY;

      if (fromSnap || inductionOverlayOpen || ratingOverlayOpen) {
        // Avoid the snap-close effect fighting our explicit restore on return.
        if (fromSnap) savedSnapWindowScrollRef.current = null;
        applyOverlayState(undefined);
        window.history.replaceState({}, "");
      }

      navigateToPersonFromVoteHub(setLocation, personId, {
        anchorHashId,
        activeSection,
        scrollY,
        listSearchQuery: votePersonListSearch({
          activeSection,
          sectionLayout: desktopSectionLayout,
          mixedSearch: mixedFeedSearch,
          anchorHashId,
          ratingSearch: ratingSearchQuery,
          inductionSearch: inductionSearchQuery,
          curateSearch: curateSearchQuery,
        }),
        feedCardKey: voteDetailFeedCardKey({
          activeSection,
          sectionLayout: desktopSectionLayout,
          cardKey: mixedFeedAnchorRef.current,
        }),
      });
    },
    [
      snapScrollOpen,
      inductionOverlayOpen,
      ratingOverlayOpen,
      activeSection,
      desktopSectionLayout,
      applyOverlayState,
      setLocation,
      ratingSearchQuery,
      inductionSearchQuery,
      curateSearchQuery,
      mixedFeedSearch,
    ],
  );

  const openOverlay = useCallback((name: string) => {
    window.history.pushState({ overlay: name }, "");
    applyOverlayState(name);
  }, [applyOverlayState]);

  // Keep the auth-return snapshot in lockstep with the current Vote hub UI. Reading the
  // ref synchronously inside a click handler will reflect the most recently flushed state,
  // so overlays/snap that were open just before "Sign In" are restored on return.
  useEffect(() => {
    voteLoginSnapshotRef.current = {
      inductionOverlayOpen,
      topicsOverlayOpen,
      matchupsOverlayOpen,
      opinionPollsOverlayOpen,
      ratingOverlayOpen,
      snapScrollOpen,
      ...(snapScrollOpen ? { snapScrollSection } : {}),
      ...(snapScrollOpen && snapScrollInitialId ? { snapScrollInitialId } : {}),
      ...(savedSnapWindowScrollRef.current != null
        ? { savedWindowScrollY: savedSnapWindowScrollRef.current }
        : {}),
    };
  }, [
    inductionOverlayOpen,
    topicsOverlayOpen,
    matchupsOverlayOpen,
    opinionPollsOverlayOpen,
    ratingOverlayOpen,
    snapScrollOpen,
    snapScrollSection,
    snapScrollInitialId,
  ]);

  const handleAuthRequired = useCallback(() => {
    navigateToLogin(setLocation, { voteUi: voteLoginSnapshotRef.current });
  }, [setLocation]);

  // One-shot restoration of Vote hub UI after a successful sign-in return. The key is
  // seeded by redirectAfterLogin() when the snapshot target was /vote, and removed here
  // so subsequent mounts (manual nav to /vote) do not re-open overlays.
  useEffect(() => {
    if (!user) return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(AUTH_APPLY_VOTE_UI_ONCE_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      sessionStorage.removeItem(AUTH_APPLY_VOTE_UI_ONCE_KEY);
    } catch {
      /* ignore */
    }
    let payload: VoteResumePayload;
    try {
      payload = JSON.parse(raw) as VoteResumePayload;
    } catch {
      return;
    }
    if (!payload || typeof payload !== "object") return;

    // Prefer the snap-scroll restoration (mobile) since overlays + snap are mutually
    // exclusive by construction. Fall back to a single overlay (first-truthy wins).
    if (payload.snapScrollOpen && payload.snapScrollSection) {
      if (typeof payload.savedWindowScrollY === "number") {
        savedSnapWindowScrollRef.current = payload.savedWindowScrollY;
      }
      setSnapScrollSection(payload.snapScrollSection);
      setSnapScrollInitialId(payload.snapScrollInitialId);
      setSnapScrollOpen(true);
      window.history.pushState({ overlay: `snap-${payload.snapScrollSection}` }, "");
      return;
    }
    const overlayName = payload.inductionOverlayOpen
      ? "induction"
      : payload.topicsOverlayOpen
      ? "topics"
      : payload.matchupsOverlayOpen
      ? "matchups"
      : payload.opinionPollsOverlayOpen
      ? "opinion-polls"
      : payload.ratingOverlayOpen
      ? "overall-rating"
      : null;
    if (overlayName) {
      window.history.pushState({ overlay: overlayName }, "");
      applyOverlayState(overlayName);
    }
  }, [user, applyOverlayState]);

  const closeOverlay = useCallback(() => {
    ["induction", "topics", "matchups", "opinion-polls", "overall-rating"].forEach(clearOverlayScroll);
    applyOverlayState(undefined);
    window.history.back();
  }, [applyOverlayState]);

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      applyOverlayState(e.state?.overlay);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [applyOverlayState]);

  useEffect(() => {
    if (inductionOverlayOpen) restoreOverlayScroll("induction", inductionScrollRef.current);
  }, [inductionOverlayOpen]);
  useEffect(() => {
    if (topicsOverlayOpen) restoreOverlayScroll("topics", topicsScrollRef.current);
  }, [topicsOverlayOpen]);
  useEffect(() => {
    if (matchupsOverlayOpen) restoreOverlayScroll("matchups", matchupsScrollRef.current);
  }, [matchupsOverlayOpen]);
  useEffect(() => {
    if (opinionPollsOverlayOpen) restoreOverlayScroll("opinion-polls", opinionPollsScrollRef.current);
  }, [opinionPollsOverlayOpen]);
  useEffect(() => {
    if (ratingOverlayOpen) restoreOverlayScroll("overall-rating", ratingScrollRef.current);
  }, [ratingOverlayOpen]);

  // Deep-link support: read ?category= from URL on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cat = params.get("category");
    if (cat) setGlobalCategoryFilter(cat as FilterCategory);
  }, []);

  const handleToggleVote = (candidateId: string) => {
    if (inductionVotedSet.has(candidateId)) return;
    // Phase 4 — anon-budget gate. The pre-Stage-7 anon-block has been
    // removed; anon users with remaining budget now hit the server,
    // exhausted users redirect via the gate. isUpsert hardcoded false:
    // votedIds.has() filter above catches re-votes for authed users; anon
    // users start with empty votedIds (server-side anon induction history
    // not surfaced to client until signup).
    const decision = checkVoteGate(budget, "induction", candidateId, false);
    if (!decision.proceed) {
      navigateToLogin(setLocation, {
        mode: "signup",
        reason: "vote_limit_reached",
        voteUi: voteLoginSnapshotRef.current,
        resumeAction: {
          ...decision.resumeAction,
          cardRoute: window.location.pathname,
          pendingVote: { intent: "induct" },
        },
      });
      return;
    }
    beginShapeHideExit(`induction:${candidateId}`);
    setPendingInductionIds((prev) => {
      if (prev.has(candidateId)) return prev;
      const next = new Set(prev);
      next.add(candidateId);
      return next;
    });
    showVoteToast("induction", "Vote recorded!", { description: "Your Induction Queue vote has been counted." });
    inductionVoteMutation.mutate(candidateId);
  };

  const discourseVoteMutation = useMutation({
    mutationFn: async ({
      slug,
      choice,
      topicId: _topicId,
    }: {
      slug: string;
      choice: string;
      topicId: string;
      optimisticFeedbackShown?: boolean;
    }) => {
      const res = await apiRequest('POST', `/api/polls/${encodeURIComponent(slug)}/vote`, { choice });
      return res.json();
    },
    onSuccess: (data, variables) => {
      hapticSuccess();
      // Phase 4 — sync the anon-budget cache from the server-authoritative
      // snapshot in the response.
      applyBudgetFromVoteResponse(queryClient, data);
      trackVoteCast("trending_poll");
      queryClient.invalidateQueries({ queryKey: ['/api/trending-polls'] });
      queryClient.invalidateQueries({ queryKey: ['/api/gamification/stats'] });
      // Voices feed shows the author's poll vote as a pill — keep it fresh.
      queryClient.invalidateQueries({ queryKey: ['/api/voices/feed'] });
      if (data?.xp?.xpAwarded && !variables.optimisticFeedbackShown) {
        triggerXpBurst(data.xp.xpAwarded, undefined, data.xp.reason);
      }
    },
    onError: (error: any, variables) => {
      queryClient.invalidateQueries({ queryKey: ['/api/trending-polls'] });
      if (isUnauthorizedApiError(error)) {
        toast(signInToVoteTitle, signInToVoteToastOptions(() => navigateToLogin(setLocation, { voteUi: voteLoginSnapshotRef.current })));
      } else if (isBudgetExhaustedVoteError(error)) {
        navigateToLogin(setLocation, {
          mode: "signup",
          reason: "vote_limit_reached",
          voteUi: voteLoginSnapshotRef.current,
          resumeAction: {
            surfaceType: "trending_poll",
            targetId: variables.topicId,
            cardRoute: window.location.pathname,
            pendingVote: { choice: variables.choice },
          },
        });
      } else {
        const parsed = parseVoteError(error);
        toast.error("Couldn't record vote", { description: parsed.retryAfter ? <CountdownDescription seconds={parsed.retryAfter} text={parsed.message} /> : parsed.message });
      }
    },
  });

  const handleDiscourseVote = async (
    topicId: string,
    choice: 'agree' | 'neutral' | 'disagree',
  ): Promise<void> => {
    // Phase 4 — anon-budget gate. The pre-Stage-7 anon-block has been
    // removed; anon users with remaining budget now hit the server.
    // isUpsert defaults to false — the user's prior vote on this poll is
    // not immediately surfaced from existing queries on this page.
    const decision = checkVoteGate(budget, "trending_poll", topicId, false);
    if (!decision.proceed) {
      navigateToLogin(setLocation, {
        mode: "signup",
        reason: "vote_limit_reached",
        voteUi: voteLoginSnapshotRef.current,
        resumeAction: {
          ...decision.resumeAction,
          cardRoute: window.location.pathname,
          pendingVote: { choice },
        },
      });
      throw new VoteGateRedirectError();
    }
    const topic = dbPolls.find((t: any) => t.id === topicId);
    const voteKey = topic ? sentimentPollVoteKey(topic) : "";
    if (!topic || !voteKey) {
      throw new Error("This poll is no longer available.");
    }
    const wasFirstVote = !topic.userVote;
    const retainKey = `sentiment:${topicId}`;
    if (wasFirstVote) {
      setVoteOverlay((prev) => noteOptimisticVote(prev, retainKey, true));
    }
    if (myVotesFilter === "hide-mine" && wasFirstVote) {
      beginHideExit(retainKey);
      votedSession.note(retainKey);
    }
    const optimisticFeedbackShown = showOptimisticVoteFeedback(
      "sentiment",
      topicId,
      wasFirstVote ? "Vote recorded!" : "Vote changed!",
      wasFirstVote
        ? "Your Sentiment Poll vote has been counted."
        : "Your Sentiment Poll vote has been updated.",
      "Sentiment Vote",
    ) && wasFirstVote;
    try {
      await discourseVoteMutation.mutateAsync({ slug: voteKey, choice, topicId, optimisticFeedbackShown });
    } catch (err) {
      if (wasFirstVote) {
        setVoteOverlay((prev) => clearOptimisticVote(prev, retainKey));
      }
      if (myVotesFilter === "hide-mine" && wasFirstVote) {
        cancelHideExit(retainKey);
        votedSession.clear(retainKey);
      }
      throw err;
    }
  };

  // Opinion-poll vote wrapper. The vote is applied optimistically, so the
  // dwell/fly must begin up-front (otherwise the card is filtered out before
  // it can animate). On error we abort the lifecycle so the card stays put;
  // the error itself propagates to OpinionPollCard's own handlers.
  const handleOpinionVote = useCallback(
    async (slug: string, optionId: string) => {
      let exitKey: string | null = null;
      const poll = (opinionPolls as any[]).find((p) => p.slug === slug);
      const wasFirstVote = !poll?.userVote;
      if (poll && wasFirstVote) {
        setVoteOverlay((prev) => noteOptimisticVote(prev, `opinion:${poll.id}`, true));
      }
      if (myVotesFilter === "hide-mine") {
        if (poll && wasFirstVote) {
          exitKey = `opinion:${poll.id}`;
          beginHideExit(exitKey);
          votedSession.note(exitKey);
        }
      }
      const optimisticFeedbackShown = !!(poll?.id && showOptimisticVoteFeedback(
        "opinion",
        String(poll.id),
        wasFirstVote ? "Vote recorded!" : "Vote changed!",
        wasFirstVote
          ? "Your Opinion Poll vote has been counted."
          : "Your Opinion Poll vote has been updated.",
        "Opinion Poll Vote",
      ) && wasFirstVote);
      try {
        await voteOnOpinionPoll(slug, optionId, { suppressXpBurst: optimisticFeedbackShown });
      } catch (err) {
        if (poll && wasFirstVote) {
          setVoteOverlay((prev) => clearOptimisticVote(prev, `opinion:${poll.id}`));
        }
        if (exitKey) {
          cancelHideExit(exitKey);
          votedSession.clear(exitKey);
        }
        throw err;
      }
    },
    [voteOnOpinionPoll, myVotesFilter, opinionPolls, beginHideExit, cancelHideExit, showOptimisticVoteFeedback, votedSession.note, votedSession.clear],
  );

  const openSuggestModal = (open: () => void) => {
    if (!user) {
      toast.error("Sign in required", { description: "Please sign in to suggest content." });
      return;
    }
    open();
  };

  const handlePollSubmit = async () => {
    if (!pollHeadline || !pollEntitySearch) return;
    if (!isGeoTargetingValid(pollGeoEnabled, pollGeoCountries)) {
      toast.error("Country required", { description: "Select at least one country or turn off geo targeting." });
      return;
    }
    setIsSuggestSubmitting(true);
    try {
      let pollImageUrl: string | undefined;
      if (pollSubjectImage) {
        const formData = new FormData();
        formData.append("file", pollSubjectImage);
        const res = await fetch("/api/suggestions/upload-image", {
          method: "POST",
          body: formData,
          headers: { ...(await getAuthHeaders()) },
          credentials: "include",
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body?.error ?? "Image upload failed");
        }
        const { url } = await res.json();
        pollImageUrl = url as string;
      }

      const suggestRes = await apiRequest("POST", "/api/suggestions", {
        type: "sentiment_poll",
        payload: {
          headline: pollHeadline,
          subjectText: pollEntitySearch,
          subjectType: pollSubjectType ?? undefined,
          category: sentimentCategory,
          imageUrl: pollImageUrl,
          description: pollDescription || undefined,
          timeline: toTimelineWireValue(pollDuration),
          deadlineAt: pollDuration === "custom" ? pollCustomDate || undefined : undefined,
          visibleCountries: visibleCountriesPayload(pollGeoEnabled, pollGeoCountries),
        },
      });
      const suggestData = await suggestRes.json();
      if (suggestData?.xp?.xpAwarded) {
        triggerXpBurst(suggestData.xp.xpAwarded, undefined, suggestData.xp.reason);
      }
      setStartPollModalOpen(false);
      setPollHeadline("");
      setSentimentCategory("misc");
      setPollDescription("");
      setPollEntitySearch("");
      setPollSubjectType(null);
      setPollSubjectImage(null);
      setPollSubjectImagePreview(null);
      setPollDuration("none");
      setPollCustomDate("");
      setPollGeoEnabled(false);
      setPollGeoCountries([]);
      setSuggestionSentXp(awardedSuggestionXp(suggestData));
    } catch (err: any) {
      toast.error("Submission failed", { description: err?.message ?? "Something went wrong. Please try again." });
    } finally {
      setIsSuggestSubmitting(false);
    }
  };

  const handleMatchupSuggestSubmit = async () => {
    if (!isGeoTargetingValid(matchupGeoEnabled, matchupGeoCountries)) {
      toast.error("Country required", { description: "Select at least one country or turn off geo targeting." });
      return;
    }
    setIsSuggestSubmitting(true);
    try {
      // Resolve images: celebrities use imageUrl directly; custom contenders upload their file first.
      const resolveContenderImage = async (contender: typeof matchupContenderA): Promise<string | undefined> => {
        if (contender.imageUrl) return contender.imageUrl;
        if (contender.uploadedFile) {
          const formData = new FormData();
          formData.append("file", contender.uploadedFile);
          const res = await fetch("/api/suggestions/upload-image", {
            method: "POST",
            body: formData,
            headers: { ...(await getAuthHeaders()) },
            credentials: "include",
          });
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body?.error ?? `Upload failed for contender: ${contender.name}`);
          }
          const { url } = await res.json();
          return url as string;
        }
        return undefined;
      };
      const optionAImage = await resolveContenderImage(matchupContenderA);
      const optionBImage = await resolveContenderImage(matchupContenderB);

      const suggestRes = await apiRequest("POST", "/api/suggestions", {
        type: "matchup",
        payload: {
          title: matchupHeadline,
          category: matchupCategory,
          optionAText: matchupContenderA.name,
          optionBText: matchupContenderB.name,
          personAId: matchupContenderA.type === "celebrity" ? matchupContenderA.celebrityId : undefined,
          personBId: matchupContenderB.type === "celebrity" ? matchupContenderB.celebrityId : undefined,
          optionAImage,
          optionBImage,
          visibleCountries: visibleCountriesPayload(matchupGeoEnabled, matchupGeoCountries),
        },
      });
      const suggestData = await suggestRes.json();
      if (suggestData?.xp?.xpAwarded) {
        triggerXpBurst(suggestData.xp.xpAwarded, undefined, suggestData.xp.reason);
      }
      setMatchupHeadline("");
      setMatchupContenderA({ type: null, name: "" });
      setMatchupContenderB({ type: null, name: "" });
      setMatchupCategory("");
      setMatchupGeoEnabled(false);
      setMatchupGeoCountries([]);
      setMatchupSuggestOpen(false);
      setSuggestionSentXp(awardedSuggestionXp(suggestData));
    } catch (err: any) {
      toast.error("Submission failed", { description: err?.message ?? "Something went wrong. Please try again." });
    } finally {
      setIsSuggestSubmitting(false);
    }
  };

  const handleCurateSuggestSubmit = async () => {
    if (!curateImageFile) return;
    setIsSuggestSubmitting(true);
    try {
      // Step 1: upload the image, get a persistent URL.
      const formData = new FormData();
      formData.append("file", curateImageFile);
      const uploadRes = await fetch("/api/suggestions/upload-image", {
        method: "POST",
        body: formData,
        headers: { ...(await getAuthHeaders()) },
        credentials: "include",
      });
      if (!uploadRes.ok) {
        const body = await uploadRes.json().catch(() => ({}));
        throw new Error(body?.error ?? "Image upload failed");
      }
      const { url: imageUrl } = await uploadRes.json();

      // Step 2: submit the suggestion with the uploaded URL.
      const suggestRes = await apiRequest("POST", "/api/suggestions", {
        type: "profile_image",
        payload: {
          personName: curateCelebrity,
          imageUrl,
          sourceCredit: curateImageSource || undefined,
        },
      });
      const suggestData = await suggestRes.json();
      if (suggestData?.xp?.xpAwarded) {
        triggerXpBurst(suggestData.xp.xpAwarded, undefined, suggestData.xp.reason);
      }
      setCurateCelebrity("");
      setCurateImageFile(null);
      setCurateImageSource("");
      setCurateSuggestOpen(false);
      setSuggestionSentXp(awardedSuggestionXp(suggestData));
    } catch (err: any) {
      toast.error("Submission failed", { description: err?.message ?? "Something went wrong. Please try again." });
    } finally {
      setIsSuggestSubmitting(false);
    }
  };

  const handleOpinionSuggestSubmit = async () => {
    const filledOptions = opinionSuggestOptions.filter((o) => o.name.trim());
    if (filledOptions.length < OPINION_POLL_MIN_OPTIONS) {
      toast.error("Not enough options", { description: `Please provide at least ${OPINION_POLL_MIN_OPTIONS} options.` });
      return;
    }
    if (!isGeoTargetingValid(opinionGeoEnabled, opinionGeoCountries)) {
      toast.error("Country required", { description: "Select at least one country or turn off geo targeting." });
      return;
    }
    setIsSuggestSubmitting(true);
    try {
      // Upload any pending custom image files sequentially
      const resolvedOptions: Array<{ name: string; imageUrl?: string; personId?: string }> = [];
      for (const opt of filledOptions) {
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
        resolvedOptions.push({
          name: opt.name.trim(),
          ...(imageUrl ? { imageUrl } : {}),
          ...(opt.personId ? { personId: opt.personId } : {}),
        });
      }

      const suggestRes = await apiRequest("POST", "/api/suggestions", {
        type: "opinion_poll",
        payload: {
          title: opinionSuggestTitle,
          description: opinionSuggestDescription || undefined,
          category: opinionSuggestCategory,
          timeline: toTimelineWireValue(opinionSuggestDuration),
          deadlineAt: opinionSuggestDuration === "custom" ? opinionSuggestCustomDate || undefined : undefined,
          options: resolvedOptions,
          visibleCountries: visibleCountriesPayload(opinionGeoEnabled, opinionGeoCountries),
        },
      });
      const suggestData = await suggestRes.json();
      if (suggestData?.xp?.xpAwarded) {
        triggerXpBurst(suggestData.xp.xpAwarded, undefined, suggestData.xp.reason);
      }
      setOpinionSuggestTitle("");
      setOpinionSuggestDescription("");
      setOpinionSuggestOptions(Array.from({ length: OPINION_POLL_MIN_OPTIONS }, () => ({ name: "" })));
      setOpinionSuggestCategory("misc");
      setOpinionSuggestDuration("none");
      setOpinionSuggestCustomDate("");
      setOpinionGeoEnabled(false);
      setOpinionGeoCountries([]);
      setOpinionSuggestOpen(false);
      setSuggestionSentXp(awardedSuggestionXp(suggestData));
    } catch (err: any) {
      toast.error("Submission failed", { description: err?.message ?? "Something went wrong. Please try again." });
    } finally {
      setIsSuggestSubmitting(false);
    }
  };

  const handlePollImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPollSubjectImage(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        setPollSubjectImagePreview(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const overallRatingSection =
    activeSection === "Overall Rating" || showDesktopAllSections ? (
        <section id="vote-rating" data-hash-anchor className="mb-10 mt-[5px] scroll-mt-32">
          <UnifiedSectionHeader
            title="Overall Rating"
            {...chipCueHeaderProps("Overall Rating")}
            titleAddon={<InfoHint term="approval" side="bottom" align="start" />}
            subtitle="Community approval rating"
            icon={<ThumbsUp className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />}
            accent="cyan"
            testId="section-header-rating"
            actions={
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRulesModalOpen("rating")}
                      className="text-cyan-600 dark:text-cyan-400"
                      data-testid="button-rules-rating"
                    >
                      <HelpCircle className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">
                    How it works
                  </TooltipContent>
                </Tooltip>
                <button
                  type="button"
                  onClick={() => openSnapScroll("rating", displayRatingCelebrities[0]?.id, "header-icon")}
                  className="md:hidden inline-flex shrink-0 items-center justify-center rounded-md p-1 text-cyan-600 dark:text-cyan-400 transition-colors hover:text-cyan-500 dark:hover:text-cyan-300 hover:bg-muted/40 active:opacity-80"
                  aria-label="Open immersive browse"
                  data-testid="button-snap-rating"
                >
                  <Maximize2 className="h-5 w-5" aria-hidden />
                </button>
              </>
            }
          >
            <SectionSearchRow
              value={ratingSearchQuery}
              onChange={setRatingSearchQuery}
              placeholder="Search celebrities..."
              testId="filter-rating-search"
            />
          </UnifiedSectionHeader>
          
          {ratingLoading ? (
            <CardGridSkeleton count={3} />
          ) : displayRatingCelebrities.length > 0 ? (
            <CardSection ref={ratingSectionRef} desktopLimit={9} gap="gap-5" testIdPrefix="section-rating" revealKey={votedSession.revealId}>
              {displayRatingCelebrities.map((person) => (
                <HideExitCard
                  key={person.id}
                  cardKey={`rating:${person.id}`}
                  exiting={isHideExiting(`rating:${person.id}`)}
                  unvoted={!hasOverallRatingVote(person)}
                >
                  <OverallRatingCard 
                    person={person}
                    onVisitProfile={() => goPersonFromVote(person.id, "vote-rating")}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("rating", person.id, "browse-button") : undefined}
                    onRated={() => beginShapeHideExit(`rating:${person.id}`)}
                    onRateRolledBack={() => {
                      cancelHideExit(`rating:${person.id}`);
                      votedSession.clear(`rating:${person.id}`);
                    }}
                    enableDiscussion
                  />
                </HideExitCard>
              ))}
            </CardSection>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No celebrities match your filter criteria.
            </div>
          )}

          <div className="text-center mt-2 md:mt-6">
            <Button
              variant="ghost"
              onClick={() => setLocation("/vote/all-ratings")}
              className="text-cyan-600 dark:text-cyan-400"
              data-testid="button-view-all-rating"
            >
              View all ratings
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </section>
    ) : null;

  const votedRetainValue = useMemo(
    () => ({
      watching: (key: string) => myVotesFilter === "hide-mine" && isHideRetained(key) && !isHideExiting(key),
      collapsing: (key: string) => isHideExiting(key),
      onLeave: (key: string, options?: { immediate?: boolean }) => hideExit.release(key, options),
      highlightKey: votedSession.highlightKey,
      accent: "cyan" as const,
    }),
    [myVotesFilter, isHideRetained, isHideExiting, hideExit.release, votedSession.highlightKey],
  );

  return (
    <VotedCardRetainProvider value={votedRetainValue}>
    <div className="min-h-screen overflow-x-clip pb-0">
      <SiteHeader active="vote" logoVariant="vote" backButton="none" />
      {/* Section chips stick as one band. The band slides up on scroll down
          and back on scroll up (useScrollHideTransform). */}
      <div
        ref={chipBarRef}
        className="sticky top-16 z-40 bg-background will-change-transform"
        data-sticky-chrome=""
        data-testid="vote-sticky-band"
      >
        <div
          className="border-b border-border/60 bg-background"
          data-testid="section-toggles-container"
        >
          <div className="container mx-auto px-2 sm:px-4 pt-3 pb-2 max-w-7xl">
            <div className="flex flex-nowrap items-center gap-2">
              <div className="shrink-0 self-start">
                <VoteCategoryMenu
                  theme="vote"
                  options={globalCategoryOptions}
                  value={globalCategoryFilter}
                  onChange={(next) => setGlobalCategoryFilter(next as FilterCategory)}
                  user={user}
                  onAuthRequired={handleAuthRequired}
                />
              </div>
              {user ? (
                <HubActivityFilterToggle
                  scope="vote"
                  value={myVotesFilter}
                  count={eyeBadge.count}
                  ownedCount={eyeBadge.ownedCount}
                  onCycle={cycleMyVotesFilter}
                />
              ) : null}
              <ScrollMaskedChipRow
                className="pb-1 relative flex-1 min-w-0"
                reserveStartPadding={false}
                completeChips
              >
                {SECTION_TOGGLES.map((section) => {
                  const cueKind = voteSectionCueKind(section);
                  const cueLabel = VOTE_SECTION_CUE_LABELS[section];
                  return (
                  <span key={section} className="inline-flex items-center gap-1 shrink-0">
                  {section === "Induction Queue" && (
                    <span
                      aria-hidden
                      className="mx-1 h-5 w-px shrink-0 self-center bg-border"
                      data-testid="chip-divider-shape"
                    />
                  )}
                  <button
                    onClick={() => selectVoteSection(section)}
                    className={`flex items-center gap-2 px-2 sm:px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all min-w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                      activeSection === section
                        ? "bg-cyan-500/25 dark:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/50 dark:border-cyan-400/40 shadow-sm shadow-cyan-500/30 dark:shadow-cyan-500/20"
                        : FILTER_INACTIVE_SECTION_TOGGLE
                    }`}
                    data-testid={`toggle-section-${section.toLowerCase().replace(/['\s]/g, '-')}`}
                  >
                    {section === "All" && <Sparkles className="h-4 w-4" />}
                    {cueKind && <VoteTypeCueIcon kind={cueKind} className="h-4 w-4" />}
                    {section === "Induction Queue" && <UserPlus className="h-4 w-4" />}
                    {section === "Curate Profile" && <ImageIcon className="h-4 w-4" />}
                    {section === "All" ? (
                      <>
                        <span className="sm:hidden">All</span>
                        <span className="hidden sm:inline">All Votes</span>
                      </>
                    ) : (
                      cueLabel ?? section
                    )}
                  </button>
                    {section === "Induction Queue" && (
                      <InfoHint term="inductionQueue" side="bottom" className="h-3 w-3" />
                    )}
                    {section === "Curate Profile" && (
                      <InfoHint term="curateProfile" side="bottom" className="h-3 w-3" />
                    )}
                  </span>
                  );
                })}
              </ScrollMaskedChipRow>
            </div>
          </div>
        </div>
      </div>
      <div
        className="container mx-auto px-2 sm:px-4 py-8 max-w-7xl pt-[5px] pb-[5px]"
        data-vote-all-layout={
          activeSection !== "All" ? undefined : desktopSectionLayout ? "sections" : "mixed"
        }
      >
        <VoteWelcomeSlot onVote={scrollToFirstUnvoted} />
        {/* ZONE 1: Public Opinion - Sentiment Polls Section (First) */}
        {(activeSection === "Sentiment Polls" || showDesktopAllSections) && (
        <section id="vote-sentiment" data-hash-anchor className="mb-10 mt-[5px] scroll-mt-32">
          <UnifiedSectionHeader
            title="Sentiment Polls"
            {...chipCueHeaderProps("Sentiment Polls")}
            subtitle="Weigh in on current topics"
            icon={<MessageSquare className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />}
            accent="cyan"
            testId="section-header-sentiment"
            actions={
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRulesModalOpen("voice")}
                      className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
                      data-testid="button-rules-voice"
                    >
                      <HelpCircle className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">
                    How it works
                  </TooltipContent>
                </Tooltip>
                <Button
                  onClick={() => openSuggestModal(() => setStartPollModalOpen(true))}
                  className="rounded-full bg-cyan-500/15 dark:bg-cyan-500/10 border border-cyan-500/40 dark:border-cyan-500/30 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/25 dark:hover:bg-cyan-500/20 hidden md:flex"
                  data-testid="button-suggest-poll"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Suggest
                </Button>
                <button
                  type="button"
                  onClick={() => openSnapScroll("sentiment", displayTopics[0]?.id, "header-icon")}
                  className="md:hidden inline-flex shrink-0 items-center justify-center rounded-md p-1 text-cyan-600 dark:text-cyan-400 transition-colors hover:text-cyan-500 dark:hover:text-cyan-300 hover:bg-muted/40 active:opacity-80"
                  aria-label="Open immersive browse"
                  data-testid="button-snap-sentiment"
                >
                  <Maximize2 className="h-5 w-5" aria-hidden />
                </button>
              </>
            }
          >
            <SectionSearchRow
              value={topicsSearchQuery}
              onChange={setTopicsSearchQuery}
              placeholder="Search topics..."
              testId="filter-topics-search"
            />
          </UnifiedSectionHeader>
          
          {pollsLoading ? (
            <CardGridSkeleton count={3} />
          ) : displayTopics.length > 0 ? (
            <CardSection ref={sentimentSectionRef} desktopLimit={9} gap="gap-5" testIdPrefix="section-topics" revealKey={votedSession.revealId}>
              {displayTopics.map((topic) => (
                <HideExitCard
                  key={topic.id}
                  cardKey={`sentiment:${topic.id}`}
                  exiting={isHideExiting(`sentiment:${topic.id}`)}
                  unvoted={!topic.userVote}
                >
                  <DiscourseCard
                    topic={topic}
                    onVote={(choice) => handleDiscourseVote(topic.id, choice)}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    onNavigateToPollDetail={
                      sentimentPollVoteKey(topic)
                        ? () => goSentimentDetail(sentimentPollVoteKey(topic))
                        : undefined
                    }
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("sentiment", topic.id, "browse-button") : undefined}
                    enableDiscussion
                  />
                </HideExitCard>
              ))}
            </CardSection>
          ) : topicsOfflineKind ? (
            <OfflineInlineNotice
              kind={topicsOfflineKind}
              onRetry={topicsOfflineKind === "unreachable" ? () => { void refetchTopics(); } : undefined}
            />
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No topics match your filter criteria.
            </div>
          )}

          <div className="text-center mt-2 md:mt-6">
            <Button
              variant="ghost"
              onClick={() => openOverlay("topics")}
              className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
              data-testid="button-view-all-topics"
            >
              View all topics
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </section>
        )}

        {/* ZONE 1: Public Opinion - Matchups Section (Second) */}
        {(activeSection === "Matchups" || showDesktopAllSections) && (
        <section id="vote-matchups" data-hash-anchor className="mb-10 scroll-mt-32">
          <UnifiedSectionHeader
            title="Matchups"
            {...chipCueHeaderProps("Matchups")}
            subtitle="Vote on A vs B"
            icon={<Swords className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />}
            accent="cyan"
            testId="section-header-matchups"
            actions={
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRulesModalOpen("matchups")}
                      className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
                      data-testid="button-rules-matchups"
                    >
                      <HelpCircle className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">
                    How it works
                  </TooltipContent>
                </Tooltip>
                <Button
                  onClick={() => openSuggestModal(() => setMatchupSuggestOpen(true))}
                  className="rounded-full bg-cyan-500/15 dark:bg-cyan-500/10 border border-cyan-500/40 dark:border-cyan-500/30 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/25 dark:hover:bg-cyan-500/20 hidden md:flex"
                  data-testid="button-suggest-matchup"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Suggest
                </Button>
                <button
                  type="button"
                  onClick={() => openSnapScroll("matchups", displayMatchups[0]?.id, "header-icon")}
                  className="md:hidden inline-flex shrink-0 items-center justify-center rounded-md p-1 text-cyan-600 dark:text-cyan-400 transition-colors hover:text-cyan-500 dark:hover:text-cyan-300 hover:bg-muted/40 active:opacity-80"
                  aria-label="Open immersive browse"
                  data-testid="button-snap-matchups"
                >
                  <Maximize2 className="h-5 w-5" aria-hidden />
                </button>
              </>
            }
          >
            <SectionSearchRow
              value={matchupsSearchQuery}
              onChange={setMatchupsSearchQuery}
              placeholder="Search matchups..."
              testId="filter-matchups-search"
            />
          </UnifiedSectionHeader>
          
          {matchupsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map(i => (
                <Card key={i} className="rounded-[12px] bg-slate-800/30 animate-pulse" style={{ minHeight: '380px' }} />
              ))}
            </div>
          ) : (
            <CardSection ref={matchupsSectionRef} desktopLimit={9} gap="gap-5" testIdPrefix="section-matchups" revealKey={tourPracticeId ?? votedSession.revealId}>
              {displayMatchups.map((matchup, index) => (
                <HideExitCard
                  key={matchup.id}
                  cardKey={`matchups:${matchup.id}`}
                  exiting={isHideExiting(`matchups:${matchup.id}`)}
                  unvoted={!matchupUserVotes[matchup.id]}
                >
                  <VersusCard
                    matchup={matchup}
                    userVote={matchupUserVotes[matchup.id] || null}
                    tourVote={tourVoteFor(matchup.id)}
                    onVote={handleMatchupVote}
                    onRemoveVote={handleMatchupRemoveVote}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    onNavigateToDetail={matchup.slug ? () => goMatchupDetail(matchup.slug!) : undefined}
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("matchups", matchup.id, "browse-button") : undefined}
                    enableDiscussion
                    priority={index < 3}
                  />
                </HideExitCard>
              ))}
            </CardSection>
          )}

          {displayMatchups.length === 0 && !matchupsLoading && (
            <div className="text-center py-8 text-muted-foreground">
              No matchups match your filter criteria.
            </div>
          )}

          <div className="text-center mt-2 md:mt-6">
            <Button
              variant="ghost"
              onClick={() => openOverlay("matchups")}
              className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
              data-testid="button-view-all-matchups"
            >
              View all matchups
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </section>
        )}

        {/* ZONE 1.5: Opinion Polls - Multi-option community polls */}
        {(activeSection === "Opinion Polls" || showDesktopAllSections) && (
        <section id="vote-opinion" data-hash-anchor className="mb-10 scroll-mt-32">
          <UnifiedSectionHeader
            title="Opinion Polls"
            {...chipCueHeaderProps("Opinion Polls")}
            subtitle="Your preference. The world's verdict."
            icon={<ListChecks className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />}
            accent="cyan"
            testId="section-header-opinion"
            actions={
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRulesModalOpen("opinion")}
                      className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
                      data-testid="button-rules-opinion"
                    >
                      <HelpCircle className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">
                    How it works
                  </TooltipContent>
                </Tooltip>
                <Button
                  onClick={() => openSuggestModal(() => setOpinionSuggestOpen(true))}
                  className="rounded-full bg-cyan-500/15 dark:bg-cyan-500/10 border border-cyan-500/40 dark:border-cyan-500/30 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/25 dark:hover:bg-cyan-500/20 hidden md:flex"
                  data-testid="button-suggest-opinion"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Suggest
                </Button>
                <button
                  type="button"
                  onClick={() => openSnapScroll("opinion", displayOpinionPolls[0]?.id, "header-icon")}
                  className="md:hidden inline-flex shrink-0 items-center justify-center rounded-md p-1 text-cyan-600 dark:text-cyan-400 transition-colors hover:text-cyan-500 dark:hover:text-cyan-300 hover:bg-muted/40 active:opacity-80"
                  aria-label="Open immersive browse"
                  data-testid="button-snap-opinion"
                >
                  <Maximize2 className="h-5 w-5" aria-hidden />
                </button>
              </>
            }
          >
            <SectionSearchRow
              value={opinionPollsSearchQuery}
              onChange={setOpinionPollsSearchQuery}
              placeholder="Search opinion polls..."
              testId="filter-opinion-search"
            />
          </UnifiedSectionHeader>

          {opinionPollsLoading ? (
            <CardGridSkeleton count={3} />
          ) : displayOpinionPolls.length > 0 ? (
            <CardSection ref={opinionSectionRef} desktopLimit={6} gap="gap-5" testIdPrefix="section-opinion-polls" revealKey={votedSession.revealId} fillSlides>
              {displayOpinionPolls.map((poll: any) => (
                <HideExitCard
                  key={poll.id}
                  cardKey={`opinion:${poll.id}`}
                  exiting={isHideExiting(`opinion:${poll.id}`)}
                  unvoted={!poll.userVote}
                >
                  <OpinionPollCard
                    poll={poll}
                    onVote={handleOpinionVote}
                    onRemoveVote={removeOpinionVote}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    onNavigateToDetail={poll.slug ? () => goOpinionDetail(poll.slug) : undefined}
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("opinion", poll.id, "browse-button") : undefined}
                    enableDiscussion
                  />
                </HideExitCard>
              ))}
            </CardSection>
          ) : opinionOfflineKind ? (
            <OfflineInlineNotice
              kind={opinionOfflineKind}
              onRetry={opinionOfflineKind === "unreachable" ? () => { void refetchOpinionPolls(); } : undefined}
            />
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <ListChecks className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>No opinion polls available yet</p>
            </div>
          )}

          <div className="text-center mt-2 md:mt-6">
            <Button
              variant="ghost"
              onClick={() => openOverlay("opinion-polls")}
              className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
              data-testid="button-view-all-opinion-polls"
            >
              View all opinion polls
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </section>
        )}

        {activeSection === "All" && !desktopSectionLayout && (
          <VoteMixedFeed
            items={mixedFeedEntries}
            loading={mixedFeedLoading}
            filterKey={`${globalCategoryFilter}|${mixedFeedSearch}|${myVotesFilter}`}
            restoreCardKey={mixedFeedRestoreKey}
            focusCardKey={tourPracticeId ? `matchup:${tourPracticeId}` : (welcomeFeedKey ?? votedSession.feedFocusKey)}
            onAnchorChange={pinMixedFeedCard}
            toolbar={
              <div className="mb-4">
                <SectionSearchRow
                  value={mixedFeedSearch}
                  onChange={setMixedFeedSearch}
                  placeholder="Search votes"
                  testId="filter-mixed-feed-search"
                />
              </div>
            }
            empty={
              (topicsOfflineKind || opinionOfflineKind) &&
              matchups.length === 0 &&
              ratingCelebrities.length === 0 &&
              dbPolls.length === 0 &&
              opinionPolls.length === 0 ? (
                <OfflineInlineNotice
                  kind={topicsOfflineKind || opinionOfflineKind || "unreachable"}
                  onRetry={
                    (topicsOfflineKind || opinionOfflineKind) === "unreachable"
                      ? () => {
                          void refetchTopics();
                          void refetchOpinionPolls();
                        }
                      : undefined
                  }
                />
              ) : (
                <p className="py-8 text-center text-muted-foreground" data-testid="vote-mixed-feed-empty">
                  No votes match these filters.
                </p>
              )
            }
            renderItem={(entry, { imagePriority }) => {
              const pageInSlot = <T,>(
                kind: VoteFeedKind,
                anchorId: string,
                source: T,
                render: (shown: T, priority: boolean) => ReactNode,
              ) => {
                if (!swipeTrialSurface) return render(source, imagePriority);
                const items = swipeTrialCards[kind] as Array<SwipeTrialMatchup & { source: T }>;
                const fallback = items.find((item) => item.id === anchorId) ?? {
                  id: anchorId,
                  kind,
                  category: null,
                  secondaryCategories: null,
                  source,
                };
                return (
                  <MatchupCategorySwipe
                    kind={kind}
                    anchorId={anchorId}
                    items={items}
                    resolveCanonicalId={registry.resolveCanonicalId}
                    gesturesEnabled={swipeTrialOn}
                    offerNudge={swipeTrialNudgeKey === `${kind}:${anchorId}`}
                    native={swipeTrialNative}
                    override={swipeTrialOverride}
                    allowFinePointer={!swipeTrialNative}
                    fallback={fallback}
                    filterKey={swipeTrialFilterKey}
                    restrictToPrimaryId={swipeTrialPrimaryId}
                    excludeIds={swipeTrialNearby.get(`${kind}:${anchorId}`) ?? null}
                    renderItem={(item, opts) => render(item.source, opts.priority || imagePriority)}
                  />
                );
              };
              if (entry.kind === "matchup") {
                const matchup = entry.item as VersusCardMatchup;
                return (
                  <HideExitCard
                    cardKey={`matchups:${matchup.id}`}
                    exiting={isHideExiting(`matchups:${matchup.id}`)}
                    unvoted={!entry.voted}
                  >
                    {pageInSlot("matchup", entry.id, matchup, (shown, priority) => (
                      <VersusCard
                        matchup={shown}
                        userVote={matchupUserVotes[shown.id] || null}
                        tourVote={tourVoteFor(shown.id)}
                        onVote={(id, option) => {
                          pinMixedFeedCard(entry.key);
                          handleMatchupVote(id, option);
                        }}
                        onRemoveVote={handleMatchupRemoveVote}
                        onFilterCategory={handleCategoryPillFilter}
                        categoryRaceMap={raceMap}
                        leaderboardCategories={leaderboardCats}
                        onNavigateToDetail={
                          shown.slug
                            ? () => {
                                pinMixedFeedCard(entry.key);
                                goMatchupDetail(shown.slug!);
                              }
                            : undefined
                        }
                        onBrowseFullScreen={isMobile ? () => openSnapScroll("matchups", shown.id, "browse-button") : undefined}
                        enableDiscussion
                        priority={priority}
                        showTypeCue
                        feedLayout
                      />
                    ))}
                  </HideExitCard>
                );
              }
              if (entry.kind === "sentiment") {
                const topic = entry.item as any;
                return (
                  <HideExitCard
                    cardKey={`sentiment:${topic.id}`}
                    exiting={isHideExiting(`sentiment:${topic.id}`)}
                    unvoted={!entry.voted}
                  >
                    {pageInSlot("sentiment", entry.id, topic, (shown, priority) => (
                      <DiscourseCard
                        topic={shown}
                        onVote={(choice) => handleDiscourseVote(shown.id, choice)}
                        onFilterCategory={handleCategoryPillFilter}
                        categoryRaceMap={raceMap}
                        leaderboardCategories={leaderboardCats}
                        onNavigateToPollDetail={
                          sentimentPollVoteKey(shown)
                            ? () => {
                                pinMixedFeedCard(entry.key);
                                goSentimentDetail(sentimentPollVoteKey(shown));
                              }
                            : undefined
                        }
                        onBrowseFullScreen={isMobile ? () => openSnapScroll("sentiment", shown.id, "browse-button") : undefined}
                        enableDiscussion
                        showTypeCue
                        feedLayout
                        imageLoading={priority ? "eager" : "lazy"}
                      />
                    ))}
                  </HideExitCard>
                );
              }
              if (entry.kind === "opinion") {
                const poll = entry.item as any;
                return (
                  <HideExitCard
                    cardKey={`opinion:${poll.id}`}
                    exiting={isHideExiting(`opinion:${poll.id}`)}
                    unvoted={!entry.voted}
                  >
                    {pageInSlot("opinion", entry.id, poll, (shown, priority) => (
                      <OpinionPollCard
                        poll={shown}
                        onVote={handleOpinionVote}
                        onRemoveVote={removeOpinionVote}
                        onFilterCategory={handleCategoryPillFilter}
                        categoryRaceMap={raceMap}
                        leaderboardCategories={leaderboardCats}
                        onNavigateToDetail={
                          shown.slug
                            ? () => {
                                pinMixedFeedCard(entry.key);
                                goOpinionDetail(shown.slug);
                              }
                            : undefined
                        }
                        onBrowseFullScreen={isMobile ? () => openSnapScroll("opinion", shown.id, "browse-button") : undefined}
                        enableDiscussion
                        showTypeCue
                        feedLayout
                        imageLoading={priority ? "eager" : "lazy"}
                      />
                    ))}
                  </HideExitCard>
                );
              }
              const person = entry.item as (typeof ratingCelebrities)[number];
              return (
                <HideExitCard
                  cardKey={`rating:${person.id}`}
                  exiting={isHideExiting(`rating:${person.id}`)}
                  unvoted={!entry.voted}
                >
                  {pageInSlot("rating", entry.id, person, (shown, priority) => (
                    <OverallRatingCard
                      person={shown}
                      onVisitProfile={() => {
                        pinMixedFeedCard(entry.key);
                        goPersonFromVote(shown.id, "vote-rating");
                      }}
                      onFilterCategory={handleCategoryPillFilter}
                      categoryRaceMap={raceMap}
                      leaderboardCategories={leaderboardCats}
                      onBrowseFullScreen={isMobile ? () => openSnapScroll("rating", shown.id, "browse-button") : undefined}
                      onRated={() => beginShapeHideExit(`rating:${shown.id}`)}
                      onRateRolledBack={() => {
                        cancelHideExit(`rating:${shown.id}`);
                        votedSession.clear(`rating:${shown.id}`);
                      }}
                      enableDiscussion
                      showTypeCue
                      feedLayout
                      imagePriority={priority ? "high" : "lazy"}
                    />
                  ))}
                </HideExitCard>
              );
            }}
          />
        )}

        {showDesktopAllSections && overallRatingSection}

        {/* Shape the VoxDex: sticky splitter + Induction and Curate on All.
            Single-type chips keep the header with their own section. */}
        {(activeSection === "All" || isShapeVoxDexSection(activeSection)) && (
        <div data-testid="shape-voxdex-sticky-scope">
          <ShapeVoxDexStickyHeader
            onInfoClick={() => setInfoModalOpen("governance")}
            subtitle={
              activeSection === "All"
                ? "Decide who joins the leaderboard and pick their profile photos"
                : undefined
            }
          />

        {activeSection === "Overall Rating" && overallRatingSection}

        {/* Induction Queue */}
        {(activeSection === "All" || activeSection === "Induction Queue") && (
        <section id="vote-induction" data-hash-anchor className="mb-10 scroll-mt-32">
          <UnifiedSectionHeader
            title="The Induction Queue"
            titleAddon={<InfoHint term="inductionQueue" side="bottom" align="start" />}
            subtitle="Who joins the leaderboard next"
            icon={<Vote className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />}
            accent="cyan"
            testId="section-header-induction"
            actions={
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRulesModalOpen("induction")}
                      className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
                      data-testid="button-rules-induction"
                    >
                      <HelpCircle className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">
                    How it works
                  </TooltipContent>
                </Tooltip>
                <Button
                  onClick={() => openSuggestModal(() => setInductionSuggestOpen(true))}
                  className="rounded-full bg-cyan-500/15 dark:bg-cyan-500/10 border border-cyan-500/40 dark:border-cyan-500/30 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/25 dark:hover:bg-cyan-500/20 hidden md:flex"
                  data-testid="button-suggest-induction"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Suggest
                </Button>
                <button
                  type="button"
                  onClick={() => openSnapScroll("induction", displayCandidates[0]?.id, "header-icon")}
                  className="md:hidden inline-flex shrink-0 items-center justify-center rounded-md p-1 text-cyan-600 dark:text-cyan-400 transition-colors hover:text-cyan-500 dark:hover:text-cyan-300 hover:bg-muted/40 active:opacity-80"
                  aria-label="Open immersive browse"
                  data-testid="button-snap-induction"
                >
                  <Maximize2 className="h-5 w-5" aria-hidden />
                </button>
              </>
            }
          >
            <SectionSearchRow
              value={inductionSearchQuery}
              onChange={setInductionSearchQuery}
              placeholder="Search candidates..."
              testId="filter-induction-search"
            />
          </UnifiedSectionHeader>

          {inductionLoading || inductionVotesPending ? (
            <CardGridSkeleton count={3} />
          ) : displayCandidates.length > 0 ? (
            <CardSection ref={inductionSectionRef} desktopLimit={9} gap="gap-4" testIdPrefix="section-induction" revealKey={votedSession.revealId}>
              {displayCandidates.map((candidate, index) => (
                <HideExitCard
                  key={candidate.id}
                  cardKey={`induction:${candidate.id}`}
                  exiting={isHideExiting(`induction:${candidate.id}`)}
                  unvoted={!inductionVotedSet.has(candidate.id)}
                >
                  <InductionCandidateCard
                    candidate={candidate}
                    rank={candidateRankById.get(candidate.id) ?? index + 1}
                    maxVotes={maxVotes}
                    isVoted={inductionVotedSet.has(candidate.id)}
                    onToggleVote={handleToggleVote}
                    onXPGain={() => { /* bursts now fire from vote mutation onSuccess */ }}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    categoryDisplayLabel={registry.getDisplayLabel(candidate.category)}
                    categoryCanonicalId={registry.resolveCanonicalId(candidate.category)}
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("induction", candidate.id, "browse-button") : undefined}
                    onVisitProfile={
                      candidate.personId
                        ? () => goPersonFromVote(candidate.personId!, "vote-induction")
                        : undefined
                    }
                  />
                </HideExitCard>
              ))}
            </CardSection>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No candidates match your filter criteria.
            </div>
          )}

          <div className="text-center mt-2 md:mt-6 mb-6">
            <Button
              variant="ghost"
              onClick={() => openOverlay("induction")}
              className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
              data-testid="button-view-full-candidate-list"
            >
              View full candidate list
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </section>
        )}

        {/* Curate Profile */}
        {(activeSection === "All" || activeSection === "Curate Profile") && (
        <section id="vote-curate" data-hash-anchor className="mb-10 scroll-mt-32">
          <UnifiedSectionHeader
            title="Curate the Profile"
            titleAddon={<InfoHint term="curateProfile" side="bottom" align="start" />}
            subtitle="Help select their profile photo"
            icon={<Camera className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />}
            accent="cyan"
            testId="section-header-curate"
            actions={
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRulesModalOpen("curate")}
                      className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300"
                      data-testid="button-rules-curate"
                    >
                      <HelpCircle className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="bg-popover dark:bg-slate-900/95 border-border dark:border-slate-700 text-popover-foreground dark:text-slate-200 text-xs">
                    How it works
                  </TooltipContent>
                </Tooltip>
                <Button
                  onClick={() => openSuggestModal(() => setCurateSuggestOpen(true))}
                  className="rounded-full bg-cyan-500/15 dark:bg-cyan-500/10 border border-cyan-500/40 dark:border-cyan-500/30 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/25 dark:hover:bg-cyan-500/20 hidden md:flex"
                  data-testid="button-suggest-curate"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Suggest
                </Button>
                <button
                  type="button"
                  onClick={() => openSnapScroll("curate", curateSnapSource[0]?.id, "header-icon")}
                  className="md:hidden inline-flex shrink-0 items-center justify-center rounded-md p-1 text-cyan-600 dark:text-cyan-400 transition-colors hover:text-cyan-500 dark:hover:text-cyan-300 hover:bg-muted/40 active:opacity-80"
                  aria-label="Open immersive browse"
                  data-testid="button-snap-curate"
                >
                  <Maximize2 className="h-5 w-5" aria-hidden />
                </button>
              </>
            }
          >
            <SectionSearchRow
              value={curateSearchQuery}
              onChange={setCurateSearchQuery}
              placeholder="Search profiles..."
              testId="filter-curate-search"
            />
          </UnifiedSectionHeader>

          <CurateSection
            categoryFilter={globalCategoryFilter}
            searchQuery={curateSearchQuery}
            onFilterCategory={handleCategoryPillFilter}
            categoryRaceMap={raceMap}
            leaderboardCategories={leaderboardCats}
            onBrowseFullScreen={isMobile ? (personId) => openSnapScroll("curate", personId, "browse-button") : undefined}
            onVisitProfile={(personId) => goPersonFromVote(personId, "vote-curate")}
            activityFilter={myVotesFilter}
            votedPersonIds={curateVotedIds}
            votesPending={!!user && myVotesFilter !== "all" && !curateVotesFetched}
            isPersonRetained={(id) => isHideRetained(`curate:${id}`)}
            isPersonHidden={(id) => isHideHidden(`curate:${id}`)}
            isPersonExiting={(id) => isHideExiting(`curate:${id}`)}
            onPersonVoted={(id) => {
              setVoteOverlay((prev) => noteOptimisticVote(prev, `curate:${id}`, true));
              beginShapeHideExit(`curate:${id}`);
            }}
            sectionRef={curateSectionRef}
            revealKey={votedSession.revealId}
          />
        </section>
        )}

        </div>
        )}

        <div className="text-center pb-8">
          <button
            type="button"
            onClick={() => {
              const cardType = cardTypeTourForSection(activeSection);
              if (cardType) requestCardTypeTour(cardType);
              else requestWelcomeTour("footer");
            }}
            className="text-sm text-muted-foreground hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors"
            data-testid="button-footer-how-it-works-vote"
          >
            <HelpCircle className="h-4 w-4 inline mr-1 align-text-bottom" />
            Show me how
          </button>
        </div>
      </div>
      <Drawer.Root open={startPollModalOpen} onOpenChange={setStartPollModalOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className={SUGGEST_DRAWER_OVERLAY} />
          <Drawer.Content className={SUGGEST_DRAWER_CONTENT} onOpenAutoFocus={releaseStickyChromeOnOpen}>
            <div className={SUGGEST_DRAWER_HANDLE} />
            <div className={SUGGEST_DRAWER_HEADER}>
              <div>
                <Drawer.Title className={SUGGEST_DRAWER_TITLE}>
                  <MessageSquare className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                  Suggest a Poll
                </Drawer.Title>
                <Drawer.Description className={SUGGEST_DRAWER_DESCRIPTION}>
                  Suggest a topic for the community to vote on.
                </Drawer.Description>
              </div>
              <button type="button" onClick={() => setStartPollModalOpen(false)} className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors" aria-label="Close">
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>
            <div className={SUGGEST_DRAWER_BODY}>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium">Headline *</label>
                  <span className={`text-xs ${pollHeadline.length > 80 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                    {pollHeadline.length}/80
                  </span>
                </div>
                <Input
                  value={pollHeadline}
                  onChange={(e) => setPollHeadline(e.target.value.slice(0, 80))}
                  placeholder="e.g. Should AI be regulated?"
                  data-testid="input-poll-headline"
                />
              </div>
              <SuggestCategorySelect value={sentimentCategory} onChange={setSentimentCategory} data-testid="select-poll-category" />
              <div>
                <label className="text-sm font-medium mb-1 block">Subject (Entity) *</label>
                <HybridSubjectCombobox
                  value={pollEntitySearch}
                  onChange={setPollEntitySearch}
                  onSelect={(selection) => {
                    setPollEntitySearch(selection.value);
                    setPollSubjectType(selection.type);
                  }}
                  placeholder="Search celebrity or create custom topic..."
                  showCustomTopicOption={true}
                />
                {pollSubjectType && (
                  <div className={`mt-2 text-xs flex items-center gap-1.5 ${pollSubjectType === 'custom' ? 'text-violet-600 dark:text-violet-400' : 'text-cyan-600 dark:text-cyan-400'}`}>
                    {pollSubjectType === 'custom' ? (
                      <>
                        <Sparkles className="h-3 w-3" />
                        {CATEGORIES_OPEN.find(c => c.id === sentimentCategory)?.label ?? "Misc"}
                      </>
                    ) : (
                      <>
                        <User className="h-3 w-3" />
                        Celebrity
                      </>
                    )}
                  </div>
                )}
                {pollSubjectType === 'custom' && (
                  <div className="mt-3 p-3 rounded-lg border border-dashed border-amber-500/40 dark:border-amber-500/30 bg-amber-500/5">
                    <label className="text-sm font-medium mb-2 block text-amber-600 dark:text-amber-400">Topic Image (Optional)</label>
                    {pollSubjectImagePreview ? (
                      <div className="flex items-center gap-3">
                        <div className="h-16 w-16 rounded-md overflow-hidden border border-amber-500/40 dark:border-amber-500/30 bg-muted dark:bg-slate-800">
                          <img 
                            src={pollSubjectImagePreview} 
                            alt="Topic preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-muted-foreground truncate">{pollSubjectImage?.name}</p>
                          <button
                            onClick={() => {
                              setPollSubjectImage(null);
                              setPollSubjectImagePreview(null);
                            }}
                            className="text-xs text-red-600 dark:text-red-400 hover:underline mt-1"
                            data-testid="button-remove-poll-image"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <div 
                          onClick={() => pollFileInputRef.current?.click()}
                          className="flex items-center justify-center w-full h-20 rounded-md border border-dashed border-slate-600 bg-slate-800/30 cursor-pointer hover:border-amber-500/50 hover:bg-amber-500/5 transition-all"
                          data-testid="button-upload-poll-image"
                        >
                          <div className="flex flex-col items-center gap-1 text-muted-foreground">
                            <ImageIcon className="h-6 w-6" />
                            <span className="text-xs">Click to upload image</span>
                          </div>
                        </div>
                        <input
                          ref={pollFileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handlePollImageUpload}
                          className="hidden"
                          data-testid="input-poll-image"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
              <SuggestDurationPicker value={pollDuration} onChange={setPollDuration} customDate={pollCustomDate} onCustomDateChange={setPollCustomDate} testIdPrefix="poll" />
              <GeoCountryTargeting
                enabled={pollGeoEnabled}
                onEnabledChange={setPollGeoEnabled}
                selectedCodes={pollGeoCountries}
                onSelectedCodesChange={setPollGeoCountries}
                testIdPrefix="suggest-poll"
              />
              <div>
                <label className="text-sm font-medium mb-1 block">Short description (max 140 characters)</label>
                <Input
                  value={pollDescription}
                  onChange={(e) => setPollDescription(e.target.value.slice(0, 140))}
                  placeholder="Brief context for voters..."
                  data-testid="input-poll-description"
                />
                <p className="text-xs text-muted-foreground mt-1">{pollDescription.length}/140</p>
              </div>
            </div>
            <div className={`${SUGGEST_DRAWER_FOOTER} justify-end`}>
              <Button variant="outline" onClick={() => setStartPollModalOpen(false)} data-testid="button-cancel-poll">Cancel</Button>
              <Button
                onClick={handlePollSubmit}
                disabled={isSuggestSubmitting || !pollHeadline || !pollEntitySearch}
                className="bg-cyan-500 text-white"
                data-testid="button-submit-poll"
              >
                {isSuggestSubmitting ? "Submitting…" : "Submit Poll"}
              </Button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
      <Drawer.Root open={matchupSuggestOpen} onOpenChange={setMatchupSuggestOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className={SUGGEST_DRAWER_OVERLAY} />
          <Drawer.Content className={SUGGEST_DRAWER_CONTENT} onOpenAutoFocus={releaseStickyChromeOnOpen}>
            <div className={SUGGEST_DRAWER_HANDLE} />
            <div className={SUGGEST_DRAWER_HEADER}>
              <div>
                <Drawer.Title className={SUGGEST_DRAWER_TITLE}>
                  <Swords className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                  Suggest a Matchup
                </Drawer.Title>
                <Drawer.Description className={SUGGEST_DRAWER_DESCRIPTION}>
                  Create an A vs B matchup for the community to vote on.
                </Drawer.Description>
              </div>
              <button type="button" onClick={() => setMatchupSuggestOpen(false)} className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors" aria-label="Close">
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>
            <div className={SUGGEST_DRAWER_BODY}>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium">Headline *</label>
                  <span className={`text-xs ${matchupHeadline.length > 60 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                    {matchupHeadline.length}/60
                  </span>
                </div>
                <Input
                  value={matchupHeadline}
                  onChange={(e) => setMatchupHeadline(e.target.value.slice(0, 60))}
                  placeholder="e.g. Battle of the Brands"
                  data-testid="input-matchup-headline"
                />
              </div>
              <ContenderSelector
                value={matchupContenderA}
                onChange={setMatchupContenderA}
                label="Contender A *"
                placeholder="Search celebrity or enter name..."
                testIdPrefix="matchup-contender-a"
              />
              <ContenderSelector
                value={matchupContenderB}
                onChange={setMatchupContenderB}
                label="Contender B *"
                placeholder="Search celebrity or enter name..."
                testIdPrefix="matchup-contender-b"
              />
              <SuggestCategorySelect value={matchupCategory} onChange={setMatchupCategory} data-testid="select-matchup-category" />
              <GeoCountryTargeting
                enabled={matchupGeoEnabled}
                onEnabledChange={setMatchupGeoEnabled}
                selectedCodes={matchupGeoCountries}
                onSelectedCodesChange={setMatchupGeoCountries}
                testIdPrefix="suggest-matchup"
              />
            </div>
            <div className={`${SUGGEST_DRAWER_FOOTER} justify-end`}>
              <Button variant="outline" onClick={() => setMatchupSuggestOpen(false)} data-testid="button-cancel-matchup">Cancel</Button>
              <Button
                onClick={handleMatchupSuggestSubmit}
                disabled={
                  isSuggestSubmitting ||
                  !matchupHeadline ||
                  !matchupCategory ||
                  !matchupContenderA.type ||
                  !matchupContenderB.type ||
                  (matchupContenderA.type === 'custom' && !matchupContenderA.uploadedPreview) ||
                  (matchupContenderB.type === 'custom' && !matchupContenderB.uploadedPreview)
                }
                className="bg-cyan-500 text-white"
                data-testid="button-submit-matchup"
              >
                {isSuggestSubmitting ? "Submitting…" : "Submit Matchup"}
              </Button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
      <SuggestCandidateModal open={inductionSuggestOpen} onOpenChange={setInductionSuggestOpen} />
      {/* Curate Profile Suggest Drawer */}
      <Drawer.Root open={curateSuggestOpen} onOpenChange={setCurateSuggestOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className={SUGGEST_DRAWER_OVERLAY} />
          <Drawer.Content className={SUGGEST_DRAWER_CONTENT} onOpenAutoFocus={releaseStickyChromeOnOpen}>
            <div className={SUGGEST_DRAWER_HANDLE} />
            <div className={SUGGEST_DRAWER_HEADER}>
              <div>
                <Drawer.Title className={SUGGEST_DRAWER_TITLE}>
                  <Upload className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                  Suggest a Profile Image
                </Drawer.Title>
                <Drawer.Description className={SUGGEST_DRAWER_DESCRIPTION}>
                  Upload a high-quality photo for a celebrity's profile.
                </Drawer.Description>
              </div>
              <button type="button" onClick={() => setCurateSuggestOpen(false)} className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors" aria-label="Close">
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>
            <div className={SUGGEST_DRAWER_BODY}>
              <div>
                <label className="text-sm font-medium mb-1 block">Who is this for? *</label>
                <HybridSubjectCombobox
                  value={curateCelebrity}
                  onChange={setCurateCelebrity}
                  onSelect={(selection) => {
                    setCurateCelebrity(selection.value);
                  }}
                  placeholder="Search celebrity..."
                  showCustomTopicOption={false}
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Upload Image *</label>
                <div className="border-2 border-dashed border-slate-700 rounded-lg p-4 text-center hover:border-cyan-500/50 transition-colors">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setCurateImageFile(e.target.files?.[0] || null)}
                    className="hidden"
                    id="curate-image-upload"
                    data-testid="input-curate-image-file"
                  />
                  <label htmlFor="curate-image-upload" className="cursor-pointer">
                    {curateImageFile ? (
                      <div className="flex items-center justify-center gap-2 text-cyan-600 dark:text-cyan-400">
                        <Check className="h-4 w-4" />
                        <span className="text-sm">{curateImageFile.name}</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Upload className="h-8 w-8 mx-auto text-muted-foreground" />
                        <p className="text-sm text-muted-foreground">Click to upload an image</p>
                        <p className="text-xs text-muted-foreground">PNG, JPG up to 5MB</p>
                      </div>
                    )}
                  </label>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Source/Credit (optional)</label>
                <Input
                  value={curateImageSource}
                  onChange={(e) => setCurateImageSource(e.target.value)}
                  placeholder="Photographer name or source URL..."
                  data-testid="input-curate-image-source"
                />
                <p className="text-xs text-muted-foreground mt-1">Help us give proper attribution</p>
              </div>
            </div>
            <div className={`${SUGGEST_DRAWER_FOOTER} justify-end`}>
              <Button 
                variant="outline" 
                onClick={() => {
                  setCurateSuggestOpen(false);
                  setCurateCelebrity("");
                  setCurateImageFile(null);
                  setCurateImageSource("");
                }}
                data-testid="button-cancel-curate"
              >
                Cancel
              </Button>
              <Button
                onClick={handleCurateSuggestSubmit}
                disabled={isSuggestSubmitting || !curateCelebrity || !curateImageFile}
                className="bg-cyan-500 text-white"
                data-testid="button-submit-curate"
              >
                {isSuggestSubmitting ? "Uploading…" : "Submit Image"}
              </Button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
      {/* Suggest Opinion Poll Drawer */}
      <Drawer.Root open={opinionSuggestOpen} onOpenChange={setOpinionSuggestOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className={SUGGEST_DRAWER_OVERLAY} />
          <Drawer.Content className={SUGGEST_DRAWER_CONTENT} onOpenAutoFocus={releaseStickyChromeOnOpen}>
            <div className={SUGGEST_DRAWER_HANDLE} />
            <div className={SUGGEST_DRAWER_HEADER}>
              <div>
                <Drawer.Title className={SUGGEST_DRAWER_TITLE}>
                  <ListChecks className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                  Suggest an Opinion Poll
                </Drawer.Title>
                <Drawer.Description className={SUGGEST_DRAWER_DESCRIPTION}>
                  Create a multi-option poll for the community to vote on.
                </Drawer.Description>
              </div>
              <button type="button" onClick={() => setOpinionSuggestOpen(false)} className="p-1.5 rounded-lg hover:bg-muted/60 transition-colors" aria-label="Close">
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>
            <div className={SUGGEST_DRAWER_BODY}>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium">Question / Title *</label>
                  <span className={`text-xs ${opinionSuggestTitle.length > 100 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}>
                    {opinionSuggestTitle.length}/100
                  </span>
                </div>
                <Input
                  value={opinionSuggestTitle}
                  onChange={(e) => setOpinionSuggestTitle(e.target.value.slice(0, 100))}
                  placeholder="e.g. Who will win Album of the Year?"
                  data-testid="input-opinion-title"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium">Options * (min {OPINION_POLL_MIN_OPTIONS}, max {OPINION_POLL_MAX_OPTIONS})</label>
                  <span className="text-xs text-muted-foreground">{opinionSuggestOptions.length} options</span>
                </div>
                <div className="space-y-2">
                  {opinionSuggestOptions.map((opt, idx) => (
                    <OpinionOptionRow
                      key={idx}
                      value={opt}
                      onChange={(next) => {
                        const arr = [...opinionSuggestOptions];
                        arr[idx] = next;
                        setOpinionSuggestOptions(arr);
                      }}
                      onRemove={
                        opinionSuggestOptions.length > OPINION_POLL_MIN_OPTIONS
                          ? () => setOpinionSuggestOptions(opinionSuggestOptions.filter((_, i) => i !== idx))
                          : undefined
                      }
                      testIdPrefix="opinion"
                      index={idx}
                    />
                  ))}
                </div>
                {opinionSuggestOptions.length < OPINION_POLL_MAX_OPTIONS && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setOpinionSuggestOptions([...opinionSuggestOptions, { name: "" }])}
                    className="mt-2 text-cyan-600 dark:text-cyan-400"
                    data-testid="button-add-opinion-option"
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add Option
                  </Button>
                )}
              </div>
              <SuggestCategorySelect value={opinionSuggestCategory} onChange={setOpinionSuggestCategory} label="Category" data-testid="select-opinion-category" />
              <SuggestDurationPicker value={opinionSuggestDuration} onChange={setOpinionSuggestDuration} customDate={opinionSuggestCustomDate} onCustomDateChange={setOpinionSuggestCustomDate} testIdPrefix="opinion" />
              <GeoCountryTargeting
                enabled={opinionGeoEnabled}
                onEnabledChange={setOpinionGeoEnabled}
                selectedCodes={opinionGeoCountries}
                onSelectedCodesChange={setOpinionGeoCountries}
                testIdPrefix="suggest-opinion"
              />
              <div>
                <label className="text-sm font-medium mb-1 block">Short description (max 140 characters)</label>
                <Input
                  value={opinionSuggestDescription}
                  onChange={(e) => setOpinionSuggestDescription(e.target.value.slice(0, 140))}
                  placeholder="Brief context for voters..."
                  data-testid="input-opinion-description"
                />
                <p className="text-xs text-muted-foreground mt-1">{opinionSuggestDescription.length}/140</p>
              </div>
            </div>
            <div className={`${SUGGEST_DRAWER_FOOTER} justify-end`}>
              <Button variant="outline" onClick={() => setOpinionSuggestOpen(false)} data-testid="button-cancel-opinion-suggest">Cancel</Button>
              <Button
                onClick={handleOpinionSuggestSubmit}
                disabled={isSuggestSubmitting || !opinionSuggestTitle || opinionSuggestOptions.filter(o => o.name.trim()).length < OPINION_POLL_MIN_OPTIONS}
                className="bg-cyan-500 text-white"
                data-testid="button-submit-opinion-suggest"
              >
                {isSuggestSubmitting ? "Submitting…" : "Submit Poll"}
              </Button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
      {(["voice", "matchups", "opinion", "rating", "induction", "curate"] as const).map((key) => {
        const cfg = VOTE_RULES_STEPS[key];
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
      <CardTypeTourHost />
      <WelcomeTourHost />
      <StepModal
        open={infoModalOpen === "governance"}
        onClose={() => setInfoModalOpen(null)}
        steps={VOTE_RULES_STEPS.governance.steps}
        ctaLabel={VOTE_RULES_STEPS.governance.ctaLabel}
        accent={VOTE_RULES_STEPS.governance.accent}
      />
      <AnimatePresence>
        {inductionOverlayOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm overflow-hidden flex flex-col pb-[var(--safe-area-inset-bottom,_0px)]"
          >
            <ViewAllOverlayHeader
              onClose={closeOverlay}
              closeTestId="button-close-candidates-overlay"
              backTestId="button-back-candidates-overlay"
              className="flex items-center justify-between gap-2 px-4 pb-4 pt-[max(1rem,var(--safe-area-inset-top,_0px))] border-b"
            >
              <h2 className="text-xl font-serif font-bold">All candidates</h2>
            </ViewAllOverlayHeader>
            
            <OverlayFilterBar
              value={globalCategoryFilter}
              onChange={(v) => setGlobalCategoryFilter(v as FilterCategory)}
              searchValue={inductionSearchQuery}
              onSearchChange={setInductionSearchQuery}
              categories={inductionCategoryOptions}
              allValue="all"
              placeholder="Search..."
              testIdPrefix="overlay-induction"
              variant="vote"
              user={user}
              onAuthRequired={handleAuthRequired}
            />
            
            <div ref={inductionScrollRef} onScroll={(e) => saveOverlayScroll("induction", e.currentTarget.scrollTop)} className="flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-7xl mx-auto">
                {displayCandidates.map((candidate, index) => (
                  <InductionCandidateCard
                    key={candidate.id}
                    candidate={candidate}
                    rank={candidateRankById.get(candidate.id) ?? index + 1}
                    maxVotes={maxVotes}
                    isVoted={inductionVotedSet.has(candidate.id)}
                    onToggleVote={handleToggleVote}
                    onXPGain={() => { /* bursts now fire from vote mutation onSuccess */ }}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    categoryDisplayLabel={registry.getDisplayLabel(candidate.category)}
                    categoryCanonicalId={registry.resolveCanonicalId(candidate.category)}
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("induction", candidate.id, "browse-button") : undefined}
                    onVisitProfile={
                      candidate.personId
                        ? () => goPersonFromVote(candidate.personId!, "vote-induction")
                        : undefined
                    }
                  />
                ))}
              </div>
              {displayCandidates.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  No candidates match your filter criteria.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {topicsOverlayOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm overflow-hidden flex flex-col pb-[var(--safe-area-inset-bottom,_0px)]"
          >
            <ViewAllOverlayHeader
              onClose={closeOverlay}
              closeTestId="button-close-topics-overlay"
              backTestId="button-back-topics-overlay"
              className="flex items-center justify-between gap-2 px-4 pb-4 pt-[max(1rem,var(--safe-area-inset-top,_0px))] border-b"
            >
              <h2 className="text-xl font-serif font-bold">All topics</h2>
            </ViewAllOverlayHeader>
            
            <OverlayFilterBar
              value={globalCategoryFilter}
              onChange={(v) => setGlobalCategoryFilter(v as FilterCategory)}
              searchValue={topicsSearchQuery}
              onSearchChange={setTopicsSearchQuery}
              categories={topicsCategoryOptions}
              allValue="all"
              placeholder="Search..."
              testIdPrefix="overlay-topics"
              variant="vote"
              user={user}
              onAuthRequired={handleAuthRequired}
            />
            
            <div ref={topicsScrollRef} onScroll={(e) => saveOverlayScroll("topics", e.currentTarget.scrollTop)} className="flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 max-w-7xl mx-auto">
                {displayTopics.map((topic) => (
                  <DiscourseCard
                    key={topic.id}
                    topic={topic}
                    onVote={(choice) => handleDiscourseVote(topic.id, choice)}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    onNavigateToPollDetail={
                      sentimentPollVoteKey(topic)
                        ? () => goSentimentDetail(sentimentPollVoteKey(topic))
                        : undefined
                    }
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("sentiment", topic.id, "browse-button") : undefined}
                    enableDiscussion
                  />
                ))}
              </div>
              {displayTopics.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  No topics match your filter criteria.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {matchupsOverlayOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm overflow-hidden flex flex-col pb-[var(--safe-area-inset-bottom,_0px)]"
          >
            <ViewAllOverlayHeader
              onClose={closeOverlay}
              closeTestId="button-close-matchups-overlay"
              backTestId="button-back-matchups-overlay"
              className="flex items-center justify-between gap-2 px-4 pb-4 pt-[max(1rem,var(--safe-area-inset-top,_0px))] border-b border-cyan-500/20"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-cyan-500/15 dark:bg-cyan-500/10 flex shrink-0 items-center justify-center">
                  <Swords className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                </div>
                <h2 className="text-xl font-serif font-bold truncate">All Matchups</h2>
              </div>
            </ViewAllOverlayHeader>
            
            <OverlayFilterBar
              value={globalCategoryFilter}
              onChange={(v) => setGlobalCategoryFilter(v as FilterCategory)}
              searchValue={matchupsSearchQuery}
              onSearchChange={setMatchupsSearchQuery}
              categories={matchupsCategoryOptions}
              allValue="all"
              placeholder="Search..."
              testIdPrefix="overlay-matchups"
              variant="vote"
              user={user}
              onAuthRequired={handleAuthRequired}
            />
            
            <div ref={matchupsScrollRef} onScroll={(e) => saveOverlayScroll("matchups", e.currentTarget.scrollTop)} className="flex-1 overflow-y-auto overscroll-y-contain p-4 premium-scrollbar">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 max-w-7xl mx-auto">
                {displayMatchups.map((matchup, index) => (
                  <div key={matchup.id}>
                    <VersusCard
                      matchup={matchup}
                      userVote={matchupUserVotes[matchup.id] || null}
                      tourVote={tourVoteFor(matchup.id)}
                      onVote={handleMatchupVote}
                      onRemoveVote={handleMatchupRemoveVote}
                      onFilterCategory={handleCategoryPillFilter}
                      categoryRaceMap={raceMap}
                      leaderboardCategories={leaderboardCats}
                      onNavigateToDetail={matchup.slug ? () => goMatchupDetail(matchup.slug!) : undefined}
                      onBrowseFullScreen={isMobile ? () => openSnapScroll("matchups", matchup.id, "browse-button") : undefined}
                      enableDiscussion
                      enableNeutralNudge={isMobile}
                      enableHoverNudge={!isMobile}
                      priority={index < 6}
                    />
                  </div>
                ))}
              </div>
              {displayMatchups.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  No matchups match your filter criteria.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {opinionPollsOverlayOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm overflow-hidden flex flex-col pb-[var(--safe-area-inset-bottom,_0px)]"
          >
            <ViewAllOverlayHeader
              onClose={closeOverlay}
              closeTestId="button-close-opinion-polls-overlay"
              backTestId="button-back-opinion-polls-overlay"
              className="flex items-center justify-between gap-2 px-4 pb-4 pt-[max(1rem,var(--safe-area-inset-top,_0px))] border-b border-cyan-500/20"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-cyan-500/15 dark:bg-cyan-500/10 flex shrink-0 items-center justify-center">
                  <ListChecks className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                </div>
                <h2 className="text-xl font-serif font-bold truncate">All Opinion Polls</h2>
              </div>
            </ViewAllOverlayHeader>
            
            <OverlayFilterBar
              value={globalCategoryFilter}
              onChange={(v) => setGlobalCategoryFilter(v as FilterCategory)}
              searchValue={opinionPollsSearchQuery}
              onSearchChange={setOpinionPollsSearchQuery}
              categories={opinionCategoryOptions}
              allValue="all"
              placeholder="Search..."
              testIdPrefix="overlay-opinion"
              variant="vote"
              user={user}
              onAuthRequired={handleAuthRequired}
            />
            
            <div ref={opinionPollsScrollRef} onScroll={(e) => saveOverlayScroll("opinion-polls", e.currentTarget.scrollTop)} className="flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 max-w-7xl mx-auto">
                {displayOpinionPolls.map((poll: any) => (
                  <OpinionPollCard
                    key={poll.id}
                    poll={poll}
                    onVote={handleOpinionVote}
                    onRemoveVote={removeOpinionVote}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    onNavigateToDetail={poll.slug ? () => goOpinionDetail(poll.slug) : undefined}
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("opinion", poll.id, "browse-button") : undefined}
                    enableDiscussion
                  />
                ))}
              </div>
              {displayOpinionPolls.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  No opinion polls match your filter criteria.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {ratingOverlayOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm overflow-hidden flex flex-col pb-[var(--safe-area-inset-bottom,_0px)]"
          >
            <ViewAllOverlayHeader
              onClose={closeOverlay}
              closeTestId="button-close-rating-overlay"
              backTestId="button-back-rating-overlay"
              className="flex items-center justify-between gap-2 px-4 pb-4 pt-[max(1rem,var(--safe-area-inset-top,_0px))] border-b border-cyan-500/20"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-cyan-500/15 dark:bg-cyan-500/10 flex shrink-0 items-center justify-center">
                  <ThumbsUp className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                </div>
                <h2 className="text-xl font-serif font-bold truncate">Overall Rating</h2>
              </div>
            </ViewAllOverlayHeader>
            
            <OverlayFilterBar
              value={globalCategoryFilter}
              onChange={(v) => setGlobalCategoryFilter(v as FilterCategory)}
              searchValue={ratingSearchQuery}
              onSearchChange={setRatingSearchQuery}
              categories={ratingCategoryOptions}
              allValue="all"
              placeholder="Search..."
              testIdPrefix="overlay-rating"
              variant="vote"
              user={user}
              onAuthRequired={handleAuthRequired}
            />
            
            <div ref={ratingScrollRef} onScroll={(e) => saveOverlayScroll("overall-rating", e.currentTarget.scrollTop)} className="flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 max-w-7xl mx-auto">
                {displayRatingCelebrities.map((person) => (
                  <OverallRatingCard 
                    key={person.id} 
                    person={person}
                    onVisitProfile={() => goPersonFromVote(person.id, "vote-rating")}
                    onFilterCategory={handleCategoryPillFilter}
                    categoryRaceMap={raceMap}
                    leaderboardCategories={leaderboardCats}
                    onBrowseFullScreen={isMobile ? () => openSnapScroll("rating", person.id, "browse-button") : undefined}
                    onRated={() => beginShapeHideExit(`rating:${person.id}`)}
                    onRateRolledBack={() => {
                      cancelHideExit(`rating:${person.id}`);
                      votedSession.clear(`rating:${person.id}`);
                    }}
                    enableDiscussion
                  />
                ))}
              </div>
              {displayRatingCelebrities.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  No celebrities match your filter criteria.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Snap Scroll Overlays (mobile only) */}
      {isMobile && (
        <>
          <VoteSnapScrollView
            open={snapScrollOpen && snapScrollSection === "matchups"}
            onClose={closeSnapScroll}
            sectionType="matchups"
            items={matchupSnapItems}
            initialItemId={snapScrollInitialId}
            initialCategoryAll={snapScrollStartOnAll}
            voteHubActiveSection={activeSection}
            listSearchQuery={matchupsSearchQuery}
            onSuggest={() => openSuggestModal(() => setMatchupSuggestOpen(true))}
            renderCard={(item, ctx) => {
              const m = matchups.find(x => x.id === item.id);
              if (!m) return null;
              return (
                <VersusCard
                  matchup={m}
                  priority={ctx.priority}
                  userVote={matchupUserVotes[m.id] || null}
                  tourVote={tourVoteFor(m.id)}
                  onVote={handleMatchupVote}
                  onRemoveVote={handleMatchupRemoveVote}
                  onFilterCategory={handleCategoryPillFilter}
                  categoryRaceMap={raceMap}
                  leaderboardCategories={leaderboardCats}
                  onNavigateToDetail={m.slug ? () => goMatchupDetail(m.slug!) : undefined}
                  categoryMenuDisabled
                />
              );
            }}
          />
          <VoteSnapScrollView
            open={snapScrollOpen && snapScrollSection === "sentiment"}
            onClose={closeSnapScroll}
            sectionType="sentiment"
            items={sentimentSnapItems}
            initialItemId={snapScrollInitialId}
            initialCategoryAll={snapScrollStartOnAll}
            voteHubActiveSection={activeSection}
            listSearchQuery={topicsSearchQuery}
            onSuggest={() => openSuggestModal(() => setStartPollModalOpen(true))}
            renderCard={(item, _ctx) => {
              const t = dbPolls.find((x: any) => x.id === item.id);
              if (!t) return null;
              return (
                <DiscourseCard
                  topic={t}
                  onVote={(choice) => handleDiscourseVote(t.id, choice)}
                  onFilterCategory={handleCategoryPillFilter}
                  categoryRaceMap={raceMap}
                  leaderboardCategories={leaderboardCats}
                  onNavigateToPollDetail={
                    sentimentPollVoteKey(t)
                      ? () => goSentimentDetail(sentimentPollVoteKey(t))
                      : undefined
                  }
                  categoryMenuDisabled
                />
              );
            }}
          />
          <VoteSnapScrollView
            open={snapScrollOpen && snapScrollSection === "opinion"}
            onClose={closeSnapScroll}
            sectionType="opinion"
            items={opinionSnapItems}
            initialItemId={snapScrollInitialId}
            initialCategoryAll={snapScrollStartOnAll}
            voteHubActiveSection={activeSection}
            listSearchQuery={opinionPollsSearchQuery}
            onSuggest={() => openSuggestModal(() => setOpinionSuggestOpen(true))}
            renderCard={(item, _ctx) => {
              const p = opinionPolls.find((x: any) => x.id === item.id);
              if (!p) return null;
              return (
                <OpinionPollCard
                  poll={p}
                  onVote={handleOpinionVote}
                  onRemoveVote={removeOpinionVote}
                  onFilterCategory={handleCategoryPillFilter}
                  categoryRaceMap={raceMap}
                  leaderboardCategories={leaderboardCats}
                  onNavigateToDetail={p.slug ? () => goOpinionDetail(p.slug) : undefined}
                  categoryMenuDisabled
                />
              );
            }}
          />
          <VoteSnapScrollView
            open={snapScrollOpen && snapScrollSection === "rating"}
            onClose={closeSnapScroll}
            sectionType="rating"
            commentMode="person"
            items={ratingSnapItems}
            initialItemId={snapScrollInitialId}
            initialCategoryAll={snapScrollStartOnAll}
            voteHubActiveSection={activeSection}
            listSearchQuery={ratingSearchQuery}
            onNavigateToPerson={(personId) => goPersonFromVote(personId, "vote-rating")}
            onSuggest={() => openSuggestModal(() => setCurateSuggestOpen(true))}
            renderCard={(item, _ctx) => {
              const person = ratingCelebrities.find((p: any) => p.id === item.id);
              if (!person) return null;
              return (
                <OverallRatingCard
                  person={person}
                  onVisitProfile={() => goPersonFromVote(person.id, "vote-rating")}
                  onFilterCategory={handleCategoryPillFilter}
                  categoryRaceMap={raceMap}
                  leaderboardCategories={leaderboardCats}
                  categoryMenuDisabled
                  onRated={() => beginShapeHideExit(`rating:${person.id}`)}
                  onRateRolledBack={() => {
                    cancelHideExit(`rating:${person.id}`);
                    votedSession.clear(`rating:${person.id}`);
                  }}
                />
              );
            }}
          />
          <VoteSnapScrollView
            open={snapScrollOpen && snapScrollSection === "induction"}
            onClose={closeSnapScroll}
            sectionType="induction"
            commentMode="none"
            items={inductionSnapItems}
            initialItemId={snapScrollInitialId}
            initialCategoryAll={snapScrollStartOnAll}
            voteHubActiveSection={activeSection}
            listSearchQuery={inductionSearchQuery}
            onNavigateToPerson={(personId) => goPersonFromVote(personId, "vote-induction")}
            onSuggest={() => openSuggestModal(() => setInductionSuggestOpen(true))}
            renderCard={(item, _ctx) => {
              const idx = enrichedCandidates.findIndex((c: any) => c.id === item.id);
              const candidate = idx >= 0 ? enrichedCandidates[idx] : null;
              if (!candidate) return null;
              return (
                <InductionCandidateCard
                  candidate={candidate}
                  rank={candidateRankById.get(candidate.id) ?? idx + 1}
                  maxVotes={maxVotes}
                  isVoted={inductionVotedSet.has(candidate.id)}
                  onToggleVote={handleToggleVote}
                  onXPGain={() => {}}
                  onFilterCategory={handleCategoryPillFilter}
                  categoryRaceMap={raceMap}
                  leaderboardCategories={leaderboardCats}
                  categoryDisplayLabel={registry.getDisplayLabel(candidate.category)}
                  categoryCanonicalId={registry.resolveCanonicalId(candidate.category)}
                  categoryMenuDisabled
                  onVisitProfile={
                    candidate.personId
                      ? () => goPersonFromVote(candidate.personId!, "vote-induction")
                      : undefined
                  }
                />
              );
            }}
          />
          <VoteSnapScrollView
            open={snapScrollOpen && snapScrollSection === "curate"}
            onClose={closeSnapScroll}
            sectionType="curate"
            commentMode="person"
            items={curateSnapItems}
            initialItemId={snapScrollInitialId}
            initialCategoryAll={snapScrollStartOnAll}
            voteHubActiveSection={activeSection}
            listSearchQuery={curateSearchQuery}
            onNavigateToPerson={(personId) => goPersonFromVote(personId, "vote-curate")}
            onSuggest={() => openSuggestModal(() => setCurateSuggestOpen(true))}
            renderCard={(item, _ctx) => {
              const person: CuratePerson = { id: item.id, name: item.title, category: item.category, imageUrl: null };
              return (
                <CurateProfileCardComponent
                  person={person}
                  onVote={() => {
                    setVoteOverlay((prev) => noteOptimisticVote(prev, `curate:${item.id}`, true));
                    beginShapeHideExit(`curate:${item.id}`);
                  }}
                  onComplete={() => {}}
                  onViewResults={() => {}}
                  onFilterCategory={handleCategoryPillFilter}
                  categoryRaceMap={raceMap}
                  leaderboardCategories={leaderboardCats}
                  categoryMenuDisabled
                  onVisitProfile={() => goPersonFromVote(person.id, "vote-curate")}
                />
              );
            }}
          />
        </>
      )}

      <SuggestionSentDialog
        open={suggestionSentXp != null}
        xp={suggestionSentXp ?? 0}
        onOpenChange={(open) => {
          if (!open) setSuggestionSentXp(null);
        }}
      />

      <QuickVoteHost
        surface="vote"
        activityFilter={
          user
            ? {
                value: myVotesFilter,
                count: eyeBadge.count,
                ownedCount: eyeBadge.ownedCount,
                onCycle: cycleMyVotesFilter,
                pulseTick: hidePulseTick,
              }
            : undefined
        }
      />
    </div>
    </VotedCardRetainProvider>
  );
}
