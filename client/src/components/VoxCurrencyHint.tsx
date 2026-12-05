import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { tooltipSurfaceClass } from "@/components/ui/tooltip";
import { VOX_NO_CASH_VALUE_TEXT } from "@/lib/voxDisclosure";
import { cn } from "@/lib/utils";

/**
 * Tap/click disclosure beside a Vox balance. A popover (not a hover
 * tooltip) so touch, keyboard, and outside-tap all work the same way.
 * The trigger is a fixed square so opening it does not move the header.
 */
export function VoxCurrencyHint({
  testId = "vox-currency-hint",
  className,
}: {
  testId?: string;
  className?: string;
}) {
  return (
    <Popover modal={false}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-current",
            "hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
            "before:absolute before:-inset-1.5 before:content-['']",
            className,
          )}
          aria-label={VOX_NO_CASH_VALUE_TEXT}
          data-testid={testId}
        >
          <Info className="h-3.5 w-3.5 opacity-80" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        collisionPadding={12}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className={cn(
          tooltipSurfaceClass,
          "w-auto max-w-[220px] px-3 py-2 text-left text-xs font-normal normal-case leading-snug tracking-normal",
        )}
      >
        <p data-testid="vox-currency-hint-copy">{VOX_NO_CASH_VALUE_TEXT}</p>
      </PopoverContent>
    </Popover>
  );
}
