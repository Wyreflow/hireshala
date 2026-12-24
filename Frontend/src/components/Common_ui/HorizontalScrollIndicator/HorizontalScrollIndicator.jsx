import { useCallback, useEffect, useState } from "react";

/**
 * Interactive horizontal scroll progress bar synced with a scrollable container.
 * Clicking anywhere on the track smoothly scrolls the container to that position.
 */
export default function HorizontalScrollIndicator({
  scrollRef,
  itemCount = 0,
  className = "",
}) {
  const [scrollState, setScrollState] = useState({ progress: 0, canScroll: false });

  const updateScroll = useCallback(() => {
    const el = scrollRef?.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) {
      setScrollState({ progress: 0, canScroll: false });
      return;
    }
    setScrollState({
      progress: Math.min(1, Math.max(0, el.scrollLeft / maxScroll)),
      canScroll: true,
    });
  }, [scrollRef]);

  useEffect(() => {
    const el = scrollRef?.current;
    updateScroll();
    if (el) {
      el.addEventListener("scroll", updateScroll, { passive: true });
    }
    window.addEventListener("resize", updateScroll);
    return () => {
      if (el) {
        el.removeEventListener("scroll", updateScroll);
      }
      window.removeEventListener("resize", updateScroll);
    };
  }, [scrollRef, itemCount, updateScroll]);

  const handleTrackClick = (e) => {
    const el = scrollRef?.current;
    if (!el) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const maxScroll = el.scrollWidth - el.clientWidth;
    el.scrollTo({ left: ratio * maxScroll, behavior: "smooth" });
  };

  if (!scrollState.canScroll || itemCount <= 1) return null;

  return (
    <div className={`flex justify-center py-1 ${className}`}>
      <button
        type="button"
        aria-label="Scroll opportunities horizontally"
        onClick={handleTrackClick}
        className="relative h-2 w-36 rounded-full bg-[#93C5FD]/70 cursor-pointer overflow-hidden"
      >
        <span
          className="absolute top-0 bottom-0 w-7 rounded-full bg-[#0284C7] transition-[left] duration-150 ease-out"
          style={{ left: `calc(${scrollState.progress * 100}% - ${scrollState.progress * 28}px)` }}
        />
      </button>
    </div>
  );
}

