import { memo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../../utils/helper/recruiterBasePath";
import {
  Briefcase,
  Users,
  UserCheck,
  CheckCircle2,
  Trash2,
} from "lucide-react";

const StatCard = memo(
  ({
    label,
    value,
    subtext,
    icon: Icon,
    iconColor,
    iconBg,
    iconBorder,
    badgeBg,
    accentGradient,
    loading,
    onClick,
  }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="w-full text-left bg-white rounded-xl border border-slate-200/90 p-3.5 sm:p-4 shadow-2xs flex flex-col justify-between h-[90px] relative overflow-hidden group hover:border-blue-200 hover:shadow-xs transition-all cursor-pointer disabled:cursor-default"
    >
      {/* Top Row: Label */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-500 text-xs font-medium tracking-wide truncate">
          {label}
        </span>
      </div>

      {/* Bottom Row: Large Value */}
      <div className="flex items-end justify-between gap-2">
        {loading ? (
          <div className="h-7 w-14 bg-slate-100 animate-pulse rounded-lg" />
        ) : (
          <span className="text-2xl font-medium text-slate-900 tracking-tight leading-none">
            {value}
          </span>
        )}
      </div>
    </button>
  )
);
StatCard.displayName = "StatCard";

const DashboardStats = ({ stats, loading }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);

  const cards = [
    {
      label: "Active Opportunities",
      value: stats?.activeOpportunities ?? 0,
      subtext: "Live Listings",
      icon: Briefcase,
      iconColor: "text-[#003996]",
      iconBg: "bg-blue-50/90",
      iconBorder: "border-blue-100",
      badgeBg: "bg-blue-50",
      accentGradient: "from-[#003996] to-[#005DF6]",
      onClick: () => {
        const el = document.getElementById("recent-opportunities-section");
        if (el) el.scrollIntoView({ behavior: "smooth" });
      },
    },
    {
      label: "Total Applications",
      value: stats?.totalApplications ?? 0,
      subtext: "Applicants",
      icon: Users,
      iconColor: "text-[#7C3AED]",
      iconBg: "bg-purple-50/90",
      iconBorder: "border-purple-100",
      badgeBg: "bg-purple-50",
      accentGradient: "from-[#7C3AED] to-purple-500",
      onClick: () => navigate(`${basePath}/applications`),
    },
    {
      label: "Shortlisted",
      value: stats?.shortlisted ?? 0,
      subtext: "In Review",
      icon: UserCheck,
      iconColor: "text-[#D97706]",
      iconBg: "bg-amber-50/90",
      iconBorder: "border-amber-100",
      badgeBg: "bg-amber-50",
      accentGradient: "from-[#EA580C] to-amber-500",
      onClick: () => navigate(`${basePath}/shortlisted`),
    },
    {
      label: "Selected",
      value: stats?.selected ?? 0,
      subtext: "Hired",
      icon: CheckCircle2,
      iconColor: "text-[#059669]",
      iconBg: "bg-emerald-50/90",
      iconBorder: "border-emerald-100",
      badgeBg: "bg-emerald-50",
      accentGradient: "from-[#059669] to-emerald-400",
      onClick: () => navigate(`${basePath}/applications?status=Selected`),
    },
    ...(!isManagedPortal
      ? [
          {
            label: "Deleted",
            value: stats?.deletedOpportunities ?? 0,
            subtext: "Opportunities",
            icon: Trash2,
            iconColor: "text-[#DC2626]",
            iconBg: "bg-rose-50/90",
            iconBorder: "border-rose-100",
            badgeBg: "bg-rose-50",
            accentGradient: "from-[#DC2626] to-rose-400",
          },
        ]
      : []),
  ];

  return (
    <div
      className={`grid grid-cols-2 sm:grid-cols-3 ${
        isManagedPortal ? "lg:grid-cols-4" : "lg:grid-cols-5"
      } gap-3.5 sm:gap-4 md:gap-5 w-full`}
    >
      {cards.map((card) => (
        <StatCard
          key={card.label}
          label={card.label}
          value={card.value}
          subtext={card.subtext}
          icon={card.icon}
          iconColor={card.iconColor}
          iconBg={card.iconBg}
          iconBorder={card.iconBorder}
          badgeBg={card.badgeBg}
          accentGradient={card.accentGradient}
          loading={loading}
          onClick={card.onClick}
        />
      ))}
    </div>
  );
};

export default memo(DashboardStats);
