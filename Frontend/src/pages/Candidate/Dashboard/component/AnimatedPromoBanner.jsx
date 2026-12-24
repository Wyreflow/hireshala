import { useState, useEffect } from "react";
import Banner1 from "./Banner1";
import Banner2 from "./Banner2";

function AnimatedPromoBanner() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;

    const timer = setInterval(() => {
      setTransitionEnabled(true);
      setCurrentSlide((prev) => (prev >= 2 ? 1 : prev + 1));
    }, 4500);

    return () => clearInterval(timer);
  }, [isPaused]);

  // Safety fallback: Ensure slide resets to 0 even if transitionEnd event is suppressed (e.g. background tab)
  useEffect(() => {
    if (currentSlide >= 2) {
      const resetTimer = setTimeout(() => {
        setTransitionEnabled(false);
        setCurrentSlide(0);
      }, 850);
      return () => clearTimeout(resetTimer);
    }
  }, [currentSlide]);

  const handleTransitionEnd = () => {
    if (currentSlide === 2) {
      setTransitionEnabled(false);
      setCurrentSlide(0);
    }
  };

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative w-full max-w-[358px] md:max-w-none mx-auto min-h-[280px] sm:min-h-[210px] overflow-hidden rounded-[16px] select-none shadow-lg shrink-0 my-2 sm:my-4"
    >
      {/* Infinite Right-to-Left Sliding Track */}
      <div
        onTransitionEnd={handleTransitionEnd}
        className={`flex min-h-[280px] sm:min-h-[210px] w-full gap-10 ${
          transitionEnabled ? "transition-transform duration-[800ms] ease-in-out" : ""
        }`}
        style={{
          transform: `translateX(calc(-${currentSlide} * (100% + 40px)))`,
        }}
      >
        {[Banner1, Banner2, Banner1].map((BannerComponent, idx) => (
          <div key={`promo-banner-slide-${idx}`} className="w-full min-w-full shrink-0 min-h-[280px] sm:min-h-[210px] flex justify-center">
            <BannerComponent />
          </div>
        ))}
      </div>

      {/* Interactive Pagination Dots */}
      <div className="absolute bottom-2 md:bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5">
        {[0, 1].map((idx) => (
          <button
            key={`promo-dot-${idx}`}
            type="button"
            onClick={() => {
              setTransitionEnabled(true);
              setCurrentSlide(idx);
            }}
            aria-label={`Go to slide ${idx + 1}`}
            className={`h-1.5 md:h-2 rounded-full transition-all duration-300 cursor-pointer ${
              (currentSlide % 2) === idx ? "w-4 md:w-5 bg-white/90 shadow-sm" : "w-1.5 md:w-2 bg-white/40 hover:bg-white/70"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export default AnimatedPromoBanner;