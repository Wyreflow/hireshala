

import {
  Briefcase,
  Users,
  GraduationCap,
  TrendingUp,
} from "lucide-react";

const FEATURES = [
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
    <div className="w-full overflow-hidden rounded-[12px] border border-[#bfdbfe] border-t-4 border-t-[#2563eb] bg-white p-5 sm:p-6 font-sans shadow-[0_6px_20px_rgba(37,99,235,0.08)]">
      {/* Hero Content */}
      <div className="border-b border-[#e2e8f0] pb-4 text-left">
        {/* Badge */}
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-xs font-semibold text-[#1d4ed8]">
          <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
          <span>For Colleges &amp; TPOs</span>
        </div>

        {/* Heading */}
        <h1 className="text-lg font-bold leading-snug tracking-tight text-[#0f172a] sm:text-xl">
          Build Stronger Career Opportunities for Your Students
        </h1>

        {/* Description */}
        <p className="mt-1.5 text-xs leading-5 text-[#475569] sm:text-[13px]">
          Connect your students with jobs, internships, campus placements
          and industry programs through Hireshala.
        </p>
      </div>

      {/* Feature Cards */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 text-left">
        {FEATURES.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-[9px] border border-[#dbeafe] border-l-[3px] border-l-[#2563eb] bg-[#f8faff] p-3.5 transition-all duration-200 hover:border-[#93c5fd] hover:bg-white hover:shadow-[0_3px_10px_rgba(37,99,235,0.08)]"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[#dbeafe] bg-[#eff6ff] text-[#2563eb]">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#0f172a]">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-xs leading-5 text-[#64748b]">
                    {item.description}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

