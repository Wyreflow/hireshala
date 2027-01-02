import { useState, useEffect, useRef } from "react";
import Banner1 from "./Banner1";
import Banner2 from "./Banner2";
import Banner3 from "./Banner3";
import Banner4 from "./Banner4";

// Required order: Career Launchpad (1), Internship Program (2), Premium Opportunities (3), Career Support (4)
const SLIDES = [Banner1, Banner2, Banner3, Banner4, Banner1];
const TOTAL_SLIDES = 4;
const AUTOPLAY_INTERVAL_MS = 4500;
const SWIPE_THRESHOLD_PX = 25;
const QUICK_FLICK_MS = 260;
const QUICK_FLICK_PX = 14;

function AnimatedPromoBanner() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const [isSwipeTransition, setIsSwipeTransition] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isTouching, setIsTouching] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);

  const touchStartRef = useRef({
    x: 0,
    y: 0,
    time: 0,
    lockedHorizontal: false,
  });

  useEffect(() => {
    if (isPaused || isTouching) return;

    const timer = setInterval(() => {
      setIsSwipeTransition(false);
      setTransitionEnabled(true);
      setCurrentSlide((prev) => (prev >= TOTAL_SLIDES ? 1 : prev + 1));
    }, AUTOPLAY_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [isPaused, isTouching, currentSlide]);

  // Safety fallback: Ensure slide resets to 0 even if transitionEnd event is suppressed (e.g. background tab)
  useEffect(() => {
    if (currentSlide >= TOTAL_SLIDES) {
      const resetTimer = setTimeout(() => {
        setTransitionEnabled(false);
        setCurrentSlide(0);
      }, 850);
      return () => clearTimeout(resetTimer);
    }
  }, [currentSlide]);

  const handleTransitionEnd = () => {
    if (currentSlide === TOTAL_SLIDES) {
      setTransitionEnabled(false);
      setCurrentSlide(0);
    }
  };

  const goToSlide = (idx) => {
    setIsSwipeTransition(true);
    setTransitionEnabled(true);
    setCurrentSlide(idx);
  };

  const handleTouchStart = (e) => {
    if (!e.touches || e.touches.length === 0) return;
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      lockedHorizontal: false,
    };
    setIsTouching(true);
    setDragOffset(0);
  };

  const handleTouchMove = (e) => {
    if (!isTouching || !e.touches || e.touches.length === 0) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

    if (!touchStartRef.current.lockedHorizontal) {
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
        touchStartRef.current.lockedHorizontal = true;
      } else if (Math.abs(dy) > 8) {
        // Yield immediately to vertical page scrolling without accidental slide drag
        setIsTouching(false);
        setDragOffset(0);
        return;
      }
    }

    if (touchStartRef.current.lockedHorizontal) {
      setDragOffset(dx);
    }
  };

  const handleTouchEnd = () => {
    if (!isTouching) return;
    const dx = dragOffset;
    const dt = Date.now() - touchStartRef.current.time;
    const isLocked = touchStartRef.current.lockedHorizontal;

    setIsTouching(false);
    setDragOffset(0);
    touchStartRef.current.lockedHorizontal = false;

    const isQuickFlick = dt < QUICK_FLICK_MS && Math.abs(dx) >= QUICK_FLICK_PX;
    if (!isLocked || (Math.abs(dx) < SWIPE_THRESHOLD_PX && !isQuickFlick)) {
      return;
    }

    setIsSwipeTransition(true);
    setTransitionEnabled(true);
    if (dx < 0) {
      setCurrentSlide((prev) => (prev >= TOTAL_SLIDES ? 1 : prev + 1));
    } else {
      setCurrentSlide((prev) => (prev <= 0 ? TOTAL_SLIDES - 1 : prev - 1));
    }
  };

  const activeDotIndex = currentSlide % TOTAL_SLIDES;

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative w-full md:max-w-none mx-auto md:h-[265px] select-none shrink-0 my-2 sm:my-4 touch-pan-y"
    >
      {/* Viewport Container */}
      <div className="w-full md:h-full overflow-hidden rounded-[16px] md:shadow-lg">
        {/* Infinite Right-to-Left Sliding Track */}
        <div
          onTransitionEnd={handleTransitionEnd}
          className={`promo-carousel-track flex items-stretch md:h-full w-full ${
            transitionEnabled && !isTouching
              ? isSwipeTransition
                ? "transition-transform duration-300 ease-out motion-reduce:transition-none"
                : "transition-transform duration-[800ms] ease-in-out motion-reduce:transition-none"
              : ""
          }`}
          style={{
            transform: `translateX(calc(-${currentSlide} * var(--promo-slide-step) + ${dragOffset}px))`,
          }}
        >
          {SLIDES.map((BannerComponent, idx) => (
            <div
              key={`promo-banner-slide-${idx}`}
              className="promo-carousel-slide shrink-0 flex items-stretch"
            >
              <BannerComponent
                isActive={
                  currentSlide === idx ||
                  (currentSlide === TOTAL_SLIDES && idx === 0)
                }
              />
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Pagination Dots (Below carousel on mobile, overlaid bottom-center on desktop) */}
      <div className="mt-2.5 md:mt-0 md:absolute md:bottom-3 md:left-1/2 md:-translate-x-1/2 z-30 flex items-center justify-center gap-1.5">
        {[0, 1, 2, 3].map((idx) => (
          <button
            key={`promo-dot-${idx}`}
            type="button"
            onClick={() => goToSlide(idx)}
            aria-label={`Go to slide ${idx + 1}`}
            aria-current={activeDotIndex === idx ? "true" : undefined}
            className={`h-1.5 md:h-2 rounded-full transition-all duration-300 cursor-pointer ${
              activeDotIndex === idx
                ? "w-4 md:w-5 bg-[#0E3EA8] md:bg-white/90 shadow-sm"
                : "w-1.5 md:w-2 bg-slate-300 hover:bg-slate-400 md:bg-white/40 md:hover:bg-white/70"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export default AnimatedPromoBanner;
