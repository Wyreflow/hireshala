import { useEffect, useState, useRef } from "react";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import careerGuidanceImg from "../../../../assets/webp/career-guidance.webp";

const slides = [
  {
    id: 1,
    type: "skill",
    badge: "SKILL ASSESSMENT",
    title: "Choose Your Perfect",
    highlightedTitle: "Career Path",
    description:
      "Explore different domains and find the one that matches your skills and passion. Our mentors guide you through every milestone.",
    price: "₹999",
  },
  {
    id: 2,
    type: "career",
    badge: "STANDARDIZED 1-ON-1 CALL",
    title: "Get Career Clarity from Industry Experts",
    description:
      "Receive personalized guidance on career planning, domain selection, resume improvement, and placement readiness through mentorship sessions.",
    price: "₹999",
  },
  {
    id: 3,
    type: "guidance",
    badge: "STANDARDIZED 1-ON-1 CALL",
    title: "Get Career Clarity From",
    highlightedTitle: "Industry Experts",
    description:
      "Receive personalized guidance on career planning, domain selection, and resume improvement from our mentors.",
    price: "₹999",
  },
];

const SLIDE_GAP = 16;
const AUTOPLAY_MS = 3000;

const SLIDE_BACKGROUND =
  "linear-gradient(117.22deg, #003185 0%, #0046B5 100%)";

const carouselSlides = [...slides, slides[0]];

const MentorshipSpotlight = () => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(true);

  const containerRef = useRef(null);
  const [slideWidth, setSlideWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const updateWidth = () => {
      if (!containerRef.current) return;
      setSlideWidth(containerRef.current.offsetWidth);
    };

    updateWidth();

    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentSlide((prev) => prev + 1);
    }, AUTOPLAY_MS);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (currentSlide !== slides.length) return;

    let raf1 = null;
    let raf2 = null;

    const timer = setTimeout(() => {
      setIsTransitioning(false);
      setCurrentSlide(0);

      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setIsTransitioning(true);
        });
      });
    }, 1000);

    return () => {
      clearTimeout(timer);
      if (raf1 !== null) cancelAnimationFrame(raf1);
      if (raf2 !== null) cancelAnimationFrame(raf2);
    };
  }, [currentSlide]);

  return (
    <div className="w-full">
      <section
        ref={containerRef}
        className="relative h-[300px] w-full overflow-hidden rounded-[20px] sm:h-[225px]"
      >
        <div
          className={`flex h-full ${
            isTransitioning
              ? "transition-transform duration-[1000ms] ease-in"
              : ""
          }`}
          style={{
            gap: `${SLIDE_GAP}px`,
            transform: `translateX(-${
              currentSlide * (slideWidth + SLIDE_GAP)
            }px)`,
          }}
        >
          {carouselSlides.map((item, index) => (
            <div
              key={`${item.id}-${index}`}
              className="relative h-full shrink-0 overflow-hidden rounded-[20px]"
              style={{
                width: slideWidth ? `${slideWidth}px` : "100%",
                background: SLIDE_BACKGROUND,
              }}
            >
              {/* ================= SLIDE 1 ================= */}

              {item.type === "skill" && (
                <div className="relative flex h-full w-full px-5 py-6 sm:flex-row sm:items-center sm:px-8 sm:py-0 lg:px-10">
                  {/* TEXT */}

                  <div className="relative z-20 max-w-[570px]">
                    <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#FFD600] px-3 py-1.5 text-[9px] font-bold tracking-wide text-[#403800] sm:px-4 sm:text-[11px]">
                      <BadgeCheck size={13} />
                      {item.badge}
                    </div>

                    <h1 className="text-[24px] font-bold leading-[1.2] text-white sm:text-[32px]">
                      {item.title}
                      <br />

                      <span className="text-[#FFC100]">
                        {item.highlightedTitle}
                      </span>
                    </h1>

                    <p className="mt-3 max-w-[570px] text-[12px] leading-[1.5] text-[#DCE8FF] sm:text-[14px]">
                      {item.description}
                    </p>
                  </div>
                </div>
              )}

              {/* ================= SLIDE 2 ================= */}

              {item.type === "career" && (
                <div className="relative flex h-full w-full overflow-hidden px-5 py-5 sm:items-center sm:px-8 sm:py-4 lg:px-10">
                  {/* TEXT */}

                  <div className="relative z-30 flex h-full w-[55%] flex-col">
                    <div>
                      <h1 className="text-[18px] font-semibold leading-[1.3] text-white sm:text-[22px] lg:text-[27px] xl:whitespace-nowrap">
                        {item.title}
                      </h1>

                      <p className="mt-4 text-[11px] leading-[1.55] text-[#E2EBFF] sm:mt-3 sm:max-w-[380px] sm:text-[12px] sm:leading-[1.45] lg:max-w-[500px] lg:text-[14px] lg:leading-[1.5]">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-auto inline-flex w-fit items-center gap-1.5 rounded-full bg-[#DCE5FF] px-3 py-1.5 text-[7px] font-bold tracking-wide text-[#173B7A] sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[9px] lg:text-[10px]">
                      <ShieldCheck size={10} className="shrink-0" />
                      {item.badge}
                    </div>
                  </div>

                  {/* BIGGER / TALLER IMAGE */}

                  <img
                    src={careerGuidanceImg}
                    alt="Career guidance mentorship"
                    className="
                      pointer-events-none
                      absolute
                      z-20
                      top-[5px]
                      right-[2px]
                      h-[125px]
                      w-auto
                      object-contain

                      sm:top-[5px]
                      sm:right-[8px]
                      sm:h-[170px]

                      md:h-[195px]

                      lg:top-auto
                      lg:bottom-[8px]
                      lg:right-[10px]
                      lg:h-[215px]

                      xl:h-[240px]
                    " loading="lazy" decoding="async" />
                </div>
              )}

              {/* ================= SLIDE 3 ================= */}

              {item.type === "guidance" && (
                <div className="relative flex h-full w-full px-5 py-6 sm:flex-row sm:items-center sm:px-6 sm:py-0 lg:px-10">
                  {/* TEXT */}

                  <div className="relative z-20 w-full max-w-[525px]">
                    <div className="inline-flex min-h-[30px] max-w-full items-center gap-2 rounded-full bg-[#DBE1FF] px-3 py-1.5 text-[8px] font-bold uppercase tracking-wide text-[#12275C] sm:px-4 sm:text-[11px]">
                      <BadgeCheck
                        size={14}
                        className="shrink-0 text-[#12275C]"
                      />

                      <span className="whitespace-nowrap">
                        {item.badge}
                      </span>
                    </div>

                    <h1 className="mt-3 text-[24px] font-normal leading-[1.2] text-white sm:mt-3 sm:text-[30px] sm:leading-[1.45]">
                      <span className="block">{item.title}</span>

                      <span className="block tracking-[-1px] text-[#FFC100] sm:tracking-[-1.5px]">
                        {item.highlightedTitle}
                      </span>
                    </h1>

                    <p className="mt-3 w-full max-w-[525px] text-[11px] leading-[17px] text-[#CFDEFF] sm:text-[14px] sm:leading-[24px]">
                      {item.description}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ================= DOTS ================= */}

      <div className="mt-2 flex justify-center gap-2">
        {slides.map((_, index) => (
          <button
            key={index}
            type="button"
            onClick={() => setCurrentSlide(index)}
            aria-label={`Go to slide ${index + 1}`}
            className={`h-2 rounded-full transition-all duration-300 ${
              currentSlide % slides.length === index
                ? "w-6 bg-[#0055FF]"
                : "w-2 bg-[#C7D0E0]"
            }`}
          />
        ))}
      </div>
    </div>
  );
};

export default MentorshipSpotlight;