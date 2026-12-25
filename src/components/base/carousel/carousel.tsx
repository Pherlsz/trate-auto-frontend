"use client";

// BoardUI Free, MIT (../BOARDUI-LICENSE.md). Revision 8190cb4318307e7c3ed193e2a6bc6c18fcc73517.
// Local changes: PT-BR labels, indexed navigation, focus management and touch targets.
import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { useDirection } from "@/components/foundations/direction/direction";
import { cx } from "@/utils/cx";

// Inlined from utils/scroll-direction.ts at the same revision.
function inlineScrollOffset(scrollLeft: number, direction: "ltr" | "rtl"): number {
  return Math.max(0, direction === "rtl" ? -scrollLeft : scrollLeft);
}

function scrollOffsetForItem(
  track: DOMRect,
  item: DOMRect,
  scrollLeft: number,
  direction: "ltr" | "rtl",
  align: "start" | "center" = "start",
): number {
  if (align === "center") return scrollLeft + (item.left + item.right - track.left - track.right) / 2;
  return scrollLeft + (direction === "rtl" ? item.right - track.right : item.left - track.left);
}

export interface CarouselApi {
  goTo(index: number): void;
}

/**
 * Gallery carousel: a horizontal run of cards you slide through.
 *
 * Built on native scrolling with CSS scroll-snap rather than a transformed
 * track. That is the whole design decision, and it buys a lot: touch swipe,
 * trackpad gestures, momentum, and keyboard scrolling all work without a line
 * of JavaScript, and the browser handles sub-pixel positioning better than a
 * translate ever does. JS is only here to answer three questions the DOM will
 * not answer on its own — which card is showing, and whether either end has
 * been reached.
 *
 * Positions are read from each item's viewport bounds instead of being computed
 * from a card width, so items of different widths, responsive widths, or a
 * changed gap all keep working without the maths going stale.
 *
 * Follows the APG carousel pattern for naming: the region is a labelled group
 * that announces itself as a carousel, each item announces its position, and
 * the controls are real buttons that disable at the ends.
 */

export interface CarouselProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onScroll"> {
  children: ReactNode;
  /** Names the carousel for assistive tech. */
  "aria-label": string;
  /** Prev/next buttons above the track. */
  showArrows?: boolean;
  /** Position indicator below the track. */
  showDots?: boolean;
  /** Where a card comes to rest when it snaps. */
  align?: "start" | "center";
  /** Gap between cards, in px. */
  gap?: number;
  ref?: Ref<HTMLDivElement>;
  apiRef?: Ref<CarouselApi>;
  onIndexChange?: (index: number) => void;
}

export interface CarouselItemProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  "data-active"?: boolean;
}

/**
 * One card, filling the track so exactly one is in view per slide. Width lives
 * here rather than on the track, so `className` can override it for a gallery
 * that shows a peek of the next card.
 */
export function CarouselItem({ children, className, ref, ...props }: CarouselItemProps) {
  return (
    <div
      ref={ref}
      role="group"
      data-carousel="slide"
      aria-roledescription="slide"
      className={cx("w-full shrink-0 snap-start", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function Carousel({
  children,
  showArrows = true,
  showDots = true,
  align = "start",
  gap = 16,
  className,
  ref,
  apiRef,
  onIndexChange,
  ...props
}: CarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const direction = useDirection();
  const [active, setActive] = useState(0);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const previous = useRef(0);

  const count = Children.toArray(children).filter(isValidElement).length;

  const items = useCallback(
    () => Array.from(trackRef.current?.children ?? []) as HTMLElement[],
    [],
  );

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;

    // 1px of slack: scrollLeft is fractional on hi-DPI displays, so an exact
    // comparison leaves the end arrow enabled on a fully scrolled track.
    const offset = inlineScrollOffset(track.scrollLeft, direction);
    const start = offset <= 1;
    const end = offset >= track.scrollWidth - track.clientWidth - 1;
    setAtStart(start);
    setAtEnd(end);

    const all = items();
    if (all.length === 0) return;

    // At the far end the last cards share the viewport, so the final card can
    // never reach the start edge and "nearest" would settle on the one before
    // it — leaving the last dot permanently unlit and making a click on it
    // look broken. The ends are therefore pinned rather than measured.
    if (end) {
      setActive(all.length - 1);
      return;
    }
    if (start) {
      setActive(0);
      return;
    }

    let nearest = 0;
    let shortest = Number.POSITIVE_INFINITY;
    all.forEach((item, index) => {
      const distance = Math.abs(scrollOffsetForItem(track.getBoundingClientRect(), item.getBoundingClientRect(), 0, direction, align));
      if (distance < shortest) {
        shortest = distance;
        nearest = index;
      }
    });
    setActive(nearest);
  }, [items, direction, align]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    // ResizeObserver fires once on observe, which is what takes the first
    // measurement — no synchronous setState in the effect body.
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    track.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      track.removeEventListener("scroll", measure);
    };
  }, [measure]);

  useEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    onIndexChange?.(active);
  }, [active, onIndexChange]);

  const scrollToIndex = useCallback((index: number) => {
    const track = trackRef.current;
    const target = items()[Math.max(0, Math.min(index, count - 1))];
    if (!track || !target) return;
    // `matchMedia` rather than a hook: this runs on click, so reading the
    // preference at that moment is both current and cheap.
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const left = scrollOffsetForItem(track.getBoundingClientRect(), target.getBoundingClientRect(), track.scrollLeft, direction, align);
    track.scrollTo({ left, behavior: reduce ? "instant" : "smooth" });
  }, [align, count, direction, items]);

  useImperativeHandle(apiRef, () => ({ goTo: scrollToIndex }), [scrollToIndex]);

  return (
    <div
      ref={ref}
      role="group"
      dir={direction}
      aria-roledescription="carrossel"
      className={cx("flex w-full flex-col gap-4", className)}
      {...props}
    >
      {showArrows && count > 0 ? (
        <div data-carousel="arrows" className="flex items-center justify-end gap-2">
          <Button
            variant="secondary"
            iconOnly
            leadingIcon={RiArrowLeftSLine}
            size="small"
            type="button"
            className="size-11"
            aria-label="Slide anterior"
            disabled={atStart}
            onClick={() => scrollToIndex(active - 1)}
          />
          <Button
            variant="secondary"
            iconOnly
            leadingIcon={RiArrowRightSLine}
            size="small"
            type="button"
            className="size-11"
            aria-label="Próximo slide"
            disabled={atEnd}
            onClick={() => scrollToIndex(active + 1)}
          />
        </div>
      ) : null}

      {/* Move exactly one slide per arrow key. Inner controls keep their own keys. */}
      <div
        ref={trackRef}
        data-carousel="track"
        tabIndex={0}
        role="group"
        aria-label="Use as setas para navegar entre os slides"
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
          const step = direction === "rtl" ? -1 : 1;
          const destination = { ArrowLeft: active - step, ArrowRight: active + step, Home: 0, End: count - 1 };
          if (!Object.hasOwn(destination, event.key)) return;
          event.preventDefault();
          scrollToIndex(destination[event.key as keyof typeof destination]);
        }}
        className={cx(
          "relative flex w-full overflow-x-auto overscroll-x-contain outline-none",
          "snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          "focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-offset-2",
          align === "center" && "[&>*]:snap-center",
        )}
        style={{ gap }}
      >
        {/* The position label is applied here so callers never have to
            hand-number their own slides. */}
        {Children.map(children, (child, index) =>
          isValidElement<CarouselItemProps>(child)
            ? cloneElement(child, {
                "aria-label": `${index + 1} de ${count}`,
                "data-active": index === active,
                inert: index !== active,
              })
            : child,
        )}
      </div>

      <span className="sr-only" aria-live="polite" aria-atomic="true">
        Slide {active + 1} de {count}
      </span>
      {showDots && count > 1 ? (
        <div data-carousel="dots" className="flex items-center justify-center">
          {Array.from({ length: count }, (_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Ir para o slide ${index + 1}`}
              aria-current={index === active}
              onClick={() => scrollToIndex(index)}
              className="group/dot grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <span aria-hidden className={cx(
                "h-1.5 rounded-full transition-all duration-200 ease-out motion-reduce:transition-none",
                index === active
                  ? "w-4 bg-text-primary"
                  : "w-1.5 bg-text-secondary group-hover/dot:bg-border-button-active",
              )} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
