import { useLayoutEffect, useRef, useCallback } from "react";
import { gsap } from "gsap";

/**
 * Smallest distance between the centres of two neighbouring logos in a row:
 * the logo cell width plus this much empty space. Every logo is spaced the
 * same, and the track grows when there are many logos so the space never shrinks.
 */
export const getLogoGap = (width) => {
  if (width < 480) return 26;
  if (width < 640) return 39;
  if (width < 768) return 56;
  if (width < 1024) return 70;
  return 100;
};

/** How fast the logos travel on a large screen, in pixels per second. */
export const LOGO_SPEED = 90;

/**
 * Logos are smaller on a phone, so the same pixel speed looks much faster.
 * Smaller screens move at a share of the large-screen speed.
 */
export const getLogoSpeed = (width) => {
  if (width < 480) return LOGO_SPEED * 0.35;
  if (width < 640) return LOGO_SPEED * 0.45;
  if (width < 768) return LOGO_SPEED * 0.55;
  if (width < 1024) return LOGO_SPEED * 0.75;
  return LOGO_SPEED;
};

/** Length of one row of the track: wide enough for the screen and for the logos. */
export const getTrackSegment = (width, logoWidth, minTrack = 0) => {
  const outside = logoWidth / 2 + 20;

  return Math.max(width + 2 * outside, minTrack);
};

/**
 * The logo travels on TWO visible horizontal rows.
 *
 * TOP:
 *   left  → right
 *
 * RIGHT EDGE:
 *   logo disappears outside the container
 *   and immediately switches to bottom row
 *
 * BOTTOM:
 *   right → left
 *
 * LEFT EDGE:
 *   logo disappears outside the container
 *   and immediately switches to top row
 *
 * There is NO visible semicircle animation.
 */

const getCoordinatesForProgress = (
  p,
  width,
  rowHeight,
  logoWidth,
  minTrack = 0
) => {
  /**
   * How far outside the container the logo
   * is allowed to travel.
   *
   * This creates:
   *
   * FULL
   * HALF
   * GONE
   *
   * before the row changes.
   */
  const outside = logoWidth / 2 + 20;

  /**
   * Track starts before the visible area
   * and ends after the visible area.
   */
  const xStart = -outside;
  const xEnd = xStart + getTrackSegment(width, logoWidth, minTrack);

  /**
   * Row positions.
   */
  const yTop = rowHeight * 0.5;

  const yBottom =
    yTop + rowHeight;

  /**
   * One complete horizontal pass.
   *
   * We only have TWO segments:
   *
   * TOP    → RIGHT
   * BOTTOM → LEFT
   */
  const segmentLength =
    xEnd - xStart;

  /**
   * Complete loop:
   *
   * TOP + BOTTOM
   */
  const totalLength =
    segmentLength * 2;

  /**
   * Convert 0 → 1 into distance.
   */
  const distance =
    p * totalLength;

  let x;
  let y;

  /**
   * ==========================================
   * TOP ROW
   * ==========================================
   *
   * LEFT → RIGHT
   */
  if (distance < segmentLength) {
    const progress =
      distance / segmentLength;

    x =
      xStart +
      progress *
        segmentLength;

    y = yTop;
  }

  /**
   * ==========================================
   * BOTTOM ROW
   * ==========================================
   *
   * RIGHT → LEFT
   *
   * IMPORTANT:
   *
   * This starts IMMEDIATELY after the top
   * reaches the right side.
   *
   * There is no hidden waiting period.
   */
  else {
    const bottomDistance =
      distance -
      segmentLength;

    const progress =
      bottomDistance /
      segmentLength;

    x =
      xEnd -
      progress *
        segmentLength;

    y = yBottom;
  }

  return {
    x,
    y,
  };
};


/**
 * Update every logo.
 */
const updateLogosPosition = (
  progress,
  logoRefs,
  totalLogos,
  width,
  rowHeight,
  logoWidth,
  logoHeight,
  minTrack
) => {
  logoRefs.current.forEach(
    (logoEl, i) => {
      if (!logoEl) return;

      /**
       * Evenly distribute logos around
       * the TWO-ROW loop.
       */
      const startRatio =
        i / totalLogos;

      const p =
        (progress + startRatio) % 1;

      const {
        x,
        y,
      } = getCoordinatesForProgress(
        p,
        width,
        rowHeight,
        logoWidth,
        minTrack
      );

      /**
       * Center the logo on the track.
       *
       * No opacity.
       *
       * No fade.
       *
       * overflow-hidden handles everything.
       */
      gsap.set(logoEl, {
        x:
          x -
          logoWidth / 2,

        y:
          y -
          logoHeight / 2,

        opacity: 1,

        force3D: true,
      });
    }
  );
};


export const useLogoOrbit = (
  containerRef,
  logoRefs,
  totalLogos
) => {
  const tweenRef =
    useRef(null);


  const updateAnimation = useCallback((
    container,
    prefersReducedMotion
  ) => {
    const width =
      container.offsetWidth;

    if (!width || !totalLogos || totalLogos <= 0) return;


    /**
     * ========================================
     * RESPONSIVE DIMENSIONS
     * ========================================
     */

    let logoWidth = 150;
    let logoHeight = 60;
    let rowHeight = 130;


    if (width < 480) {
      logoWidth = 72;
      logoHeight = 28;
      rowHeight = 54;
    }

    else if (width < 640) {
      logoWidth = 90;
      logoHeight = 36;
      rowHeight = 68;
    }

    else if (width < 768) {
      logoWidth = 105;
      logoHeight = 42;
      rowHeight = 88;
    }

    else if (width < 1024) {
      logoWidth = 125;
      logoHeight = 50;
      rowHeight = 104;
    }


    /**
     * Each row holds half of the logos, so neighbours are 2 * track / logos
     * apart. Make the track long enough that this is never less than the
     * logo cell plus the gap.
     */
    const minTrack =
      (totalLogos * (logoWidth + getLogoGap(width))) / 2;


    /**
     * ========================================
     * KEEP CURRENT POSITION ON RESIZE
     * ========================================
     */

    let currentProgress = 0;

    if (tweenRef.current) {
      currentProgress =
        tweenRef.current.progress();

      tweenRef.current.kill();
    }


    const animObj = {
      progress:
        currentProgress,
    };


    /**
     * ========================================
     * MASTER ANIMATION
     * ========================================
     */

    const tween = gsap.to(
      animObj,
      {
        progress: 1,

        /**
         * One full trip is two rows long. Taking the length into account keeps
         * the speed the same on every screen, however many logos there are.
         */
        duration:
          (2 * getTrackSegment(width, logoWidth, minTrack)) / getLogoSpeed(width),

        /**
         * Constant movement.
         */
        ease: "none",

        /**
         * Infinite loop.
         */
        repeat: -1,

        /**
         * Respect reduced motion.
         */
        paused:
          prefersReducedMotion,

        /**
         * Update every logo.
         */
        onUpdate: () => {
          updateLogosPosition(
            animObj.progress,
            logoRefs,
            totalLogos,
            width,
            rowHeight,
            logoWidth,
            logoHeight,
            minTrack
          );
        },
      }
    );


    tweenRef.current =
      tween;


    /**
     * Initial positioning.
     */
    updateLogosPosition(
      currentProgress,
      logoRefs,
      totalLogos,
      width,
      rowHeight,
      logoWidth,
      logoHeight,
      minTrack
    );
  }, [logoRefs, totalLogos]);


  useLayoutEffect(() => {
    const prefersReducedMotion =
      window
        .matchMedia(
          "(prefers-reduced-motion: reduce)"
        )
        .matches;


    const container =
      containerRef.current;

    if (!container) return;


    const handleResize = () => {
      updateAnimation(
        container,
        prefersReducedMotion
      );
    };


    const ctx =
      gsap.context(() => {
        handleResize();

        window.addEventListener(
          "resize",
          handleResize
        );
      });


    return () => {
      ctx.revert();

      window.removeEventListener(
        "resize",
        handleResize
      );

      if (tweenRef.current) {
        tweenRef.current.kill();

        tweenRef.current = null;
      }
    };
  }, [
    containerRef,
    logoRefs,
    totalLogos,
    updateAnimation,
  ]);


  return tweenRef;
};