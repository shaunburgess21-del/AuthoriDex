import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { InfoHint } from "@/components/InfoHint";
import { VoxMark } from "@/components/VoxMark";
import {
  VOX_DISCLOSURE_BANNER_TEXT,
  browserLocalStorage,
  persistVoxDisclosureDismissed,
  readVoxDisclosureDismissed,
} from "@/lib/voxDisclosure";
import { cn } from "@/lib/utils";

type Phase = "visible" | "closing" | "dismissed";

function initialPhase(): Phase {
  return readVoxDisclosureDismissed(browserLocalStorage()) ? "dismissed" : "visible";
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Predict-page currency note. Visibility is decided from localStorage
 * during the first render so a returning visitor never sees it flash.
 * Closing collapses the row instead of popping it out of the layout.
 */
export function VoxDisclosureBanner() {
  const [phase, setPhase] = useState<Phase>(initialPhase);

  useEffect(() => {
    if (phase !== "closing") return;
    const timer = window.setTimeout(() => setPhase("dismissed"), 240);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === "dismissed") return null;

  const dismiss = () => {
    persistVoxDisclosureDismissed(browserLocalStorage());
    if (prefersReducedMotion()) {
      setPhase("dismissed");
      return;
    }
    setPhase("closing");
  };

  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
        phase === "closing" ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
      )}
      data-testid="vox-disclosure-banner-slot"
    >
      <div className={cn("min-h-0", phase === "closing" ? "overflow-hidden" : "overflow-visible")}>
        <div className="container mx-auto max-w-7xl px-3 pb-2 pt-3 sm:px-4">
          <p
            className="relative mx-auto flex w-fit max-w-full items-center justify-center gap-1.5 rounded-full border border-border/70 bg-muted/50 py-1.5 pl-3 pr-11 text-center text-xs leading-snug text-muted-foreground"
            data-testid="vox-virtual-currency-note"
          >
            <VoxMark className="text-foreground/80" />
            <span className="min-w-0 text-pretty">{VOX_DISCLOSURE_BANNER_TEXT}</span>
            <InfoHint term="vox" side="bottom" />
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget.blur();
                dismiss();
              }}
              className="absolute right-0 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              aria-label="Dismiss virtual currency notice"
              data-testid="button-dismiss-vox-disclosure"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
