import { useEffect, useRef, useState } from "react";
import { BriefcaseBusiness } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import InternshipForm from "../InternshipForm";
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

const ExperienceChoice = ({
  question,
  radioName,
  hasChoice,
  onChange,
  error,
  children,
}) => (
  <div className={radioName === "fulltime" ? "mt-8" : ""}>
    <p className="mb-2 text-sm font-medium text-[#343A46]">{question}</p>

    <div className="flex items-center gap-8">
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="radio"
          name={radioName}
          checked={hasChoice === true}
          onChange={() => onChange(true)}
          className="h-4 w-4 accent-[#155EEF]"
        />
        Yes
      </label>

      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="radio"
          name={radioName}
          checked={hasChoice === false}
          onChange={() => onChange(false)}
          className="h-4 w-4 accent-[#155EEF]"
        />
        No
      </label>
    </div>

    {error && (
      <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>
    )}

    {hasChoice === true && <div className="mt-5">{children}</div>}
  </div>
);

const NON_EXPERIENCED_LABELS = {
  fresher: "Fresher",
  student: "College student",
};

const resolveCandidateType = (value) => {
  if (!value) return "fresher";
  const normalizedValue = String(value).trim().toLowerCase();
  if (normalizedValue.includes("student") || normalizedValue.includes("college")) {
    return "student";
  }
  if (
    normalizedValue.includes("fresher") ||
    ["0", "0 years", "0-1 years"].includes(normalizedValue)
  ) {
    return "fresher";
  }
  return "experienced";
};

const WorkExperience = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const internshipCommitRef = useRef(null);
  const fullTimeCommitRef = useRef(null);
  const { percentage, setPercentage } = useProfilePercentage();
  const { isLoading, handleSubmit } = useSubmitHandler();
  const [savedExperienceData] = useState(() =>
    formDataStorage.get("workExperience")
  );

  const savedWorkingExperience = savedExperienceData?.workingExperience || "";
  const initialCandidateType = ["fresher", "experienced", "student"].includes(
    savedExperienceData?.candidateType
  )
    ? savedExperienceData.candidateType
    : resolveCandidateType(savedWorkingExperience);
  const [candidateType, setCandidateType] = useState(initialCandidateType);

  // =========================================================
  // WORKING EXPERIENCE DROPDOWN
  // =========================================================
  const [workingExperience, setWorkingExperience] = useState(() =>
    initialCandidateType !== "experienced"
      ? ""
      : normalizeWorkingExperience(savedWorkingExperience)
  );
  const [workingExperienceError, setWorkingExperienceError] = useState("");

  // =========================================================
  // INTERNSHIP EXPERIENCE
  // =========================================================
  const [hasInternship, setHasInternship] = useState(
    savedExperienceData?.hasInternship ?? false
  );
  const [internshipError, setInternshipError] = useState("");
  const [internships, setInternships] = useState(() =>
    Array.isArray(savedExperienceData?.internships)
      ? savedExperienceData.internships
      : []
  );

  // =========================================================
  // FULL TIME EXPERIENCE
  // =========================================================
  const [hasWorkExperience, setHasWorkExperience] = useState(
    savedExperienceData?.hasWorkExperience ?? false
  );
  const [workExperienceError, setWorkExperienceError] = useState("");
  const [experiences, setExperiences] = useState(() =>
    Array.isArray(savedExperienceData?.experiences)
      ? savedExperienceData.experiences
      : []
  );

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

          const savedWorkingExp =
            expObj.workingExperience ||
            expObj.totalExperience ||
            expObj.experienceLevel ||
            expObj.experience ||
            c.workingExperience ||
            c.totalExperience ||
            "";

          if (isMounted) {
            const resolvedType = resolveCandidateType(savedWorkingExp);
            setCandidateType(resolvedType);
            setWorkingExperience(
              resolvedType === "experienced"
                ? normalizeWorkingExperience(savedWorkingExp)
                : "",
            );
          }

          const rawInternships = expObj.internshipExperiences || expObj.internships || [];
          const rawFullTimes = expObj.fullTimeExperiences || expObj.experiences || [];

          const hasIntern =
            expObj.hasInternshipExperience !== undefined
              ? Boolean(expObj.hasInternshipExperience)
              : rawInternships.length > 0
              ? true
              : null;

          const hasWork =
            expObj.hasFullTimeExperience !== undefined
              ? Boolean(expObj.hasFullTimeExperience)
              : rawFullTimes.length > 0
              ? true
              : null;

          if (hasIntern !== null) setHasInternship(hasIntern);
          if (hasWork !== null) setHasWorkExperience(hasWork);

          if (hasIntern === false) {
            setInternships([]);
          } else if (
            rawInternships.length > 0 ||
            expObj.hasInternshipExperience !== undefined
          ) {
            setInternships(rawInternships.map(mapExpFromBackend));
          }

          if (hasWork === false) {
            setExperiences([]);
          } else if (
            rawFullTimes.length > 0 ||
            expObj.hasFullTimeExperience !== undefined
          ) {
            setExperiences(rawFullTimes.map(mapExpFromBackend));
          }
        }
      } catch (err) {
        console.error("Failed to load candidate work experience:", err);
      }
    };

    void loadExperienceData();

    return () => {
      isMounted = false;
    };
  }, []);

  // =========================================================
  // AUTO-SAVE TO LOCALSTORAGE
  // =========================================================
  useFormAutoSave("workExperience", {
    candidateType,
    workingExperience,
    hasInternship,
    hasWorkExperience,
    internships,
    experiences,
  });

  // =========================================================
  // INTERNSHIP YES / NO
  // =========================================================
  const handleInternshipChange = (value) => {
    setHasInternship(value);
    setInternshipError("");

    if (!value) {
      setInternships([]);
    }
  };

  // =========================================================
  // VALIDATE
  // =========================================================
  const validateForm = (
    resolvedInternships = internships,
    resolvedExperiences = experiences,
  ) => {
    let valid = true;

    if (candidateType === "experienced" && !workingExperience) {
      setWorkingExperienceError("Please select working experience.");
      valid = false;
    } else {
      setWorkingExperienceError("");
    }

    if (candidateType === "experienced") {
      if (resolvedExperiences.length === 0) {
        setWorkExperienceError("Please add at least one work experience.");
        valid = false;
      } else {
        setWorkExperienceError("");
      }
      setInternshipError("");
      return valid;
    }

    if (hasInternship === null) {
      setInternshipError("Please select Yes or No.");
      valid = false;
    } else if (hasInternship === true && resolvedInternships.length === 0) {
      setInternshipError("Please add at least one internship experience.");
      valid = false;
    } else {
      setInternshipError("");
    }

    setWorkExperienceError("");
    return valid;
  };

  // =========================================================
  // SAVE + CONTINUE
  // =========================================================
  const onSubmit = async () => {
    const isNonExperienced =
      candidateType === "fresher" || candidateType === "student";

    const internshipCommit =
      isNonExperienced && hasInternship === true && internshipCommitRef.current
        ? internshipCommitRef.current()
        : { ok: true, items: internships };
    const fullTimeCommit =
      candidateType === "experienced" && fullTimeCommitRef.current
        ? fullTimeCommitRef.current()
        : { ok: true, items: experiences };

    if (!internshipCommit.ok || !fullTimeCommit.ok) {
      return;
    }

    const resolvedInternships =
      isNonExperienced && hasInternship === true
        ? internshipCommit.items
        : candidateType === "experienced"
          ? internships
          : [];
    const resolvedExperiences =
      candidateType === "experienced" ? fullTimeCommit.items : [];

    const isValid = validateForm(resolvedInternships, resolvedExperiences);
    if (!isValid) return;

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

    const resolvedWorkingExperience =
      NON_EXPERIENCED_LABELS[candidateType] || workingExperience;

    const experienceData = {
      workingExperience: resolvedWorkingExperience,
      totalExperience: resolvedWorkingExperience,
      hasInternshipExperience:
        candidateType === "experienced"
          ? resolvedInternships.length > 0
          : hasInternship === true,
      internshipExperiences: resolvedInternships.map(transformExperience),
      hasFullTimeExperience: candidateType === "experienced",
      fullTimeExperiences: resolvedExperiences.map(transformExperience),
    };

    console.log(
      "📤 Submitting experience data:",
      JSON.stringify(experienceData, null, 2),
    );

    await handleSubmit(() => updateCandidateExperience(experienceData), {
      message: "Work experience updated successfully!",
      callback: (data) => {
        formDataStorage.save("workExperience", {
          workingExperience: resolvedWorkingExperience,
          candidateType,
          hasInternship:
            candidateType === "experienced"
              ? resolvedInternships.length > 0
              : hasInternship,
          hasWorkExperience: candidateType === "experienced",
          internships: resolvedInternships,
          experiences: resolvedExperiences,
        });
        const updatedPercentage =
          data?.profileCompletionPercentage ??
          data?.data?.profileCompletionPercentage ??
          percentage;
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
              {[
                { value: "fresher", label: "Fresher" },
                { value: "experienced", label: "Experienced" },
                { value: 'student' , label:"Student"},
              ].map((option) => (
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
                      setInternshipError("");
                      setWorkExperienceError("");
                    }}
                    className="h-4 w-4 accent-[#155EEF]"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>
          {candidateType === "fresher" || candidateType === 'student' ? (
            <>
              <ExperienceChoice
                question="Do you have Internship Experience?"
                radioName="internship"
                hasChoice={hasInternship}
                onChange={handleInternshipChange}
                error={internshipError}
              >
                <InternshipForm
                  internships={internships}
                  setInternships={setInternships}
                  commitPendingRef={internshipCommitRef}
                />
              </ExperienceChoice>
            </>
          ) : (
            <>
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
              <FullTimeForm
                experiences={experiences}
                setExperiences={setExperiences}
                commitPendingRef={fullTimeCommitRef}
                startCollapsed
              />
              {workExperienceError && (
                <p className="mt-2 text-xs font-medium text-red-600">
                  {workExperienceError}
                </p>
              )}
            </>
          )}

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
