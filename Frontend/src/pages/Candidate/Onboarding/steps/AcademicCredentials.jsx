import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import Header from "../../../Candidate/Onboarding/Components/Header";
import Stepper from "../../../Candidate/Onboarding/Components/Stepper";
import CustomSelect from "../../../Candidate/Onboarding/Components/CustomSelect";
import SaveAndContinue from "../../../Candidate/Onboarding/Components/SaveAndContinue";
import { GraduationCapIcon } from "../../../Candidate/Onboarding/Components/Icons";

import {
  PERCENTAGE_RANGES,
  DEGREES,
  BRANCHES,
  INDIAN_STATES,
  PASSING_YEARS,
} from "../../../Candidate/Onboarding/constants/onboarding";

import { updateCandidateAcademics, getCandidateProfile } from "../../../../services/candidate/candidateServices";
import { formDataStorage } from "../../../../utils/helper/storageHelper";

const CURRENT_YEAR = new Date().getFullYear();
const MIN_YEAR = 2015;
const MAX_YEAR = CURRENT_YEAR + 6;

const TWELFTH_TYPES = ["12th Standard", "Diploma"];
const CURRENT_ACADEMIC_YEAR_OPTIONS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "Final Year",
  "Graduate",
  "Postgraduate",
  "Other",
];

const LOCATION_REGEX = /^[a-zA-Z\s,-]+$/;
const ALPHA_TEXT_REGEX = /^[a-zA-Z\s.-]+$/;
const COLLEGE_NAME_MAX_LENGTH = 200;

const inputStyle =
  "w-full h-12 border border-[#C3C6D5] rounded-xl px-4 text-base md:text-sm " +
  "text-[#31373F] outline-none focus:border-[#012C95]";

const sectionHeading =
  "font-bold text-[17px] md:text-[18px] leading-[26px] md:leading-[28px] text-[#1F2937]";

const FORM_STORAGE_KEY = "academic_credentials_form_data";

const INITIAL_FORM_DATA = {
  tenthPercentage: "",
  twelfthType: "12th Standard",
  twelfthPercentage: "",
  collegeName: "",
  collegeLocation: "",
  degree: "",
  customDegree: "",
  branch: "",
  customBranch: "",
  currentAcademicYear: "",
  passingYear: "",
  cgpa: "",
};

const FIELD_SANITIZERS = {
  collegeName: (v) => v.slice(0, COLLEGE_NAME_MAX_LENGTH),
  branch: (v) => v.replace(/[^a-zA-Z\s.-]/g, "").slice(0, 60),
  customDegree: (v) => v.replace(/[^a-zA-Z\s.-]/g, "").slice(0, 40),
  customBranch: (v) => v.replace(/[^a-zA-Z\s.-]/g, "").slice(0, 40),
  passingYear: (v) => v.replace(/\D/g, "").slice(0, 4),
};

// ---------- Field Components ----------

const Field = ({ label, required, error, children, className = "" }) => (
  <div className={`min-w-0 md:col-span-1 flex flex-col gap-1.5 ${className}`}>
    {label && (
      <label className="text-sm font-medium text-[#64748B]">
        <b>{label}</b>
        {required && <span className="text-red-500">*</span>}
      </label>
    )}

    {children}

    {error && <p className="text-red-500 text-sm mt-0.5">{error}</p>}
  </div>
);

const TextField = ({ icon, ...rest }) => (
  <div className="relative">
    <input
      type="text"
      className={`${inputStyle} ${icon ? "pr-10" : ""}`}
      {...rest}
    />

    {icon && (
      <span className="absolute right-3 bottom-[14px] md:bottom-[12px] pointer-events-none">
        {icon}
      </span>
    )}
  </div>
);

const RadioOption = ({
  name,
  value,
  label,
  checked,
  onChange,
}) => (
  <label className="flex items-center gap-2 cursor-pointer select-none">
    <span className="relative flex items-center justify-center w-[22px] h-[22px] shrink-0">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="peer sr-only"
      />

      <span
        className={`w-[22px] h-[22px] rounded-full flex items-center justify-center transition ${checked
            ? "bg-[#0B63F6]"
            : "bg-white border-2 border-[#C3C6D5]"
          }`}
      >
        {checked && (
          <span className="w-[8px] h-[8px] rounded-full bg-white" />
        )}
      </span>
    </span>

    <span className="font-medium text-[15px] md:text-[16px] leading-[20px] text-[#565656]">
      {label}
    </span>
  </label>
);

// ---------- Validation ----------

const validateCollegeName = (value) => {
  const trimmed = value.trim();

  if (!trimmed) {
    return "College / Institute Name is required";
  }

  if (trimmed.length > COLLEGE_NAME_MAX_LENGTH) {
    return `College Name cannot exceed ${COLLEGE_NAME_MAX_LENGTH} characters`;
  }

  return "";
};

const validateCollegeLocation = (value) => {
  const trimmed = value.trim();

  if (!trimmed) {
    return "College State is required";
  }

  if (!LOCATION_REGEX.test(trimmed)) {
    return "College State cannot contain numbers or special characters";
  }

  if (trimmed.length > 50) {
    return "College State cannot exceed 50 characters";
  }

  return "";
};

const validateBranch = (value) => {
  const trimmed = value.trim();

  if (!trimmed) {
    return "Branch / Specialization is required";
  }

  if (!ALPHA_TEXT_REGEX.test(trimmed)) {
    return "Branch / Specialization cannot contain numbers or special characters";
  }

  if (trimmed.length > 60) {
    return "Branch / Specialization cannot exceed 60 characters";
  }

  return "";
};

const validatePassingYear = (value) => {
  const str = String(value || "").trim();

  if (!str) {
    return "Passing Year is required";
  }

  const year = Number(str);

  if (Number.isNaN(year) || year < MIN_YEAR || year > MAX_YEAR) {
    return `Select a year between ${MIN_YEAR} and ${MAX_YEAR}`;
  }

  return "";
};

const assignSelectWithOther = (
  newErrors,
  keys,
  values,
  messages,
) => {
  if (!values.selected) {
    newErrors[keys.select] = messages.required;
    return;
  }

  if (values.selected !== "Other") {
    return;
  }

  const customValue = values.custom.trim();

  if (!customValue) {
    newErrors[keys.custom] = messages.customMissing;
    return;
  }

  if (!ALPHA_TEXT_REGEX.test(customValue)) {
    newErrors[keys.custom] = messages.customInvalid;
  }
};


// ---------- Main Component ----------

function AcademicCredentials() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState(() => {
    try {
      const saved = formDataStorage.get(FORM_STORAGE_KEY);

      if (saved) {
        return {
          ...INITIAL_FORM_DATA,
          ...saved,
        };
      }
    } catch (error) {
      console.error(
        "Failed to load academic credentials:",
        error,
      );
    }

    return INITIAL_FORM_DATA;
  });

  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  // Restore saved form data
  useEffect(() => {
    let isMounted = true;

    const loadAcademicData = async () => {
      try {
        const res = await getCandidateProfile();
        if (res?.success && isMounted) {
          const c = res.data?.data || res.data || {};
          const academics = c.academics || {};
          const higherEdu = academics.higherEducation || academics.graduation || {};
          const schoolEdu = academics.schoolEducation || {};

          const tenthPct = schoolEdu.tenth?.percentageRange || academics.school?.score || "";
          const twelfthType = schoolEdu.twelfthOrDiploma?.type || "12th Standard";
          const twelfthPct = schoolEdu.twelfthOrDiploma?.percentageRange || academics.diploma?.score || "";

          const deg = higherEdu.degree || "";
          const isStandardDegree = DEGREES.includes(deg);

          const branchVal = higherEdu.branch || "";
          const isStandardBranch = BRANCHES.includes(branchVal);

          setFormData((prev) => {
            const updated = {
              ...prev,
              tenthPercentage: tenthPct || prev.tenthPercentage || "",
              twelfthType: twelfthType || prev.twelfthType || "12th Standard",
              twelfthPercentage: twelfthPct || prev.twelfthPercentage || "",
              collegeName: higherEdu.collegeName || higherEdu.college || prev.collegeName || "",
              collegeLocation: higherEdu.collegeLocation || higherEdu.collegeState || higherEdu.state || higherEdu.location || prev.collegeLocation || "",
              degree: isStandardDegree ? deg : (deg ? "Other" : prev.degree || ""),
              customDegree: isStandardDegree ? "" : (deg || prev.customDegree || ""),
              branch: isStandardBranch ? branchVal : (branchVal ? "Other" : prev.branch || ""),
              customBranch: isStandardBranch ? "" : (branchVal || prev.customBranch || ""),
              currentAcademicYear:
                higherEdu.currentAcademicYear || prev.currentAcademicYear || "",
              passingYear: higherEdu.passingYear ? String(higherEdu.passingYear) : prev.passingYear || "",
              cgpa: higherEdu.cgpa ? String(higherEdu.cgpa) : prev.cgpa || "",
            };
            try {
              formDataStorage.save(FORM_STORAGE_KEY, updated);
            } catch (err) {
              console.debug("Failed to persist academics draft:", err);
            }
            return updated;
          });
        }
      } catch (err) {
        console.error("Failed to load candidate academics:", err);
      }
    };

    void Promise.resolve().then(() => {
      if (!isMounted) return;
      try {
        const saved = formDataStorage.get(FORM_STORAGE_KEY);
        if (saved) {
          setFormData((prev) => ({
            ...prev,
            ...saved,
          }));
        }
      } catch (error) {
        console.error(
          "Failed to restore academic credentials:",
          error,
        );
      }
      void loadAcademicData();
    });

    return () => {
      isMounted = false;
    };
  }, []);

  // Save form data
  useEffect(() => {
    try {
      formDataStorage.save(FORM_STORAGE_KEY, formData);
    } catch (error) {
      console.error(
        "Failed to save academic credentials:",
        error,
      );
    }
  }, [formData]);



  const handleChange = (e) => {
    const { name, value } = e.target;
    const cleanFn = FIELD_SANITIZERS[name];
    const cleanVal = cleanFn ? cleanFn(value) : value;

    setFormData((prev) => ({
      ...prev,
      [name]: cleanVal,
    }));

    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: "",
      }));
    }
  };

  const setTwelfthType = (type) => {
    setFormData((prev) => ({
      ...prev,
      twelfthType: type,
    }));

    setErrors((prev) => ({
      ...prev,
      twelfthPercentage: "",
    }));
  };

  // ---------- Validation ----------

  const validateForm = () => {
    const f = formData;
    const newErrors = {};

    if (!f.tenthPercentage) {
      newErrors.tenthPercentage =
        "10th percentage range is required";
    }
    if (!f.twelfthPercentage) {
      newErrors.twelfthPercentage =
        `${f.twelfthType} percentage range is required`;
    }

    const collegeNameError = validateCollegeName(
      f.collegeName,
    );

    if (collegeNameError) {
      newErrors.collegeName = collegeNameError;
    }

    const collegeLocationError =
      validateCollegeLocation(f.collegeLocation);

    if (collegeLocationError) {
      newErrors.collegeLocation = collegeLocationError;
    }

    assignSelectWithOther(
      newErrors,
      {
        select: "degree",
        custom: "customDegree",
      },
      {
        selected: f.degree,
        custom: f.customDegree,
      },
      {
        required: "Degree is required",
        customMissing: "Please specify your degree",
        customInvalid:
          "Degree must contain only letters",
      },
    );

    const branchError = validateBranch(f.branch);
    if (branchError) {
      newErrors.branch = branchError;
    }

    if (!f.currentAcademicYear) {
      newErrors.currentAcademicYear = "Current Academic Year is required";
    }

    const passingYearError = validatePassingYear(
      f.passingYear,
    );

    if (passingYearError) {
      newErrors.passingYear = passingYearError;
    }

    /*
      CGPA is currently removed from UI,
      so don't validate it here.
    */

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  // ---------- Submit ----------

  const handleSubmit = async () => {
    if (!validateForm()) {
      return;
    }

    try {
      setIsLoading(true);

      const academicData = {
        schoolEducation: {
          tenth: {
            percentageRange:
              formData.tenthPercentage,
          },

          twelfthOrDiploma: {
            type: formData.twelfthType,
            percentageRange:
              formData.twelfthPercentage,
          },
        },

        higherEducation: {
          collegeName:
            formData.collegeName.trim(),

          collegeLocation:
            formData.collegeLocation.trim(),

          collegeState:
            formData.collegeLocation.trim(),

          degree:
            formData.degree === "Other"
              ? formData.customDegree.trim()
              : formData.degree,

          branch: formData.branch.trim(),

          currentAcademicYear: formData.currentAcademicYear,

          passingYear: Number(
            formData.passingYear,
          ),
        },
      };

      const response =
        await updateCandidateAcademics(
          academicData,
        );

      if (response?.success) {
        toast.success(
          response.message ||
            "Academic credentials updated successfully!",
        );

        navigate("/work-experience");
      } else {
        toast.error(
          response?.message ||
            "Failed to update academic credentials",
        );
      }
    } catch (error) {
      console.error(
        "Error submitting academic credentials:",
        error,
      );

      const errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        "An error occurred while updating academic credentials";

      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

    return (
      <div className="min-h-screen bg-[#F6F8FC]">
        <Header />

        <div className="max-w-[1120px] w-full min-w-0 mx-auto py-4 md:py-8 px-4">
          <Stepper currentStep={1} />

          <div className="bg-white rounded-2xl md:rounded-[28px] border border-[#C3C6D5] px-4 py-5 md:px-10 md:py-8">

            {/* Header */}
            <div className="flex items-center gap-3">
              <GraduationCapIcon
                className="w-[30px] h-[30px] md:w-[34px] md:h-[34px] shrink-0 text-[#012C95]"
              />

              <h2 className="text-[18px] md:text-[20px] font-semibold text-[#171E21]">
                Academic Credentials
              </h2>
            </div>

            <p className="text-sm text-[#64748B] mt-1 pb-4 border-b border-[#E2E8F0]">
              Add your degree, branch details, graduation
              timeline and verified grades
            </p>

            {/* ================= SCHOOL EDUCATION ================= */}

            <h3
              className={`${sectionHeading} mt-4 md:mt-5`}
            >
              School Education
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 mt-4">

              {/* 10th */}
              <Field
                label="10th Standard"
                required
                error={errors.tenthPercentage}
                className="flex flex-col justify-between"
              >
                <CustomSelect
                  name="tenthPercentage"
                  value={formData.tenthPercentage}
                  onChange={handleChange}
                  options={PERCENTAGE_RANGES}
                  placeholder="Select an option"
                  innerLabel="Percentage Range"
                  error={errors.tenthPercentage}
                />
              </Field>

              {/* 12th / Diploma */}
              <Field
                label="12th Standard / Diploma"
                required
                error={errors.twelfthPercentage}
                className="flex flex-col justify-between"
              >
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 md:gap-8 mt-2 mb-1">
                  {TWELFTH_TYPES.map((type) => (
                    <RadioOption
                      key={type}
                      name="twelfthType"
                      value={type}
                      label={type}
                      checked={
                        formData.twelfthType === type
                      }
                      onChange={() =>
                        setTwelfthType(type)
                      }
                    />
                  ))}
                </div>

                <CustomSelect
                  name="twelfthPercentage"
                  value={formData.twelfthPercentage}
                  onChange={handleChange}
                  options={PERCENTAGE_RANGES}
                  placeholder="Select an option"
                  innerLabel="Percentage Range"
                  error={errors.twelfthPercentage}
                />
              </Field>
            </div>

            {/* ================= HIGHER EDUCATION ================= */}

            <h3
              className={`${sectionHeading} mt-8 md:mt-9`}
            >
              Highest Education
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 md:gap-y-5 mt-4">
              <div className="md:col-span-2">
                <Field
                  label="College / Institute Name"
                  required
                  error={errors.collegeName}
                >
                  <TextField
                    name="collegeName"
                    value={formData.collegeName}
                    onChange={handleChange}
                    maxLength={COLLEGE_NAME_MAX_LENGTH}
                    placeholder="Enter college or institute name"
                  />
                </Field>
              </div>

              <div className="min-w-0 md:col-span-1">
                <CustomSelect
                  label="College State"
                  required
                  name="collegeLocation"
                  value={formData.collegeLocation}
                  onChange={handleChange}
                  options={INDIAN_STATES}
                  placeholder="Select college state"
                  error={errors.collegeLocation}
                />
              </div>

              {/* Degree */}
              <div className="min-w-0 md:col-span-1">
                <CustomSelect
                  label="Degree"
                  required
                  name="degree"
                  value={formData.degree}
                  onChange={handleChange}
                  options={DEGREES}
                  placeholder="Select your degree"
                  error={errors.degree}
                />

                {formData.degree === "Other" && (
                  <div className="mt-2">
                    <TextField
                      name="customDegree"
                      value={formData.customDegree}
                      onChange={handleChange}
                      maxLength={40}
                      placeholder="Specify your degree (e.g. B.Voc)"
                    />

                    {errors.customDegree && (
                      <p className="text-red-500 text-sm mt-1">
                        {errors.customDegree}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Branch */}
              <Field
                label="Branch / Specialization"
                required
                error={errors.branch}
              >
                <TextField
                  name="branch"
                  value={formData.branch}
                  onChange={handleChange}
                  maxLength={60}
                  placeholder="Enter your Branch / Specialization"
                />
              </Field>

              {/* Current Academic Year */}
              <div className="min-w-0 md:col-span-1">
                <CustomSelect
                  label="Current Academic Year"
                  required
                  name="currentAcademicYear"
                  value={formData.currentAcademicYear}
                  onChange={handleChange}
                  options={CURRENT_ACADEMIC_YEAR_OPTIONS}
                  placeholder="Select academic year"
                  error={errors.currentAcademicYear}
                />
              </div>

              {/* Passing Year */}
              <div className="min-w-0 md:col-span-1">
                <CustomSelect
                  label="Passing Year"
                  required
                  name="passingYear"
                  value={formData.passingYear ? String(formData.passingYear) : ""}
                  onChange={handleChange}
                  options={PASSING_YEARS}
                  placeholder="Select Passing Year"
                  error={errors.passingYear}
                />
              </div>
            </div>



            <SaveAndContinue
              onClick={handleSubmit}
              onBack={() =>
                navigate("/personal-info")
              }
              isLoading={isLoading}
            />
          </div>
        </div>
      </div>
    );
  }

export default AcademicCredentials;
