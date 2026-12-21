import { Briefcase } from "lucide-react";
import CandidateProfileSection from "./CandidateProfileSection";

const formatDate = (dateStr) => {
  if (!dateStr) return "";
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
};

const ProfessionalSummary = ({ profileData }) => {
  const expObj = profileData?.experience || {};

  const workingExperience =
    expObj.workingExperience ||
    expObj.totalExperience ||
    expObj.experienceLevel ||
    expObj.experience ||
    profileData?.workingExperience ||
    profileData?.totalExperience ||
    "";

  const rawInternships =
    expObj.internshipExperiences ||
    expObj.internships ||
    profileData?.internshipExperiences ||
    [];

  const rawFullTimes =
    expObj.fullTimeExperiences ||
    expObj.experiences ||
    profileData?.fullTimeExperiences ||
    [];

  const candidateType = expObj.candidateType;
  const categorizedExperiences =
    candidateType === "student"
      ? expObj.studentExperiences?.length
        ? expObj.studentExperiences
        : rawInternships
      : candidateType === "fresher"
        ? expObj.fresherExperiences?.length
          ? expObj.fresherExperiences
          : rawInternships
        : candidateType === "experienced"
          ? rawFullTimes
          : null;
  const allExperiences = categorizedExperiences
    ? categorizedExperiences.map((item) => ({
        ...item,
        typeLabel:
          candidateType === "student"
            ? "Student Experience"
            : candidateType === "fresher"
              ? "Fresher Experience"
              : "Full Time",
      }))
    : [
        ...rawInternships.map((item) => ({ ...item, typeLabel: "Internship" })),
        ...rawFullTimes.map((item) => ({ ...item, typeLabel: "Full Time" })),
      ];

  const isFresherWorkingExp =
    !workingExperience ||
    ["fresher", "college student"].includes(String(workingExperience).trim().toLowerCase());

  const hasExperience = candidateType
    ? allExperiences.length > 0 ||
      (candidateType === "experienced"
        ? expObj.hasFullTimeExperience
        : expObj.hasInternshipExperience)
    : expObj.hasInternshipExperience ||
      expObj.hasFullTimeExperience ||
      expObj.hasExperience ||
      allExperiences.length > 0 ||
      !isFresherWorkingExp;
  const emptyExperienceMessage =
    candidateType === "student"
      ? "No student experience added"
      : candidateType === "fresher"
        ? "Fresher (No Prior Experience)"
        : hasExperience
          ? "No experience entries added"
          : "Fresher (No Prior Experience)";

  return (
    <CandidateProfileSection
      title="Work Experience"
      icon={Briefcase}
      editPath="/work-experience"
    >
      {/* Body */}
      <div className="px-3 sm:px-6 py-3.5 sm:py-4">
        {workingExperience && (
          <div className="mb-3.5 sm:mb-4 flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3.5 py-2.5">
            <span className="text-[12px] sm:text-[13px] font-medium text-[#64748B]">
              Total / Working Experience
            </span>
            <span className="inline-flex items-center rounded-full bg-[#EEF4FF] px-3 py-0.5 text-[12px] sm:text-[13px] font-semibold text-[#1E40AF]">
              {workingExperience}
            </span>
          </div>
        )}

        {allExperiences.length > 0 ? (
          allExperiences.map((job, index) => {
            const isLast = index === allExperiences.length - 1;
            const roleName = job.jobTitle || job.role || job.designation || "Role";
            const compName = job.companyName || job.company || "Company";

            let dateText = "";
            if (job.currentlyWorking) {
              dateText = job.startDate ? `${formatDate(job.startDate)} - Present` : "Present";
            } else if (job.startDate && job.endDate) {
              dateText = `${formatDate(job.startDate)} - ${formatDate(job.endDate)}`;
            } else if (job.startDate) {
              dateText = formatDate(job.startDate);
            } else if (job.duration) {
              dateText = job.duration;
            }

            const typeText = job.typeLabel || job.type || "";

            return (
              <div
                key={job._id || `${compName}-${roleName}-${index}`}
                className={`relative flex gap-3 sm:gap-4 ${!isLast ? "mb-4 sm:mb-5" : ""
                  }`}
              >
                {/* Timeline */}
                <div className="relative w-6 flex-shrink-0">
                  {/* Top Dot */}
                  <div className="absolute left-1/2 top-1.5 -translate-x-1/2 z-10 h-2.5 w-2.5 rounded-full bg-[#10B981]" />

                  {/* Line */}
                  <div
                    className={`absolute left-1/2 top-3 -translate-x-1/2 w-[2px] bg-[#10B981] ${
                      !isLast ? "-bottom-6" : "h-[28px]"
                    }`}
                  />

                  {/* Bottom Dot for last item */}
                  {isLast && (
                    <div className="absolute left-1/2 top-[38px] -translate-x-1/2 z-10 h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <h3 className="text-[14px] font-bold text-[#1E293B]">
                    {roleName}
                  </h3>

                  <p className="mt-0.5 text-[13px] sm:text-[14px] text-[#64748B] break-words leading-relaxed">
                    {compName}
                    {typeText ? ` • ${typeText}` : ""}
                    {dateText ? ` • ${dateText}` : ""}
                    {job.status ? ` • ${job.status}` : ""}
                  </p>
                </div>
              </div>
            );
          })
        ) : (
          <div className="p-3 sm:p-4 rounded-xl border border-slate-200 bg-[#F8FAFC]">
            <p className="text-[13px] font-semibold text-[#334155]">
              {emptyExperienceMessage}
            </p>
            <p className="text-[11px] sm:text-[12px] text-[#64748B] mt-0.5">
              Add your internships or job experience to stand out to employers.
            </p>
          </div>
        )}
      </div>
    </CandidateProfileSection>
  );
};

export default ProfessionalSummary;