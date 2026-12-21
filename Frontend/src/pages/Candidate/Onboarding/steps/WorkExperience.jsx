import { useEffect, useRef, useState } from "react";
import { BriefcaseBusiness } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import FullTimeForm from "../FullTimeForm";
import Stepper from "../Components/Stepper";
import Header from "../Components/Header";
import SaveAndContinue from "../Components/SaveAndContinue";
import Select from "../../../../components/Common_ui/Select/Select";
import { useProfilePercentage } from "../hooks/useProfilePercentage";
import { useFormAutoSave } from "../hooks/useFormAutoSave";
import { useSubmitHandler } from "../hooks/useSubmitHandler";
import { updateCandidateExperience, getCandidateProfile } from "../../../../services/candidate/candidateServices";
import { formDataStorage } from "../../../../utils/helper/storageHelper";
import { WORKING_EXPERIENCE_OPTIONS, normalizeWorkingExperience } from "../constants/onboarding";

const CANDIDATE_TYPES = [
  { value: "student", label: "Student" },
  { value: "fresher", label: "Fresher" },
  { value: "experienced", label: "Experienced" },
];

const resolveCandidateType = (candidateType, workingExperience) => {
  const savedType = String(candidateType || "").trim().toLowerCase();
  if (CANDIDATE_TYPES.some((option) => option.value === savedType)) {
    return savedType;
  }

  const savedExperience = String(workingExperience || "").trim().toLowerCase();
  if (savedExperience.includes("student") || savedExperience.includes("college")) {
    return "student";
  }
  if (
    !savedExperience ||
    savedExperience.includes("fresher") ||
    ["0", "0 years", "0-1 years"].includes(savedExperience)
  ) {
    return "fresher";
  }
  return "experienced";
};

const WorkExperience = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const studentCommitRef = useRef(null);
  const fresherCommitRef = useRef(null);
  const experiencedCommitRef = useRef(null);
  const { percentage, setPercentage } = useProfilePercentage();
  const { isLoading, handleSubmit } = useSubmitHandler();
  const [savedExperienceData] = useState(() =>
    formDataStorage.get("workExperience")
  );

  const savedWorkingExperience = savedExperienceData?.workingExperience || "";
  const initialCandidateType = resolveCandidateType(
    savedExperienceData?.candidateType,
    savedWorkingExperience,
  );
  const [candidateType, setCandidateType] = useState(initialCandidateType);

  const [workingExperience, setWorkingExperience] = useState(() =>
    initialCandidateType !== "experienced"
      ? ""
      : normalizeWorkingExperience(savedWorkingExperience)
  );
  const [workingExperienceError, setWorkingExperienceError] = useState("");
  const [legacyInternships, setLegacyInternships] = useState(() =>
    Array.isArray(savedExperienceData?.internships)
      ? savedExperienceData.internships
      : []
  );
  const [studentExperiences, setStudentExperiences] = useState(() =>
    Array.isArray(savedExperienceData?.studentExperiences)
      ? savedExperienceData.studentExperiences
      : initialCandidateType === "student"
        ? savedExperienceData?.internships || []
        : []
  );
  const [fresherExperiences, setFresherExperiences] = useState(() =>
    Array.isArray(savedExperienceData?.fresherExperiences)
      ? savedExperienceData.fresherExperiences
      : initialCandidateType === "fresher"
        ? savedExperienceData?.internships || []
        : []
  );
  const [experiences, setExperiences] = useState(() =>
    Array.isArray(savedExperienceData?.experiences)
      ? savedExperienceData.experiences
      : []
  );
  const [hasPreviouslySavedExperiences, setHasPreviouslySavedExperiences] = useState({
    student:
      (Array.isArray(savedExperienceData?.studentExperiences) &&
        savedExperienceData.studentExperiences.length > 0) ||
      (initialCandidateType === "student" &&
        Array.isArray(savedExperienceData?.internships) &&
        savedExperienceData.internships.length > 0),
    fresher:
      (Array.isArray(savedExperienceData?.fresherExperiences) &&
        savedExperienceData.fresherExperiences.length > 0) ||
      (initialCandidateType === "fresher" &&
        Array.isArray(savedExperienceData?.internships) &&
        savedExperienceData.internships.length > 0),
    experienced:
      savedExperienceData?.hasWorkExperience === true ||
      (Array.isArray(savedExperienceData?.experiences) &&
        savedExperienceData.experiences.length > 0),
  });
  const [experienceError, setExperienceError] = useState("");

  // =========================================================
  // LOAD SAVED DATA
  // =========================================================
  useEffect(() => {
    let isMounted = true;

    const mapExpFromBackend = (item) => ({
      company: item.companyName || item.company || "",
      role: item.jobTitle || item.role || item.designation || "",
      joiningDate: item.startDate ? String(item.startDate).slice(0, 10) : item.joiningDate || "",
      lastWorkingDate: item.endDate ? String(item.endDate).slice(0, 10) : item.lastWorkingDate || "",
      currentlyWorking: Boolean(item.currentlyWorking),
    });

    const loadExperienceData = async () => {
      try {
        const res = await getCandidateProfile();
        if (res?.success && isMounted) {
          const c = res.data?.data || res.data || {};
          const expObj = c.experience || {};
          const backendWorkingExperience =
            expObj.workingExperience ||
            expObj.totalExperience ||
            expObj.experienceLevel ||
            expObj.experience ||
            c.workingExperience ||
            c.totalExperience ||
            "";
          const resolvedType = resolveCandidateType(
            expObj.candidateType ||
              (!backendWorkingExperience
                ? savedExperienceData?.candidateType
                : undefined),
            backendWorkingExperience || savedWorkingExperience,
          );
          const rawInternships = Array.isArray(expObj.internshipExperiences)
            ? expObj.internshipExperiences
            : Array.isArray(expObj.internships)
              ? expObj.internships
              : [];
          const rawStudents = Array.isArray(expObj.studentExperiences)
            ? expObj.studentExperiences
            : [];
          const rawFreshers = Array.isArray(expObj.fresherExperiences)
            ? expObj.fresherExperiences
            : [];
          const rawFullTimes = Array.isArray(expObj.fullTimeExperiences)
            ? expObj.fullTimeExperiences
            : Array.isArray(expObj.experiences)
              ? expObj.experiences
              : [];
          const legacyStudentExperiences =
            resolvedType === "student" ? rawInternships : [];
          const legacyFresherExperiences =
            resolvedType === "fresher" ? rawInternships : [];
          const resolvedStudents =
            rawStudents.length > 0
              ? rawStudents
              : legacyStudentExperiences.length > 0
                ? legacyStudentExperiences
                : savedExperienceData?.studentExperiences || [];
          const resolvedFreshers =
            rawFreshers.length > 0
              ? rawFreshers
              : legacyFresherExperiences.length > 0
                ? legacyFresherExperiences
                : savedExperienceData?.fresherExperiences || [];
          const resolvedFullTimes =
            rawFullTimes.length > 0
              ? rawFullTimes
              : savedExperienceData?.experiences || [];

          setCandidateType(resolvedType);
          setWorkingExperience(
            resolvedType === "experienced"
              ? normalizeWorkingExperience(
                  backendWorkingExperience || savedWorkingExperience,
                )
              : "",
          );
          setLegacyInternships(rawInternships.map(mapExpFromBackend));
          setStudentExperiences(resolvedStudents.map(mapExpFromBackend));
          setFresherExperiences(resolvedFreshers.map(mapExpFromBackend));
          setExperiences(resolvedFullTimes.map(mapExpFromBackend));
          setHasPreviouslySavedExperiences({
            student:
              resolvedStudents.length > 0 ||
              (resolvedType === "student" &&
                expObj.hasInternshipExperience === true),
            fresher:
              resolvedFreshers.length > 0 ||
              (resolvedType === "fresher" &&
                expObj.hasInternshipExperience === true),
            experienced:
              resolvedFullTimes.length > 0 ||
              expObj.hasFullTimeExperience === true,
          });
        }
      } catch (err) {
        console.error("Failed to load candidate work experience:", err);
      }
    };

    void loadExperienceData();

    return () => {
      isMounted = false;
    };
  }, [savedExperienceData, savedWorkingExperience]);

  // =========================================================
  // AUTO-SAVE TO LOCALSTORAGE
  // =========================================================
  useFormAutoSave("workExperience", {
    candidateType,
    workingExperience,
    internships: legacyInternships,
    studentExperiences,
    fresherExperiences,
    experiences,
  });

  const activeExperiences = {
    student: studentExperiences,
    fresher: fresherExperiences,
    experienced: experiences,
  }[candidateType];
  const activeCommitRef = {
    student: studentCommitRef,
    fresher: fresherCommitRef,
    experienced: experiencedCommitRef,
  }[candidateType];

  const validateForm = (resolvedExperiences) => {
    let valid = true;

    if (candidateType === "experienced" && !workingExperience) {
      setWorkingExperienceError("Please select years of experience.");
      valid = false;
    } else {
      setWorkingExperienceError("");
    }

    if (
      resolvedExperiences.length === 0 &&
      !hasPreviouslySavedExperiences[candidateType]
    ) {
      setExperienceError(`Please add at least one ${candidateType} experience.`);
      valid = false;
    } else {
      setExperienceError("");
    }

    return valid;
  };

  // =========================================================
  // SAVE + CONTINUE
  // =========================================================
  const onSubmit = async () => {
    const activeCommit = activeCommitRef.current
      ? activeCommitRef.current()
      : { ok: true, items: activeExperiences };
    if (!activeCommit.ok) {
      return;
    }

    const resolvedStudentExperiences =
      candidateType === "student" ? activeCommit.items : studentExperiences;
    const resolvedFresherExperiences =
      candidateType === "fresher" ? activeCommit.items : fresherExperiences;
    const resolvedWorkExperiences =
      candidateType === "experienced" ? activeCommit.items : experiences;
    const resolvedActiveExperiences = {
      student: resolvedStudentExperiences,
      fresher: resolvedFresherExperiences,
      experienced: resolvedWorkExperiences,
    }[candidateType];

    if (!validateForm(resolvedActiveExperiences)) return;

    const parseDate = (dateString) => {
      if (
        !dateString ||
        (typeof dateString === "string" && dateString.trim() === "")
      )
        return null;
      try {
        const date = new Date(dateString);
        if (!Number.isNaN(date.getTime())) {
          return date.toISOString().split("T")[0];
        }
        const fallbackDate = new Date(`${dateString} 1`);
        if (!Number.isNaN(fallbackDate.getTime())) {
          return fallbackDate.toISOString().split("T")[0];
        }
        return null;
      } catch (error) {
        console.warn(`Error parsing date: ${dateString}`, error);
        return null;
      }
    };

    const transformExperience = (exp) => {
      const comp = exp.companyName || exp.company || "";
      const title = exp.jobTitle || exp.role || "";
      const start = exp.startDate || exp.joiningDate || null;
      const end = exp.endDate || exp.lastWorkingDate || null;

      return {
        companyName: typeof comp === "string" ? comp.trim() : "",
        jobTitle: typeof title === "string" ? title.trim() : "",
        startDate: parseDate(start),
        ...(exp.currentlyWorking ? {} : { endDate: parseDate(end) }),
        currentlyWorking: exp.currentlyWorking === true,
      };
    };

    const workingExperienceSummary =
      candidateType === "experienced"
        ? workingExperience
        : candidateType === "student"
          ? "College student"
          : "Fresher";
    const internshipsForLegacyClients =
      candidateType === "experienced"
        ? legacyInternships
        : resolvedActiveExperiences;
    const experienceData = {
      candidateType,
      workingExperience: workingExperienceSummary,
      totalExperience: workingExperienceSummary,
      hasInternshipExperience: internshipsForLegacyClients.length > 0,
      internshipExperiences: internshipsForLegacyClients.map(transformExperience),
      studentExperiences: resolvedStudentExperiences.map(transformExperience),
      fresherExperiences: resolvedFresherExperiences.map(transformExperience),
      hasFullTimeExperience:
        candidateType === "experienced" || resolvedWorkExperiences.length > 0,
      fullTimeExperiences: resolvedWorkExperiences.map(transformExperience),
    };

    console.log(
      "📤 Submitting experience data:",
      JSON.stringify(experienceData, null, 2),
    );

    await handleSubmit(() => updateCandidateExperience(experienceData), {
      message: "Work experience updated successfully!",
      callback: (data) => {
        formDataStorage.save("workExperience", {
          workingExperience: workingExperienceSummary,
          candidateType,
          hasInternship: internshipsForLegacyClients.length > 0,
          hasWorkExperience:
            candidateType === "experienced" || resolvedWorkExperiences.length > 0,
          internships: internshipsForLegacyClients,
          studentExperiences: resolvedStudentExperiences,
          fresherExperiences: resolvedFresherExperiences,
          experiences: resolvedWorkExperiences,
        });
        const updatedPercentage =
          data?.profileCompletionPercentage || percentage;
        setPercentage(updatedPercentage);
        navigate(
          location.state?.from === "/profile"
            ? "/student/profile"
            : "/career-preferences",
        );
      },
    });
  };

  // =========================================================
  // UI
  // =========================================================
  return (
    <main className="min-h-screen bg-[#F3F6FA]">
      {/* HEADER / NAVBAR */}
      <Header />
      {/* STEPPER */}
      <div className="mx-auto w-full max-w-7xl px-4 pt-6">
        <Stepper currentStep={2} />
      </div>

      {/* MAIN CONTENT */}
      <div className="mx-auto w-full max-w-7xl px-4 py-6">
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          {/* PAGE TITLE */}
          <div className="mb-7 flex items-center gap-2">
            <BriefcaseBusiness
              size={21}
              strokeWidth={1.8}
              className="text-[#1F2937]"
            />
            <h1 className="text-lg font-semibold text-[#20242A]">
              Work Experience / Internships
            </h1>
          </div>

          {/* CANDIDATE EXPERIENCE TYPE */}
          <div className="mb-8">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {CANDIDATE_TYPES.map((option) => (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                    candidateType === option.value
                      ? "border-[#155EEF] bg-[#EEF4FF] text-[#123B83]"
                      : "border-[#CBD5E1] bg-white text-[#343A46] hover:border-[#94A3B8]"
                  }`}
                >
                  <input
                    type="radio"
                    name="candidateType"
                    value={option.value}
                    checked={candidateType === option.value}
                    onChange={() => {
                      setCandidateType(option.value);
                      setWorkingExperienceError("");
                      setExperienceError("");
                    }}
                    className="h-4 w-4 accent-[#155EEF]"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>

          {candidateType === "experienced" && (
            <div className="mb-6">
              <Select
                label="Years of Experience"
                value={workingExperience}
                onChange={(val) => {
                  setWorkingExperience(val);
                  setWorkingExperienceError("");
                }}
                options={WORKING_EXPERIENCE_OPTIONS}
                placeholder="Select years of experience"
                error={workingExperienceError}
                labelClassName="text-sm font-medium text-[#343A46]"
              />
            </div>
          )}

          <div className="mt-5" hidden={candidateType !== "student"}>
            <FullTimeForm
              experiences={studentExperiences}
              setExperiences={setStudentExperiences}
              commitPendingRef={studentCommitRef}
              startCollapsed
              title="Student Experience"
              idPrefix="student"
            />
            {candidateType === "student" && experienceError && (
              <p className="mt-2 text-xs font-medium text-red-600">
                {experienceError}
              </p>
            )}
          </div>

          <div className="mt-5" hidden={candidateType !== "fresher"}>
            <FullTimeForm
              experiences={fresherExperiences}
              setExperiences={setFresherExperiences}
              commitPendingRef={fresherCommitRef}
              startCollapsed
              title="Fresher Experience"
              idPrefix="fresher"
            />
            {candidateType === "fresher" && experienceError && (
              <p className="mt-2 text-xs font-medium text-red-600">
                {experienceError}
              </p>
            )}
          </div>

          <div className="mt-5" hidden={candidateType !== "experienced"}>
            <FullTimeForm
              experiences={experiences}
              setExperiences={setExperiences}
              commitPendingRef={experiencedCommitRef}
              startCollapsed
              title="Work Experience"
              idPrefix="experienced"
            />
            {candidateType === "experienced" && experienceError && (
              <p className="mt-2 text-xs font-medium text-red-600">
                {experienceError}
              </p>
            )}
          </div>

          {/* SAVE & CONTINUE */}
          <SaveAndContinue
            onClick={onSubmit}
            onBack={() => navigate("/academic-credentials")}
            isLoading={isLoading}
          />
        </section>
      </div>
    </main>
  );
};

export default WorkExperience;
