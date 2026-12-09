import {
  Briefcase,
  Search,
  Layers3,
  MapPin,
  Monitor,
  Clock,
  Navigation,
} from "lucide-react";
import CandidateProfileSection from "./CandidateProfileSection";
import ProfileFieldIcon from "./ProfileFieldIcon";

const PreferenceColumn = ({ items }) => (
  <div className="space-y-3.5 sm:space-y-4.5">
    {items.map((item) => (
      <div key={item.label} className="flex items-start gap-2 sm:gap-3 min-w-0">
        <ProfileFieldIcon icon={item.icon} mobileSize={16} desktopSize={19} className="text-gray-400" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] sm:text-[12px] text-gray-400">{item.label}</p>
          <div className="mt-0.5 text-[12px] sm:text-[14px] font-semibold text-[#334155] break-words flex flex-wrap items-center gap-1.5">
            {item.badge ? (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  item.isOpen
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-600 border border-slate-200"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    item.isOpen ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                  }`}
                />
                {item.value}
              </span>
            ) : (
              item.value
            )}
          </div>
        </div>
      </div>
    ))}
  </div>
);

const CareerPreferences = ({ profileData }) => {
  const preferences = profileData?.preferences || {};

  const lookingFor = preferences.preferredJobTypes?.length
    ? preferences.preferredJobTypes.join(", ")
    : preferences.opportunity || "-";

  const combinedDomains = Array.from(
    new Set([
      ...(Array.isArray(preferences.preferredRoles) ? preferences.preferredRoles : []),
      ...(Array.isArray(preferences.preferredDomains) ? preferences.preferredDomains : []),
    ].filter(Boolean))
  );

  const domainRole = combinedDomains.length
    ? combinedDomains.join(", ")
    : preferences.role || "-";

  const preferredLocations = preferences.preferredLocations?.length
    ? preferences.preferredLocations.join(", ")
    : preferences.location || "-";

  const workMode = preferences.workMode || "-";
  const availability = preferences.availabilityToJoin || "-";
  const willingToRelocate =
    preferences.willingToRelocate === undefined ||
    preferences.willingToRelocate === null
      ? "-"
      : preferences.willingToRelocate
        ? "Yes"
        : "No";

  const hasOpenToWorkPreference = typeof preferences.openToWork === "boolean";
  const isOpenToWork = preferences.openToWork === true;

  const leftColumn = [
    {
      icon: Search,
      label: "Looking For",
      value: lookingFor,
    },
    {
      icon: Layers3,
      label: "Domain / Role",
      value: domainRole,
    },
    {
      icon: Briefcase,
      label: "Open to Work",
      value: hasOpenToWorkPreference
        ? isOpenToWork
          ? "Yes, I'm open"
          : "Not now"
        : "-",
      badge: hasOpenToWorkPreference,
      isOpen: isOpenToWork,
    },
  ];

  const rightColumn = [
    {
      icon: Monitor,
      label: "Preferred Work Mode",
      value: workMode,
    },
    {
      icon: MapPin,
      label: "Preferred Locations",
      value: preferredLocations,
    },
    {
      icon: Clock,
      label: "Availability to Join",
      value: availability,
    },
    {
      icon: Navigation,
      label: "Willing to Relocate",
      value: willingToRelocate,
    },
  ];

  return (
    <CandidateProfileSection
      title="Career Preferences"
      icon={Briefcase}
      editPath="/career-preferences"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 sm:gap-x-6 lg:gap-x-16 gap-y-3.5 sm:gap-y-5 px-3 sm:px-6 py-3.5 sm:py-5">
        <PreferenceColumn items={leftColumn} />
        <PreferenceColumn items={rightColumn} />
      </div>
    </CandidateProfileSection>
  );
};

export default CareerPreferences;
