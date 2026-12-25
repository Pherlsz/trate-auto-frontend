'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cx } from '@/utils/cx';

/** BoardUI auth media, adapted to crossfade between decoded posters. */
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const FADE_MS = 260;

export interface AuthMediaSlide {
  src: string;
  srcSet?: string;
  /** Smaller transport rendition of exactly the same approved PNG poster. */
  webpSrcSet?: string;
  sizes?: string;
  videoSrc?: string;
  /** Decorative by default: the artwork carries no information the form needs. */
  alt?: string;
}

/** A selected scene animates once. A missing or blocked clip leaves its poster intact. */
function BriefSceneVideo({ src, suspended, onEnded }: { src: string; suspended: boolean; onEnded?: () => void }) {
  const [visible, setVisible] = useState(false),
    [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (suspended) video.pause();
    else if (!video.ended) void video.play().catch(() => undefined);
  }, [suspended]);

  if (failed) return null;
  return (
    <video
      className={cx('absolute inset-0 size-full object-cover', !visible && 'opacity-0')}
      ref={videoRef}
      src={src}
      muted
      playsInline
      autoPlay={!suspended}
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={({ currentTarget: video }) => {
        // The decoded picture behind the video remains visible until a real
        // video frame is available, so a second PNG poster is unnecessary.
        if (typeof video.requestVideoFrameCallback === 'function') {
          video.requestVideoFrameCallback(() => setVisible(true));
        } else setVisible(true);
      }}
      onEnded={onEnded}
      onError={() => setFailed(true)}
    />
  );
}

export function AuthMediaCarousel({
  slides,
  interval = 3200,
  paused = false,
  selectedIndex,
  onIndexChange,
  onAdvance,
  className,
}: {
  slides: AuthMediaSlide[];
  interval?: number;
  paused?: boolean;
  /** Controlled scene selection; the parent owns the caption and controls. */
  selectedIndex: number;
  onIndexChange: (index: number) => void;
  onAdvance: (index: number) => void;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const [outgoing, setOutgoing] = useState<number | null>(null);
  const [ready, setReady] = useState<Set<number>>(() => new Set());
  const [pngOnly, setPngOnly] = useState<Set<number>>(() => new Set());
  const [failedPosters, setFailedPosters] = useState<Set<number>>(() => new Set());
  const count = slides.length;
  // Failed posters stay excluded for this mount, including warm-up failures.
  const nextAvailable = useCallback((after: number) => {
    for (let step = 1; step <= count; step++) {
      const candidate = (after + step) % count;
      if (!failedPosters.has(candidate)) return candidate;
    }
    return null;
  }, [count, failedPosters]);
  const requestedIndex = selectedIndex;
  const desired = failedPosters.has(requestedIndex)
    ? nextAvailable(requestedIndex) ?? index
    : requestedIndex;
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
  );

  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => {
      setReducedMotion(query.matches);
      if (query.matches) setOutgoing(null);
    };
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    onIndexChange(index);
  }, [index, onIndexChange]);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const update = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  // Retain the current scene until the target poster is decoded, then fade it
  // over the unchanged outgoing frame. Fast repeated clicks choose the latest target.
  useEffect(() => {
    if (desired === index || !ready.has(desired) || desired < 0 || desired >= count || outgoing !== null)
      return;
    if (!reducedMotion) setOutgoing(index);
    setIndex(desired);
  }, [desired, index, ready, count, outgoing, reducedMotion]);

  useEffect(() => {
    if (outgoing === null) return;
    const timer = window.setTimeout(() => setOutgoing(null), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [outgoing]);

  const nextIndex = nextAvailable(index);
  const canAdvance =
    !paused &&
    !reducedMotion &&
    pageVisible &&
    nextIndex !== null && nextIndex !== index &&
    outgoing === null &&
    desired === index &&
    ready.has(index);
  const advance = useCallback(() => {
    if (!canAdvance || nextIndex === null) return;
    onAdvance(nextIndex);
  }, [canAdvance, nextIndex, onAdvance]);

  // Natural video completion advances the scene. The interval is a fallback
  // for static posters, unavailable media, or browsers that block autoplay.
  useEffect(() => {
    if (!canAdvance) return;
    const timer = window.setTimeout(advance, interval);
    return () => window.clearTimeout(timer);
  }, [canAdvance, advance, interval]);

  // Only the current or requested picture is critical. Warm the next one
  // after the current picture decodes; reduced motion does not preload it.
  const preloadNext = canAdvance ? nextIndex : null;
  const markReady = (slideIndex: number, element: HTMLImageElement) => {
    const loaded = () => {
      if (!element.complete || !element.naturalWidth) return;
      setReady((previous) => {
        if (previous.has(slideIndex)) return previous;
        const next = new Set(previous);
        next.add(slideIndex);
        return next;
      });
    };
    void element.decode().then(loaded, loaded);
  };

  return (
    <div className={cx('absolute inset-0 overflow-hidden', className)}>
      {slides.map((slide, slideIndex) => {
        const current = slideIndex === index;
        const leaving = slideIndex === outgoing;
        const requested = slideIndex === desired;
        // Keep decoded pictures mounted to support instantaneous revisits and
        // crossfade without flashing a blank frame, but don't fetch all at start.
        if (failedPosters.has(slideIndex)) return null;
        if (!current && !leaving && !requested && !ready.has(slideIndex) && slideIndex !== preloadNext)
          return null;
        const showVideo =
          !reducedMotion && ready.has(slideIndex) && (leaving || (current && outgoing === null));
        return (
          <div
            key={slide.src}
            aria-hidden={!current || undefined}
            className="absolute inset-0 size-full overflow-hidden"
            style={{
              opacity: current || leaving ? 1 : 0,
              zIndex: current ? 2 : leaving ? 1 : 0,
              transition: reducedMotion || !current ? 'none' : `opacity ${FADE_MS}ms ease`,
            }}
          >
            <picture className="absolute inset-0 size-full">
              {slide.webpSrcSet && !pngOnly.has(slideIndex) && (
                <source type="image/webp" srcSet={slide.webpSrcSet} sizes={slide.sizes} />
              )}
              <img
                src={slide.src}
                srcSet={slide.srcSet}
                sizes={slide.sizes}
                alt={slide.alt ?? ''}
                aria-hidden={slide.alt ? undefined : true}
                loading="eager"
                decoding="async"
                fetchPriority={current || requested ? 'high' : 'low'}
                onLoad={(event) => markReady(slideIndex, event.currentTarget)}
                onError={({ currentTarget: image }) => {
                  // A browser may already have skipped WebP and chosen PNG.
                  // Retry only if the failed URL came from the WebP source.
                  const failedUrl = image.currentSrc;
                  const failedWebp = slide.webpSrcSet?.split(',').some(candidate =>
                    new URL(candidate.trim().split(/\s+/)[0], document.baseURI).href === failedUrl,
                  );
                  if (failedWebp && !pngOnly.has(slideIndex)) {
                    setPngOnly((previous) => new Set(previous).add(slideIndex));
                  } else {
                    setFailedPosters((previous) => new Set(previous).add(slideIndex));
                  }
                }}
                className="absolute inset-0 size-full object-cover"
              />
            </picture>
            {showVideo && slide.videoSrc && (
              <BriefSceneVideo src={slide.videoSrc} suspended={paused || !pageVisible} onEnded={current ? advance : undefined} />
            )}
          </div>
        );
      })}

    </div>
  );
}
