import { ArrowLeft, ArrowUpRight, Check, List } from "lucide-react";
import { Link } from "react-router-dom";
import HireshalaLogo from "../../../assets/icons/logo.webp";

const DEFAULT_FEATURES = [
  {
    icon: Check,
    title: "Qualified Candidates",
    description: "Find talent for your hiring needs.",
  },
  {
    icon: ArrowUpRight,
    title: "Jobs & Internships",
    description: "Publish opportunities with ease.",
  },
  {
    icon: List,
    title: "Simple Hiring Management",
    description: "Track applications and candidate progress.",
  },
];

const CANDIDATE_HERO_PROPS = Object.freeze({
  heroTitle: "Your next career step starts",
  heroAccent: "here.",
  heroAccentClassName: "block text-[#8CE7FF]",
  heroDescription: "",
  heroFeatureItems: null,
  heroBenefits: [
    "Explore Exciting Career Opportunities",
    "Unlock Exclusive Premium Opportunities",
    "Get the Career Support You Need",
  ],
  heroFooter: "Jobs. Internships. Career Support.",
  mobileHeroLogoOnly: true,
});

export function CandidateAuthLayout({ children, onBack, ...props }) {
  return (
    <AuthSplitLayout onBack={onBack} {...CANDIDATE_HERO_PROPS} {...props}>
      {children}
    </AuthSplitLayout>
  );
}

export default function AuthSplitLayout({
  children,
  onBack,
  heroTitle = "Hire the right talent.",
  heroAccent = "Grow your team.",
  heroDescription = "Create your recruiter account to post jobs, review applications and connect with candidates—all in one place.",
  heroBenefits = [],
  heroFeatureItems = DEFAULT_FEATURES,
  heroAccentClassName = "block text-white",
  heroBrand = true,
  heroFooter = "",
  mobileHeroLogoOnly = false,
}) {
  return (
    <div
      className="relative flex min-h-screen w-full flex-col overflow-hidden bg-[#0648B9] lg:h-screen lg:min-h-[720px] lg:flex-row"
      style={{
        fontFamily:
          "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
        background:
          "linear-gradient(115deg, #0756C9 0%, #0648B9 58%, #0754C7 100%)",
      }}
    >
      <button
        type="button"
        onClick={onBack}
        className="absolute right-5 top-4 z-30 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        Back
      </button>

      <section
        className={`relative z-10 flex w-full flex-col justify-center text-white lg:h-full lg:w-[55%] lg:py-12 lg:pr-8 ${
          mobileHeroLogoOnly
            ? "px-6 pr-24 pt-6 pb-5 sm:px-12 sm:pr-28 sm:pt-7 sm:pb-6"
            : "px-7 pt-20 pb-10 sm:px-12 sm:pt-20 sm:pb-10"
        } ${heroBrand ? "lg:pl-[7%]" : "lg:pl-[16%]"}`}
      >
        {heroBrand && (
          <>
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -left-28 -top-28 h-[30rem] w-[30rem] rounded-full border-[2.5rem] border-white/[0.07] ${
                mobileHeroLogoOnly ? "hidden lg:block" : ""
              }`}
            />
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-44 -right-28 h-[26rem] w-[26rem] rounded-full border-[2rem] border-white/[0.06] ${
                mobileHeroLogoOnly ? "hidden lg:block" : ""
              }`}
            />
          </>
        )}

        <div className="relative z-10 flex flex-col">
          {heroBrand && (
            <div className={mobileHeroLogoOnly ? "mb-0 w-fit max-w-full lg:mb-6" : "mb-6"}>
              <Link to="/" className="inline-block max-w-full" aria-label="Hireshala home">
                <img
                  src={HireshalaLogo}
                  alt="Hireshala"
                  className={
                    mobileHeroLogoOnly
                      ? "w-52 sm:w-56 max-w-full h-auto object-contain"
                      : "w-56 h-auto object-contain"
                  }
                />
              </Link>
              <div className="mt-1 flex items-center gap-1.5">
                <span aria-hidden="true" className="h-px w-4 bg-[#4DA7FB]" />
                <p className="text-[8.5px] sm:text-[9px] font-bold uppercase leading-none tracking-[0.18em] sm:tracking-[0.2em] text-white whitespace-nowrap">
                  Recruit. Connect. Grow.
                </p>
                <span aria-hidden="true" className="h-px w-4 bg-[#4DA7FB]" />
              </div>
            </div>
          )}

          <div className={mobileHeroLogoOnly ? "hidden lg:block" : undefined}>
            <h1 className="max-w-[560px] text-[30px] font-bold leading-[1.18] tracking-tight sm:text-[36px] lg:text-[38px] xl:text-[40px]">
              {heroTitle}{" "}
              <span className={heroAccentClassName}>{heroAccent}</span>
            </h1>

            {heroDescription && (
              <p className="mt-4 max-w-[460px] text-[14px] leading-6 text-white/80 sm:text-[16px]">
                {heroDescription}
              </p>
            )}

            {heroFeatureItems ? (
              <div className="mt-6 flex max-w-[460px] flex-col gap-4">
                {heroFeatureItems.map(({ icon: Icon, title, description }) => (
                  <div key={title} className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.14]">
                      <Icon
                        aria-hidden="true"
                        className="h-5 w-5 text-white"
                        strokeWidth={2.5}
                      />
                    </div>
                    <div>
                      <h2 className="text-[15px] font-bold leading-snug text-white sm:text-[17px]">
                        {title}
                      </h2>
                      <p className="mt-0.5 text-[12px] leading-normal text-white/75 sm:text-sm">
                        {description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <ul
                className={`flex flex-col gap-4 text-[15px] font-medium sm:text-[16px] ${
                  heroDescription ? "mt-5" : "mt-7"
                }`}
              >
                {heroBenefits.map((benefit) => (
                  <li key={benefit} className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#8CE7FF]"
                    />
                    {benefit}
                  </li>
                ))}
              </ul>
            )}

            {heroFooter && (
              <>
                <div className="mt-7 h-px w-full max-w-[380px] bg-white/40" />
                <p className="mt-6 text-[15px] font-semibold sm:text-[16px]">
                  {heroFooter}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <main className="relative z-10 flex w-full flex-1 items-center justify-center px-4 pb-8 sm:px-8 lg:h-full lg:w-[45%] lg:flex-none lg:justify-start lg:px-4 lg:py-4">
        <div className="w-full max-w-[460px] rounded-[18px] border border-slate-100 bg-white px-5 py-5 shadow-[0_8px_24px_rgba(0,20,70,0.12)] sm:px-7 sm:py-6 xl:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
