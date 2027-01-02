import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../../../../components/Common_ui/Button/Button";
import { CheckCircle, AlertCircle, X, ChevronDown, ChevronUp } from "lucide-react";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
import { getCandidateDashboard } from "../../../../services/candidate/candidateServices";

function ProfileBadgeItem({ label, completed, onClick }) {
  const bgClass = completed
    ? "bg-emerald-50 hover:bg-emerald-100/80 text-emerald-700 border border-emerald-200/80"
    : "bg-[#FFDAD64D] hover:bg-[#FFDAD680] text-[#BA1A1A] border border-[#BA1A1A]/20";
  const textClass = completed ? "text-emerald-700" : "text-[#BA1A1A]";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 py-0.5 h-[22px] sm:h-[26px] rounded-full whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 ${bgClass}`}
      title={completed ? `Completed: ${label} (Click to edit)` : `Incomplete: ${label} (Click to update)`}
    >
      {completed ? (
        <CheckCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-600 shrink-0" />
      ) : (
        <AlertCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#BA1A1A] shrink-0" />
      )}
      <span className={`text-[10px] sm:text-[12px] font-medium leading-none ${textClass}`}>
        {label}
      </span>
    </button>
  );
}

const formatSectionLabel = (secKey) => {
  if (!secKey) return "";
  const key = String(secKey).toLowerCase().trim();
  const map = {
    personal: "Personal Information",
    "personal info": "Personal Information",
    "personal information": "Personal Information",
    personalinfo: "Personal Information",
    academics: "Academic Details",
    academic: "Academic Details",
    "academic details": "Academic Details",
    education: "Academic Details",
    experience: "Work Experience",
    "work experience": "Work Experience",
    workexperience: "Work Experience",
    work_experience: "Work Experience",
    preferences: "Career Preferences",
    careerpreferences: "Career Preferences",
    "career preferences": "Career Preferences",
    resume: "Resume Link",
    "resume link": "Resume Link",
    "resume / cv": "Resume Link",
    cv: "Resume Link",
  };
  return map[key] || (typeof secKey === "string" ? secKey.charAt(0).toUpperCase() + secKey.slice(1) : String(secKey));
};

const getSectionRoute = (secKeyOrLabel) => {
  if (!secKeyOrLabel) return "/student/profile";
  const key = String(secKeyOrLabel).toLowerCase().trim();

  if (key.includes("work") || key.includes("exp")) {
    return "/work-experience";
  }
  if (key.includes("acad") || key.includes("edu")) {
    return "/academic-credentials";
  }
  if (key.includes("pref")) {
    return "/career-preferences";
  }
  if (key.includes("resum") || key.includes("cv")) {
    return "/resume-upload";
  }
  if (key.includes("person") || key.includes("info")) {
    return "/personal-info";
  }
  return "/student/profile";
};

const DEFAULT_BADGES = [
  { key: "personal", label: "Personal Information", completed: false },
  { key: "academics", label: "Academic Details", completed: false },
  { key: "experience", label: "Work Experience", completed: false },
  { key: "preferences", label: "Career Preferences", completed: false },
  { key: "resume", label: "Resume Link", completed: false },
];

export default function ProfileCompletionCard({
  percentage: propPercentage,
  dashboardData: propDashboardData,
}) {
  const navigate = useNavigate();
  const [showMobileDetails, setShowMobileDetails] = useState(false);
  const [completionPercentage, setCompletionPercentage] = useState(propPercentage ?? 0);
  // const [profileCompleted, setProfileCompleted] = useState(false);
  const [profileCompleted, setProfileCompleted] = useState(
  Boolean(propDashboardData?.profileCompleted) || (propPercentage ?? 0) >= 100
);
  const [incompleteSections, setIncompleteSections] = useState([
    "personal",
    "academics",
    "experience",
    "preferences",
    "resume",
  ]);
  // const [badges, setBadges] = useState([
  //   { key: "personal", label: "Personal Info", completed: false },
  //   { key: "academics", label: "Education", completed: false },
  //   { key: "preferences", label: "Preferences", completed: false },
  //   { key: "experience", label: "Work Experience", completed: false },
  //   { key: "resume", label: "Resume", completed: false },
  // ]);

  const [badges, setBadges] = useState(() =>
  (propPercentage ?? 0) >= 100
    ? DEFAULT_BADGES.map((b) => ({ ...b, completed: true }))
    : DEFAULT_BADGES
);



  const applyDashboardData = (data) => {
    if (!data) return;

    const fetchedPercentage =
      data?.profileCompletionPercentage ??
      data?.completionPercentage ??
      data?.percentage;
    if (fetchedPercentage !== undefined && fetchedPercentage !== null) {
      setCompletionPercentage(Number(fetchedPercentage) || 0);
    }

    if (data?.profileCompleted !== undefined) {
      setProfileCompleted(Boolean(data.profileCompleted));
    } else if (fetchedPercentage !== undefined) {
      setProfileCompleted(Number(fetchedPercentage) >= 100);
    }

    if (data?.sections && typeof data.sections === "object" && !Array.isArray(data.sections)) {
      const newBadges = [];
      const incSections = [];

      if (Array.isArray(data.sections.completed)) {
        data.sections.completed.forEach((sec) => {
          newBadges.push({ key: sec, label: formatSectionLabel(sec), completed: true });
        });
      }
      if (Array.isArray(data.sections.incomplete)) {
        data.sections.incomplete.forEach((sec) => {
          incSections.push(sec);
          newBadges.push({ key: sec, label: formatSectionLabel(sec), completed: false });
        });
      }

      setIncompleteSections(incSections);
      if (newBadges.length > 0) {
        setBadges(newBadges);
        const completedCount = newBadges.filter((b) => b.completed).length;
        const derivedPct = Math.round((completedCount / newBadges.length) * 100);
        setCompletionPercentage(derivedPct);
        setProfileCompleted(derivedPct >= 100);
      }
    } else if (data?.badges && Array.isArray(data.badges)) {
      const formattedBadges = data.badges.map((b) => ({
        ...b,
        key: b.key || b.name || b.label,
        label: formatSectionLabel(b.label || b.name || b.key),
        completed: Boolean(b.completed),
      }));
      setBadges(formattedBadges);
      setIncompleteSections(
        formattedBadges.filter((b) => !b.completed).map((b) => b.key || b.label)
      );
      if (formattedBadges.length > 0) {
        const completedCount = formattedBadges.filter((b) => b.completed).length;
        const derivedPct = Math.round((completedCount / formattedBadges.length) * 100);
        setCompletionPercentage(derivedPct);
        setProfileCompleted(derivedPct >= 100);
      }
    } else if (Array.isArray(data?.sections)) {
      const formattedBadges = data.sections.map((s) => ({
        key: s.key || s.name || s.label || s,
        label: formatSectionLabel(s.name || s.label || s),
        completed: Boolean(s.completed),
      }));
      setBadges(formattedBadges);
      setIncompleteSections(
        formattedBadges.filter((s) => !s.completed).map((s) => s.key || s.label)
      );
      if (formattedBadges.length > 0) {
        const completedCount = formattedBadges.filter((s) => s.completed).length;
        const derivedPct = Math.round((completedCount / formattedBadges.length) * 100);
        setCompletionPercentage(derivedPct);
        setProfileCompleted(derivedPct >= 100);
      }
    }
  };

  const [prevPropPct, setPrevPropPct] = useState(propPercentage);
  if (propPercentage !== prevPropPct) {
    setPrevPropPct(propPercentage);
    if (propPercentage !== undefined && propPercentage !== null) {
      setCompletionPercentage(propPercentage);
      setProfileCompleted(propPercentage >= 100);
    }
  }

  const [prevDashboardData, setPrevDashboardData] = useState(propDashboardData);
  if (propDashboardData !== prevDashboardData) {
    setPrevDashboardData(propDashboardData);
    if (propDashboardData) {
      applyDashboardData(propDashboardData);
    }
  }

  useEffect(() => {
    if (propDashboardData !== undefined) return;

    const fetchDashboard = async () => {
      try {
        const result = await getCandidateDashboard();
        if (result?.success) {
          applyDashboardData(result.data?.data || result.data);
        }
      } catch (error) {
        console.error("Failed to fetch candidate dashboard in ProfileCompletionCard:", error);
      }
    };

    void fetchDashboard();
  }, [propDashboardData]);

  const displayPercentage = completionPercentage ?? 0;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (displayPercentage / 100) * circumference;
  const isComplete = profileCompleted || displayPercentage >= 100;

  const [mountTimestamp] = useState(() => Date.now());
  const [dismissedInSession, setDismissedInSession] = useState(false);

  const getCycleFlags = () => {
    try {
      const now = mountTimestamp;
      const completedAtRaw = localStorage.getItem("profileCompletedAt");
      const dismissedAtRaw = localStorage.getItem("profileCardDismissedAt");

      const completedAt = completedAtRaw ? Number(completedAtRaw) : now;
      const dismissedAt = dismissedAtRaw ? Number(dismissedAtRaw) : null;

      const monthlyDue =
        isComplete && Number.isFinite(completedAt) && now - completedAt >= THIRTY_DAYS_MS;
      const dismissedRecently =
        dismissedInSession ||
        (dismissedAt !== null && Number.isFinite(dismissedAt) && now - dismissedAt < THIRTY_DAYS_MS);

      return {
        isMonthlyReminder: monthlyDue,
        isDismissedForCycle: dismissedRecently,
      };
    } catch {
      return {
        isMonthlyReminder: false,
        isDismissedForCycle: dismissedInSession,
      };
    }
  };

  useEffect(() => {
    if (!isComplete) return;
    try {
      if (!localStorage.getItem("profileCompletedAt")) {
        localStorage.setItem("profileCompletedAt", String(Date.now()));
      }
    } catch {
      // Ignore storage errors
    }
  }, [isComplete]);

  const { isMonthlyReminder, isDismissedForCycle } = getCycleFlags();

  const handleDismissCard = () => {
    try {
      const now = String(Date.now());
      if (!localStorage.getItem("profileCompletedAt")) {
        localStorage.setItem("profileCompletedAt", now);
      }
      localStorage.setItem("profileCardDismissedAt", now);
    } catch {
      // Ignore storage errors
    }
    setDismissedInSession(true);
  };

  const isWaitingForDashboard = propDashboardData == null && (propPercentage == null || propPercentage === 0);

  if (isDismissedForCycle && (isComplete || isWaitingForDashboard)) {
    return null;
  }

  const getDynamicTitle = () => {
    if (isComplete) {
      return "Profile Completed!";
    }
    if (displayPercentage > 0) {
      return `Your profile is ${displayPercentage}% complete`;
    }
    return "Complete your profile";
  };

  const getDynamicDescription = () => {
    if (isComplete) {
      return "Great job! Your profile is 100% complete. Keep your information up to date to get the best personalized opportunities.";
    }
    if (incompleteSections.length > 0) {
      const sectionNames = incompleteSections.map(formatSectionLabel).join(", ");
      return `Your profile is almost ready. Complete your ${sectionNames} section to unlock personalized opportunities and recommendations.`;
    }
    return "Your profile is almost ready. Complete your profile to unlock personalized opportunities and recommendations.";
  };

  const getButtonText = () => {
    if (!isComplete) return "Update Now";
    return isMonthlyReminder ? "Update Profile" : "View Profile";
  };

  const handleActionClick = () => {
    if (isComplete) {
      try {
        const now = String(Date.now());
        localStorage.setItem("profileCompletedAt", now);
        if (isMonthlyReminder) {
          localStorage.setItem("profileCardDismissedAt", now);
        }
      } catch {
        // Ignore storage errors
      }
      navigate("/student/profile");
      return;
    }

    // Determine target incomplete section to update
    let targetSection = null;
    if (incompleteSections && incompleteSections.length > 0) {
      targetSection = incompleteSections[0];
    } else {
      const firstIncompleteBadge = badges.find((b) => !b.completed);
      if (firstIncompleteBadge) {
        targetSection = firstIncompleteBadge.key || firstIncompleteBadge.label;
      }
    }

    const route = getSectionRoute(targetSection);
    navigate(route, { state: { from: "/student/dashboard" } });
  };

  const completedCount = badges.filter((b) => b.completed).length;
  const totalCount = badges.length;

  return (
    <div
      className="bg-[#FFFFFF] rounded-[16px] border border-[#C3C6D5] shadow-[0px_1px_2px_0px_#0000000D] p-3 sm:px-6 sm:py-4 mb-5 sm:mb-6 grid grid-cols-[52px_1fr_auto] sm:flex sm:flex-col lg:flex-row items-center justify-between font-inter w-full relative overflow-hidden shrink-0 opacity-100 gap-x-2.5 gap-y-2 sm:gap-4 lg:gap-6"
      style={{ transform: "rotate(0deg)" }}
    >
      {isComplete && (
        <button
          type="button"
          onClick={handleDismissCard}
          aria-label="Close profile completion card"
          title="Dismiss"
          className="absolute top-2.5 right-2.5 z-20 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#FFDAD64D] hover:bg-[#FFDAD6] text-[#BA1A1A] border border-[#BA1A1A]/25 flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
        </button>
      )}
      <div
        className="hidden md:block absolute rounded-full pointer-events-none z-0"
        style={{
          width: "256px",
          height: "256px",
          top: "-79px",
          right: "-79px",
          background: "#0031801A",
          filter: "blur(64px)",
          WebkitFilter: "blur(64px)",
        }}
      />

      <div className="contents sm:flex sm:flex-row sm:items-center text-left sm:gap-5 z-10 relative sm:w-full lg:flex-1 min-w-0">
        <div className="col-start-1 row-start-1 relative w-[52px] h-[52px] sm:w-[96px] sm:h-[96px] flex items-center justify-center shrink-0">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r={radius}
              className="stroke-[#E5E7EB]"
              strokeWidth="8"
              fill="transparent"
            />
            <circle
              cx="50"
              cy="50"
              r={radius}
              className="stroke-[#0A2665]"
              strokeWidth="8"
              fill="transparent"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              style={{ transition: "stroke-dashoffset 1.5s ease-out" }}
            />
          </svg>
          <div className="absolute flex items-center justify-center font-bold text-[11px] sm:text-sm text-[#0A2665]">
            {displayPercentage}%
          </div>
        </div>

        <div className="contents sm:flex sm:flex-col sm:items-start sm:w-full sm:flex-1 sm:min-w-0">
          <div className="col-start-2 row-start-1 flex flex-col items-start w-full min-w-0">
            <h2 className="w-full text-[13px] sm:text-[16px] font-bold leading-[17px] sm:leading-[22px] text-[#121C28] mb-0.5 sm:mb-1 flex items-center justify-start truncate">
              {getDynamicTitle()}
            </h2>
            <p className="w-full text-[10.5px] sm:text-[13.5px] font-medium leading-[14px] sm:leading-[20px] text-[#1F2630AD] line-clamp-2 sm:line-clamp-none">
              {isComplete ? (
                getDynamicDescription()
              ) : (
                <>
                  <span className="sm:hidden">
                    Complete your profile sections to unlock personalized opportunities.
                  </span>
                  <span className="hidden sm:inline">{getDynamicDescription()}</span>
                </>
              )}
            </p>
          </div>

          <div
            id="profile-mobile-details"
            className={`col-span-3 row-start-3 ${
              showMobileDetails ? "flex flex-wrap gap-1.5 pt-1" : "hidden"
            } sm:flex sm:flex-wrap xl:flex-nowrap items-center justify-start sm:gap-2 sm:mt-2.5 sm:pt-0 w-full`}
          >
            {badges.map((badge, index) => (
              <ProfileBadgeItem
                key={`${badge.key || badge.label}-${index}`}
                label={badge.label}
                completed={badge.completed}
                onClick={() => {
                  const target = badge.key || badge.label;
                  const route = getSectionRoute(target);
                  navigate(route, { state: { from: "/student/dashboard" } });
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Mobile Row 2: Completion Summary + Accessible Details Toggle */}
      <div className="col-span-3 row-start-2 flex sm:hidden items-center justify-between w-full pt-1.5 border-t border-slate-100 text-[11px] z-10 relative">
        <span className="font-medium text-slate-600">
          {completedCount} of {totalCount} sections completed
        </span>
        <button
          type="button"
          onClick={() => setShowMobileDetails((prev) => !prev)}
          aria-expanded={showMobileDetails}
          aria-controls="profile-mobile-details"
          className="inline-flex items-center gap-0.5 font-semibold text-[#005DF6] hover:text-[#003996] cursor-pointer"
        >
          <span>{showMobileDetails ? "Hide details" : "View details"}</span>
          {showMobileDetails ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className={`col-start-3 row-start-1 self-center sm:mt-0.5 lg:mt-0 sm:w-full lg:w-auto shrink-0 z-10 relative flex justify-end sm:justify-center ${isComplete ? "mr-7 sm:mr-0" : ""}`}>
        <Button
          variant="primary"
          onClick={handleActionClick}
          className="h-8 px-2.5 sm:w-[152px] sm:h-[46px] sm:px-6 sm:py-2.5 rounded-[8px] sm:rounded-[12px] font-semibold text-white flex items-center justify-center cursor-pointer hover:shadow-[0_8px_20px_rgba(0,0,0,0.2)] hover:ring-2 hover:ring-white/90 whitespace-nowrap"
          style={{
            background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)",
            transition: "all 300ms linear",
          }}
        >
          <span className="text-[11px] sm:text-[16px] font-bold text-white text-center flex items-center justify-center">
            {getButtonText()}
          </span>
        </Button>
      </div>
    </div>
  );
}
