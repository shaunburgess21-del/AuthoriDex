import type { ComponentType, ReactNode, SVGProps } from "react";
import { Eye, Vote, TrendingUp } from "lucide-react";
import { hapticSelection } from "@/lib/haptic";

export interface ProfileTab {
  id: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  accent: string;
  /** Optional small count chip rendered after the label (e.g. live market count). */
  badge?: ReactNode;
}

interface ProfileTabsProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  /** When true (e.g. sticky bar), no bottom margin so content flows flush below */
  noBottomMargin?: boolean;
  /**
   * Optional override for the set of tabs. When omitted the component renders the
   * default "Overview / Vote / Predict" triplet used on celebrity profile pages.
   */
  tabs?: ProfileTab[];
  /**
   * `default` — full-width profile segment (raised active cell + accent underline).
   * `compact` — content-sized pill pair. The active tab is a deep fill of its
   * accent (World violet, Weekly blue) so the selected mode reads immediately.
   * Predict's World / Weekly switch uses this. Profile pages stay on `default`.
   */
  variant?: "default" | "compact";
}

type CompactTone = "violet" | "blue";

/**
 * Deep accent fills — darker than the muted track in both themes.
 * Light theme uses violet-900 / blue-900. Dark theme steps below the
 * muted track (18% L) so the selected cell is the dark one, with a light
 * tint of the same accent for the label, icon, and count.
 */
const COMPACT_ACTIVE: Record<CompactTone, { button: string; icon: string; badge: string }> = {
  violet: {
    button:
      "border-violet-800 bg-violet-900 text-violet-50 shadow-sm shadow-violet-900/25 hover:bg-violet-800 dark:border-violet-300/50 dark:bg-[hsl(263_46%_11%)] dark:text-violet-50 dark:shadow-none dark:hover:bg-[hsl(263_46%_15%)]",
    icon: "text-violet-100",
    badge: "bg-white/20 text-violet-50",
  },
  blue: {
    button:
      "border-blue-800 bg-blue-900 text-blue-50 shadow-sm shadow-blue-900/25 hover:bg-blue-800 dark:border-blue-300/50 dark:bg-[hsl(217_52%_12%)] dark:text-blue-50 dark:shadow-none dark:hover:bg-[hsl(217_52%_16%)]",
    icon: "text-blue-100",
    badge: "bg-white/20 text-blue-50",
  },
};

/** Idle cells stay on the lighter track, so the deep active fill is the darker cell in both themes. */
const COMPACT_IDLE_BUTTON =
  "border-transparent text-muted-foreground hover:bg-background/70 hover:text-foreground dark:hover:bg-background/40";

const COMPACT_IDLE: Record<CompactTone, { button: string; icon: string; badge: string }> = {
  violet: {
    button: COMPACT_IDLE_BUTTON,
    icon: "text-violet-700 dark:text-violet-300",
    badge: "bg-background/80 text-muted-foreground dark:bg-background/50",
  },
  blue: {
    button: COMPACT_IDLE_BUTTON,
    icon: "text-blue-700 dark:text-blue-300",
    badge: "bg-background/80 text-muted-foreground dark:bg-background/50",
  },
};

function compactTone(accent: string): CompactTone {
  const key = accent.trim().toLowerCase();
  if (key === "#3b82f6" || key === "#3c83f6") return "blue";
  return "violet";
}

export const DEFAULT_TABS: ProfileTab[] = [
  { id: "overview", label: "Overview", icon: Eye, accent: "#3C83F6" },
  { id: "vote", label: "Vote", icon: Vote, accent: "#22D3EE" },
  { id: "predict", label: "Predict", icon: TrendingUp, accent: "#8B5CF6" },
];

export function ProfileTabs({ activeTab, onTabChange, noBottomMargin, tabs, variant = "default" }: ProfileTabsProps) {
  const items = tabs ?? DEFAULT_TABS;
  const compact = variant === "compact";
  return (
    <div className={noBottomMargin ? "" : "mb-6"} data-testid="profile-tabs">
      <div
        className={
          compact
            ? "inline-flex max-w-full items-stretch gap-1 rounded-lg border border-border/70 bg-muted/60 p-1 dark:border-white/10 dark:bg-muted"
            : "flex items-center rounded-lg bg-muted/50 p-0.5 w-full overflow-hidden"
        }
      >
        {items.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          const tone = compact ? compactTone(tab.accent) : null;
          const compactStyle = tone ? (isActive ? COMPACT_ACTIVE[tone] : COMPACT_IDLE[tone]) : null;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                hapticSelection();
                onTabChange(tab.id);
              }}
              className={
                compact
                  ? `relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-3.5 ${compactStyle?.button ?? ""}`
                  : `relative flex items-center justify-center gap-2 flex-1 whitespace-nowrap px-2 sm:px-5 py-[13px] rounded-md text-[15px] font-medium transition-all ${
                      isActive
                        ? "bg-background shadow-sm text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`
              }
              data-testid={`tab-${tab.id}`}
            >
              {isActive && !compact && (
                <span
                  className="absolute bottom-0 left-1 right-1 h-[2px] rounded-full"
                  style={{ backgroundColor: tab.accent }}
                />
              )}
              <Icon
                className={compact ? `h-4 w-4 ${compactStyle?.icon ?? ""}` : "h-[18px] w-[18px]"}
                style={!compact && isActive ? { color: tab.accent } : undefined}
              />
              {tab.label}
              {tab.badge != null && (
                <span
                  className={
                    compact
                      ? `inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${compactStyle?.badge ?? ""}`
                      : `ml-0.5 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                          isActive ? "" : "bg-muted text-muted-foreground"
                        }`
                  }
                  style={
                    !compact && isActive
                      ? { backgroundColor: `${tab.accent}26`, color: tab.accent }
                      : undefined
                  }
                  data-testid={`tab-${tab.id}-badge`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
