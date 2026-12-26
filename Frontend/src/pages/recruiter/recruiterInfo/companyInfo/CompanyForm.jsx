import { useCallback, useState, useEffect, useRef, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Check, Info, Loader2, ChevronDown } from "lucide-react";

import {
  EMAIL_REGEX,
  PHONE_REGEX,
  HEADQUARTERS_LOCATION_REGEX,
  ERROR_CLASS as ERROR_CLASSES,
} from "../formConstants";
import { companyInfo } from "../../../../services/recruiter/recruiter-profile";
import { isCompanyLockedForRecruiter } from "./utils/companyLock";
import { isRequestCanceled } from "../../../../utils/error/errorHandler";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

const sanitizePhoneNumber = (value, maxLength = 10) =>
  value.replace(/\D/g, "").slice(0, maxLength);

const FIELD_ERROR_MESSAGES = {
  required: (label) => `${label} is required`,
  email: "Enter a valid official email",
  phone: "Contact number must be exactly 10 digits",
  whatsapp: "Whatsapp number must be exactly 10 digits",
  headquartersLocation:
    "Please enter a valid headquarters location containing at least one alphabetic character.",
};

const getInitialCompanyName = () => {
  try {
    const direct =
      localStorage.getItem("recruiterSelectedCompany") ||
      localStorage.getItem("recruiter-company");
    if (direct) return direct;

    const signupInfo = localStorage.getItem("recruiter-signup-info");
    if (signupInfo) {
      const parsed = JSON.parse(signupInfo);
      if (parsed.companyName) return parsed.companyName;
    }

    const user = localStorage.getItem("user");
    if (user) {
      const parsedUser = JSON.parse(user);
      if (parsedUser.companyName) return parsedUser.companyName;
      if (parsedUser.organizationName) return parsedUser.organizationName;
    }
  } catch {
    // ignore
  }
  return "";
};

// Form field name -> the company record field it is saved to.
const FORM_TO_COMPANY_FIELD = {
  organizationName: "organizationName",
  officeEmail: "officialEmail",
  contactNo: "contactNumber",
  whatsappNo: "whatsappNumber",
  linkedin: "linkedin",
  instagram: "instagram",
  websiteUrl: "website",
  registrationNumber: "registrationNumber",
  cinNumber: "cinNumber",
  yearFounded: "yearFounded",
  companySize: "companySize",
  headquartersLocation: "headquartersLocation",
  fullAddress: "fullAddress",
};

const LOCKED_FIELD_HINT = "Already filled in. Contact the HireShala admin to change it.";
const LOGIN_EMAIL_LOCK_HINT =
  "Official company email matches your recruiter login email and cannot be edited.";

const CompanyForm = ({ onSubmitSuccess, onCancel }) => {
  const initialComp = getInitialCompanyName();
  const initialLoginEmail = tokenStorage.getRecruiterLoginEmail();

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    mode: "onTouched",
    defaultValues: {
      organizationName: initialComp || "",
      officeEmail: initialLoginEmail || "",
    },
  });

  const [isApiSubmitting, setIsApiSubmitting] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  // Details this recruiter may not change because they already hold a real value.
  const [lockedFields, setLockedFields] = useState([]);
  const [loginCompanyEmail, setLoginCompanyEmail] = useState(initialLoginEmail);
  const [isCompanyDropdownOpen, setIsCompanyDropdownOpen] = useState(false);
  const companyDropdownRef = useRef(null);
  const inputRef = useRef(null);

  const watchedOrganizationName = useWatch({
    control,
    name: "organizationName",
  });
  const companyInput = watchedOrganizationName || "";

  useEffect(() => {
    register("organizationName", {
      required: FIELD_ERROR_MESSAGES.required("Company Name"),
    });

    const defaultComp = getInitialCompanyName();
    if (defaultComp && !getValues("organizationName")) {
      setValue("organizationName", defaultComp, {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
  }, [register, setValue, getValues]);

  const filteredCompanies = useMemo(() => [], []);

  const handleSelectCompany = (comp) => {
    setValue("organizationName", comp.companyName, {
      shouldValidate: true,
      shouldDirty: true,
    });
    localStorage.setItem("recruiterSelectedCompany", comp.companyName);
    localStorage.setItem("recruiter-company", comp.companyName);
    setIsCompanyDropdownOpen(false);

    if (comp.companyWebsite && !getValues("websiteUrl")) {
      setValue("websiteUrl", comp.companyWebsite, { shouldDirty: true });
    }
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        companyDropdownRef.current &&
        !companyDropdownRef.current.contains(e.target)
      ) {
        setIsCompanyDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  // Load existing data from the API (no cached/localStorage source of truth)
  useEffect(() => {
    const controller = new AbortController();

    const loadCompanyData = async () => {
      const defaultComp = getInitialCompanyName();
      const storedLoginEmail = tokenStorage.getRecruiterLoginEmail();
      try {
        const { default: PrivateApi } = await import(
          "../../../../utils/privateApi"
        );
        const [companyRes, profileRes] = await Promise.allSettled([
          PrivateApi.get("/company-info", { signal: controller.signal }),
          PrivateApi.get("/recruiter/profile", { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;

        const companyErr =
          companyRes.status === "rejected" ? companyRes.reason : null;
        if (isRequestCanceled(companyErr)) return;

        const profileRaw =
          profileRes.status === "fulfilled"
            ? profileRes.value?.data?.data
            : null;
        const resolvedLoginEmail = String(
          profileRaw?.email ||
            storedLoginEmail ||
            profileRaw?.corporateEmail ||
            profileRaw?.companyEmail ||
            ""
        ).trim();

        if (resolvedLoginEmail) {
          setLoginCompanyEmail(resolvedLoginEmail);
          setValue("officeEmail", resolvedLoginEmail, {
            shouldValidate: true,
            shouldDirty: false,
            shouldTouch: false,
          });
        }

        const rawData =
          companyRes.status === "fulfilled" ? companyRes.value?.data?.data : null;
        if (rawData && !Array.isArray(rawData)) {
          const apiData = rawData.company || rawData;
          setIsLocked(isCompanyLockedForRecruiter(apiData));
          setLockedFields(
            isCompanyLockedForRecruiter(apiData) && Array.isArray(apiData.lockedFields)
              ? apiData.lockedFields
              : []
          );
          const compName =
            apiData.organizationName ||
            apiData.companyName ||
            defaultComp ||
            "";
          const formData = {
            organizationName: compName,
            officeEmail:
              resolvedLoginEmail ||
              apiData.officialEmail ||
              apiData.officeEmail ||
              apiData.email ||
              "",
            contactNo:
              apiData.contactNumber || apiData.contactNo || "",
            whatsappNo:
              apiData.whatsappNumber || apiData.whatsappNo || "",
            linkedin: apiData.linkedin || "",
            instagram: apiData.instagram || "",
            websiteUrl: apiData.website || apiData.websiteUrl || "",
            registrationNumber: apiData.registrationNumber || "",
            cinNumber: apiData.cinNumber || "",
            yearFounded: apiData.yearFounded || "",
            companySize: apiData.companySize || "",
            headquartersLocation:
              apiData.headquartersLocation || apiData.location || "",
            fullAddress:
              apiData.fullAddress || apiData.companyDescription || "",
          };

          // Set form values from API
          Object.keys(formData).forEach((key) => {
            if (formData[key]) {
              setValue(key, formData[key], {
                shouldValidate: false,
                shouldDirty: false,
                shouldTouch: false,
              });
            }
          });
        } else if (defaultComp) {
          setValue("organizationName", defaultComp, {
            shouldValidate: true,
            shouldDirty: true,
          });
        }
      } catch (err) {
        if (isRequestCanceled(err) || controller.signal.aborted) return;
        // If API fails (e.g. new recruiter), leave the form empty (or the signup default company)
        if (defaultComp) {
          setValue("organizationName", defaultComp, {
            shouldValidate: true,
            shouldDirty: true,
          });
        }
      }
    };

    void loadCompanyData();
    return () => {
      controller.abort();
    };
  }, [setValue]);

  const handlePhoneInput = useCallback((event, maxLength = 10) => {
    event.target.value = sanitizePhoneNumber(event.target.value, maxLength);
  }, []);

  const submitForm = async (data) => {
    setIsApiSubmitting(true);
    try {
      const trimmedHeadquarters = (data.headquartersLocation || "").trim();
      const apiPayload = {
        organizationName: data.organizationName,
        officialEmail: loginCompanyEmail || data.officeEmail,
        contactNumber: data.contactNo,
        whatsappNumber: data.whatsappNo || "",
        linkedin: data.linkedin || "",
        instagram: data.instagram || "",
        website: data.websiteUrl || "",
        registrationNumber: data.registrationNumber || "",
        cinNumber: data.cinNumber || "",
        yearFounded: data.yearFounded || "",
        companySize: data.companySize,
        location: trimmedHeadquarters,
        headquartersLocation: trimmedHeadquarters,
        fullAddress: data.fullAddress,
        companyDescription:
          data.fullAddress ||
          `${data.organizationName} based in ${trimmedHeadquarters}`,
        industry: "Technology",
        registrationDate: data.yearFounded
          ? `${data.yearFounded}-01-01`
          : new Date().toISOString().split("T")[0],
      };

      // Clean empty strings for optional fields
      Object.keys(apiPayload).forEach((key) => {
        if (apiPayload[key] === "") {
          delete apiPayload[key];
        }
      });

      const response = await companyInfo(apiPayload);

      if (response && response.success !== false) {
        onSubmitSuccess?.(data);
      } else {
        const fieldMessage = response?.fieldErrors?.[0]?.message;
        const errorMessage =
          fieldMessage ||
          response?.error?.message ||
          response?.error ||
          "Failed to save company information. Please try again.";
        alert(errorMessage);
      }
    } catch (error) {
      console.error("Submission error:", error);
      alert("An unexpected error occurred. Please try again.");
    } finally {
      setIsApiSubmitting(false);
    }
  };

  // Thin, clean 1px border styling with subtle focus ring (never thick/mota)
  const isFieldLocked = (name) =>
    lockedFields.includes(FORM_TO_COMPANY_FIELD[name]) ||
    (name === "officeEmail" && Boolean(loginCompanyEmail));

  // Already-filled details are shown but cannot be edited; empty ones stay open.
  const lockProps = (name) =>
    isFieldLocked(name)
      ? {
          readOnly: true,
          tabIndex: -1,
          "aria-readonly": true,
          title:
            name === "officeEmail" && loginCompanyEmail
              ? LOGIN_EMAIL_LOCK_HINT
              : LOCKED_FIELD_HINT,
        }
      : {};

  // A select has no read-only state, so its changes are blocked instead.
  const selectLockProps = (name) =>
    isFieldLocked(name)
      ? {
          "aria-readonly": true,
          tabIndex: -1,
          title: LOCKED_FIELD_HINT,
          onMouseDown: (e) => e.preventDefault(),
          onKeyDown: (e) => e.preventDefault(),
        }
      : {};

  const getInputClass = (hasError) =>
    `w-full h-11 px-3.5 rounded-lg border bg-white text-sm text-[#101828] placeholder:text-[#94A3B8] outline-none transition read-only:bg-slate-50 read-only:text-slate-500 read-only:cursor-not-allowed aria-readonly:bg-slate-50 aria-readonly:text-slate-500 aria-readonly:cursor-not-allowed ${
      hasError
        ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-100"
        : "border-[#D0D5DD] focus:border-[#155EEF] focus:ring-1 focus:ring-[#155EEF]/20"
    }`;

  const getTextareaClass = (hasError) =>
    `w-full p-3.5 rounded-lg border bg-white text-sm text-[#101828] placeholder:text-[#94A3B8] outline-none transition resize-y ${
      hasError
        ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-100"
        : "border-[#D0D5DD] focus:border-[#155EEF] focus:ring-1 focus:ring-[#155EEF]/20"
    }`;

  return (
    <form onSubmit={handleSubmit(submitForm)}>
      {/* ================= CARD HEADER ================= */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#101828]">
            Company details
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#475467]">
            Add the official information for your organization.
          </p>
        </div>

        <span className="self-start sm:self-auto px-2.5 py-1 rounded-md bg-[#EFF4FF] border border-[#D1E0FF] text-[#155EEF] text-[11px] font-bold tracking-wide uppercase shrink-0">
          STEP 2 OF 2
        </span>
      </div>

      {/* Blue progress bar accent */}
      <div className="h-[3px] w-full bg-[#155EEF] rounded-full mt-3.5 mb-7" />

      {isLocked && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-sm text-[#93370D]"
        >
          Your company information is locked after admin approval and can&apos;t be
          changed here. Contact the HireShala admin if something needs to be updated.
        </div>
      )}

      {!isLocked && lockedFields.length > 0 && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-sm text-[#93370D]"
        >
          Some company details were already filled in and can&apos;t be changed here. You can
          fill in the empty fields. Contact the HireShala admin if something needs to be updated.
        </div>
      )}

      {/* Fields are read-only once the company details are filled in. */}
      <fieldset disabled={isLocked} className="m-0 min-w-0 border-0 p-0">
      {/* ================= SECTION 01: COMPANY INFORMATION ================= */}
      <div>
        {/* Section Header */}
        <div className="flex items-center gap-2.5 mb-5">
          <span className="w-6 h-6 rounded bg-[#EFF4FF] text-[#155EEF] font-bold text-xs flex items-center justify-center shrink-0">
            01
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#101828]">
              Company information
            </h3>
            <p className="text-xs text-[#64748B]">
              Official contact details and online profiles.
            </p>
          </div>
        </div>

        {/* Fields Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
          {/* Company Name (Unified Combobox: Enter manually or click dropdown arrow to select) */}
          <div className="relative" ref={companyDropdownRef}>
            <label
              htmlFor="organizationName"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              COMPANY NAME <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>

            <div className="relative">
              <input
                id="organizationName"
                type="text"
                autoComplete="off"
                placeholder="Enter company name"
                className={`${getInputClass(errors.organizationName)} pr-10`}
                readOnly={isFieldLocked("organizationName")}
                value={companyInput}
                onChange={(e) => {
                  if (isFieldLocked("organizationName")) return;
                  setValue("organizationName", e.target.value, {
                    shouldValidate: true,
                    shouldDirty: true,
                  });
                  setIsCompanyDropdownOpen(true);
                }}
                onFocus={() => !isFieldLocked("organizationName") && setIsCompanyDropdownOpen(true)}
                onClick={() => !isFieldLocked("organizationName") && setIsCompanyDropdownOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (filteredCompanies.length > 0 && companyInput.trim()) {
                      const exactMatch = filteredCompanies.find(
                        (c) =>
                          c.companyName.toLowerCase() ===
                          companyInput.trim().toLowerCase()
                      );
                      if (exactMatch) {
                        handleSelectCompany(exactMatch);
                      }
                    }
                    setIsCompanyDropdownOpen(false);
                  } else if (e.key === "Escape") {
                    setIsCompanyDropdownOpen(false);
                  }
                }}
                ref={inputRef}
              />

              {/* Dropdown Chevron inside the box */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isFieldLocked("organizationName")) return;
                  setIsCompanyDropdownOpen((prev) => !prev);
                }}
                className="absolute right-0 top-0 bottom-0 px-3 text-slate-400 hover:text-slate-600 flex items-center justify-center transition cursor-pointer"
                title="View directory companies"
                tabIndex={-1}
              >
                <ChevronDown
                  size={18}
                  className={`transition-transform duration-200 ${
                    isCompanyDropdownOpen ? "rotate-180 text-[#155EEF]" : ""
                  }`}
                />
              </button>
            </div>

            {/* Dropdown Suggestions */}
            {isCompanyDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden py-1 max-h-56 overflow-y-auto animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="px-3.5 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                  <span>Directory Companies</span>
                  <span className="text-[10px] font-normal text-slate-400">
                    Click to select
                  </span>
                </div>

                {filteredCompanies.length > 0 ? (
                  filteredCompanies.map((c) => {
                    const isSelected =
                      c.companyName.toLowerCase() ===
                      companyInput.toLowerCase().trim();
                    return (
                      <button
                        key={c.id || c.companyName}
                        type="button"
                        onClick={() => handleSelectCompany(c)}
                        className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition cursor-pointer ${
                          isSelected
                            ? "bg-blue-50 text-[#155EEF] font-bold"
                            : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium"
                        }`}
                      >
                        <span>{c.companyName}</span>
                        {c.companyIcon ? (
                          <img
                            src={c.companyIcon}
                            alt={c.companyName}
                            className="w-5 h-5 object-contain shrink-0" loading="lazy" decoding="async" width="20" height="20" />
                        ) : (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-normal ${
                              isSelected
                                ? "bg-blue-100 text-[#155EEF]"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {c.companyType || "Company"}
                          </span>
                        )}
                      </button>
                    );
                  })
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsCompanyDropdownOpen(false)}
                    className="w-full text-left px-3.5 py-2.5 text-xs text-slate-600 bg-slate-50/70 hover:bg-slate-100/70 cursor-pointer flex items-center justify-between transition"
                  >
                    <span className="flex flex-col">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">
                        Custom Company
                      </span>
                      <span className="font-semibold text-slate-800 text-xs truncate max-w-[220px]">
                        &ldquo;{companyInput}&rdquo;
                      </span>
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-blue-50 text-[#155EEF] font-medium shrink-0">
                      Use this name
                    </span>
                  </button>
                )}
              </div>
            )}

            {errors.organizationName && (
              <span className={ERROR_CLASSES}>
                {errors.organizationName.message}
              </span>
            )}
          </div>

          {/* Official Company Email */}
          <div>
            <label
              htmlFor="officeEmail"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              OFFICIAL COMPANY EMAIL <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="officeEmail"
              type="email"
              placeholder="hr@company.com"
              className={getInputClass(errors.officeEmail)}
              {...lockProps("officeEmail")}
              {...register("officeEmail", {
                required: FIELD_ERROR_MESSAGES.required(
                  "Official Company Email"
                ),
                pattern: {
                  value: EMAIL_REGEX,
                  message: FIELD_ERROR_MESSAGES.email,
                },
              })}
            />
            {errors.officeEmail && (
              <span className={ERROR_CLASSES}>
                {errors.officeEmail.message}
              </span>
            )}
          </div>

          {/* Company Contact Number */}
          <div>
            <label
              htmlFor="contactNo"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              COMPANY CONTACT NUMBER <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="contactNo"
              type="tel"
              maxLength={10}
              placeholder="+91 98765 43210"
              className={getInputClass(errors.contactNo)}
              onInput={(e) => handlePhoneInput(e, 10)}
              {...lockProps("contactNo")}
              {...register("contactNo", {
                required: FIELD_ERROR_MESSAGES.required(
                  "Company Contact Number"
                ),
                pattern: {
                  value: PHONE_REGEX,
                  message: FIELD_ERROR_MESSAGES.phone,
                },
              })}
            />
            {errors.contactNo && (
              <span className={ERROR_CLASSES}>{errors.contactNo.message}</span>
            )}
          </div>

          {/* Company Whatsapp */}
          <div>
            <label
              htmlFor="whatsappNo"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              COMPANY WHATSAPP <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="whatsappNo"
              type="tel"
              maxLength={10}
              placeholder="+91 98765 43210"
              className={getInputClass(errors.whatsappNo)}
              onInput={(e) => handlePhoneInput(e, 10)}
              {...lockProps("whatsappNo")}
              {...register("whatsappNo", {
                pattern: {
                  value: PHONE_REGEX,
                  message: FIELD_ERROR_MESSAGES.whatsapp,
                },
              })}
            />
            {errors.whatsappNo && (
              <span className={ERROR_CLASSES}>
                {errors.whatsappNo.message}
              </span>
            )}
          </div>

          {/* LinkedIn Company Page */}
          <div>
            <label
              htmlFor="linkedin"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              LINKEDIN COMPANY PAGE <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="linkedin"
              type="url"
              placeholder="https://linkedin.com/company/..."
              className={getInputClass(errors.linkedin)}
              {...lockProps("linkedin")}
              {...register("linkedin")}
            />
          </div>

          {/* Instagram Profile */}
          <div>
            <label
              htmlFor="instagram"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              INSTAGRAM PROFILE <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="instagram"
              type="url"
              placeholder="https://instagram.com/..."
              className={getInputClass(errors.instagram)}
              {...lockProps("instagram")}
              {...register("instagram")}
            />
          </div>

          {/* Company Website - Spans 2 columns */}
          <div className="sm:col-span-2">
            <label
              htmlFor="websiteUrl"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              COMPANY WEBSITE <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="websiteUrl"
              type="url"
              placeholder="https://www.company.com"
              className={getInputClass(errors.websiteUrl)}
              {...lockProps("websiteUrl")}
              {...register("websiteUrl")}
            />
          </div>
        </div>
      </div>

      {/* ================= SECTION 02: BUSINESS & REGISTRATION DETAILS ================= */}
      <div className="mt-8">
        {/* Section Header */}
        <div className="flex items-center gap-2.5 mb-5">
          <span className="w-6 h-6 rounded bg-[#EFF4FF] text-[#155EEF] font-bold text-xs flex items-center justify-center shrink-0">
            02
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#101828]">
              Business & registration details
            </h3>
            <p className="text-xs text-[#64748B]">
              Help us identify and verify your organization.
            </p>
          </div>
        </div>

        {/* Fields Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
          {/* Registration Number */}
          <div>
            <label
              htmlFor="registrationNumber"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              REGISTRATION NUMBER <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="registrationNumber"
              type="text"
              placeholder="Company registration number"
              className={getInputClass(errors.registrationNumber)}
              {...lockProps("registrationNumber")}
              {...register("registrationNumber")}
            />
          </div>

          {/* CIN Number */}
          <div>
            <label
              htmlFor="cinNumber"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              CIN NUMBER <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="cinNumber"
              type="text"
              placeholder="Corporate Identity Number"
              className={getInputClass(errors.cinNumber)}
              {...lockProps("cinNumber")}
              {...register("cinNumber")}
            />
          </div>

          {/* Year Founded */}
          <div>
            <label
              htmlFor="yearFounded"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              YEAR FOUNDED <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="yearFounded"
              type="text"
              maxLength={4}
              placeholder="e.g. 2018"
              className={getInputClass(errors.yearFounded)}
              {...lockProps("yearFounded")}
              {...register("yearFounded")}
            />
          </div>

          {/* Company Size */}
          <div>
            <label
              htmlFor="companySize"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              COMPANY SIZE <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <select
              id="companySize"
              className={`${getInputClass(errors.companySize)} cursor-pointer`}
              {...selectLockProps("companySize")}
              {...register("companySize", {
                required: FIELD_ERROR_MESSAGES.required("Company Size"),
              })}
            >
              <option value="">Select employee count</option>
              <option value="1-10">1-10 employees</option>
              <option value="11-50">11-50 employees</option>
              <option value="51-200">51-200 employees</option>
              <option value="201-500">201-500 employees</option>
              <option value="501-1000">501-1000 employees</option>
              <option value="1000+">1000+ employees</option>
            </select>
            {errors.companySize && (
              <span className={ERROR_CLASSES}>
                {errors.companySize.message}
              </span>
            )}
          </div>

          {/* Headquarters Location - Spans 2 columns */}
          <div className="sm:col-span-2">
            <label
              htmlFor="headquartersLocation"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              HEADQUARTERS LOCATION <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="headquartersLocation"
              type="text"
              placeholder="City, State, Country"
              className={getInputClass(errors.headquartersLocation)}
              {...lockProps("headquartersLocation")}
              {...register("headquartersLocation", {
                required: FIELD_ERROR_MESSAGES.required(
                  "Headquarters Location"
                ),
                validate: (value) => {
                  const trimmed = (value || "").trim();
                  if (!trimmed) {
                    return FIELD_ERROR_MESSAGES.required(
                      "Headquarters Location"
                    );
                  }
                  if (!HEADQUARTERS_LOCATION_REGEX.test(trimmed)) {
                    return FIELD_ERROR_MESSAGES.headquartersLocation;
                  }
                  return true;
                },
              })}
            />
            {errors.headquartersLocation && (
              <span className={ERROR_CLASSES}>
                {errors.headquartersLocation.message}
              </span>
            )}
          </div>

          {/* Full Company Address - Spans 2 columns */}
          <div className="sm:col-span-2">
            <label
              htmlFor="fullAddress"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              FULL COMPANY ADDRESS <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <textarea
              id="fullAddress"
              rows={3}
              placeholder="Building, street, area, city, state, postal code and country"
              className={getTextareaClass(errors.fullAddress)}
              {...lockProps("fullAddress")}
              {...register("fullAddress", {
                required: FIELD_ERROR_MESSAGES.required("Full Company Address"),
              })}
            />
            {errors.fullAddress && (
              <span className={ERROR_CLASSES}>
                {errors.fullAddress.message}
              </span>
            )}
          </div>
        </div>

        {/* Info Note Box */}
        <div className="mt-5 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-start gap-2.5">
          <Info size={16} className="text-[#475467] shrink-0 mt-0.5" />
          <p className="text-xs text-[#475467] leading-relaxed">
            <strong className="text-[#101828] font-semibold">
              Use official company information.
            </strong>{" "}
            Provide registration and CIN details where applicable to your
            organization&apos;s legal structure.
          </p>
        </div>
      </div>

      </fieldset>

      {/* ================= FOOTER / ACTION ================= */}
      <div className="mt-8 pt-6 border-t border-[#F1F5F9] flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-xs text-[#64748B] text-center sm:text-left">
          Your information is used for account setup and verification.
        </p>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={onCancel}
            disabled={isApiSubmitting}
            className="w-1/2 sm:w-auto h-11 px-5 rounded-lg border border-[#D0D5DD] bg-white text-[#344054] font-semibold text-sm hover:bg-gray-50 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            ‹ Back
          </button>

          <button
            // Locked company: nothing to save, so the button just continues to the dashboard.
            type={isLocked ? "button" : "submit"}
            onClick={isLocked ? () => onSubmitSuccess?.({}) : undefined}
            disabled={isSubmitting || isApiSubmitting}
            className="w-1/2 sm:w-auto h-11 px-6 rounded-lg bg-[#155EEF] hover:bg-[#004AC6] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isApiSubmitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <span>
                  {isLocked
                    ? "Continue to Dashboard"
                    : "Complete Profile"}
                </span>
                <Check size={16} strokeWidth={2.5} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
};

export default CompanyForm;
