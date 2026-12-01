import {
  Children,
  Fragment,
  forwardRef,
  isValidElement,
  useMemo,
  type ReactNode,
} from "react";
import { MobileCardCarousel, type CardSectionHandle } from "@/components/MobileCardCarousel";
import { profileSectionGridClass } from "@/lib/profileSectionGridClass";

export type { CardSectionHandle };

interface CardSectionProps {
  children: ReactNode;
  desktopLimit?: number;
  columns?: 2 | 3;
  gap?: string;
  testIdPrefix?: string;
  dotActiveColor?: string;
  /** When true (e.g. profile Vote tab), center 1–2 cards on desktop like PredictTab sections. Default off for Vote/Predict pages. */
  centerShortRows?: boolean;
  /** Optional Tailwind min-height class applied to each mobile slide wrapper. Anchors Swiper container height so following siblings (dots) don't shift between variable-height cards. */
  mobileSlideMinHeight?: string;
  /** Collapse Swiper height to the active slide (content-sized cards). Disables Virtual slides. */
  autoHeight?: boolean;
  /**
   * Keep every mobile slide as tall as the tallest card, and stretch each
   * card to that slide. Virtual slides are off so swiping cannot change the
   * height when a tall card leaves the window.
   */
  fillSlides?: boolean;
  /**
   * Keep this child in the desktop grid even when it sits past `desktopLimit`,
   * so a just-voted card can be scrolled back into view.
   */
  revealKey?: string | null;
}

function desktopChildKey(child: unknown, index: number): string {
  if (isValidElement(child) && child.key != null && child.key !== ".") {
    const key = String(child.key);
    if (key.startsWith(".$")) return key.slice(2);
    if (key.startsWith(".")) return key.slice(1);
    return key;
  }
  return `desktop-${index}`;
}

export const CardSection = forwardRef<CardSectionHandle, CardSectionProps>(function CardSection(
  {
    children,
    desktopLimit = 9,
    columns = 3,
    gap = "gap-5",
    testIdPrefix = "card-section",
    dotActiveColor = "bg-cyan-400",
    centerShortRows = false,
    mobileSlideMinHeight,
    autoHeight,
    fillSlides,
    revealKey,
  },
  ref,
) {
  const items = useMemo(() => Children.toArray(children).filter(Boolean), [children]);
  const desktopCount = useMemo(() => {
    if (!revealKey) return desktopLimit;
    const index = items.findIndex((item, itemIndex) => desktopChildKey(item, itemIndex) === revealKey);
    return index >= desktopLimit ? index + 1 : desktopLimit;
  }, [desktopLimit, items, revealKey]);
  const desktopItems = items.slice(0, desktopCount);

  if (items.length === 0) return null;

  const gridCols = columns === 2
    ? "md:grid-cols-2"
    : "md:grid-cols-2 lg:grid-cols-3";

  const n = desktopItems.length;
  const shortRowLayout = centerShortRows ? profileSectionGridClass(n) : null;

  return (
    <div data-testid={testIdPrefix}>
      {centerShortRows && shortRowLayout ? (
        <div className="hidden md:block w-full">
          <div className={shortRowLayout.container}>
            {desktopItems.map((item, i) => {
              const key = desktopChildKey(item, i);
              if (shortRowLayout.item) {
                return (
                  <div key={key} className={shortRowLayout.item}>
                    {item}
                  </div>
                );
              }
              return <Fragment key={key}>{item}</Fragment>;
            })}
          </div>
        </div>
      ) : (
        <div className={`hidden md:grid grid-cols-1 ${gridCols} ${gap}`}>
          {desktopItems}
        </div>
      )}

      <div className="md:hidden">
        <MobileCardCarousel
          ref={ref}
          items={items}
          testIdPrefix={testIdPrefix}
          dotActiveColor={dotActiveColor}
          mobileSlideMinHeight={mobileSlideMinHeight}
          autoHeight={autoHeight}
          fillSlides={fillSlides}
        />
      </div>
    </div>
  );
});
