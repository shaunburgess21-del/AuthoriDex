import {
  ArrowLeftRight,
  ArrowUpDown,
  BarChart3,
  Camera,
  CheckCircle,
  Clock,
  Coins,
  Flame,
  Globe,
  LayoutGrid,
  ListChecks,
  Lock,
  MessageSquare,
  MousePointerClick,
  Scale,
  Sparkles,
  Swords,
  Target,
  ThumbsUp,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import type { StepModalStep, StepModalAccent } from "@/components/StepModal";
import { sentimentPollOptionsPhrase } from "@shared/lib/sentiment-poll-choice";

export type RulesStepConfig = {
  steps: StepModalStep[];
  ctaLabel: string;
  accent: StepModalAccent;
};

export const VOTE_RULES_STEPS: Record<string, RulesStepConfig> = {
  voice: {
    accent: "cyan",
    ctaLabel: "Start Voting →",
    steps: [
      {
        icon: <MessageSquare />,
        headline: "Voice Your Opinion",
        body: "Trending topics. Real debates. Vote on the issues everyone's talking about and see where the world stands.",
      },
      {
        icon: <ThumbsUp />,
        headline: sentimentPollOptionsPhrase(),
        body: "Read the topic, pick your stance, and watch the community results update in real time.",
      },
      {
        icon: <Zap />,
        headline: "Earn +20 XP Per Vote",
        body: "Every sentiment vote earns XP, up to 20 a day. Suggest a poll and earn bonus XP when it goes live.",
      },
    ],
  },
  matchups: {
    accent: "cyan",
    ctaLabel: "Pick a Side →",
    steps: [
      {
        icon: <Swords />,
        headline: "Head-to-Head Battles",
        body: "People, brands, ideas — anything goes. Pick the winner in quick 1v1 matchups.",
      },
      {
        icon: <MousePointerClick />,
        headline: "Tap to Vote",
        body: "Choose A or B. See instant results showing how your pick compares to everyone else.",
      },
      {
        icon: <Sparkles />,
        headline: "Earn +20 XP Per Vote",
        body: "Every matchup vote earns XP, up to 20 a day. Suggest your own matchups and earn a bonus when one goes live.",
      },
    ],
  },
  opinion: {
    accent: "cyan",
    ctaLabel: "Cast Your Vote →",
    steps: [
      {
        icon: <ListChecks />,
        headline: "Multiple Choice Polls",
        body: "Vote on polls with multiple options and choose the answer you agree with most.",
      },
      {
        icon: <BarChart3 />,
        headline: "See Live Results",
        body: "Watch votes roll in and see how the community is split across all options.",
      },
      {
        icon: <Sparkles />,
        headline: "Earn +20 XP Per Vote",
        body: "Every opinion-poll vote earns XP, up to 20 a day. Suggest a poll for the community.",
      },
    ],
  },
  rating: {
    accent: "cyan",
    ctaLabel: "Rate Now →",
    steps: [
      {
        icon: <ThumbsUp />,
        headline: "Rate Them 1 to 5",
        body: "How do you feel about each public figure? From Hate to Love — your call.",
      },
      {
        icon: <MousePointerClick />,
        headline: "Pick a Rating, Submit",
        body: "Select a rating from 1 (Hate) to 5 (Love) and submit your vote. Change it anytime.",
      },
      {
        icon: <TrendingUp />,
        headline: "Shape the Consensus",
        body: "Your vote updates the community rating in real time. See if the world agrees with you.",
      },
    ],
  },
  induction: {
    accent: "cyan",
    ctaLabel: "Vote Now →",
    steps: [
      {
        icon: <UserPlus />,
        headline: "Nominate the Next Star",
        body: "Vote for who should be added to the VoxDex leaderboard. You decide the roster.",
      },
      {
        icon: <Trophy />,
        headline: "Weekly Winner Gets In",
        body: "The #1 voted candidate each week gets inducted to the main leaderboard.",
      },
      {
        icon: <Zap />,
        headline: "Earn +20 XP Per Vote",
        body: "Each induction vote earns the same XP as other votes, up to 10 a day.",
      },
    ],
  },
  curate: {
    accent: "cyan",
    ctaLabel: "Start Curating →",
    steps: [
      {
        icon: <Camera />,
        headline: "Be the Art Director",
        body: "Choose the official profile photo for every celebrity on VoxDex.",
      },
      {
        icon: <ArrowLeftRight />,
        headline: "Tap to Choose",
        body: "Tap the photo you want featured. The community favorite becomes the profile image.",
      },
      {
        icon: <Sparkles />,
        headline: "Earn +20 XP Per Vote",
        body: "Your votes shape how every celebrity looks across the platform.",
      },
    ],
  },
  governance: {
    accent: "cyan",
    ctaLabel: "Let's Go →",
    steps: [
      {
        icon: <ThumbsUp />,
        headline: "Rate Every Figure",
        body: "Give each public figure an overall rating from 1 to 5 and shape the community approval score.",
      },
      {
        icon: <UserPlus />,
        headline: "Expand the Roster",
        body: "Vote in the Induction Queue to decide who deserves a spot on the leaderboard.",
      },
      {
        icon: <Camera />,
        headline: "Define the Look",
        body: "Use Curate Profile to choose the definitive image for every celebrity. You're the art director.",
      },
    ],
  },
};

export const PREDICT_RULES_STEPS: Record<string, RulesStepConfig> = {
  predictions: {
    accent: "violet",
    ctaLabel: "Start Predicting →",
    steps: [
      {
        icon: <TrendingUp />,
        headline: "Predict the Future",
        body: "Stake Vox on what you think will happen. Prove you know who the world is paying attention to.",
      },
      {
        icon: <Coins />,
        headline: "Stake Vox, Win More",
        body: "Every prediction costs Vox. Get it right and you win a share of the total Vox. Vox is virtual — no real money.",
      },
      {
        icon: <LayoutGrid />,
        headline: "Five Ways to Play",
        body: "Community Prize, Up or Down, Head-to-Head, Category Races, and World Markets. Each has different rules and rewards.",
      },
      {
        icon: <Trophy />,
        headline: "Climb the Leaderboard",
        body: "Your prediction P&L tracks your performance. The best predictors earn bragging rights.",
      },
    ],
  },
  community: {
    accent: "violet",
    ctaLabel: "Explore Markets →",
    steps: [
      {
        icon: <Globe />,
        headline: "Real-World Predictions",
        body: "Will it happen? Elections, acquisitions, viral moments — predict the outcome of verifiable global events.",
      },
      {
        icon: <CheckCircle />,
        headline: "Yes or No",
        body: "Each market has a clear outcome. Stake your Vox on what you believe will happen.",
      },
      {
        icon: <Scale />,
        headline: "Public Resolution",
        body: "Markets settle on definitive public information. Each winning share pays Ꝟ1 — cheaper shares pay multiples, and you can sell anytime before close.",
      },
    ],
  },
  jackpot: {
    accent: "amber",
    ctaLabel: "Enter the Community Prize →",
    steps: [
      {
        icon: <Target />,
        headline: "Guess the Exact Score",
        body: "Predict what a celebrity's Trend Score will be at Sunday close. Closest guess wins the total Vox.",
      },
      {
        icon: <Lock />,
        headline: "Your Number is Yours",
        body: "Every number can only be claimed by one person. First come, first served.",
      },
      {
        icon: <Coins />,
        headline: "Ꝟ100 Per Entry",
        body: "Each prediction costs Ꝟ100. Enter as many times as you want across different celebrities.",
      },
      {
        icon: <Clock />,
        headline: "Entries Close Friday",
        body: "All entries lock at Friday 23:59 UTC. The closest guess at Sunday close wins the total Vox.",
      },
    ],
  },
  updown: {
    accent: "violet",
    ctaLabel: "Make Your Call →",
    steps: [
      {
        icon: <ArrowUpDown />,
        headline: "Above or Below?",
        body: "A baseline score is locked each Monday. Predict whether the closing score on Sunday will finish above or below it.",
      },
      {
        icon: <TrendingUp />,
        headline: "Pick UP or DOWN",
        body: "UP wins if the score finishes above the baseline. DOWN wins if it finishes below. Exact tie = full refund.",
      },
      {
        icon: <Users />,
        headline: "Trade In and Out",
        body: "Each winning share pays Ꝟ1 at close. Cheaper shares pay multiples if your side wins — sell anytime before close to lock in profits or cut losses.",
      },
    ],
  },
  h2h: {
    accent: "violet",
    ctaLabel: "Pick a Winner →",
    steps: [
      {
        icon: <Swords />,
        headline: "Who Finishes Higher?",
        body: "Two celebrities, one week. Predict who will have the higher closing Trend Score on Sunday.",
      },
      {
        icon: <Target />,
        headline: "Closing Score Decides",
        body: "It's not about who gained more during the week. The final closing score determines the winner.",
      },
      {
        icon: <Trophy />,
        headline: "1 Credit Per Winning Share",
        body: "Each winning share pays Ꝟ1 at close. Cheaper shares pay bigger multiples if your side wins — sell anytime before close to lock in profits.",
      },
    ],
  },
  gainer: {
    accent: "violet",
    ctaLabel: "Spot the Climber →",
    steps: [
      {
        icon: <Flame />,
        headline: "Pick the Biggest Mover",
        body: "Who will have the highest percentage gain in their category this week? Find the momentum.",
      },
      {
        icon: <TrendingUp />,
        headline: "Percentage Gain Wins",
        body: "It's not about who's ranked highest — it's about who moves the most. Underdogs with big spikes beat frontrunners who barely move.",
      },
      {
        icon: <Sparkles />,
        headline: "Spot the Underdog",
        body: "Look for lower-ranked people with upward momentum. Their shares trade cheap, so a small name with a big week pays a multiple of what you put in.",
      },
    ],
  },
};
