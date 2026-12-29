import { Users, FileText, MessageSquare, Compass } from "lucide-react";
import BannerCTA from "./BannerCTA";

const CAREER_SUPPORT_STEPS = [
  {
    icon: Users,
    label: "1-on-1 Career Guidance",
  },
  {
    icon: FileText,
    label: "Resume Building & Optimisation",
  },
  {
    icon: MessageSquare,
    label: "Interview Preparation & Mock Interviews",
  },
  {
    icon: Compass,
    label: "Personalised Career Roadmap",
  },
];

const DESKTOP_STEP_OFFSETS = [
  "mt-[72px]",
  "mt-[48px]",
  "mt-[24px]",
  "mt-[0px]",
];

/**
 * Banner4 Component - Stepped Career Path Banner
 */
const Banner4 = ({ isActive = true }) => {
  return (
    <div
      className={`relative w-full min-h-[260px] md:h-[265px] rounded-[16px] overflow-hidden cursor-default shadow-xl font-inter shrink-0 select-none flex flex-col justify-center ${
        isActive ? "promo-slide-active" : ""
      }`}
      style={{
        background:
          "linear-gradient(120deg, #020E3A 0%, #062578 52%, #0C3EB0 100%)",
      }}
    >
      {/* Subtle Ambient Background Glows */}
      <div
        aria-hidden="true"
        className="promo-bg-drift pointer-events-none select-none absolute -top-20 right-10 w-[260px] h-[260px] md:w-[340px] md:h-[340px] rounded-full bg-[#1D63FF]/25 blur-[56px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -bottom-20 -left-16 w-[220px] h-[180px] md:w-[320px] md:h-[240px] rounded-full bg-[#010A29]/65 blur-[40px]"
      />

      {/* Main Content Container */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between md:flex-row md:items-center md:justify-between gap-2 md:gap-6 px-3 py-2 sm:px-5 sm:py-3 md:px-8 lg:px-10 md:py-4">
        {/* ================= LEFT SIDE: HEADING, DESCRIPTION & CTA ================= */}
        <div className="flex flex-col justify-center gap-1.5 md:gap-2.5 min-w-0 flex-1 max-w-full md:max-w-[430px] lg:max-w-[470px]">
          <h2 className="promo-enter-up font-serif font-black text-[15px] sm:text-[20px] md:text-[24px] lg:text-[28px] leading-[1.15] tracking-[0.01em] uppercase text-white">
            Build Your Career With the Right Guidance.
          </h2>

          <p className="promo-enter-up-delay max-w-[410px] font-inter font-normal text-[9.5px] sm:text-[11px] md:text-[12px] lg:text-[13px] leading-[1.32] md:leading-[1.45] text-[#CBD5E1]">
            Get personalised support from experts to strengthen your profile,
            improve your skills, and move closer to your career goals.
          </p>

          {/* CTA Button */}
          <div className="promo-enter-cta pt-0.5 md:pt-1.5">
            <BannerCTA
              to="/student/career-support"
              label="Explore Career Support"
              className="inline-flex items-center justify-center w-full md:w-auto md:min-w-[205px] h-[28px] sm:h-[32px] md:h-[36px] px-4 md:px-5 bg-[#F4CE74] hover:bg-[#F7D78A] rounded-[8px] gap-2 shadow-md transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white group/btn shrink-0"
              textClassName="font-inter font-extrabold text-[10px] sm:text-[11px] md:text-[12px] leading-none text-[#04184E] tracking-[0.01em] whitespace-nowrap"
              iconBgClassName="flex items-center justify-center transition-transform duration-200 group-hover/btn:translate-x-0.5 shrink-0"
              iconClassName="w-3 h-3 md:w-3.5 md:h-3.5 text-[#04184E] stroke-[2.5]"
            />
          </div>
        </div>

        {/* ================= RIGHT SIDE (DESKTOP): STEPPED CAREER PATH ================= */}
        <div className="hidden md:flex flex-col items-center justify-start pt-6 h-[222px] w-[420px] lg:w-[510px] xl:w-[540px] shrink-0 relative">
          {/* Dashed Ascending Path + Nodes + Goal Flag */}
          <svg
            aria-hidden="true"
            viewBox="0 0 520 222"
            className="absolute inset-0 w-full h-full pointer-events-none select-none overflow-visible"
          >
            <defs>
              <mask id="banner4-path-mask">
                <path
                  d="M 16 196 Q 185 180 315 138 T 508 54"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="6"
                  className="promo-path-draw"
                />
              </mask>
            </defs>
            <path
              d="M 16 196 Q 185 180 315 138 T 508 54"
              fill="none"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="2"
              strokeDasharray="5 5"
              mask="url(#banner4-path-mask)"
            />
            {[
              { cx: 60, cy: 188 },
              { cx: 186, cy: 171 },
              { cx: 315, cy: 138 },
              { cx: 444, cy: 90 },
            ].map((pt, idx) => (
              <g key={pt.cx} style={{ "--stagger": idx }} className="promo-dot-pop">
                <circle cx={pt.cx} cy={pt.cy} r="7" fill="rgba(245,158,11,0.35)" />
                <circle
                  cx={pt.cx}
                  cy={pt.cy}
                  r="4.5"
                  fill="#F59E0B"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </g>
            ))}
            {/* Top-Right Goal Flag */}
            <g className="promo-flag-pop" transform="translate(454, 2)">
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="22"
                stroke="#F5B841"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <polygon points="1,1 20,7 1,13" fill="#F5B841" />
            </g>
          </svg>

          {/* 4 Ascending Step Cards */}
          <div className="relative z-10 grid grid-cols-4 gap-2.5 lg:gap-3 w-full items-start">
            {CAREER_SUPPORT_STEPS.map(({ icon: Icon, label }, idx) => (
              <div
                key={label}
                style={{ "--stagger": idx }}
                className={`promo-feature-item ${DESKTOP_STEP_OFFSETS[idx]} relative rounded-[10px] p-2 lg:p-2.5 flex flex-col gap-1 backdrop-blur-md shadow-md`}
              >
                <div
                  className="absolute inset-0 rounded-[10px] -z-10"
                  style={{
                    background: "rgba(255, 255, 255, 0.1)",
                    border: "1px solid rgba(255, 255, 255, 0.22)",
                  }}
                />
                <Icon
                  className="w-3.5 h-3.5 text-white/90 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-inter font-medium text-[9.5px] lg:text-[10.5px] leading-[1.22] text-white/95">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ================= BOTTOM (MOBILE): 2x2 HIGHLIGHTS GRID ================= */}
        <div className="md:hidden promo-enter-right flex flex-col items-start w-full shrink-0">
          <div className="grid grid-cols-2 gap-1.5 w-full">
            {CAREER_SUPPORT_STEPS.map(({ icon: Icon, label }, idx) => (
              <div
                key={label}
                className="promo-feature-item rounded-[8px] px-2 py-2 flex items-center gap-1.5 backdrop-blur-md"
                style={{
                  "--stagger": idx,
                  background: "rgba(255, 255, 255, 0.09)",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                }}
              >
                <Icon
                  className="w-3.5 h-3.5 text-white/90 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-inter font-medium text-[9px] sm:text-[10px] leading-[1.18] text-white/95">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Banner4;
