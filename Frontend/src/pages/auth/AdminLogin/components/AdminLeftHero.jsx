import { Link } from "react-router-dom";
import { Settings, ShieldCheck, TrendingUp } from "lucide-react";
import MainLogo from "../../../../assets/icons/main_logo.svg";

const adminFeatures = [
  {
    icon: Settings,
    title: "Organization Configuration",
  },
  {
    icon: ShieldCheck,
    title: "Enterprise Security",
  },
  {
    icon: TrendingUp,
    title: "Root Access Management",
  },
];

export default function AdminLeftHero() {
  return (
    <div className="relative w-full lg:w-[46%] xl:w-[42%] bg-gradient-to-b from-[#0A4ABF] via-[#0943AF] to-[#073691] flex flex-col justify-between p-8 sm:p-12 lg:p-16 text-white overflow-hidden shrink-0 select-none min-h-[460px] lg:min-h-screen">
      {/* Decorative ambient radial gradients */}
      <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full bg-sky-400/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-blue-500/20 blur-3xl pointer-events-none" />

      {/* Decorative concentric circular background rings (top-right) */}
      <svg
        className="absolute -top-16 -right-16 w-80 h-80 sm:w-96 sm:h-96 pointer-events-none opacity-45"
        viewBox="0 0 400 400"
        fill="none"
      >
        <circle cx="400" cy="0" r="140" stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="400" cy="0" r="230" stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="400" cy="0" r="330" stroke="#FFFFFF" strokeWidth="1.5" />
      </svg>

      {/* Decorative concentric circular background rings (bottom-left) */}
      <svg
        className="absolute -bottom-24 -left-24 w-96 h-96 sm:w-[440px] sm:h-[440px] pointer-events-none opacity-45"
        viewBox="0 0 440 440"
        fill="none"
      >
        <circle cx="0" cy="440" r="170" stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="0" cy="440" r="280" stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="0" cy="440" r="390" stroke="#FFFFFF" strokeWidth="1.5" />
      </svg>

      {/* Top Header & Logo */}
      <div className="relative z-10">
        <Link to="/" className="inline-block focus:outline-none transition-transform hover:opacity-95">
          <img
            src={MainLogo}
            alt="HireShala Logo"
            className="h-8 sm:h-9 w-auto object-contain drop-shadow-sm" loading="lazy" decoding="async" />
        </Link>
      </div>

      {/* Middle Content */}
      <div className="relative z-10 my-auto py-10 lg:py-4">
        {/* Main Heading */}
        <div className="space-y-3">
          <h1 className="text-3xl sm:text-4xl xl:text-[42px] font-bold leading-[1.18] tracking-tight text-white">
            System Control
            <br />
            <span className="bg-gradient-to-r from-[#38BDF8] to-[#7DD3FC] bg-clip-text text-transparent">
              &amp; Administration
            </span>
          </h1>

          <p className="text-white/85 text-sm sm:text-base max-w-[340px] leading-relaxed font-normal pt-1">
            Manage users, applications and platform settings — all in one place.
          </p>
        </div>

        {/* 3 Feature Badges */}
        <div className="mt-10 sm:mt-12 space-y-4">
          {adminFeatures.map((item) => {
            const IconComponent = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-center gap-4 group transition-all duration-200"
              >
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/[0.12] backdrop-blur-md border border-white/20 flex items-center justify-center text-white shrink-0 shadow-sm transition-all duration-200 group-hover:bg-white/[0.18] group-hover:border-white/35 group-hover:scale-105">
                  <IconComponent className="w-5 h-5 text-white stroke-[2]" />
                </div>
                <span className="text-white font-medium text-sm sm:text-[15px] tracking-wide text-white/95">
                  {item.title}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Empty bottom space to maintain flex-between balance */}
      <div className="hidden lg:block h-6 relative z-10" />
    </div>
  );
}
