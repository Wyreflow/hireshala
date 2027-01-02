import { GraduationCap, Landmark, Languages } from "lucide-react";
import CandidateProfileSection from "./CandidateProfileSection";
import ProfileFieldIcon from "./ProfileFieldIcon";

const EducationDetailsGrid = ({ degree, branch, currentAcademicYear, passingYear }) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-6 mt-3">
    <div className="min-w-0 sm:order-1">
      <p className="text-[11px] sm:text-[12px] text-[#94A3B8]">Degree</p>
      <p className="mt-0.5 text-[12px] sm:text-[14px] font-semibold text-[#334155] break-words">
        {degree || "NA"}
      </p>
    </div>

    <div className="min-w-0 sm:order-2">
      <p className="text-[11px] sm:text-[12px] text-[#94A3B8]">Branch / Specialization</p>
      <p className="mt-0.5 text-[12px] sm:text-[14px] font-semibold text-[#334155] break-words">
        {branch || "NA"}
      </p>
    </div>

    <div className="min-w-0 sm:order-3">
      <p className="text-[11px] sm:text-[12px] text-[#94A3B8]">Current Academic Year</p>
      <p className="mt-0.5 text-[12px] sm:text-[14px] font-semibold text-[#334155]">
        {currentAcademicYear || "NA"}
      </p>
    </div>

    <div className="min-w-0 sm:order-4">
      <p className="text-[11px] sm:text-[12px] text-[#94A3B8]">Year Of Passing</p>
      <p className="mt-0.5 text-[12px] sm:text-[14px] font-semibold text-[#334155]">
        {passingYear || "NA"}
      </p>
    </div>
  </div>
);

const AcademicDetails = ({ profileData }) => {
  const academicDetails =
    profileData?.academics ||
    profileData?.candidate?.academics ||
    profileData?.profile?.academics ||
    {};

  // Extract higher education & school education from backend schema with fallbacks
  const higherEdu = academicDetails.higherEducation || academicDetails.graduation || {};
  const schoolEdu = academicDetails.schoolEducation || {};
  const tenthScore = schoolEdu.tenth?.percentageRange || academicDetails.school?.score || "NA";
  const twelfthOrDiplomaScore = schoolEdu.twelfthOrDiploma?.percentageRange || academicDetails.diploma?.score || "NA";
  const diplomaType = schoolEdu.twelfthOrDiploma?.type || "12th / Diploma";

  const hasPostGraduation = Boolean(
    academicDetails.postGraduation &&
    (academicDetails.postGraduation.college || academicDetails.postGraduation.degree || academicDetails.postGraduation.collegeName)
  );
  const languages = Array.isArray(academicDetails.languages)
    ? academicDetails.languages.filter((item) => item?.language)
    : [];

  return (
    <CandidateProfileSection
      title="Academic Details"
      icon={GraduationCap}
      iconMobileSize={19}
      iconDesktopSize={23}
      editPath="/academic-credentials"
    >
      {/* 10th & 12th/Diploma */}
      <div className="grid grid-cols-2 border-b border-[#E2E8F0] divide-x divide-[#E2E8F0]">
        <div className="flex items-start gap-2 sm:gap-3 px-3 sm:px-6 py-2.5 sm:py-3">
          <ProfileFieldIcon icon={Landmark} mobileSize={17} desktopSize={19} marginTop="mt-0.5 sm:mt-1" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] sm:text-[12px] text-[#94A3B8]">10th Standard</p>
            <p className="mt-0.5 text-[12px] sm:text-[14px] font-semibold text-[#334155]">
              {tenthScore}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 sm:gap-3 px-3 sm:px-6 py-2.5 sm:py-3">
          <ProfileFieldIcon icon={Landmark} mobileSize={17} desktopSize={19} marginTop="mt-0.5 sm:mt-1" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] sm:text-[12px] text-[#94A3B8]">{diplomaType}</p>
            <p className="mt-0.5 text-[12px] sm:text-[14px] font-semibold text-[#334155]">
              {twelfthOrDiplomaScore}
            </p>
          </div>
        </div>
      </div>

      {/* Higher Education / Graduation */}
      <div className={`px-3 sm:px-6 py-3 sm:py-4 ${hasPostGraduation ? "border-b border-[#E2E8F0]" : ""}`}>
        <div className="flex items-start gap-2 sm:gap-3">
          <ProfileFieldIcon icon={Landmark} mobileSize={18} desktopSize={21} marginTop="mt-0.5 sm:mt-1" />

          <div className="flex-1 min-w-0">
            <h3 className="text-[13.5px] sm:text-[15px] font-semibold text-[#334155] break-words">
              {higherEdu.collegeName || higherEdu.college || "NA"}
            </h3>

            {higherEdu.collegeLocation || higherEdu.collegeState || higherEdu.state || higherEdu.location ? (
              <p className="text-[11px] sm:text-[12px] text-[#64748B] mt-0.5">
                {higherEdu.collegeLocation || higherEdu.collegeState || higherEdu.state || higherEdu.location}
              </p>
            ) : null}

            <EducationDetailsGrid
              degree={higherEdu.degree}
              branch={higherEdu.branch}
              currentAcademicYear={
                higherEdu.currentAcademicYear ||
                higherEdu.academicYear ||
                academicDetails.currentAcademicYear ||
                academicDetails.academicYear ||
                profileData?.currentAcademicYear ||
                profileData?.academicYear
              }
              passingYear={higherEdu.passingYear || higherEdu.year}
            />
          </div>
        </div>
      </div>

      {/* Post Graduation (Only if explicitly filled) */}
      {hasPostGraduation && (
        <div className="px-3 sm:px-6 py-3 sm:py-4">
          <div className="flex items-start gap-2 sm:gap-3">
            <ProfileFieldIcon icon={Landmark} mobileSize={18} desktopSize={21} marginTop="mt-0.5 sm:mt-1" />

            <div className="flex-1 min-w-0">
              <h3 className="text-[13.5px] sm:text-[15px] font-semibold text-[#334155] break-words">
                {academicDetails.postGraduation?.college || "NA"}
              </h3>

              <p className="text-[11px] sm:text-[12px] text-[#64748B] mt-0.5">
                {academicDetails.postGraduation?.location || ""}
              </p>

              <EducationDetailsGrid
                degree={academicDetails.postGraduation?.degree}
                branch={academicDetails.postGraduation?.branch}
                currentAcademicYear={academicDetails.postGraduation?.currentAcademicYear}
                passingYear={academicDetails.postGraduation?.year}
              />
            </div>
          </div>
        </div>
      )}

      
      {/* Languages */}
      {languages.length > 0 && (
        <div className="px-3 sm:px-6 py-3 sm:py-4 border-t border-[#E2E8F0]">
          <div className="flex items-start gap-2 sm:gap-3">
            <ProfileFieldIcon icon={Languages} mobileSize={18} desktopSize={20} marginTop="mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] sm:text-[12px] text-[#94A3B8]">Languages</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {languages.map((lang, idx) => (
                  <span
                    key={`${lang.language}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] font-medium text-[#334155]"
                  >
                    <span>{lang.language}</span>
                    {lang.proficiency && (
                      <span className="text-[11px] text-[#64748B] font-normal">
                        ({lang.proficiency})
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </CandidateProfileSection>
  );
};

export default AcademicDetails;