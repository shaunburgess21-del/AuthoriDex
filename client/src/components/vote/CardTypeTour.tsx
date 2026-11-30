import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EyeOff, Filter, ThumbsDown, ThumbsUp } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CARD_TOUR_PIN_ATTR,
  CARD_TOUR_ROLES,
  CARD_TOUR_TARGET_ATTR,
  CARD_TYPE_TOUR_SECTION_ID,
  cardTypeTourAnnouncement,
  cardTypeTourBackEnabled,
  cardTypeTourNextLabel,
  cardTypeTourPlan,
  pickTourCardIndex,
  placeAnchoredPanel,
  placeBubbleClearOfPanel,
  setCardTypeTourActive,
  subscribeCardTypeTour,
  takeCardTypeTourRequest,
  type CardTourRole,
  type CardTypeTourKind,
  type CardTypeTourStep,
  type TourCardBox,
} from "@/lib/cardTypeTour";
import { armTourClickShield } from "@/lib/tourClickShield";
import {
  isWelcomeTourActive,
  lockDocumentScroll,
  placeBubble,
  readSafeAreaInsets,
  waitForSettledNode,
  type RectBox,
} from "@/lib/welcomeTour";

/**
 * Short tour for the card type currently filtered on Vote.
 * Visual chrome matches the welcome tour. It never writes that tour's
 * storage, never auto-starts, and never calls a vote or comment action.
 * Comments and the category menu are inert previews painted by this overlay.
 */

const BUBBLE_HEIGHT_ESTIMATE = 176;
const COMMENTS_PANEL = { width: 240, height: 132 };
const CATEGORY_PANEL = { width: 224, height: 188 };

function bubbleWidthFor(viewportWidth: number): number {
  return viewportWidth >= 768 ? 320 : 304;
}

function usePrefersReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduce(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return reduce;
}

function toBox(node: HTMLElement | null): RectBox | null {
  if (!node) return null;
  const box = node.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return null;
  return { top: box.top, left: box.left, width: box.width, height: box.height };
}

function sameBox(a: RectBox | null, b: RectBox | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

/** One control inside the pinned card. Hidden copies of that card are skipped. */
function findTourTarget(root: ParentNode, role: CardTourRole): HTMLElement | null {
  const nodes = root.querySelectorAll<HTMLElement>(`[${CARD_TOUR_TARGET_ATTR}="${role}"]`);
  let fallback: HTMLElement | null = null;
  for (const node of nodes) {
    if (node.closest('[aria-hidden="true"]')) continue;
    const box = node.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) continue;
    if (!fallback) fallback = node;
    if (box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth) {
      return node;
    }
  }
  return fallback;
}

function clearTourCardPin(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>(`[${CARD_TOUR_PIN_ATTR}]`).forEach((node) => {
    node.removeAttribute(CARD_TOUR_PIN_ATTR);
  });
}

/** The first fully visible card below the sticky header. Later steps stay on it. */
function pinTourCard(section: HTMLElement): HTMLElement | null {
  clearTourCardPin(section);
  const slots = [...section.querySelectorAll<HTMLElement>(".hub-card-slot")];
  const boxes: TourCardBox[] = slots.map((node) => {
    if (node.closest('[aria-hidden="true"]')) {
      return { top: 0, bottom: 0, left: 0, right: 0 };
    }
    const box = node.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
  });
  const index = pickTourCardIndex(boxes, stickyChromeBottom(), window.innerWidth, window.innerHeight);
  const card = index == null ? null : slots[index] ?? null;
  if (card) card.setAttribute(CARD_TOUR_PIN_ATTR, "");
  return card;
}

/** Bottom of the site header plus the sticky Vote chip band. */
function stickyChromeBottom(): number {
  let bottom = 0;
  const header = document.querySelector("header");
  if (header instanceof HTMLElement) {
    bottom = Math.max(bottom, header.getBoundingClientRect().bottom);
  }
  const band = document.querySelector("[data-testid='vote-sticky-band']");
  if (band instanceof HTMLElement) {
    const box = band.getBoundingClientRect();
    if (box.height > 0 && box.bottom > 0) bottom = Math.max(bottom, box.bottom);
  }
  return Math.max(0, bottom);
}

function scrollClearOfChrome(node: HTMLElement, reduce: boolean): boolean {
  const limit = stickyChromeBottom() + 8;
  const rect = node.getBoundingClientRect();
  const viewBottom = window.innerHeight - 12;
  let delta = 0;
  if (rect.top < limit) delta = rect.top - limit;
  else if (rect.bottom > viewBottom) {
    const maxDelta = rect.top - limit;
    const need = rect.bottom - viewBottom;
    delta = Math.min(Math.max(0, maxDelta), need);
  }
  if (Math.abs(delta) < 2) return false;
  window.scrollTo({
    top: Math.max(0, window.scrollY + delta),
    behavior: reduce ? "auto" : "smooth",
  });
  return true;
}

function waitForScrollEnd(reduce: boolean): Promise<void> {
  if (reduce) {
    return new Promise((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener("scrollend", finish);
      window.clearTimeout(timer);
      resolve();
    };
    window.addEventListener("scrollend", finish);
    const timer = window.setTimeout(finish, 700);
  });
}

/** Catch the click that follows Skip or Done, so it cannot land on a vote control. */
function swallowTrailingPointer(): void {
  armTourClickShield();
}

function fitHole(
  rect: RectBox,
  insets: { top: number; right: number; bottom: number; left: number },
): { x: number; y: number; w: number; h: number } {
  const pad = 8;
  const margin = 8;
  let x = rect.left - pad;
  let y = rect.top - pad;
  let w = rect.width + pad * 2;
  let h = rect.height + pad * 2;
  const minX = insets.left + margin;
  const minY = insets.top + margin;
  const maxX = window.innerWidth - insets.right - margin;
  const maxY = window.innerHeight - insets.bottom - margin;
  if (x < minX) {
    w -= minX - x;
    x = minX;
  }
  if (y < minY) {
    h -= minY - y;
    y = minY;
  }
  if (x + w > maxX) w = maxX - x;
  if (y + h > maxY) h = maxY - y;
  return { x, y, w: Math.max(0, w), h: Math.max(0, h) };
}

interface RunningCardTour {
  kind: CardTypeTourKind;
  steps: readonly CardTypeTourStep[];
  index: number;
}

export function CardTypeTourHost() {
  const reduce = usePrefersReducedMotion();
  const [run, setRun] = useState<RunningCardTour | null>(null);
  const [spot, setSpot] = useState<{ id: string; box: RectBox | null } | null>(null);
  const [bubbleHeight, setBubbleHeight] = useState(BUBBLE_HEIGHT_ESTIMATE);
  const [panelHeight, setPanelHeight] = useState<number | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const start = () => {
      const kind = takeCardTypeTourRequest();
      if (!kind) return;
      if (isWelcomeTourActive()) {
        setCardTypeTourActive(false);
        return;
      }
      const section = document.getElementById(CARD_TYPE_TOUR_SECTION_ID[kind]);
      const card = section ? pinTourCard(section) : null;
      pinRef.current = card;
      const root = card ?? section;
      const available = CARD_TOUR_ROLES.filter(
        (role) => root != null && findTourTarget(root, role) != null,
      );
      setCardTypeTourActive(true);
      setRun({ kind, steps: cardTypeTourPlan(kind, available), index: 0 });
    };
    const unsubscribe = subscribeCardTypeTour(start);
    start();
    return () => {
      unsubscribe();
      setCardTypeTourActive(false);
    };
  }, []);

  useEffect(() => {
    return () => {
      pinRef.current = null;
      setCardTypeTourActive(false);
      if (typeof document !== "undefined") clearTourCardPin(document);
    };
  }, []);

  const open = run != null;
  useEffect(() => {
    if (!open) return;
    return lockDocumentScroll(document);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const block = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const root = document.querySelector("[data-card-type-tour-root]");
      if (root?.contains(target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("click", block, true);
    document.addEventListener("submit", block, true);
    document.addEventListener("pointerup", block, true);
    return () => {
      document.removeEventListener("click", block, true);
      document.removeEventListener("submit", block, true);
      document.removeEventListener("pointerup", block, true);
    };
  }, [open]);

  const step = run ? run.steps[run.index] ?? null : null;

  useEffect(() => {
    if (!run || !step || step.role === "empty") {
      setSpot(null);
      return;
    }
    const role = step.role;
    const sectionId = CARD_TYPE_TOUR_SECTION_ID[run.kind];
    let cancelled = false;
    let raf = 0;
    let ro: ResizeObserver | null = null;
    const measureNode = () => {
      const section = document.getElementById(sectionId);
      const pinned = pinRef.current?.isConnected
        ? pinRef.current
        : section?.querySelector<HTMLElement>(`[${CARD_TOUR_PIN_ATTR}]`) ?? null;
      if (pinned) pinRef.current = pinned;
      const root = pinned ?? section;
      return root ? findTourTarget(root, role) : null;
    };
    const publish = () => {
      const box = toBox(measureNode());
      setSpot((prev) => (prev?.id === step.id && sameBox(prev.box, box) ? prev : { id: step.id, box }));
    };
    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        if (!cancelled) publish();
      });
    };
    const stopListening = () => {
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      ro?.disconnect();
      ro = null;
    };
    const listen = () => {
      if (cancelled) return;
      window.addEventListener("resize", schedule);
      window.addEventListener("scroll", schedule, true);
      const node = measureNode();
      if (node && typeof ResizeObserver !== "undefined") {
        ro = new ResizeObserver(schedule);
        ro.observe(node);
      }
      if (cancelled) stopListening();
    };
    void (async () => {
      publish();
      listen();
      const node = measureNode();
      if (node && scrollClearOfChrome(node, reduce)) await waitForScrollEnd(reduce);
      if (cancelled) return;
      await waitForSettledNode(() => measureNode(), () => cancelled);
      if (cancelled) return;
      publish();
    })();
    return () => {
      cancelled = true;
      stopListening();
    };
  }, [reduce, run, step]);

  useEffect(() => {
    bubbleRef.current?.focus({ preventScroll: true });
  }, [step?.id]);

  const rect = spot && step && spot.id === step.id ? spot.box : null;
  // Keep the previous hole while the next control is measured, so the scrim
  // does not flash across the whole card between steps.
  const holeRect = rect ?? spot?.box ?? null;
  const showPanel = (step?.role === "comments" || step?.role === "category") && rect != null;
  const categoryName = (() => {
    if (!run || step?.role !== "category") return "this category";
    const section = document.getElementById(CARD_TYPE_TOUR_SECTION_ID[run.kind]);
    const pinned = pinRef.current?.isConnected
      ? pinRef.current
      : section?.querySelector<HTMLElement>(`[${CARD_TOUR_PIN_ATTR}]`) ?? null;
    const node = findTourTarget(pinned ?? section ?? document, "category");
    const text = node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
    return text || "this category";
  })();

  useLayoutEffect(() => {
    const node = panelRef.current;
    if (!node || !showPanel) {
      setPanelHeight(null);
      return;
    }
    const next = Math.ceil(node.getBoundingClientRect().height);
    setPanelHeight((prev) => (prev === next ? prev : next));
  }, [categoryName, rect, showPanel, step?.id]);

  useLayoutEffect(() => {
    const node = bubbleRef.current;
    if (!node || !step) return;
    const previous = node.style.height;
    node.style.height = "auto";
    const next = Math.ceil(node.getBoundingClientRect().height);
    node.style.height = previous;
    if (next > 0) setBubbleHeight((prev) => (prev === next ? prev : next));
  }, [step]);

  if (!run || !step) return null;

  const insets = readSafeAreaInsets(getComputedStyle(document.documentElement));
  const chromeBottom = stickyChromeBottom();
  const bubbleInsets = { ...insets, top: Math.max(insets.top, chromeBottom) };
  const estimate = step.role === "comments" ? COMMENTS_PANEL : CATEGORY_PANEL;
  const panel =
    showPanel && rect
      ? placeAnchoredPanel({
          anchor: rect,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          panelWidth: estimate.width,
          panelHeight: panelHeight ?? estimate.height,
          topInset: chromeBottom + 8,
          bottomInset: Math.max(8, insets.bottom),
        })
      : null;
  const avoid =
    panel != null
      ? { top: panel.top, left: panel.left, width: panel.width, height: panelHeight ?? estimate.height }
      : null;
  const draft = placeBubble({
    target: step.role === "empty" ? null : rect,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    bubbleWidth: bubbleWidthFor(window.innerWidth),
    bubbleHeight,
    insets: bubbleInsets,
    avoid,
  });
  const placement = {
    ...draft,
    top: placeBubbleClearOfPanel({
      bubble: { top: draft.top, left: draft.left, width: draft.width, height: bubbleHeight },
      panel: avoid,
      topInset: bubbleInsets.top,
      bottomInset: Math.max(72, insets.bottom + 64),
      viewportHeight: window.innerHeight,
    }),
  };
  const hole = holeRect && step.role !== "empty" ? fitHole(holeRect, insets) : null;
  const nextLabel = cardTypeTourNextLabel(run.index, run.steps.length);

  const close = () => {
    swallowTrailingPointer();
    pinRef.current = null;
    setCardTypeTourActive(false);
    if (typeof document !== "undefined") clearTourCardPin(document);
    setRun(null);
  };
  const onBack = () => {
    setRun((current) => {
      if (!current || !cardTypeTourBackEnabled(current.index)) return current;
      return { ...current, index: current.index - 1 };
    });
  };
  const onNext = () => {
    if (!run || run.index + 1 >= run.steps.length) {
      close();
      return;
    }
    setRun({ ...run, index: run.index + 1 });
  };

  return (
    <div
      className="fixed inset-0 z-[80]"
      data-testid="card-type-tour"
      data-card-type-tour-root=""
      data-card-type={run.kind}
    >
      <AnimatePresence>
        {hole ? (
          <motion.div
            key="scrim"
            className="pointer-events-none absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.22 }}
          >
            <svg className="h-full w-full" aria-hidden>
              <defs>
                <mask id="card-type-tour-cutout">
                  <rect width="100%" height="100%" fill="white" />
                  <rect x={hole.x} y={hole.y} width={hole.w} height={hole.h} rx="16" fill="black" />
                </mask>
              </defs>
              <rect
                width="100%"
                height="100%"
                mask="url(#card-type-tour-cutout)"
                className="fill-slate-950/60 dark:fill-black/70"
              />
            </svg>
            <div
              className="absolute rounded-2xl ring-2 ring-cyan-500/80 shadow-[0_0_0_6px_rgba(6,182,212,0.16)] dark:ring-cyan-300/80"
              style={{ top: hole.y, left: hole.x, width: hole.w, height: hole.h }}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      {panel ? (
        <div
          ref={panelRef}
          className="pointer-events-none fixed z-[85]"
          style={{ top: panel.top, left: panel.left, width: panel.width }}
        >
          {step.role === "comments" ? <CommentsPreview /> : <CategoryPreview label={categoryName} />}
        </div>
      ) : null}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {cardTypeTourAnnouncement(step)}
      </p>
      <div
        ref={bubbleRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="card-type-tour-title"
        aria-describedby="card-type-tour-body"
        tabIndex={-1}
        data-testid="card-type-tour-bubble"
        data-tour-allow-scroll=""
        data-side={placement.side}
        className="pointer-events-auto fixed z-[90] flex max-h-[calc(100dvh-var(--safe-area-inset-top,0px)-var(--safe-area-inset-bottom,0px)-1rem)] w-[304px] max-w-[calc(100vw-var(--safe-area-inset-left,0px)-var(--safe-area-inset-right,0px)-16px)] flex-col overflow-visible rounded-2xl border border-cyan-500/35 bg-popover p-3.5 text-popover-foreground shadow-xl outline-none md:w-[320px] dark:border-cyan-400/30"
        style={{
          top: `max(${placement.top}px, calc(var(--safe-area-inset-top, 0px) + 8px))`,
          left: `max(${placement.left}px, calc(var(--safe-area-inset-left, 0px) + 8px))`,
          width: placement.width,
          height: bubbleHeight === BUBBLE_HEIGHT_ESTIMATE ? undefined : bubbleHeight,
          maxWidth: "calc(100vw - var(--safe-area-inset-left, 0px) - var(--safe-area-inset-right, 0px) - 16px)",
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          close();
        }}
      >
        <h2 id="card-type-tour-title" className="text-sm font-semibold leading-snug text-foreground">
          {step.title}
        </h2>
        <p id="card-type-tour-body" className="mt-1 text-sm leading-snug text-muted-foreground">
          {step.body}
        </p>
        <p className="sr-only">{`Step ${run.index + 1} of ${run.steps.length}`}</p>
        <div className="mt-3 flex items-center justify-center gap-1.5" data-testid="card-type-tour-dots" aria-hidden="true">
          {run.steps.map((item, dot) => (
            <span
              key={item.id}
              className={cn(
                "h-1.5 rounded-full",
                dot === run.index ? "w-4 bg-cyan-600 dark:bg-cyan-300" : "w-1.5 bg-foreground/20",
              )}
            />
          ))}
        </div>
        <div className="mt-3 flex h-11 shrink-0 items-center gap-2">
          <button
            type="button"
            data-testid="card-type-tour-back"
            disabled={!cardTypeTourBackEnabled(run.index)}
            onClick={onBack}
            className="pointer-events-auto relative z-[91] inline-flex h-11 min-w-0 flex-1 items-center justify-center rounded-md border border-border bg-background px-2.5 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
          >
            Back
          </button>
          <button
            type="button"
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              close();
            }}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              close();
            }}
            data-testid="card-type-tour-skip"
            className="pointer-events-auto relative z-[91] inline-flex h-11 min-w-0 flex-1 items-center justify-center rounded-md border border-border bg-background px-2.5 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={onNext}
            data-testid="card-type-tour-next"
            className="inline-flex h-11 min-w-[6.25rem] shrink-0 items-center justify-center rounded-full bg-cyan-500 px-4 text-sm font-semibold text-white hover:bg-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {nextLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function CommentsPreview() {
  return (
    <div
      data-testid="card-type-tour-demo-comments"
      aria-hidden
      className="overflow-hidden rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl"
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
        Preview
      </p>
      <p className="mt-1 text-sm font-semibold leading-snug">Discussion</p>
      <p className="mt-1 text-xs leading-snug text-muted-foreground">The thread opens here. Nothing is posted.</p>
      <div className="mt-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        Add a comment
      </div>
    </div>
  );
}

function CategoryPreview({ label }: { label: string }) {
  const rows = [
    { icon: Filter, text: `Filter by ${label}` },
    { icon: ThumbsUp, text: "More like this" },
    { icon: ThumbsDown, text: "Less like this" },
    { icon: EyeOff, text: "Hide card" },
  ];
  return (
    <div
      data-testid="card-type-tour-demo-category"
      aria-hidden
      className="overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-xl"
    >
      <p className="px-3 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
        Preview
      </p>
      {rows.map((row) => (
        <div key={row.text} className="flex items-center gap-2.5 px-3 py-2.5 text-sm">
          <row.icon className="h-4 w-4 shrink-0 opacity-60" />
          <span className="truncate">{row.text}</span>
        </div>
      ))}
    </div>
  );
}
