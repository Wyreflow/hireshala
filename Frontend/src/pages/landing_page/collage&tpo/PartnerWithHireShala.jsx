import { useState, useRef, useEffect } from "react";
import { useSafeTimeout } from "../../../hooks/useSafeTimeout";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import toast from "react-hot-toast";
import Select from "../../../components/Common_ui/Select/Select";
import { submitCollegeEnquiry } from "../../../services/college/collegeEnquiry";

import {
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  X,
} from "lucide-react";

/* =========================================================
   REGEX
========================================================= */

// Only letters and spaces
const lettersOnlyRegex = /^[A-Za-z]+(?:\s+[A-Za-z]+)*$/;

// Exactly 10 digits
const phoneRegex = /^[0-9]{10}$/;

import { INDIAN_STATES as BASE_INDIAN_STATES } from "../../../constants/indianStates";

const INDIAN_STATES = [...BASE_INDIAN_STATES, "Other"];

/* =========================================================
   VALIDATION SCHEMA
========================================================= */

const schema = z.object({
  /* =========================
     COLLEGE DETAILS
  ========================= */

  collegeName: z
    .string()
    .trim()
    .min(2, "College name must be at least 2 characters")
    .max(150, "College name must not exceed 150 characters"),

  state: z
    .string()
    .trim()
    .min(1, "State is required"),

  city: z
    .string()
    .trim()
    .min(2, "City is required")
    .max(50, "City name must not exceed 50 characters")
    .regex(
      lettersOnlyRegex,
      "City can contain only letters and spaces"
    ),

  courses: z
    .array(z.string())
    .min(1, "Please select at least one course"),

  otherCourse: z
    .string()
    .trim()
    .max(100, "Course name must not exceed 100 characters")
    .optional(),

  collegeEmail: z
    .string()
    .trim()
    .min(1, "College email is required")
    .email("Please enter a valid email address")
    .max(100, "Email address is too long"),

  collegeContactNumber: z
    .string()
    .regex(
      phoneRegex,
      "Contact number must contain exactly 10 digits"
    ),

  /* =========================
     TPO / PLACEMENT HEAD
  ========================= */

  tpoName: z
    .string()
    .trim()
    .min(2, "TPO / Placement Head name is required")
    .max(100, "Name must not exceed 100 characters")
    .regex(
      lettersOnlyRegex,
      "Name can contain only letters and spaces"
    ),

  tpoEmail: z
    .string()
    .trim()
    .min(1, "TPO email is required")
    .email("Please enter a valid TPO email")
    .max(100, "Email address is too long"),

  tpoContactNumber: z
    .string()
    .regex(
      phoneRegex,
      "Contact number must contain exactly 10 digits"
    ),

  /* =========================
     TPO COORDINATOR
  ========================= */

  coordinatorName: z
    .string()
    .trim()
    .min(2, "Coordinator name is required")
    .max(100, "Name must not exceed 100 characters")
    .regex(
      lettersOnlyRegex,
      "Name can contain only letters and spaces"
    ),

  coordinatorEmail: z
    .string()
    .trim()
    .min(1, "Coordinator email is required")
    .email("Please enter a valid coordinator email")
    .max(100, "Email address is too long"),

  coordinatorContactNumber: z
    .string()
    .regex(
      phoneRegex,
      "Contact number must contain exactly 10 digits"
    ),

  /* =========================
     STUDENT STRENGTH
  ========================= */

  studentsPlacementYear: z.coerce
    .number()
    .int("Student count must be a whole number")
    .min(1, "Student count must be at least 1")
    .max(100000, "Student count cannot exceed 100,000"),

  studentsInternship: z.coerce
    .number()
    .int("Student count must be a whole number")
    .min(1, "Student count must be at least 1")
    .max(100000, "Student count cannot exceed 100,000"),

  /* =========================
     REQUIREMENTS
  ========================= */

  requirements: z
    .array(z.string())
    .min(1, "Please select at least one requirement"),

  additionalRequirements: z
    .string()
    .trim()
    .max(
      500,
      "Additional requirements cannot exceed 500 characters"
    )
    .optional(),
}).superRefine((data, ctx) => {
  if (data.courses?.includes("Other") && (!data.otherCourse || !data.otherCourse.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Please specify the other course(s)",
      path: ["otherCourse"],
    });
  }
});

/* =========================================================
   OPTIONS
========================================================= */

const AVAILABLE_COURSES = [
  "B.Tech",
  "MBA",
  "BCA",
  "MCA",
  "BBA",
  "B.Com",
  "M.Tech",
  "Other",
];

const AVAILABLE_REQUIREMENTS = [
  "Campus Placement",
  "Internship",
  "Industry Workshop",
  "Career Program",
  "Other",
];

/* =========================================================
   REUSABLE STYLES
========================================================= */

const inputBase =
  "w-full h-[43px] rounded-[7px] border bg-white px-3 text-[13px] text-[#172033] outline-none transition placeholder:text-[#94a3b8] focus:border-[#2563eb] focus:ring-3 focus:ring-[#2563eb]/10";

const textareaBase =
  "w-full min-h-[110px] rounded-[7px] border bg-white px-3 py-2.5 text-[13px] text-[#172033] outline-none transition placeholder:text-[#94a3b8] focus:border-[#2563eb] focus:ring-3 focus:ring-[#2563eb]/10 resize-y";

const labelBase =
  "mb-[7px] block text-[13px] font-semibold text-[#334155]";

const sectionBase =
  "mb-[30px]";

const sectionTitle =
  "flex items-center gap-[11px] border-b border-[#e8edf3] pb-[13px] mb-[20px]";

const numberBadge =
  "flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[7px] bg-[#eff6ff] text-[12px] font-bold text-[#2563eb]";

const errorClass =
  "border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/10";

/* =========================================================
   ERROR MESSAGE
========================================================= */

const FieldError = ({ message }) => {
  if (!message) return null;

  return (
    <p className="mt-1.5 flex items-center gap-1 text-xs text-red-500">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
};

const TagMultiSelect = ({
  options,
  selected,
  onToggle,
  emptyPlaceholder = "Tap options below to add",
}) => {
  const remaining = options.filter((item) => !selected.includes(item));

  return (
    <div>
      {/* Mobile View: Tag Box + Quick-Select Chips */}
      <div className="sm:hidden">
        <div className="min-h-[44px] rounded-[8px] border border-[#d1d5db] bg-[#f8fafc] px-2.5 py-2 flex flex-wrap items-center gap-1.5">
          {selected.length === 0 ? (
            <span className="px-1 text-[12px] text-[#94a3b8]">
              {emptyPlaceholder}
            </span>
          ) : (
            selected.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-1 text-[12px] font-semibold text-[#1d4ed8]"
              >
                <span>{item}</span>
                <button
                  type="button"
                  onClick={() => onToggle(item)}
                  aria-label={`Remove ${item}`}
                  className="rounded-full p-0.5 text-[#3b82f6] transition hover:bg-[#dbeafe] hover:text-[#1e40af] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))
          )}
        </div>

        {remaining.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {remaining.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => onToggle(item)}
                className="inline-flex items-center gap-1 rounded-[7px] border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#334155] transition hover:border-[#93c5fd] hover:bg-[#f8faff] hover:text-[#1d4ed8] cursor-pointer"
              >
                <Plus className="h-3 w-3 text-[#64748b]" />
                <span>{item}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Desktop / Larger Screen View: 2-Column Checkbox Grid */}
      <div className="hidden sm:grid sm:grid-cols-2 sm:gap-[10px]">
        {options.map((item) => {
          const isSelected = selected.includes(item);

          return (
            <label
              key={item}
              className={`flex items-center gap-[9px] rounded-[7px] border p-[11px] text-[12px] font-medium cursor-pointer transition select-none ${
                isSelected
                  ? "border-[#2563eb] bg-[#f8faff] text-[#172033]"
                  : "border-[#e2e8f0] bg-white text-[#172033] hover:border-[#93b4f8] hover:bg-[#f8faff]"
              }`}
            >
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggle(item)}
                className="h-[15px] w-[15px] shrink-0 accent-[#2563eb] cursor-pointer"
              />
              <span>{item}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
};

/* =========================================================
   CUSTOM STATE SELECTOR UI
========================================================= */

const StateSelect = ({ value, onChange }) => {
  return (
    <Select
      value={value}
      onChange={onChange}
      options={INDIAN_STATES}
      placeholder="Select State"
      searchable={true}
    />
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

function LimitNotice({ value, limit }) {
  if ((value || "").length < limit) return null;
  return (
    <p className="mt-1 text-xs font-medium text-red-600">
      You have reached the {limit}-character limit.
    </p>
  );
}

export default function PartnerWithHireshalaForm({
  onSubmitted,
  isSubmitted: controlledIsSubmitted,
  setIsSubmitted: controlledSetIsSubmitted,
}) {
  const scheduleTimeout = useSafeTimeout();
  const [internalIsSubmitted, setInternalIsSubmitted] = useState(false);

  const isSubmitted =
    controlledIsSubmitted !== undefined
      ? controlledIsSubmitted
      : internalIsSubmitted;
  const setIsSubmitted =
    controlledSetIsSubmitted || setInternalIsSubmitted;

  const successCardRef = useRef(null);
  const formRef = useRef(null);

  useEffect(() => {
    if (isSubmitted && successCardRef.current) {
      successCardRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [isSubmitted]);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    clearErrors,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),

    defaultValues: {
      collegeName: "",
      state: "",
      city: "",
      courses: [],
      otherCourse: "",
      collegeEmail: "",
      collegeContactNumber: "",

      tpoName: "",
      tpoEmail: "",
      tpoContactNumber: "",

      coordinatorName: "",
      coordinatorEmail: "",
      coordinatorContactNumber: "",

      studentsPlacementYear: "",
      studentsInternship: "",

      requirements: [],
      additionalRequirements: "",
    },

    mode: "onSubmit",
  });

  const [
    watchedState,
    watchedCourses,
    watchedRequirements,
    watchedAdditionalRequirements,
  ] = useWatch({
    control,
    name: ["state", "courses", "requirements", "additionalRequirements"],
  });
  const watchedFields = useWatch({ control });
  const selectedState = watchedState || "";
  const selectedCourses = watchedCourses || [];
  const selectedRequirements = watchedRequirements || [];
  const additionalRequirements = watchedAdditionalRequirements || "";

  /* =========================================================
     TOGGLE CHIP
  ========================================================= */

  const toggleSelection = (
    item,
    fieldName,
    currentList = []
  ) => {
    if (currentList.includes(item)) {
      setValue(
        fieldName,
        currentList.filter((value) => value !== item),
        {
          shouldValidate: true,
          shouldDirty: true,
        }
      );
      if (fieldName === "courses" && item === "Other") {
        setValue("otherCourse", "");
        clearErrors("otherCourse");
      }
    } else {
      setValue(
        fieldName,
        [...currentList, item],
        {
          shouldValidate: true,
          shouldDirty: true,
        }
      );
    }
  };

  /* =========================================================
     SUBMIT
  ========================================================= */

  const onSubmit = async (data) => {
    try {
      console.log("Submitting College Enquiry:", data);
      const res = await submitCollegeEnquiry(data);

      if (res?.success) {
        toast.success(
          res?.data?.message || res?.message || "College enquiry submitted successfully!"
        );
        setIsSubmitted(true);
        onSubmitted?.(res?.data);
      } else {
        const errorMsg =
          res?.message || res?.error?.message || "Failed to submit enquiry. Please check your details.";
        toast.error(errorMsg);
      }
    } catch (error) {
      console.error("Enquiry submission failed:", error);
      toast.error(error?.response?.data?.message || error?.message || "Something went wrong. Please try again.");
    }
  };

  /* =========================================================
     SUCCESS STATE
  ========================================================= */

  if (isSubmitted) {
    return (
      <section
        ref={successCardRef}
        className="flex flex-1 min-h-[75vh] items-center justify-center bg-[#F8F9FF] px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="w-full max-w-3xl">
          <div className="rounded-3xl border border-[#DCE5F2] bg-white px-6 py-14 text-center shadow-[0_20px_60px_rgba(0,32,104,0.08)] sm:px-12 sm:py-16">

            {/* Success Icon */}
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50">
              <CheckCircle2 className="h-10 w-10 text-emerald-600" />
            </div>

            {/* Label */}
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-[#003399]">
              Enquiry Received
            </p>

            {/* Heading */}
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#002068] sm:text-3xl">
              Thank You for Partnering With Hireshala
            </h2>

            {/* Description */}
            <p className="mx-auto mt-5 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
              Your college requirements have been submitted successfully.
              Our partnership team will review the information and contact
              you shortly.
            </p>

            {/* Button */}
            <button
              type="button"
              onClick={() => {
                reset();
                setIsSubmitted(false);
                scheduleTimeout(() => {
                  formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 50);
              }}
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#003399] px-6 py-3 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#002776] hover:shadow-lg"
            >
              Submit Another Enquiry
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  /* =========================================================
     FORM
  ========================================================= */

  return (
    <div ref={formRef} className="w-full text-[#172033] leading-relaxed">
      <div className="mx-auto max-w-[850px]">

        {/* =================================================
            HEADER
        ================================================= */}

        <header className="mb-4 text-center lg:text-left">
          <div className="mb-1 text-[20px] font-extrabold text-[#2563eb]">
            Hire<span className="text-[#172033]">shala</span>
          </div>
          <h2 className="mb-1 text-[20px] font-bold text-[#172033] sm:text-[24px]">
            College Partnership Enquiry
          </h2>

          <p className="text-[13px] text-[#64748b]">
            Connect your institution with industry opportunities,
            campus hiring, internships, corporate workshops and training programs.
          </p>
        </header>

        {/* =================================================
            FORM CARD
        ================================================= */}

        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-[20px_15px] sm:p-[30px] shadow-[0_4px_18px_rgba(15,23,42,.04)]">

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
          >

            {/* =================================================
                SECTION 01 — COLLEGE DETAILS
            ================================================= */}

            <section className={sectionBase}>
              <div className={sectionTitle}>
                <span className={numberBadge}>01</span>
                <h2 className="text-[14px] font-bold text-[#172033] sm:text-[16px]">College Details</h2>
              </div>

              <div className="grid grid-cols-1 gap-x-[20px] gap-y-[18px] sm:grid-cols-2">
                {/* College Name */}
                <div className="sm:col-span-2">
                  <label className={labelBase}>
                    College / Institution Name{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="text"
                    maxLength={150}
                    placeholder="e.g. Indian Institute of Technology"
                    {...register("collegeName")}
                    className={`${inputBase} ${errors.collegeName
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={errors.collegeName?.message}
                  />
                  <LimitNotice value={watchedFields?.collegeName} limit={150} />
                </div>

                {/* State */}
                <div>
                  <label className={labelBase}>
                    State{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <StateSelect
                    value={selectedState}
                    onChange={(st) =>
                      setValue("state", st, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                  />

                  <FieldError
                    message={errors.state?.message}
                  />
                </div>

                {/* City */}
                <div>
                  <label className={labelBase}>
                    City{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="text"
                    maxLength={50}
                    placeholder="e.g. Bhopal"
                    {...register("city", {
                      onChange: (event) => {
                        event.target.value =
                          event.target.value.replace(
                            /[^A-Za-z\s]/g,
                            ""
                          );
                      },
                    })}
                    className={`${inputBase} ${errors.city
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={errors.city?.message}
                  />
                  <LimitNotice value={watchedFields?.city} limit={50} />
                </div>

                {/* Courses Offered */}
                <div className="sm:col-span-2">
                  <span className={labelBase}>
                    Courses Offered{" "}
                    <span className="text-[#dc2626]">*</span>
                  </span>

                  <TagMultiSelect
                    options={AVAILABLE_COURSES}
                    selected={selectedCourses}
                    onToggle={(course) =>
                      toggleSelection(course, "courses", selectedCourses)
                    }
                    emptyPlaceholder="Tap courses below to select"
                  />
                  <p className="mt-1.5 text-[11px] text-[#64748b]">Select at least one course.</p>

                  <FieldError
                    message={errors.courses?.message}
                  />

                  {selectedCourses.includes("Other") && (
                    <div className="mt-3">
                      <label className={labelBase}>
                        Specify Other Course(s){" "}
                        <span className="text-[#dc2626]">*</span>
                      </label>

                      <input
                        type="text"
                        maxLength={100}
                        placeholder="e.g. B.Sc, Diploma, B.Arch, Pharmacy"
                        {...register("otherCourse")}
                        className={`${inputBase} ${errors.otherCourse
                            ? errorClass
                            : "border-[#dbe2ea]"
                          }`}
                      />

                      <FieldError
                        message={errors.otherCourse?.message}
                      />
                      <LimitNotice value={watchedFields?.otherCourse} limit={100} />
                    </div>
                  )}
                </div>

                {/* College Email */}
                <div>
                  <label className={labelBase}>
                    College Email{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="email"
                    maxLength={100}
                    placeholder="info@college.edu"
                    {...register("collegeEmail")}
                    className={`${inputBase} ${errors.collegeEmail
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={errors.collegeEmail?.message}
                  />
                  <LimitNotice value={watchedFields?.collegeEmail} limit={100} />
                </div>

                {/* College Contact */}
                <div>
                  <label className={labelBase}>
                    College Contact Number{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="9876543210"
                    {...register(
                      "collegeContactNumber",
                      {
                        onChange: (event) => {
                          event.target.value =
                            event.target.value
                              .replace(/\D/g, "")
                              .slice(0, 10);
                        },
                      }
                    )}
                    className={`${inputBase} ${errors.collegeContactNumber
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={
                      errors.collegeContactNumber?.message
                    }
                  />
                  <LimitNotice value={watchedFields?.collegeContactNumber} limit={10} />
                </div>
              </div>
            </section>

            {/* =================================================
                SECTION 02 — TPO
            ================================================= */}

            <section className={sectionBase}>
              <div className={sectionTitle}>
                <span className={numberBadge}>02</span>
                <h2 className="text-[14px] font-bold text-[#172033] sm:text-[16px]">TPO / Placement Head Details</h2>
              </div>

              <div className="grid grid-cols-1 gap-x-[20px] gap-y-[18px] sm:grid-cols-2">
                {/* TPO Name */}
                <div className="sm:col-span-2">
                  <label className={labelBase}>
                    TPO / Placement Head Name{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Rajesh Kumar"
                    {...register("tpoName", {
                      onChange: (event) => {
                        event.target.value =
                          event.target.value.replace(
                            /[^A-Za-z\s]/g,
                            ""
                          );
                      },
                    })}
                    className={`${inputBase} ${errors.tpoName
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={errors.tpoName?.message}
                  />
                  <LimitNotice value={watchedFields?.tpoName} limit={100} />
                </div>

                {/* TPO Email */}
                <div>
                  <label className={labelBase}>
                    TPO Email{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="email"
                    maxLength={100}
                    placeholder="tpo@college.edu"
                    {...register("tpoEmail")}
                    className={`${inputBase} ${errors.tpoEmail
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={errors.tpoEmail?.message}
                  />
                  <LimitNotice value={watchedFields?.tpoEmail} limit={100} />
                </div>

                {/* TPO Contact */}
                <div>
                  <label className={labelBase}>
                    TPO Contact Number{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="9876543210"
                    {...register("tpoContactNumber", {
                      onChange: (event) => {
                        event.target.value =
                          event.target.value
                            .replace(/\D/g, "")
                            .slice(0, 10);
                      },
                    })}
                    className={`${inputBase} ${errors.tpoContactNumber
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={
                      errors.tpoContactNumber?.message
                    }
                  />
                  <LimitNotice value={watchedFields?.tpoContactNumber} limit={10} />
                </div>
              </div>
            </section>

            {/* =================================================
                SECTION 03 — COORDINATOR
            ================================================= */}

            <section className={sectionBase}>
              <div className={sectionTitle}>
                <span className={numberBadge}>03</span>
                <h2 className="text-[14px] font-bold text-[#172033] sm:text-[16px]">TPO Coordinator Details</h2>
              </div>

              <div className="grid grid-cols-1 gap-x-[20px] gap-y-[18px] sm:grid-cols-2">
                {/* Coordinator Name */}
                <div className="sm:col-span-2">
                  <label className={labelBase}>
                    Coordinator Name{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Anita Sharma"
                    {...register("coordinatorName", {
                      onChange: (event) => {
                        event.target.value =
                          event.target.value.replace(
                            /[^A-Za-z\s]/g,
                            ""
                          );
                      },
                    })}
                    className={`${inputBase} ${errors.coordinatorName
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={errors.coordinatorName?.message}
                  />
                  <LimitNotice value={watchedFields?.coordinatorName} limit={100} />
                </div>

                {/* Coordinator Email */}
                <div>
                  <label className={labelBase}>
                    Coordinator Email{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="email"
                    maxLength={100}
                    placeholder="coordinator@college.edu"
                    {...register("coordinatorEmail")}
                    className={`${inputBase} ${errors.coordinatorEmail
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={
                      errors.coordinatorEmail?.message
                    }
                  />
                  <LimitNotice value={watchedFields?.coordinatorEmail} limit={100} />
                </div>

                {/* Coordinator Contact */}
                <div>
                  <label className={labelBase}>
                    Coordinator Contact Number{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="9876543210"
                    {...register(
                      "coordinatorContactNumber",
                      {
                        onChange: (event) => {
                          event.target.value =
                            event.target.value
                              .replace(/\D/g, "")
                              .slice(0, 10);
                        },
                      }
                    )}
                    className={`${inputBase} ${errors.coordinatorContactNumber
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={
                      errors.coordinatorContactNumber
                        ?.message
                    }
                  />
                  <LimitNotice value={watchedFields?.coordinatorContactNumber} limit={10} />
                </div>
              </div>
            </section>

            {/* =================================================
                SECTION 04 — STUDENT STRENGTH
            ================================================= */}

            <section className={sectionBase}>
              <div className={sectionTitle}>
                <span className={numberBadge}>04</span>
                <h2 className="text-[14px] font-bold text-[#172033] sm:text-[16px]">Student Placement & Internship Statistics</h2>
              </div>

              <div className="grid grid-cols-1 gap-x-[20px] gap-y-[18px] sm:grid-cols-2">
                {/* Placement */}
                <div>
                  <label className={labelBase}>
                    Students Ready for Placement This Year{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="e.g. 250"
                    {...register("studentsPlacementYear", {
                      onChange: (event) => {
                        event.target.value = event.target.value
                          .replace(/\D/g, "")
                          .slice(0, 6);
                      },
                    })}
                    className={`${inputBase} ${errors.studentsPlacementYear
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={
                      errors.studentsPlacementYear
                        ?.message
                    }
                  />
                  <LimitNotice value={watchedFields?.studentsPlacementYear} limit={6} />
                </div>

                {/* Internship */}
                <div>
                  <label className={labelBase}>
                    Students Ready for Internship{" "}
                    <span className="text-[#dc2626]">*</span>
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="e.g. 180"
                    {...register("studentsInternship", {
                      onChange: (event) => {
                        event.target.value = event.target.value
                          .replace(/\D/g, "")
                          .slice(0, 6);
                      },
                    })}
                    className={`${inputBase} ${errors.studentsInternship
                        ? errorClass
                        : "border-[#dbe2ea]"
                      }`}
                  />

                  <FieldError
                    message={
                      errors.studentsInternship?.message
                    }
                  />
                  <LimitNotice value={watchedFields?.studentsInternship} limit={6} />
                </div>
              </div>
            </section>

            {/* =================================================
                SECTION 05 — REQUIREMENT
            ================================================= */}

            <section className={sectionBase}>
              <div className={sectionTitle}>
                <span className={numberBadge}>05</span>
                <h2 className="text-[14px] font-bold text-[#172033] sm:text-[16px]">
                  Partnership & Collaboration Interests
                </h2>
              </div>

              <div>
                <span className={labelBase}>
                  What would your institution like to collaborate with us on?{" "}
                  <span className="text-[#dc2626]">*</span>
                </span>

                <TagMultiSelect
                  options={AVAILABLE_REQUIREMENTS}
                  selected={selectedRequirements}
                  onToggle={(requirement) =>
                    toggleSelection(
                      requirement,
                      "requirements",
                      selectedRequirements
                    )
                  }
                  emptyPlaceholder="Tap collaboration interests below to select"
                />
                <p className="mt-1.5 text-[11px] text-[#64748b]">Select at least one collaboration interest.</p>

                <FieldError
                  message={errors.requirements?.message}
                />
              </div>
            </section>

            {/* =================================================
                SECTION 06 — ADDITIONAL INFORMATION
            ================================================= */}

            <section className={sectionBase}>
              <div className={sectionTitle}>
                <span className={numberBadge}>06</span>
                <h2 className="text-[14px] font-bold text-[#172033] sm:text-[16px]">Additional Information</h2>
              </div>

              <div>
                <div className="mb-[7px] flex items-center justify-between">
                  <label htmlFor="partner-additional-requirements" className="text-[13px] font-semibold text-[#334155]">
                    Additional Requirements
                  </label>

                  <span
                    className={`text-xs ${additionalRequirements.length > 450
                        ? "text-orange-500"
                        : "text-[#64748b]"
                      }`}
                  >
                    {additionalRequirements.length}/500
                  </span>
                </div>

                <textarea
                  id="partner-additional-requirements"
                  rows={4}
                  maxLength={500}
                  placeholder="Tell us more about what your college needs..."
                  {...register("additionalRequirements")}
                  className={`${textareaBase} border-[#dbe2ea]`}
                />

                <FieldError
                  message={
                    errors.additionalRequirements?.message
                  }
                />
                <LimitNotice value={additionalRequirements} limit={500} />
              </div>
            </section>

            {/* =================================================
                SUBMIT
            ================================================= */}

            <div className="border-t border-[#e2e8f0] pt-[22px] text-center">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-[7px] bg-[#2563eb] px-[35px] py-[13px] text-[14px] font-semibold text-white transition hover:bg-[#1d4ed8] cursor-pointer disabled:cursor-not-allowed disabled:opacity-75"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Submitting Enquiry...</span>
                  </>
                ) : (
                  <>
                    <span>Submit Enquiry</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <p className="mt-3 text-[11px] text-[#64748b]">
                Please ensure all required details are completed before submitting.
              </p>
            </div>

          </form>
        </div>
      </div>
    </div>
  );
}