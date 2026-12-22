
import { Link } from "react-router-dom";
import { Check, ArrowUpRight } from "lucide-react";
import MainLogo from "../../../assets/icons/main_logo.svg";
import HireshalaLogo from "../../../assets/icons/logo.webp";
import ShieldIcon from "../../../assets/icons/shieldIcon.svg";
import RocketIcon from "../../../assets/icons/rocketIcon.svg";
import ContainerIcon from "../../../assets/icons/containerIcon.svg";
import RecruiterLeftPanel from "../../../assets/webp/recruiter_left.webp";
import RecruiterMobileLeftPanel from "../../../assets/webp/recruiter_mobile.webp";

export const registrationFeatures = [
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
    customIcon: true,
    title: "Simple Hiring Management",
    description: "Track applications and candidate progress.",
  },
];

export const recruiterFeatures = [
  {
    icon: ShieldIcon,
    label: "Verified Candidate Profiles",
  },
  {
    icon: RocketIcon,
    label: "Rapid Campus Hiring",
  },
  {
    icon: ContainerIcon,
    label: "Insightful Analytics",
  },
];

export default function RecruiterLeftHero({ variant = "registration" }) {
  if (variant === "registration" || variant === "signup" || variant === "login") {
    return (
      <>
        {/* MOBILE HERO (lg:hidden) */}
        <div className="flex flex-col relative w-full overflow-hidden text-white bg-[#004AC6] px-6 pt-7 pb-24 sm:pb-32 lg:hidden">
          {/* Decorative background rings */}
          <div className="absolute -top-20 -left-20 w-[16rem] h-[16rem] rounded-full border-[1.5rem] border-white/10 pointer-events-none" />
          <div className="absolute -bottom-10 -right-16 w-[16rem] h-[16rem] rounded-full border-[1.5rem] border-white/10 pointer-events-none" />

          {/* Top Logo */}
          <div className="relative z-10 mb-5 pt-5 sm:pt-6">
            <Link to="/" className="inline-block focus:outline-none -ml-[26px] sm:-ml-[30px]">
              <img
                src={MainLogo}
                alt="Hireshala"
                className="w-48 sm:w-56 h-auto object-contain" loading="lazy" decoding="async" />
            </Link>
          </div>

          {/* Content */}
          <div className="relative z-10">
            <h1 className="text-2xl sm:text-3xl font-semibold leading-tight text-white tracking-tight">
              Hire the right talent.
              <br />
              Grow your team.
            </h1>

            <p className="mt-2.5 text-xs sm:text-sm text-white/80 leading-relaxed max-w-[340px]">
              Create your recruiter account to post jobs, review applications and connect with candidates—all in one place.
            </p>

            <div className="mt-5 flex flex-col gap-3.5 max-w-[340px]">
              {registrationFeatures.map((item) => {
                const IconComponent = item.icon;
                return (
                  <div key={item.title} className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.14] backdrop-blur-md border border-white/10">
                      {item.customIcon ? (
                        <svg
                          className="h-4.5 w-4.5 text-white"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect width="18" height="18" x="3" y="3" rx="4" />
                          <line x1="8" x2="16" y1="8" y2="8" />
                          <line x1="8" x2="16" y1="12" y2="12" />
                          <line x1="8" x2="16" y1="16" y2="16" />
                        </svg>
                      ) : (
                        <IconComponent
                          className="h-4.5 w-4.5 text-white"
                          strokeWidth={2.5}
                        />
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-white/75 mt-0.5 leading-normal">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* DESKTOP HERO (hidden lg:flex) */}
        <div className="hidden lg:flex relative w-1/2 min-w-0 h-full overflow-hidden bg-[#004AC6] flex-col justify-between px-10 xl:px-14 2xl:px-16 py-10 xl:py-12 select-none">
          {/* Decorative background rings matching reference design */}
          <div className="absolute -top-32 -left-32 w-[30rem] h-[30rem] rounded-full border-[2.75rem] border-white/10 pointer-events-none" />
          <div className="absolute -right-32 bottom-12 w-[26rem] h-[26rem] rounded-full border-[2.5rem] border-white/10 pointer-events-none" />

          {/* Top Logo */}
          <div className="relative z-10 pt-8 xl:pt-11">
            <Link to="/" className="inline-block focus:outline-none -ml-[30px] xl:-ml-[34px]">
              <img
                src={MainLogo}
                alt="Hireshala"
                className="w-56 xl:w-64 h-auto object-contain" loading="lazy" decoding="async" />
            </Link>
          </div>

          {/* Main content block */}
          <div className="relative z-10 flex flex-col justify-center my-auto pt-2 xl:pt-4">
            {/* Headline */}
            <h1 className="text-3xl sm:text-4xl xl:text-[40px] 2xl:text-[44px] font-semibold text-white leading-[1.16] tracking-tight">
              Hire the right talent.
              <br />
              Grow your team.
            </h1>

            {/* Subtext */}
            <p className="mt-3.5 xl:mt-4 text-sm sm:text-base xl:text-[16px] text-white/80 leading-relaxed max-w-[460px]">
              Create your recruiter account to post jobs, review applications and connect with candidates—all in one place.
            </p>

            {/* 3 feature items */}
            <div className="mt-7 xl:mt-8 flex flex-col gap-4.5 xl:gap-5">
              {registrationFeatures.map((item) => {
                const IconComponent = item.icon;
                return (
                  <div key={item.title} className="flex items-center gap-4 xl:gap-5">
                    <div className="flex h-12 w-12 xl:h-13 xl:w-13 shrink-0 items-center justify-center rounded-2xl bg-white/[0.14] backdrop-blur-md border border-white/10">
                      {item.customIcon ? (
                        <svg
                          className="h-5 w-5 xl:h-6 xl:w-6 text-white"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect width="18" height="18" x="3" y="3" rx="4" />
                          <line x1="8" x2="16" y1="8" y2="8" />
                          <line x1="8" x2="16" y1="12" y2="12" />
                          <line x1="8" x2="16" y1="16" y2="16" />
                        </svg>
                      ) : (
                        <IconComponent
                          className="h-5 w-5 xl:h-6 xl:w-6 text-white"
                          strokeWidth={2.5}
                        />
                      )}
                    </div>
                    <div>
                      <h3 className="text-base xl:text-[17px] font-bold text-white leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs xl:text-sm text-white/75 mt-0.5 leading-normal">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </>
    );
  }
  if (variant === "gradient") {
    return (
      <>
        <div className="flex flex-col relative w-full overflow-hidden text-white bg-gradient-to-br from-[#0A56D8] via-[#004AC6] to-[#003AA3] px-8 pt-8 pb-14 lg:hidden">
          <div className="absolute -top-24 -left-24 w-[20rem] h-[20rem] rounded-full border-[1.5rem] border-white/10 pointer-events-none" />
          <div className="mx-auto flex w-full max-w-[340px] flex-col items-start justify-center text-left">
            <img src={HireshalaLogo} alt="Hireshala" className="w-36 object-contain" loading="lazy" decoding="async" />
            <div className="flex items-center justify-center gap-1.5 mt-1">
              <span className="w-3 h-[1px] bg-[#4DA7FB] opacity-80"></span>
              <p className="text-[9px] font-bold uppercase text-white tracking-[0.2em]">
                RECRUIT. CONNECT. GROW.
              </p>
              <span className="w-3 h-[1px] bg-[#4DA7FB] opacity-80"></span>
            </div>
          </div>

          <h1 className="mx-auto mt-5 w-full max-w-[340px] text-left text-base font-bold leading-snug text-white">
            Hire the next generation of talent.
          </h1>

          <p className="mx-auto mt-2.5 w-full max-w-[340px] text-left text-xs leading-relaxed text-white/80">
            Post jobs, manage applications, and connect with qualified candidates all from one platform.
          </p>

          <div className="mx-auto mt-5 flex w-full max-w-[340px] flex-col gap-2.5">
            {recruiterFeatures.map(({ icon, label }) => (
              <div key={label} className="flex items-center gap-3 text-xs font-semibold text-white/95">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 backdrop-blur-sm">
                  <img src={icon} alt="" className="h-4 w-4 object-contain" loading="lazy" decoding="async" />
                </div>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden lg:flex relative w-1/2 min-w-0 overflow-hidden bg-gradient-to-br from-[#0A56D8] via-[#004AC6] to-[#003AA3]">
          <div className="absolute -top-24 -left-24 w-[30.25rem] h-[30.25rem] rounded-full border-[2.625rem] border-white/10" />
          <div className="absolute bottom-[2.1875rem] -right-[5.625rem] w-[22.75rem] h-[22.75rem] rounded-full border-[1.995rem] border-white/10" />

          <div className="relative z-10 flex flex-col justify-center h-full px-8 lg:px-10 xl:px-14 2xl:px-16 py-8">
            <div className="absolute top-20 left-8 flex flex-col items-center">
              <img
                src={HireshalaLogo}
                alt="Hireshala"
                className="w-72 object-contain" loading="lazy" decoding="async" />
              <div className="flex items-center justify-center gap-1 mt-1">
                <span className="w-4 h-[1px] bg-[#4DA7FB] opacity-80"></span>
                <p className="text-[0.49rem] font-semibold uppercase text-white tracking-[0.25rem] leading-none whitespace-nowrap">
                  RECRUIT.CONNECT.GROW.
                </p>
                <span className="w-4 h-[1px] bg-[#4DA7FB] opacity-80"></span>
              </div>
            </div>

            <h1 className="text-white text-xl xl:text-3xl font-medium leading-snug max-w-[50rem]">
              Hire the next generation of talent.
            </h1>

            <p className="mt-5 text-white/80 text-[15px] xl:text-[16px] leading-relaxed max-w-[38rem]">
              Post jobs, manage applications, and connect with qualified candidates all from one platform.
            </p>

            <div className="mt-8 flex flex-col gap-6">
              {recruiterFeatures.map(({ icon, label }) => (
                <div key={label} className="flex items-center gap-5">
                  <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center">
                    <img src={icon} alt={label} className="w-5 h-5 object-contain" loading="lazy" decoding="async" width="20" height="20" />
                  </div>
                  <span className="text-white text-sm xl:text-[15px] font-medium">
                    {label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="flex relative w-full lg:hidden bg-[#004AC6]">
        <img src={RecruiterMobileLeftPanel} alt="Hireshala Mobile Background" className="w-full h-auto object-cover" loading="lazy" decoding="async" />
      </div>

      <div className="hidden lg:flex relative w-1/2 min-w-0 bg-white items-center justify-center overflow-hidden">
        <img src={RecruiterLeftPanel} alt="Recruiter Background" className="w-full h-full object-cover" loading="lazy" decoding="async" />
      </div>
    </>
  );
}
