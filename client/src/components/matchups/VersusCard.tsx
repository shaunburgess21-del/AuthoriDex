import { type MouseEvent, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "wouter";
import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { InteractiveCategoryPill } from "@/components/InteractiveCategoryPill";
import { InteractiveVotedPill } from "@/components/InteractiveVotedPill";
import { CardImage } from "@/components/ui/card-image";
import { normalizeMarketCategory } from "@shared/constants";
import { CardCommentsFocusOverlay } from "@/components/comments/CardComments";
import { CardVoteCount, DiscussionButton } from "@/components/comments/DiscussionButton";
import { toast } from "sonner";
import { useMatchupNeutralNudge } from "@/hooks/useMatchupNeutralNudge";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  removeTrackedMatchupNeutralVote,
  trackMatchupNeutralVote,
} from "@/lib/matchup-neutral-nudge";
import { matchupShare } from "@/lib/share";
import { neutralShareLabel } from "@/lib/profile-rank-label";
import { getSentimentPollVotedPillStyle } from "@/lib/sentimentPollVoteDisplay";
import { VoteCardHeader } from "@/components/vote/VoteCardHeader";
import { CrowdLine, type CrowdLineShare } from "@/components/vote/CrowdLine";
import { matchupResultsVisible } from "@/lib/matchupResults";
import { practicePercentDataset, useTourPracticeOverlay, type PracticeVoteState } from "@/lib/welcomeTour";
import { choiceCrowdLine } from "@/lib/crowdLine";
import { cn } from "@/lib/utils";
import {
  MATCHUP_UNPICKED_CLASS,
  MatchupPickBadge,
  matchupPickedFrameClass,
  matchupPickedNameBarClass,
} from "@/components/matchups/matchupVoteChrome";

/** Matchup row shape for VersusCard (Vote page + profile Vote tab). */
export interface VersusCardMatchup {
  id: string;
  category: string;
  secondaryCategories?: readonly string[] | null;
  title: string;
  optionAText: string;
  optionAImage: string | null;
  optionAFallbackImage?: string | null;
  optionBText: string;
  optionBImage: string | null;
  optionBFallbackImage?: string | null;
  promptText?: string | null;
  isActive?: boolean;
  visibility?: string;
  featured?: boolean;
  slug: string | null;
  createdAt?: string;
  optionAVotes: number;
  optionBVotes: number;
  neutralVotes?: number;
  totalVotes: number;
  optionAPercent: number;
  optionBPercent: number;
  neutralPercent?: number;
  personAId?: string | null;
  personBId?: string | null;
  relatedPersonIds?: string[];
  commentCount?: number;
}

export function VersusCard({
  matchup,
  userVote,
  onVote,
  onRemoveVote,
  onFilterCategory,
  categoryRaceMap,
  leaderboardCategories,
  onNavigateToDetail,
  onBrowseFullScreen,
  enableDiscussion = false,
  priority = false,
  enableNeutralNudge = true,
  enableVsShimmer = true,
  enableHoverNudge = false,
  categoryMenuDisabled = false,
  showTypeCue = false,
  feedLayout = false,
  tourVote,
}: {
  matchup: VersusCardMatchup;
  userVote: string | null;
  onVote: (matchupId: string, option: "option_a" | "option_b" | "neutral", event?: MouseEvent) => void;
  onRemoveVote: (matchupId: string) => void;
  onFilterCategory: (category: string) => void;
  categoryRaceMap: Map<string, string>;
  leaderboardCategories?: Set<string>;
  onNavigateToDetail?: () => void;
  onBrowseFullScreen?: () => void;
  enableDiscussion?: boolean;
  /** Eagerly load this card's images (active/first visible card). */
  priority?: boolean;
  /** Disable morph/hesitation label (dense scroll lists like View All overlay). */
  enableNeutralNudge?: boolean;
  /** VS button shimmer pulse; enabled on View All even when morph/label are off. */
  enableVsShimmer?: boolean;
  /** Desktop hover Tie/bubble without scroll-based morph/hesitation (View All overlay). */
  enableHoverNudge?: boolean;
  /** Static category chip in snap view (no drawer menu). */
  categoryMenuDisabled?: boolean;
  /** Mixed All feed only: icon + "Head-to-head" between comments and the category pill. */
  showTypeCue?: boolean;
  /** Mixed All feed only: fill a fixed desktop row and pin the vote bar. */
  feedLayout?: boolean;
  /**
   * Ballot the welcome tour should trust. Omit to derive it from `userVote`.
   * `unknown` while GET /api/matchups/user-votes has not answered.
   */
  tourVote?: PracticeVoteState;
}) {
  const practiceOverlay = useTourPracticeOverlay(matchup.id);
  const shownVote = practiceOverlay ? null : userVote;
  const hasVoted = shownVote !== null;
  const crowd = choiceCrowdLine(
    [
      { key: "option_a", percent: matchup.optionAPercent },
      { key: "neutral", percent: matchup.neutralPercent ?? 0 },
      { key: "option_b", percent: matchup.optionBPercent },
    ],
    shownVote,
  );
  const crowdShare: CrowdLineShare | null =
    crowd && matchup.slug
      ? {
          headline: matchup.promptText?.trim() || matchup.title,
          percent: crowd.userPercent,
          path: `/vote/matchups/${encodeURIComponent(matchup.slug)}`,
          surface: "matchup",
        }
      : null;
  const showResults = matchupResultsVisible({
    userVote: shownVote,
    isActive: matchup.isActive,
    visibility: matchup.visibility,
  });
  const votedA = shownVote === "option_a";
  const votedB = shownVote === "option_b";
  const votedNeutral = shownVote === "neutral";
  const tourVoteAttr: PracticeVoteState =
    tourVote ?? (userVote != null && userVote !== "" ? "voted" : "unvoted");
  const [discussionOpen, setDiscussionOpen] = useState(false);
  const showDiscussion = enableDiscussion && !!matchup.slug;
  const isMobile = useIsMobile();
  const neutralEducationUi = enableNeutralNudge || enableHoverNudge;
  const neutralNudge = useMatchupNeutralNudge(matchup.id, hasVoted, {
    morph: enableNeutralNudge,
    hesitation: enableNeutralNudge,
    shimmer: enableVsShimmer,
    hoverNudge: enableHoverNudge,
    isMobile,
  });
  const footerBarClass = enableNeutralNudge
    ? "bg-muted/60 dark:bg-[#090B11] backdrop-blur-sm"
    : "bg-muted/60 dark:bg-[#090B11]";
  const vsButtonClassName = `relative h-14 w-14 overflow-hidden rounded-full border-2 flex items-center justify-center shadow-lg transition-all duration-300 ${
    votedNeutral
      ? "bg-gradient-to-br from-slate-500 to-slate-600 dark:from-slate-500 dark:to-slate-600 border-slate-400 dark:border-slate-400 ring-2 ring-slate-400/40 dark:ring-slate-400/40"
      : "bg-gradient-to-br from-muted to-card dark:from-slate-700 dark:to-slate-900 border-border dark:border-slate-500 hover:border-slate-400 dark:hover:border-slate-400 hover:ring-2 hover:ring-slate-300/30 cursor-pointer"
  }`;
  const handleNeutralVote = (e: MouseEvent<HTMLButtonElement>) => {
    if (votedNeutral) return;
    trackMatchupNeutralVote(matchup.id, "neutral");
    onVote(matchup.id, "neutral", e);
  };

  const headerLeading = showDiscussion ? (
    <DiscussionButton
      count={matchup.commentCount}
      onClick={() => setDiscussionOpen(true)}
      testId={`button-discussion-matchup-${matchup.id}`}
    />
  ) : (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Users className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
      <span className={hasVoted ? "" : "text-slate-600"}>
        {hasVoted ? `${matchup.totalVotes.toLocaleString("en-US")} votes` : "Votes"}
      </span>
    </div>
  );

  const categoryPill = (
    <InteractiveCategoryPill
      category={matchup.category}
      onFilter={() => onFilterCategory(matchup.category)}
      raceMarketId={categoryRaceMap.get(normalizeMarketCategory(matchup.category)) ?? undefined}
      leaderboardCategories={leaderboardCategories}
      detailHref={matchup.slug ? `/vote/matchups/${matchup.slug}` : undefined}
      detailOnNavigate={onNavigateToDetail}
      detailLabel="View Matchup Details"
      onBrowseFullScreen={onBrowseFullScreen}
      share={
        matchup.slug
          ? matchupShare(matchup.slug, matchup.promptText?.trim() || matchup.title)
          : undefined
      }
      reactionTarget={{ surfaceType: "matchup", targetId: String(matchup.id) }}
      menuDisabled={categoryMenuDisabled}
      size="pollCard"
      data-testid={`badge-matchup-${matchup.id}`}
    />
  );

  return (
    <div
      ref={neutralNudge.cardRef}
      data-welcome-tour-h2h=""
      data-matchup-id={matchup.id}
      data-tour-vote={tourVoteAttr}
      data-tour-practice-overlay={practiceOverlay ? "true" : undefined}
      data-option-a-text={matchup.optionAText}
      data-option-b-text={matchup.optionBText}
      {...(practicePercentDataset(matchup.optionAPercent, matchup.optionBPercent) ?? {})}
      className={`hub-card-slot relative ${feedLayout ? "h-full md:min-h-0" : showResults ? "h-full" : "h-auto"}`}
    >
      <Card className={`hub-card-hover lb-row-neutral relative bg-card dark:bg-[#11151D] shadow-sm dark:shadow-none md:shadow-sm flex flex-col rounded-[12px] md:rounded-xl ${feedLayout ? "h-auto min-h-[390px] md:h-full md:min-h-0 md:overflow-hidden" : showResults ? "h-full min-h-[390px] md:min-h-0" : "h-auto md:min-h-0"}`}>
        <div className="hub-card-surface absolute inset-0 bg-gradient-to-r from-cyan-500/5 via-transparent to-sky-600/5 rounded-lg md:rounded-xl" />

        <div className={`relative pt-4 ${hasVoted ? "pb-4 max-md:pb-2.5 md:pb-[10px]" : showResults ? "pb-4" : "pb-3"} flex flex-col ${showResults || feedLayout ? "flex-1" : ""}`}>
          {showTypeCue ? (
            <VoteCardHeader
              className="px-4"
              kind="matchup"
              leading={headerLeading}
              trailing={categoryPill}
            />
          ) : (
            <>
              <div className="absolute top-3 right-3 z-10">{categoryPill}</div>
              <div className="flex items-center mb-3 gap-2 px-4">{headerLeading}</div>
            </>
          )}

          <div className={`rounded-t-lg border border-border/40 dark:border-slate-700/30 border-b-0 ${footerBarClass} px-4 py-2 text-center mb-0 mt-[5px]`}>
            {matchup.slug && onNavigateToDetail ? (
              <button
                type="button"
                onClick={onNavigateToDetail}
                className="text-sm font-semibold transition-colors text-foreground/80 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400"
                data-testid={`link-matchup-${matchup.id}`}
              >
                {matchup.promptText || "Who do you prefer?"}
              </button>
            ) : matchup.slug ? (
              <Link
                href={`/vote/matchups/${matchup.slug}`}
                className="text-sm font-semibold transition-colors text-foreground/80 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400"
                data-testid={`link-matchup-${matchup.id}`}
              >
                {matchup.promptText || "Who do you prefer?"}
              </Link>
            ) : (
              <span className="text-sm font-semibold text-foreground/80 dark:text-slate-300">
                {matchup.promptText || "Who do you prefer?"}
              </span>
            )}
          </div>

          <div className={`relative ${feedLayout ? "flex min-h-0 flex-1 flex-col" : ""}`}>
            <div className={`flex items-stretch gap-0 ${feedLayout ? "min-h-0 flex-1" : ""}`} data-card-tour="vote">
            <button
              type="button"
              aria-pressed={votedA}
              onClick={(e) => {
                if (votedA) return;
                trackMatchupNeutralVote(matchup.id, "option_a");
                onVote(matchup.id, "option_a", e);
              }}
              className={cn(
                "relative z-0 flex flex-1 cursor-pointer flex-col rounded-none border transition-all duration-300 motion-reduce:transition-none",
                hasVoted
                  ? votedA
                    ? matchupPickedFrameClass("a")
                    : cn(
                        "border-border/40 dark:border-slate-700/30 hover:border-foreground/30 dark:hover:border-slate-400/40",
                        MATCHUP_UNPICKED_CLASS,
                      )
                  : "border-border/50 dark:border-slate-700/50 hover:border-foreground/30 dark:hover:border-slate-400/50",
              )}
              data-testid={`button-vote-a-${matchup.id}`}
            >
              <div className={cn("relative overflow-hidden", feedLayout && "min-h-[9rem] flex-1")} style={feedLayout ? undefined : { minHeight: "222px" }}>
                {matchup.optionAImage ? (
                  <div className="absolute inset-0">
                    <CardImage
                      src={matchup.optionAImage}
                      alt={matchup.optionAText}
                      priority={priority}
                      width={400}
                      fallbackSrc={matchup.optionAFallbackImage}
                    />
                  </div>
                ) : (
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${hasVoted && votedA ? "from-blue-100 via-blue-50 to-card dark:from-blue-600/30 dark:via-slate-800 dark:to-slate-900" : "from-muted via-muted/80 to-card dark:from-slate-700 dark:via-slate-800 dark:to-slate-900"}`}
                  />
                )}
                {votedA ? (
                  <MatchupPickBadge side="a" testId={`badge-matchup-pick-a-${matchup.id}`} />
                ) : null}
              </div>
              <div className={cn(
                "border-t px-2 py-2 text-center",
                votedA
                  ? matchupPickedNameBarClass("a")
                  : cn(footerBarClass, "border-border/40 dark:border-slate-700/30"),
              )}>
                <span className={`font-semibold text-sm truncate block ${votedA ? "text-blue-600 dark:text-blue-400" : "text-foreground"}`}>
                  {matchup.optionAText}
                </span>
              </div>
            </button>

            <button
              type="button"
              aria-pressed={votedB}
              onClick={(e) => {
                if (votedB) return;
                trackMatchupNeutralVote(matchup.id, "option_b");
                onVote(matchup.id, "option_b", e);
              }}
              className={cn(
                "relative z-0 flex flex-1 cursor-pointer flex-col rounded-none border transition-all duration-300 motion-reduce:transition-none",
                hasVoted
                  ? votedB
                    ? matchupPickedFrameClass("b")
                    : cn(
                        "border-border/40 dark:border-slate-700/30 hover:border-foreground/30 dark:hover:border-slate-400/40",
                        MATCHUP_UNPICKED_CLASS,
                      )
                  : "border-border/50 dark:border-slate-700/50 hover:border-foreground/30 dark:hover:border-slate-400/50",
              )}
              data-testid={`button-vote-b-${matchup.id}`}
            >
              <div className={cn("relative overflow-hidden", feedLayout && "min-h-[9rem] flex-1")} style={feedLayout ? undefined : { minHeight: "222px" }}>
                {matchup.optionBImage ? (
                  <div className="absolute inset-0">
                    <CardImage
                      src={matchup.optionBImage}
                      alt={matchup.optionBText}
                      priority={priority}
                      width={400}
                      fallbackSrc={matchup.optionBFallbackImage}
                    />
                  </div>
                ) : (
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${hasVoted && votedB ? "from-amber-100 via-amber-50 to-card dark:from-amber-700/30 dark:via-slate-800 dark:to-slate-900" : "from-muted via-muted/80 to-card dark:from-slate-700 dark:via-slate-800 dark:to-slate-900"}`}
                  />
                )}
                {votedB ? (
                  <MatchupPickBadge side="b" testId={`badge-matchup-pick-b-${matchup.id}`} />
                ) : null}
              </div>
              <div className={cn(
                "border-t px-2 py-2 text-center",
                votedB
                  ? matchupPickedNameBarClass("b")
                  : cn(footerBarClass, "border-border/40 dark:border-slate-700/30"),
              )}>
                <span className={`font-semibold text-sm truncate block ${votedB ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>
                  {matchup.optionBText}
                </span>
              </div>
            </button>
            </div>

            <div className="pointer-events-none absolute inset-0 z-20 isolate">
            <div className="pointer-events-auto absolute left-1/2 top-[calc(50%-18px)] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1">
              {enableVsShimmer || neutralEducationUi ? (
                <>
                  {neutralEducationUi && (
                    <AnimatePresence>
                      {neutralNudge.showHesitationLabel && !hasVoted && (
                        <motion.div
                          data-vs-hesitation=""
                          initial={neutralNudge.prefersReducedMotion ? false : { opacity: 0, x: "-50%", y: 4, scale: 0.96 }}
                          animate={neutralNudge.prefersReducedMotion ? { opacity: 1, x: "-50%" } : { opacity: 1, x: "-50%", y: 0, scale: 1 }}
                          exit={neutralNudge.prefersReducedMotion ? { opacity: 0, x: "-50%" } : { opacity: 0, x: "-50%", y: 4, scale: 0.96 }}
                          transition={{ duration: neutralNudge.prefersReducedMotion ? 0 : 0.18, ease: "easeOut" }}
                          className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 w-max max-w-[210px] rounded-full border border-slate-300/70 bg-card/95 px-2.5 py-1 text-center text-[11px] font-medium leading-tight text-slate-600 shadow-lg backdrop-blur-sm dark:border-slate-600/70 dark:bg-slate-900/95 dark:text-slate-300"
                        >
                          Can't decide? Tap VS to stay neutral
                        </motion.div>
                      )}
                    </AnimatePresence>
                  )}
                  <motion.button
                    type="button"
                    onClick={handleNeutralVote}
                    aria-label="Vote neutral"
                    title="Vote neutral"
                    data-testid={`button-vote-neutral-${matchup.id}`}
                    animate={
                      neutralNudge.showVsShimmer && !neutralNudge.prefersReducedMotion
                        ? {
                            scale: [1, 1.06, 1],
                            boxShadow: [
                              "0 10px 18px rgba(15, 23, 42, 0.22)",
                              "0 0 0 5px rgba(148, 163, 184, 0.28)",
                              "0 10px 18px rgba(15, 23, 42, 0.22)",
                            ],
                          }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className={vsButtonClassName}
                  >
                    <AnimatePresence>
                      {neutralNudge.showVsShimmer && !neutralNudge.prefersReducedMotion && (
                        <motion.span
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                          initial={{ x: "-140%" }}
                          animate={{ x: "260%" }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.75, ease: "easeOut" }}
                        />
                      )}
                    </AnimatePresence>
                    <span className={`relative z-10 inline-flex min-w-8 items-center justify-center text-sm md:text-base font-bold ${votedNeutral ? "text-white" : "text-foreground dark:text-slate-200"}`}>
                      {neutralEducationUi ? (
                        <AnimatePresence mode="wait" initial={false}>
                          {neutralNudge.showMorph ? (
                            <motion.span
                              key="tie"
                              initial={{ opacity: 0, scale: 0.92 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.92 }}
                              transition={{ duration: 0.18, ease: "easeOut" }}
                            >
                              Tie?
                            </motion.span>
                          ) : (
                            <motion.span
                              key="vs"
                              initial={{ opacity: 0, scale: 0.92 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.92 }}
                              transition={{ duration: 0.18, ease: "easeOut" }}
                            >
                              VS
                            </motion.span>
                          )}
                        </AnimatePresence>
                      ) : (
                        "VS"
                      )}
                    </span>
                  </motion.button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleNeutralVote}
                  aria-label="Vote neutral"
                  title="Vote neutral"
                  data-testid={`button-vote-neutral-${matchup.id}`}
                  className={vsButtonClassName}
                >
                  <span className={`relative z-10 inline-flex min-w-8 items-center justify-center text-sm md:text-base font-bold ${votedNeutral ? "text-white" : "text-foreground dark:text-slate-200"}`}>
                    VS
                  </span>
                </button>
              )}
              {votedNeutral && (
                <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 bg-card dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded px-1 py-px leading-none whitespace-nowrap shadow-sm">
                  Your pick
                </span>
              )}
            </div>
            </div>
          </div>

          {showResults ? (
          <div className="mt-auto shrink-0 pt-3 px-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-lg font-bold ${votedA ? "text-blue-600 dark:text-blue-400" : "text-muted-foreground dark:text-slate-400"}`}
                  >
                    {matchup.optionAPercent}%
                  </span>
                  {hasVoted && votedA && (
                    <Badge variant="outline" className="text-[10px] border-blue-500/50 dark:border-blue-500/40 text-blue-600 dark:text-blue-400 px-1.5 py-0">
                      Your pick
                    </Badge>
                  )}
                </div>
                {hasVoted && (matchup.neutralVotes ?? 0) > 0 && (
                  <span
                    className={`text-xs font-semibold ${votedNeutral ? "text-slate-600 dark:text-slate-300" : "text-muted-foreground dark:text-slate-500"}`}
                    data-testid={`text-neutral-share-${matchup.id}`}
                    title="Neutral is the share of votes that picked neither side."
                  >
                    {neutralShareLabel(matchup.neutralPercent ?? 0)}
                  </span>
                )}
                <div className="flex items-center gap-1.5">
                  {hasVoted && votedB && (
                    <Badge variant="outline" className="text-[10px] border-amber-500/50 dark:border-amber-500/40 text-amber-600 dark:text-amber-400 px-1.5 py-0">
                      Your pick
                    </Badge>
                  )}
                  <span
                    className={`text-lg font-bold ${votedB ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground dark:text-slate-400"}`}
                  >
                    {matchup.optionBPercent}%
                  </span>
                </div>
              </div>
              <div className="h-2.5 rounded-full overflow-hidden flex bg-muted dark:bg-slate-700/50">
                <div className="h-full bg-gradient-to-r from-blue-600 to-blue-400" style={{ width: `${matchup.optionAPercent}%` }} />
                {(matchup.neutralVotes ?? 0) > 0 && (
                  <div className="h-full bg-slate-400 dark:bg-slate-500" style={{ width: `${matchup.neutralPercent ?? 0}%` }} />
                )}
                <div className="h-full bg-gradient-to-r from-amber-500 to-amber-600" style={{ width: `${matchup.optionBPercent}%` }} />
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <span className={`text-[11px] font-medium ${votedA ? "text-blue-600 dark:text-blue-400" : hasVoted ? "text-slate-500" : "text-slate-600"}`}>
                  {matchup.optionAText}
                </span>
                <span className={`text-[11px] font-medium ${votedB ? "text-amber-600 dark:text-amber-400" : hasVoted ? "text-slate-500" : "text-slate-600"}`}>
                  {matchup.optionBText}
                </span>
              </div>
              {hasVoted ? (
                <CrowdLine
                  text={crowd?.text ?? null}
                  share={crowdShare}
                  testId={`crowd-line-matchup-${matchup.id}`}
                />
              ) : null}
            </div>
          </div>
          ) : null}

          {hasVoted ? (
          <div className="px-4 mt-2 min-h-7 flex items-center">
              <div className="flex items-center gap-2 w-full">
                <div className="flex-1 min-w-0 flex items-center">
                  {showDiscussion ? (
                    <CardVoteCount count={matchup.totalVotes} testId={`text-votes-matchup-${matchup.id}`} />
                  ) : null}
                </div>
                <div className="flex-1 min-w-0 flex items-center justify-center">
                  {matchup.slug && onNavigateToDetail ? (
                    <button
                      type="button"
                      onClick={onNavigateToDetail}
                      className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline truncate"
                      data-testid={`button-view-details-${matchup.id}`}
                    >
                      View details
                    </button>
                  ) : matchup.slug ? (
                    <Link
                      href={`/vote/matchups/${matchup.slug}`}
                      className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline truncate"
                      data-testid={`button-view-details-${matchup.id}`}
                    >
                      View details
                    </Link>
                  ) : null}
                </div>
                <div className="flex-1 min-w-0 flex items-center justify-end">
                  <InteractiveVotedPill
                    label={votedA ? matchup.optionAText : votedB ? matchup.optionBText : "Neutral"}
                    onChangeVote={() => toast("Tap another option to change your vote")}
                    onRemoveVote={() => {
                      removeTrackedMatchupNeutralVote(matchup.id);
                      onRemoveVote(matchup.id);
                    }}
                    pillClassName={
                      votedA
                        ? "border-blue-500/50 dark:border-blue-500/40 text-blue-600 dark:text-blue-400"
                        : votedB
                          ? "border-amber-500/50 dark:border-amber-500/40 text-amber-600 dark:text-amber-400"
                          : undefined
                    }
                    pillStyle={votedNeutral ? getSentimentPollVotedPillStyle("neutral") : undefined}
                    data-testid={`badge-voted-matchup-${matchup.id}`}
                  />
                </div>
              </div>
          </div>
          ) : null}
        </div>
      </Card>
      {showDiscussion && matchup.slug ? (
        <CardCommentsFocusOverlay
          open={discussionOpen}
          onClose={() => setDiscussionOpen(false)}
          entityType="matchup"
          slug={matchup.slug}
          contextTitle={matchup.title}
        />
      ) : null}
    </div>
  );
}
