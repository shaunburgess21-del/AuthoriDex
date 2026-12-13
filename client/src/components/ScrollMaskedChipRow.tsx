import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useDragScroll } from "@/hooks/use-drag-scroll";
import { useScrollHint } from "@/hooks/use-scroll-hint";
import { useScrollEdgeFade } from "@/hooks/useScrollEdgeFade";
import {
  chipRowEdge,
  completeChipMaskImage,
  completeChipWindow,
  scrollToNeighborChip,
  snapScrollToChipStart,
  type ChipBox,
} from "@/lib/completeChipWindow";
import { cn } from "@/lib/utils";

const PHONE_CHIP_QUERY = "(max-width: 767px)";

function usePhoneChipRow(): boolean {
  const [phone, setPhone] = useState(
    () => typeof window !== "undefined" && window.matchMedia(PHONE_CHIP_QUERY).matches,
  );

  useLayoutEffect(() => {
    const media = window.matchMedia(PHONE_CHIP_QUERY);
    const sync = () => setPhone(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return phone;
}

function readChipBoxes(el: HTMLElement): ChipBox[] {
  const base = el.getBoundingClientRect().left;
  const scrollLeft = el.scrollLeft;
  const boxes: ChipBox[] = [];
  for (const child of Array.from(el.children)) {
    if (!(child instanceof HTMLElement)) continue;
    const rect = child.getBoundingClientRect();
    const start = rect.left - base + scrollLeft;
    const end = rect.right - base + scrollLeft;
    if (end - start >= 1) boxes.push({ start, end });
  }
  return boxes;
}

export function ScrollMaskedChipRow({
  children,
  className = "",
  activeChipKey,
  reserveStartPadding = true,
  completeChips = false,
}: {
  children: ReactNode;
  className?: string;
  activeChipKey?: string;
  /**
   * When false, only reserve right-side space for the overflow chevron
   * (md:pr-9). Used when a control sits immediately left of this row
   * so chips aren't pushed away by left padding.
   */
  reserveStartPadding?: boolean;
  /**
   * Phones only (under 768px). Hide any chip that is not fully in view
   * and show the scroll chevrons, so a label is never cut to "Hea".
   * iPad and desktop keep the edge fade.
   */
  completeChips?: boolean;
}) {
  const dragScrollRef = useDragScroll<HTMLDivElement>();
  const phone = usePhoneChipRow();
  const phoneClip = completeChips && phone;
  useScrollHint(dragScrollRef, { enabled: !phoneClip });
  const { edge } = useScrollEdgeFade(dragScrollRef);
  const scrollState = edge === "both" ? "middle" : edge;
  const [clipMask, setClipMask] = useState<string | undefined>();

  useLayoutEffect(() => {
    if (!phoneClip) {
      setClipMask(undefined);
      return;
    }
    const el = dragScrollRef.current;
    if (!el) return;

    let frame = 0;
    let settleTimer = 0;
    let touching = false;

    const paint = () => {
      const chips = readChipBoxes(el);
      const edgeNow = chipRowEdge(el.scrollLeft, el.scrollWidth, el.clientWidth);
      const next = completeChipMaskImage(
        completeChipWindow(chips, el.clientWidth, el.scrollLeft, edgeNow),
      );
      setClipMask((prev) => (prev === next ? prev : next));
    };

    const settle = () => {
      if (touching) return;
      const chips = readChipBoxes(el);
      const next = snapScrollToChipStart(chips, el.scrollLeft, el.clientWidth, el.scrollWidth);
      if (Math.abs(next - el.scrollLeft) > 1) {
        el.scrollTo({ left: next, behavior: "auto" });
      }
    };

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 140);
    };

    const onPointerDown = () => {
      touching = true;
    };
    const onPointerUp = () => {
      touching = false;
    };

    paint();
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    el.addEventListener("scroll", schedule, { passive: true });
    el.addEventListener("scrollend", settle);
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerUp);

    const mutations = new MutationObserver(() => {
      for (const child of Array.from(el.children)) observer.observe(child);
      schedule();
    });
    mutations.observe(el, { childList: true });

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
      observer.disconnect();
      mutations.disconnect();
      el.removeEventListener("scroll", schedule);
      el.removeEventListener("scrollend", settle);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
    };
  }, [phoneClip]);

  useEffect(() => {
    if (!activeChipKey) return;
    const frameId = requestAnimationFrame(() => {
      const container = dragScrollRef.current;
      if (!container) return;
      const chip = container.querySelector<HTMLElement>(
        `[data-scroll-chip="${CSS.escape(activeChipKey)}"]`,
      );
      if (!chip) return;
      // Horizontal-only centering — scrollIntoView also scrolls the window vertically
      // when this row is off-screen (e.g. Curate section at the bottom of Vote page).
      const offset = chip.offsetLeft - container.clientWidth / 2 + chip.offsetWidth / 2;
      container.scrollTo({ left: Math.max(0, offset), behavior: "smooth" });
    });
    return () => cancelAnimationFrame(frameId);
  }, [activeChipKey]);

  const scrollByPage = useCallback((direction: -1 | 1) => {
    const el = dragScrollRef.current;
    if (!el) return;
    if (completeChips && window.matchMedia(PHONE_CHIP_QUERY).matches) {
      const chips = readChipBoxes(el);
      const edgeNow = chipRowEdge(el.scrollLeft, el.scrollWidth, el.clientWidth);
      const next = scrollToNeighborChip(
        chips,
        el.scrollLeft,
        el.clientWidth,
        el.scrollWidth,
        direction,
        edgeNow,
      );
      el.scrollTo({ left: next, behavior: "smooth" });
      return;
    }
    const amount = Math.max(120, Math.round(el.clientWidth * 0.8));
    el.scrollBy({ left: direction * amount, behavior: "smooth" });
  }, [completeChips]);

  const fadeClass =
    scrollState === "none"
      ? ""
      : scrollState === "start"
        ? "scroll-mask-right"
        : scrollState === "end"
          ? "scroll-mask-left"
          : "scroll-mask-both";

  // A hard clip replaces the 24px fade. Falling back to the fade when no
  // whole chip fits keeps a too-wide chip from disappearing entirely.
  const maskClass = phoneClip && clipMask ? "chip-clip-mask" : fadeClass;
  const clipStyle: CSSProperties | undefined =
    phoneClip && clipMask ? { ["--chip-clip-mask" as string]: clipMask } : undefined;

  const showLeft = scrollState === "middle" || scrollState === "end";
  const showRight = scrollState === "start" || scrollState === "middle";
  const chevronClass = cn(
    "absolute top-1/2 z-10 h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-border/70 bg-background/95 text-muted-foreground shadow-sm backdrop-blur-sm transition-colors hover:text-foreground",
    phoneClip ? "flex" : "hidden md:flex",
  );

  return (
    <div className={cn("relative min-w-0 max-w-full overflow-hidden", className)}>
      {showLeft && (
        <button
          type="button"
          aria-label="Scroll categories left"
          onClick={() => scrollByPage(-1)}
          className={cn(chevronClass, "left-0")}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
      {showRight && (
        <button
          type="button"
          aria-label="Scroll categories right"
          onClick={() => scrollByPage(1)}
          className={cn(chevronClass, "right-0")}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}
      <div
        ref={dragScrollRef}
        className={cn(
          "flex flex-nowrap items-center gap-2 overflow-x-auto scrollbar-hide",
          // Reserve space for desktop affordance buttons whenever the row overflows,
          // so chip positions don't jump as scroll state changes.
          scrollState !== "none" &&
            (reserveStartPadding ? "md:px-9" : "md:pr-9"),
          maskClass,
        )}
        style={clipStyle}
      >
        {children}
      </div>
    </div>
  );
}
