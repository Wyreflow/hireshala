

import {
  Briefcase,
  Users,
  GraduationCap,
  TrendingUp,
} from "lucide-react";

const FEATURE_CARDS = [
  {
    icon: Briefcase,
    title: "Campus Placements",
    description:
      "Connect your students with top recruiters for on-campus and virtual placement drives.",
  },
  {
    icon: Users,
    title: "Internship Programs",
    description:
      "Help students gain real-world experience through curated internship opportunities.",
  },
  {
    icon: GraduationCap,
    title: "Industry Workshops",
    description:
      "Bring industry experts to your campus for skill-building workshops and seminars.",
  },
  {
    icon: TrendingUp,
    title: "Career Programs",
    description:
      "Structured career development programs designed for student success.",
  },
];

export default function CollegePartnersHero() {
  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#0047C0_0%,#012C95_100%)] px-4 py-16 font-sans text-white sm:px-6 lg:px-8">      <div className="mx-auto w-full max-w-7xl">

      {/* Hero Content */}
      <div className="mx-auto max-w-4xl text-center">

        {/* Badge */}
        <div className="mb-6 inline-flex items-center gap-2.5 rounded-full bg-yellow-300 px-5 py-2.5 sm:px-6 sm:py-3 text-sm sm:text-base font-extrabold text-[#002C95] shadow-md transition-transform duration-200 hover:scale-105">
          <span className="h-2.5 w-2.5 rounded-full bg-[#002C95]" />
          <span>For Colleges & TPOs</span>
        </div>

        {/* Heading */}
        <h1 className="text-xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl">
          Build Stronger Career Opportunities for <br className="hidden sm:block" /> Your Students
        </h1>

        {/* Description */}
        <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-white sm:text-lg">
          Connect your students with jobs, internships, campus placements
          and industry programs through Hireshala.
        </p>
      </div>



      {/* Feature Cards */}
      <div className="mt-12 grid grid-cols-1 gap-5 text-left sm:grid-cols-2 lg:grid-cols-4">

        {FEATURE_CARDS.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="rounded-xl border border-[#DCE5F2] bg-white p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[#B9C9E5] hover:shadow-[0_8px_25px_rgba(0,32,104,0.08)]"
          >
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg bg-[#EEF3FF] text-[#003399]">
              <Icon className="h-5 w-5" />
            </div>

            <h3 className="text-lg font-bold text-[#002068]">
              {title}
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              {description}
            </p>
          </div>
        ))}

      </div>
    </div>
    </div>
  );
}

