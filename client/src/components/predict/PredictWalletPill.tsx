import { Wallet } from "lucide-react";
import { VoxCurrencyHint } from "@/components/VoxCurrencyHint";
import { VoxText } from "@/components/VoxText";
import { formatVox } from "@/lib/currency";
import { cn } from "@/lib/utils";

type PredictTone = "weekly" | "world";

const TONE: Record<
  PredictTone,
  { shell: string; hover: string; icon: string }
> = {
  weekly: {
    shell:
      "border-blue-500/40 bg-blue-500/15 dark:border-blue-500/30 dark:bg-blue-500/10",
    hover: "hover:bg-blue-500/20 dark:hover:bg-blue-500/15",
    icon: "text-blue-700 dark:text-blue-500",
  },
  world: {
    shell:
      "border-violet-500/40 bg-violet-500/15 dark:border-violet-500/30 dark:bg-violet-500/10",
    hover: "hover:bg-violet-500/20 dark:hover:bg-violet-500/15",
    icon: "text-violet-700 dark:text-violet-500",
  },
};

const TONE_DESKTOP: Record<PredictTone, { shell: string; hover: string }> = {
  weekly: {
    shell:
      "border-blue-500/40 bg-blue-500/20 dark:border-blue-500/30 dark:bg-blue-500/15",
    hover: "hover:bg-blue-500/25 dark:hover:bg-blue-500/20",
  },
  world: {
    shell:
      "border-violet-500/40 bg-violet-500/20 dark:border-violet-500/30 dark:bg-violet-500/15",
    hover: "hover:bg-violet-500/25 dark:hover:bg-violet-500/20",
  },
};

/**
 * Predict wallet chip. The balance stays a link to credit history; the
 * info control is a sibling so it does not navigate. Header placement
 * drops the wallet glyph below 420px — the ∀ mark still identifies the
 * balance, and the row at 390px cannot also fit a second icon beside
 * the bell and avatar.
 */
export function PredictWalletPill({
  credits,
  tone,
  placement,
  onOpen,
}: {
  credits: number;
  tone: PredictTone;
  placement: "header" | "bar";
  onOpen: () => void;
}) {
  const inHeader = placement === "header";
  const palette = TONE[tone];
  const desktop = TONE_DESKTOP[tone];

  return (
    <div
      className={cn(
        "flex h-8 items-center rounded-md border",
        inHeader ? palette.shell : desktop.shell,
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        data-testid={inHeader ? "predict-mobile-credits-pill" : "predict-desktop-credits-pill"}
        className={cn(
          "flex h-full min-w-0 items-center gap-1.5 rounded-l-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          inHeader ? "pl-2 pr-0.5" : "pl-3 pr-1",
          inHeader ? palette.hover : desktop.hover,
        )}
      >
        <Wallet
          className={cn(
            "h-[14px] w-[14px] shrink-0",
            palette.icon,
            inHeader && "hidden min-[420px]:inline-block",
          )}
        />
        <span
          className={cn(
            "truncate font-mono font-bold",
            palette.icon,
            inHeader ? "text-sm" : "text-xs",
          )}
        >
          <VoxText text={formatVox(credits)} />
        </span>
      </button>
      <VoxCurrencyHint
        testId={inHeader ? "vox-currency-hint-header" : "vox-currency-hint-bar"}
        className={cn("mr-0.5", palette.icon)}
      />
    </div>
  );
}
