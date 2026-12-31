import { useCallback, useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ArrowRight, Loader2, Lock, Eye, EyeOff } from "lucide-react";
import { recruiterProfileInfo } from "../../../../services/recruiter/recruiter-profile";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import {
  formatGovernmentIdInput,
  getGovernmentIdMeta,
  isMaskedAadhaar,
  maskAadhaarNumber,
  prepareGovernmentIdForSubmit,
  validateGovernmentId,
} from "../../../../utils/helper/governmentIdValidator";
import {
  DESIGNATION_MAX_LENGTH,
  EMPLOYEE_ID_MAX_LENGTH,
  validateRecruiterDesignation,
  validateRecruiterEmployeeId,
} from "../../../../utils/helper/validation";

import {
  EMAIL_REGEX,
  PHONE_REGEX,
  ERROR_CLASS as ERROR_CLASSES,
} from "../formConstants";

const NAME_REGEX = /^[a-zA-Z\s]+$/;
const LINKEDIN_REGEX = /^https?:\/\/(?:www\.)?linkedin\.com\/.+/i;

const FIELD_ERROR_MESSAGES = {
  required: (label) => `${label} is required`,
  name: (label) => `Numbers are not allowed in ${label}`,
  email: "Enter a valid email",
  phone: "Phone number must be exactly 10 digits",
  whatsapp: "Whatsapp number must be exactly 10 digits",
  linkedin: "Enter valid LinkedIn URL",
  workLocation: "Work Location must contain valid alphabetic characters and cannot be numbers only",
};

const sanitizePhoneNumber = (value, maxLength) =>
  value.replace(/\D/g, "").slice(0, maxLength);

const sanitizeName = (value) => value.replace(/\d/g, "");

const RecruiterForm = ({ onSubmitSuccess, isManagedPortal = false }) => {
  const {
    register,
    handleSubmit,
    resetField,
    setValue,
    setError,
    clearErrors,
    trigger,
    control,
    getValues,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm({ mode: "onTouched" });

  const [isApiSubmitting, setIsApiSubmitting] = useState(false);
  const [showIdNumber, setShowIdNumber] = useState(false);
  const [initialIdNumber, setInitialIdNumber] = useState("");
  const [accountStatus, setAccountStatus] = useState("");
  const [isProfileLocked, setIsProfileLocked] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [accountLoginEmail, setAccountLoginEmail] = useState(() =>
    tokenStorage.getRecruiterLoginEmail()
  );
  const selectedIdType = useWatch({ control, name: "governmentIdType" });
  const idMeta = getGovernmentIdMeta(selectedIdType);

  // Load recruiter data from the API on component mount
  useEffect(() => {
    const loadRecruiterData = async () => {
      try {
        const { default: PrivateApi } = await import(
          "../../../../utils/privateApi"
        );
        const response = await PrivateApi.get("/recruiter/profile");

        if (response.data?.data) {
          const apiData = response.data.data;
          const normalizedStatus = String(apiData.accountStatus || "").toLowerCase();
          const isManagedHr = Boolean(
            apiData.isManagedHiringHr ||
              apiData.isAdminManaged ||
              apiData.managedHiringHrId
          );
          setAccountStatus(normalizedStatus);
          setIsProfileLocked(
            Boolean(
              !isManagedPortal &&
                !isManagedHr &&
                (apiData.isProfileLocked || normalizedStatus === "approved")
            )
          );
          setRejectionReason(String(apiData.rejectionReason || "").trim());
          const resolvedCompanyEmail =
            apiData.email ||
            tokenStorage.getRecruiterLoginEmail() ||
            apiData.corporateEmail ||
            apiData.companyEmail ||
            "";
          if (resolvedCompanyEmail) {
            setAccountLoginEmail(resolvedCompanyEmail);
          }
          const formData = {
            firstName: apiData.firstName || "",
            lastName: apiData.lastName || "",
            personalEmail: apiData.personalEmail || apiData.email || "",
            contactNo: apiData.contactNumber || apiData.contactNo || "",
            whatsappNo: apiData.whatsappNumber || apiData.whatsappNo || "",
            designation: apiData.designation || "",
            employeeId: apiData.employeeId || "",
            linkedInUrl: apiData.linkedinUrl || apiData.linkedInUrl || "",
            workLocation: apiData.workLocation || "",
            governmentIdType: apiData.governmentIdType || apiData.idProofType || "",
            idNumber: apiData.idNumber || "",
            companyName: apiData.companyName || "",
            companyEmail: resolvedCompanyEmail,
            joiningDate: apiData.joiningDate || "",
          };
          setInitialIdNumber(formData.idNumber);

          Object.keys(formData).forEach((key) => {
            if (formData[key]) {
              setValue(key, formData[key], {
                shouldValidate: false,
                shouldDirty: false,
                shouldTouch: false,
              });
            }
          });
        }
      } catch {
        // API prefill failed; leave the form empty rather than showing stale values
      }
    };

    void loadRecruiterData();
  }, [setValue, isManagedPortal]);

  const handleNameInput = useCallback(
    (event, fieldName, fieldLabel) => {
      const value = event.target.value;
      const sanitized = sanitizeName(value);

      if (value === sanitized) return;

      event.target.value = sanitized;
      setError(fieldName, {
        type: "manual",
        message: FIELD_ERROR_MESSAGES.name(fieldLabel),
      });
    },
    [setError]
  );

  const handlePhoneInput = useCallback((event, maxLength = 10) => {
    event.target.value = sanitizePhoneNumber(event.target.value, maxLength);
  }, []);

  const onSubmit = async (data) => {
    if (isProfileLocked) {
      onSubmitSuccess?.({ accountStatus });
      return;
    }
    setIsApiSubmitting(true);
    try {
      const preparedIdNumber = isManagedPortal
        ? ""
        : prepareGovernmentIdForSubmit(data.governmentIdType, data.idNumber);
      const apiPayload = {
        firstName: data.firstName,
        lastName: data.lastName,
        personalEmail: data.personalEmail,
        contactNumber: data.contactNo,
        designation: (data.designation || "").trim(),
        companyName: data.companyName || "",
        companyEmail: data.companyEmail || accountLoginEmail || "",
        joiningDate: data.joiningDate || new Date().toISOString().split("T")[0],
        ...(isManagedPortal
          ? {}
          : {
              whatsappNumber: data.whatsappNo || data.contactNo,
              linkedinUrl: data.linkedInUrl || "",
              employeeId: (data.employeeId || "").trim(),
              workLocation: data.workLocation,
              governmentIdType: data.governmentIdType || "",
              idNumber: preparedIdNumber,
            }),
      };

      const response = await recruiterProfileInfo(apiPayload);

      if (response.success) {
        const displayId = String(data.governmentIdType || "").toLowerCase().includes("aadhaar")
          ? maskAadhaarNumber(preparedIdNumber)
          : preparedIdNumber;
        onSubmitSuccess?.({ ...data, idNumber: displayId });
      } else {
        const rawErrors = Array.isArray(response.fieldErrors)
          ? response.fieldErrors
          : Array.isArray(response.errors)
            ? response.errors
            : [];
        let hasMappedError = false;
        rawErrors.forEach((fe) => {
          const rawField = fe?.field || fe?.path;
          const field = rawField === "idProofType" ? "governmentIdType" : rawField;
          if (field && fe?.message) {
            setError(field, { type: "server", message: fe.message });
            hasMappedError = true;
          }
        });
        if (!hasMappedError) {
          const errorMessage =
            response.error?.message ||
            response.error ||
            "Failed to save recruiter information. Please try again.";
          alert(errorMessage);
        }
      }
    } catch (error) {
      console.error("Submission error:", error);
      alert("An unexpected error occurred. Please try again.");
    } finally {
      setIsApiSubmitting(false);
    }
  };

  // Thin, clean 1px border styling with subtle focus ring (never thick/mota)
  const getInputClass = (hasError) =>
    `w-full h-11 px-3.5 rounded-lg border bg-white text-sm text-[#101828] placeholder:text-[#94A3B8] outline-none transition ${
      hasError
        ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-100"
        : "border-[#D0D5DD] focus:border-[#155EEF] focus:ring-1 focus:ring-[#155EEF]/20"
    }`;

  return (
    <form onSubmit={handleSubmit(onSubmit)} autoComplete="off">
      {/* Hidden fields to preserve legacy data safely */}
      <input type="hidden" {...register("companyName")} />
      <input type="hidden" {...register("companyEmail")} />
      <input type="hidden" {...register("joiningDate")} />

      {/* ================= CARD HEADER ================= */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#101828]">
            Recruiter details
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#475467]">
            Tell us about yourself and your role in the company.
          </p>
        </div>

        <span className="self-start sm:self-auto px-2.5 py-1 rounded-md bg-[#EFF4FF] border border-[#D1E0FF] text-[#155EEF] text-[11px] font-bold tracking-wide uppercase shrink-0">
          {isManagedPortal ? "STEP 1 OF 1" : "STEP 1 OF 2"}
        </span>
      </div>

      {/* Blue progress bar accent */}
      <div className="h-[3px] w-64 sm:w-80 bg-[#155EEF] rounded-full mt-3.5 mb-7" />

      {isProfileLocked && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-sm text-[#93370D]"
        >
          Your recruiter profile is locked after admin approval and can&apos;t be
          changed here. Contact the HireShala admin if something needs to be updated.
        </div>
      )}

      {accountStatus === "rejected" && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50/70 p-4 text-xs sm:text-sm text-red-800">
          <p className="font-semibold text-red-900">Profile Rejected — Update &amp; Resubmit</p>
          <p className="mt-1">
            {rejectionReason
              ? `Reason: ${rejectionReason}`
              : "Please review and correct your details, then click Resubmit for verification."}
          </p>
        </div>
      )}

      <fieldset disabled={isProfileLocked} className="m-0 min-w-0 border-0 p-0">
      {/* ================= SECTION 01: PERSONAL INFORMATION ================= */}
      <div>
        {/* Section Header */}
        <div className="flex items-center gap-2.5 mb-5">
          <span className="w-6 h-6 rounded bg-[#EFF4FF] text-[#155EEF] font-bold text-xs flex items-center justify-center shrink-0">
            01
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#101828]">
              Personal information
            </h3>
            <p className="text-xs text-[#64748B]">
              Your contact details for hiring communication.
            </p>
          </div>
        </div>

        {/* Fields Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
          {/* First Name */}
          <div>
            <label
              htmlFor="firstName"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              FIRST NAME <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="firstName"
              type="text"
              placeholder="Enter first name"
              className={getInputClass(errors.firstName)}
              onInput={(e) => handleNameInput(e, "firstName", "First Name")}
              {...register("firstName", {
                required: FIELD_ERROR_MESSAGES.required("First Name"),
                pattern: {
                  value: NAME_REGEX,
                  message: FIELD_ERROR_MESSAGES.name("First Name"),
                },
              })}
            />
            {errors.firstName && (
              <span className={ERROR_CLASSES}>{errors.firstName.message}</span>
            )}
          </div>

          {/* Last Name */}
          <div>
            <label
              htmlFor="lastName"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              LAST NAME <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="lastName"
              type="text"
              placeholder="Enter last name"
              className={getInputClass(errors.lastName)}
              onInput={(e) => handleNameInput(e, "lastName", "Last Name")}
              {...register("lastName", {
                required: FIELD_ERROR_MESSAGES.required("Last Name"),
                pattern: {
                  value: NAME_REGEX,
                  message: FIELD_ERROR_MESSAGES.name("Last Name"),
                },
              })}
            />
            {errors.lastName && (
              <span className={ERROR_CLASSES}>{errors.lastName.message}</span>
            )}
          </div>

          {/* Personal / Work Email */}
          <div>
            <label
              htmlFor="personalEmail"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              PERSONAL / WORK EMAIL <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="personalEmail"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              className={getInputClass(errors.personalEmail)}
              {...register("personalEmail", {
                required: FIELD_ERROR_MESSAGES.required(
                  "Personal / Work Email"
                ),
                pattern: {
                  value: EMAIL_REGEX,
                  message: FIELD_ERROR_MESSAGES.email,
                },
              })}
            />
            {errors.personalEmail && (
              <span className={ERROR_CLASSES}>
                {errors.personalEmail.message}
              </span>
            )}
          </div>

          {/* Phone Number */}
          <div>
            <label
              htmlFor="contactNo"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              PHONE NUMBER <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="contactNo"
              type="tel"
              maxLength={10}
              placeholder="+91 98765 43210"
              className={getInputClass(errors.contactNo)}
              onInput={(e) => handlePhoneInput(e, 10)}
              {...register("contactNo", {
                required: FIELD_ERROR_MESSAGES.required("Phone Number"),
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

          {/* Whatsapp Number */}
          {!isManagedPortal && (
            <div>
              <label
                htmlFor="whatsappNo"
                className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
              >
                WHATSAPP NUMBER <span className="text-red-500 font-bold ml-0.5">*</span>
              </label>
              <input
                id="whatsappNo"
                type="tel"
                maxLength={10}
                placeholder="+91 98765 43210"
                className={getInputClass(errors.whatsappNo)}
                onInput={(e) => handlePhoneInput(e, 10)}
                {...register("whatsappNo", {
                  pattern: {
                    value: PHONE_REGEX,
                    message: FIELD_ERROR_MESSAGES.whatsapp,
                  },
                })}
              />
              {errors.whatsappNo && (
                <span className={ERROR_CLASSES}>{errors.whatsappNo.message}</span>
              )}
            </div>
          )}

          {/* Designation */}
          <div>
            <label
              htmlFor="designation"
              className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
            >
              DESIGNATION <span className="text-red-500 font-bold ml-0.5">*</span>
            </label>
            <input
              id="designation"
              type="text"
              maxLength={DESIGNATION_MAX_LENGTH}
              aria-invalid={Boolean(errors.designation)}
              placeholder="e.g. HR Manager"
              className={getInputClass(errors.designation)}
              {...register("designation", {
                required: FIELD_ERROR_MESSAGES.required("Designation"),
                validate: (value) =>
                  validateRecruiterDesignation(value, { required: true }) || true,
                onChange: () => {
                  void trigger("designation");
                },
              })}
            />
            {errors.designation && (
              <span role="alert" className={ERROR_CLASSES}>
                {errors.designation.message}
              </span>
            )}
          </div>

          {!isManagedPortal && (
            <>
              {/* Employee ID */}
              <div>
                <label
                  htmlFor="employeeId"
                  className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
                >
                  EMPLOYEE ID <span className="text-red-500 font-bold ml-0.5">*</span>
                </label>
                <input
                  id="employeeId"
                  type="text"
                  maxLength={EMPLOYEE_ID_MAX_LENGTH}
                  aria-invalid={Boolean(errors.employeeId)}
                  placeholder="Your company employee ID"
                  className={getInputClass(errors.employeeId)}
                  {...register("employeeId", {
                    validate: (value) => validateRecruiterEmployeeId(value) || true,
                    onChange: () => {
                      void trigger("employeeId");
                    },
                  })}
                />
                {errors.employeeId && (
                  <span role="alert" className={ERROR_CLASSES}>
                    {errors.employeeId.message}
                  </span>
                )}
              </div>

              {/* LinkedIn Profile */}
              <div>
                <label
                  htmlFor="linkedInUrl"
                  className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
                >
                  LINKEDIN PROFILE <span className="text-red-500 font-bold ml-0.5">*</span>
                </label>
                <input
                  id="linkedInUrl"
                  type="url"
                  placeholder="https://linkedin.com/in/..."
                  className={getInputClass(errors.linkedInUrl)}
                  {...register("linkedInUrl", {
                    pattern: {
                      value: LINKEDIN_REGEX,
                      message: FIELD_ERROR_MESSAGES.linkedin,
                    },
                  })}
                />
                {errors.linkedInUrl && (
                  <span className={ERROR_CLASSES}>
                    {errors.linkedInUrl.message}
                  </span>
                )}
              </div>

              {/* Work Location - Spans 2 columns */}
              <div className="sm:col-span-2">
                <label
                  htmlFor="workLocation"
                  className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
                >
                  WORK LOCATION <span className="text-red-500 font-bold ml-0.5">*</span>
                </label>
                <input
                  id="workLocation"
                  type="text"
                  placeholder="City, State, Country"
                  autoComplete="address-level2"
                  className={getInputClass(errors.workLocation)}
                  {...register("workLocation", {
                    required: FIELD_ERROR_MESSAGES.required("Work Location"),
                    validate: (value) => {
                      const trimmed = (value || "").trim();
                      if (!trimmed) return FIELD_ERROR_MESSAGES.required("Work Location");
                      if (/^\d+$/.test(trimmed) || !/[a-zA-Z]/.test(trimmed)) {
                        return FIELD_ERROR_MESSAGES.workLocation;
                      }
                      return true;
                    },
                  })}
                />
                {errors.workLocation && (
                  <span className={ERROR_CLASSES}>
                    {errors.workLocation.message}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ================= SECTION 02: IDENTITY VERIFICATION ================= */}
      {!isManagedPortal && (
        <div className="mt-8">
          {/* Section Header */}
          <div className="flex items-center gap-2.5 mb-5">
            <span className="w-6 h-6 rounded bg-[#EFF4FF] text-[#155EEF] font-bold text-xs flex items-center justify-center shrink-0">
              02
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#101828]">
                Identity verification
              </h3>
              <p className="text-xs text-[#64748B]">
                Complete this section only if identity verification is required.
              </p>
            </div>
          </div>

          {/* Identity Fields Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
            {/* Government ID Type */}
            <div>
              <label
                htmlFor="governmentIdType"
                className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
              >
                GOVERNMENT ID TYPE <span className="text-[#94A3B8] font-medium normal-case ml-1">(Optional)</span>
              </label>
                <select
                  id="governmentIdType"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.governmentIdType)}
                  className={`${getInputClass(errors.governmentIdType)} cursor-pointer`}
                  {...register("governmentIdType", {
                    validate: (value, formValues) => {
                      const hasIdNumber = Boolean(String(formValues?.idNumber || "").trim());
                      if (!value && hasIdNumber) {
                        return "Select a valid government ID type";
                      }
                      return true;
                    },
                    onChange: (event) => {
                      const nextType = String(event.target.value || "");
                      if (String(selectedIdType || "") !== nextType) {
                        setInitialIdNumber("");
                        setShowIdNumber(false);
                        resetField("idNumber", {
                          defaultValue: "",
                          keepError: false,
                          keepDirty: false,
                          keepTouched: false,
                        });
                        setValue("idNumber", "", {
                          shouldValidate: false,
                          shouldDirty: false,
                          shouldTouch: false,
                        });
                      }
                      clearErrors(["idNumber", "governmentIdType"]);
                    },
                  })}
                >
                  <option value="">Select ID type</option>
                  <option value="Aadhaar Card">Aadhaar Card</option>
                  <option value="PAN Card">PAN Card</option>
                  <option value="Passport">Passport</option>
                  <option value="Voter ID">Voter ID</option>
                  <option value="Driving License">Driving License</option>
                </select>
                {errors.governmentIdType && (
                  <span role="alert" className={ERROR_CLASSES}>
                    {errors.governmentIdType.message}
                  </span>
                )}
            </div>

            {/* ID Number */}
            <div>
              <label
                htmlFor="idNumber"
                className="text-[11px] font-bold text-[#344054] uppercase tracking-wider mb-1.5 block"
              >
                ID NUMBER <span className="text-[#94A3B8] font-medium normal-case ml-1">(Optional)</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="idNumber"
                  type={showIdNumber ? "text" : "password"}
                  placeholder={idMeta.placeholder}
                  maxLength={idMeta.maxLength}
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.idNumber)}
                  className={`${getInputClass(errors.idNumber)} pr-10`}
                  onInput={(event) => {
                    const formatted = formatGovernmentIdInput(
                      getValues("governmentIdType"),
                      event.target.value
                    );
                    if (formatted !== event.target.value) {
                      event.target.value = formatted;
                    }
                  }}
                  {...register("idNumber", {
                    validate: (value, formValues) => {
                      const hasIdType = Boolean(String(formValues?.governmentIdType || "").trim());
                      const hasIdNumber = Boolean(String(value || "").trim());
                      if (!hasIdType && !hasIdNumber) return true;
                      return validateGovernmentId(formValues?.governmentIdType, value, {
                        allowMaskedAadhaar:
                          !dirtyFields.idNumber && isMaskedAadhaar(initialIdNumber),
                      });
                    },
                    onChange: (event) => {
                      const formatted = formatGovernmentIdInput(
                        getValues("governmentIdType"),
                        event.target.value
                      );
                      if (formatted !== event.target.value) {
                        event.target.value = formatted;
                        setValue("idNumber", formatted, {
                          shouldValidate: false,
                          shouldDirty: true,
                        });
                      }
                      if (!formatted.trim()) {
                        clearErrors("governmentIdType");
                      }
                    },
                  })}
                />
                <button
                  type="button"
                  onClick={() => setShowIdNumber((prev) => !prev)}
                  className="absolute right-3 text-[#94A3B8] hover:text-[#475467] p-1 cursor-pointer transition"
                  aria-label="Toggle ID number visibility"
                >
                  {showIdNumber ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.idNumber && (
                <span role="alert" className={ERROR_CLASSES}>{errors.idNumber.message}</span>
              )}
            </div>
          </div>

          {/* Security Note Box */}
          <div className="mt-4 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-start gap-2.5">
            <Lock size={16} className="text-amber-500 shrink-0 mt-0.5" />
            <p className="text-xs text-[#475467] leading-relaxed">
              <strong className="text-[#101828] font-semibold">
                Keep your information secure.
              </strong>{" "}
              Government ID data should only be collected when necessary, stored
              securely, and accessible only to authorized verification staff.
            </p>
          </div>
        </div>
      )}

      </fieldset>

      {/* ================= FOOTER / ACTION ================= */}
      <div className="mt-8 pt-6 border-t border-[#F1F5F9] flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-xs text-[#64748B] text-center sm:text-left">
          Your information is used for account setup and verification.
        </p>

        <button
          type={isProfileLocked ? "button" : "submit"}
          onClick={isProfileLocked ? () => onSubmitSuccess?.({ accountStatus }) : undefined}
          disabled={isSubmitting || isApiSubmitting}
          className="w-full sm:w-auto h-11 px-6 rounded-lg bg-[#155EEF] hover:bg-[#004AC6] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isApiSubmitting ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              <span>Saving...</span>
            </>
          ) : isProfileLocked ? (
            <>
              <span>Back to Profile</span>
              <ArrowRight size={18} aria-hidden="true" />
            </>
          ) : (
            <>
              <span>
                {accountStatus === "rejected"
                  ? "Resubmit"
                  : isManagedPortal
                    ? "Save & Finish"
                    : "Save & Continue"}
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </form>
  );
};

export default RecruiterForm;
