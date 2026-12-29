import { useState, useEffect, memo } from "react";
import {
  IndianRupee,
  SquareDot,
  GraduationCap,
  Rocket,
  Compass,
  Star,
  ChevronDown,
  Save,
  X,
  Check,
} from "lucide-react";
import toast from "react-hot-toast";
import { SECTION_FIELD_CONFIG, MAX_PLAN_SESSIONS } from "../data/pricingControlsData";
import { DiscountPercentBadge } from "../../../../components/InternshipDiscountBadges";
import {
  computeDiscountPercentage,
  formatDiscountPercentage,
} from "../../../../utils/internshipPricing";

const ICONS_MAP = {
  rupee: IndianRupee,
  freeJob: SquareDot,
  internship: GraduationCap,
  launchpad: Rocket,
  careerSupport: Compass,
  star: Star,
};

const INPUT_CLASS =
  "w-full px-3.5 py-2 text-[13px] font-normal text-slate-800 border border-slate-200 rounded-xl bg-white shadow-2xs transition-all placeholder:text-slate-300 hover:border-slate-300 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 disabled:bg-slate-50";

// How the fields of a section are grouped into cards. Sections not listed here
// keep the single plain grid.
const FIELD_GROUPS = {
  internshipProgram: [
    {
      title: "Program fee & timeline",
      hint: "What students pay, optional time-limited discount, and how long selection takes.",
      columns: 2,
      keys: [
        "programAmount",
        "selectionTimeline",
        "discountedAmount",
        "discountDurationDays",
      ],
    },
    { title: "Program information", hint: "Shown on the student page.", columns: 1, keys: ["programName", "description", "couponCelebrationEnabled"] },
  ],
  corporateLaunchpad: [
    {
      title: "Program fees",
      hint: "What candidates pay, optional time-limited discount, and when.",
      columns: 2,
      keys: [
        "totalAmount",
        "registrationCharge",
        "discountedAmount",
        "discountDurationDays",
      ],
    },
    { title: "Program setup", hint: "Duration, seats and deployment.", columns: 3, keys: ["programDuration", "candidateWaitlist", "deploymentCommitment"] },
    { title: "Who can join", hint: "Choices candidates see in the registration form.", columns: 1, keys: ["candidateType"] },
    { title: "Program information", hint: "Shown on the candidate page.", columns: 1, keys: ["programName", "description", "couponCelebrationEnabled"] },
  ],
};

const CANDIDATE_TYPE_OPTIONS = ["Student", "Fresher", "Experienced"];

// "Student / Fresher" -> ["Student", "Fresher"]. Older free-text values still map to
// the closest option, so nothing an admin saved earlier is lost.
const parseCandidateTypes = (value) => {
  const text = String(value || "").toLowerCase();
  return CANDIDATE_TYPE_OPTIONS.filter((option) => text.includes(option.toLowerCase().slice(0, 6)));
};

const cloneSection = (section) => JSON.parse(JSON.stringify(section));

// Sessions must be a whole number from 1 to the limit.
const isValidSessions = (value) => {
  const sessions = Number(value);
  return value !== "" && value !== null && value !== undefined && Number.isInteger(sessions) && sessions >= 1 && sessions <= MAX_PLAN_SESSIONS;
};

const COLUMN_CLASS = {
  1: "sm:grid-cols-1",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
};

const SUBTITLES = {
  corporateLaunchpad:
    "Update total fees, registration charges, commitments and candidate type. Launchpad profiles are managed under Corporate Launchpad → Corporate Launchpad Profiles.",
  internshipProgram:
    "Update the program fee and selection timeline. Internship profiles are managed under Internship Program → Internship Profiles.",
};

// The modal frame used by every pricing section: navy header, scrolling body and a
// footer that stays in view. Escape and a click outside close it.
function PricingModalShell({ title, subtitle, icon, onClose, footer, children }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 font-['Inter',sans-serif] sm:p-6">
      <button
        type="button"
        aria-label="Dismiss backdrop"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-slate-900/55 backdrop-blur-sm"
      />
      <dialog
        open
        aria-label={title}
        className="relative m-0 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-0 bg-white p-0 text-inherit shadow-[0_30px_80px_-20px_rgba(1,44,149,0.45)]"
      >
        <div className="relative flex items-start justify-between gap-4 bg-gradient-to-br from-[#012C95] via-[#0A3FB5] to-[#0B52D6] px-6 py-5 text-white sm:px-8 sm:py-6">
          <span className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex items-start gap-3.5">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-inset ring-white/25">
              {icon}
            </span>
            <div>
              <h2 className="text-lg font-bold leading-tight tracking-tight sm:text-xl">{title}</h2>
              {subtitle && (
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-blue-100/90 sm:text-[13px]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/25 transition hover:bg-white/25"
          >
            <X size={13} />
            Close
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto bg-[#F8FAFD] px-5 py-5 sm:px-8 sm:py-6">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-3 border-t border-slate-200/80 bg-white px-5 py-4 sm:px-8">
            {footer}
          </div>
        )}
      </dialog>
    </div>
  );
}

const formatRupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const isWholePositiveDays = (rawValue) => {
  const days = Number(rawValue);
  return (
    rawValue !== "" &&
    rawValue !== null &&
    rawValue !== undefined &&
    typeof rawValue !== "boolean" &&
    Number.isInteger(days) &&
    days >= 1
  );
};

const hasPresentValue = (value) =>
  value !== "" && value !== null && value !== undefined;

const getProgramDiscountSummary = (formData, initialSection, amountKey) => {
  const actualFee = Number(formData[amountKey]) || 0;
  const hasDiscount = hasPresentValue(formData.discountedAmount);
  const discountedFee = hasDiscount ? Number(formData.discountedAmount) : null;
  const hasDuration = hasPresentValue(formData.discountDurationDays);
  const discountDays = hasDuration ? Number(formData.discountDurationDays) : null;

  const isValidDiscount =
    hasDiscount &&
    Number.isFinite(discountedFee) &&
    discountedFee > 0 &&
    discountedFee < actualFee;

  const expiryDate = formData.discountExpiresAt
    ? new Date(formData.discountExpiresAt)
    : null;
  const hasValidExpiry =
    expiryDate instanceof Date && !Number.isNaN(expiryDate.getTime());
  const discountUnchanged =
    String(formData.discountedAmount ?? "") ===
      String(initialSection?.discountedAmount ?? "") &&
    String(formData.discountDurationDays ?? "") ===
      String(initialSection?.discountDurationDays ?? "");

  const isExpired = Boolean(formData.isDiscountExpired) && discountUnchanged;

  const effectiveFee = isValidDiscount && !isExpired ? discountedFee : actualFee;
  const showStrikeActual = isValidDiscount && !isExpired;
  const discountPctLabel = showStrikeActual
    ? formatDiscountPercentage(computeDiscountPercentage(actualFee, discountedFee))
    : null;

  let offerText = null;
  if (isValidDiscount) {
    if (isExpired) {
      offerText = `Expired · reverted to ${formatRupees(actualFee)}`;
    } else if (isWholePositiveDays(discountDays)) {
      const daysLeft = formData.discountDaysLeft;
      offerText =
        hasValidExpiry && discountUnchanged && daysLeft
          ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left (until ${expiryDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" })})`
          : `${discountDays} ${discountDays === 1 ? "day" : "days"}, then ${formatRupees(actualFee)}`;
    } else {
      offerText = "Active until removed";
    }
  }

  return {
    actualFee,
    effectiveFee,
    showStrikeActual,
    discountPctLabel,
    offerText,
  };
};

const validateDiscountFields = (formData, amountKey, minAllowedAmount = 0) => {
  const hasDiscount = hasPresentValue(formData.discountedAmount);
  const hasDiscountDays = hasPresentValue(formData.discountDurationDays);

  if (hasDiscount) {
    const discountedFee = Number(formData.discountedAmount);
    const actualFee = Number(formData[amountKey]);
    if (!Number.isFinite(discountedFee) || discountedFee <= 0) {
      return "Discounted amount must be greater than zero.";
    }
    if (Number.isFinite(actualFee) && discountedFee >= actualFee) {
      return "Discounted amount must be less than actual amount.";
    }
    if (minAllowedAmount > 0 && discountedFee < minAllowedAmount) {
      return "Registration charge cannot exceed discounted total amount.";
    }
  }

  if (hasDiscountDays) {
    if (!hasDiscount) {
      return "Enter a discounted amount before setting discount duration.";
    }
    if (!isWholePositiveDays(formData.discountDurationDays)) {
      return "Enter a whole number of days greater than zero.";
    }
  }

  return null;
};

// Keeps empty string as-is so the input can be cleared, otherwise converts to Number
const parseNumberInput = (raw) => (raw === "" ? "" : Number(raw));

function HelpText({ text }) {
  if (!text) return null;
  return (
    <span className="text-[11px] text-slate-400 font-light mt-1 block">
      {text}
    </span>
  );
}

// One form field. Early returns replace the old nested ternary chain.
function PricingField({ field, formData, onChange }) {
  const disabled = !formData.isAvailable;

  if (field.type === "toggle") {
    const enabled = formData[field.key] !== false;
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              enabled
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            {enabled ? "Enabled" : "Disabled"}
          </span>
          <HelpText text={field.helpText} />
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={field.label}
          disabled={disabled}
          onClick={() => onChange(field.key, !enabled)}
          className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
            enabled ? "bg-[#005DF6]" : "bg-slate-300"
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
              enabled ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>
    );
  }

  if (field.type === "textarea") {
    return (
      <div>
        <textarea
          rows={4}
          disabled={disabled}
          value={formData[field.key] ?? ""}
          onChange={(e) => onChange(field.key, e.target.value)}
          placeholder={
            field.placeholder || `Enter ${field.label.toLowerCase()}...`
          }
          className={`${INPUT_CLASS} resize-y`}
        />
        <HelpText text={field.helpText} />
      </div>
    );
  }

  if (field.type === "select") {
    return (
      <div className="relative">
        <select
          disabled={disabled}
          value={formData[field.key] || ""}
          onChange={(e) => onChange(field.key, e.target.value)}
          className="w-full appearance-none px-3 py-1.5 text-xs font-normal text-slate-800 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 bg-white pr-7"
        >
          {(field.options || []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>

        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      </div>
    );
  }

  if (field.type === "currency") {
    return (
      <div>
        <div className="relative">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 text-[13px] font-medium">
            {field.prefix || "₹"}
          </span>

          <input
            type="number"
            min="0"
            disabled={disabled}
            placeholder={field.placeholder}
            value={formData[field.key] ?? ""}
            onChange={(e) =>
              onChange(field.key, parseNumberInput(e.target.value))
            }
            className={`${INPUT_CLASS} pl-8 tabular-nums`}
          />
        </div>
        <HelpText text={field.helpText} />
      </div>
    );
  }

  if (field.type === "candidateTypes") {
    const selected = parseCandidateTypes(formData[field.key]);

    // At least one option stays ticked, otherwise candidates would have nothing to pick.
    const toggle = (option) => {
      const next = selected.includes(option)
        ? selected.filter((item) => item !== option)
        : [...selected, option];
      if (next.length === 0) return;
      onChange(
        field.key,
        CANDIDATE_TYPE_OPTIONS.filter((item) => next.includes(item)).join(" / ")
      );
    };

    return (
      <div>
        <fieldset className="m-0 flex min-w-0 flex-wrap gap-2.5 border-0 p-0">
          <legend className="sr-only">{field.label}</legend>
          {CANDIDATE_TYPE_OPTIONS.map((option) => {
            const checked = selected.includes(option);
            return (
              <label
                key={option}
                className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-xl border px-4 py-2 text-[13px] font-medium transition-all focus-within:ring-2 focus-within:ring-blue-500/30 ${
                  checked
                    ? "border-[#005DF6] bg-blue-50 text-[#012C95] shadow-sm"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                } ${disabled ? "pointer-events-none opacity-60" : ""}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => toggle(option)}
                />
                <span
                  aria-hidden="true"
                  className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                    checked ? "border-[#005DF6] bg-[#005DF6] text-white" : "border-slate-300 bg-white"
                  }`}
                >
                  {checked && <Check size={11} strokeWidth={3.5} />}
                </span>
                {option}
              </label>
            );
          })}
        </fieldset>
        <HelpText text={field.helpText} />
      </div>
    );
  }

  const isNumber = field.type === "number";
  const handleInputChange = (e) => {
    const raw = e.target.value;
    onChange(field.key, isNumber ? parseNumberInput(raw) : raw);
  };

  return (
    <div>
      <div className="relative">
        <input
          type={isNumber ? "number" : "text"}
          min={isNumber ? field.min : undefined}
          placeholder={field.placeholder}
          disabled={disabled}
          value={formData[field.key] ?? ""}
          onChange={handleInputChange}
          className={`${INPUT_CLASS} ${isNumber ? "tabular-nums" : ""} ${isNumber && field.suffix ? "pr-24" : ""}`}
        />
        {isNumber && field.suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-[11px] font-medium text-slate-400">
            {field.suffix}
          </span>
        )}
      </div>
      <HelpText text={field.helpText} />
    </div>
  );
}

function EditPricingModalComponent({ section, isOpen, onClose, onSave }) {
  const [prevSection, setPrevSection] = useState(section);
  const [formData, setFormData] = useState(() => (section ? cloneSection(section) : null));

  if (section !== prevSection) {
    setPrevSection(section);
    setFormData(section ? cloneSection(section) : null);
  }

  if (!isOpen || !formData) return null;

  const fields = SECTION_FIELD_CONFIG[formData.id] || [];
  const groups = FIELD_GROUPS[formData.id];
  const fieldSections = groups
    ? groups.map((group) => ({
        ...group,
        fields: group.keys
          .map((key) => fields.find((f) => f.key === key))
          .filter(Boolean),
      }))
    : [{ title: null, fields }];
  const launchpadSummary = getProgramDiscountSummary(formData, section, "totalAmount");
  const launchpadRegistration = Number(formData.registrationCharge) || 0;
  const launchpadRemaining = Math.max(0, launchpadSummary.effectiveFee - launchpadRegistration);
  const internshipSummary = getProgramDiscountSummary(formData, section, "programAmount");
  const internshipTimeline = Number(formData.selectionTimeline) || 0;
  const IconComponent = ICONS_MAP[formData.iconType] || IndianRupee;
  const isStarIcon = formData.iconType === "star";
  const fieldsWrapperClass = formData.isAvailable
    ? "space-y-3.5 transition-opacity"
    : "space-y-3.5 transition-opacity opacity-50 pointer-events-none";
  const toggleTrackClass = formData.isAvailable ? "bg-[#005DF6]" : "bg-slate-300";
  const toggleKnobClass = formData.isAvailable
    ? "translate-x-5"
    : "translate-x-0";
  const availabilityMessage = formData.isAvailable
    ? "Service is active and visible across portals."
    : "Service is disabled and hidden from users.";

  const handleChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handlePlanPriceChange = (planKey, value) => {
    setFormData((prev) => ({
      ...prev,
      plans: {
        ...prev.plans,
        [planKey]: {
          ...prev.plans?.[planKey],
          price: Number(value) || 0,
        },
      },
    }));
  };

  const handlePlanSessionsChange = (planKey, value) => {
    setFormData((prev) => ({
      ...prev,
      plans: {
        ...prev.plans,
        [planKey]: {
          ...prev.plans?.[planKey],
          sessions: value === "" ? "" : Number(value),
        },
      },
    }));
  };

  const handlePlanDescriptionChange = (planKey, value) => {
    setFormData((prev) => ({
      ...prev,
      plans: {
        ...prev.plans,
        [planKey]: {
          ...prev.plans?.[planKey],
          description: value,
        },
      },
    }));
  };

  const handlePlanFeaturesChange = (planKey, value) => {
    const list = value
      .split(/\r?\n/)
      .map((item) => item.replace(/^\s*[•\-*]\s*/, "").trim())
      .filter(Boolean);

    setFormData((prev) => ({
      ...prev,
      plans: {
        ...prev.plans,
        [planKey]: {
          ...prev.plans?.[planKey],
          features: list,
        },
      },
    }));
  };

  const handleToggleAvailability = () => {
    setFormData((prev) => ({
      ...prev,
      isAvailable: !prev.isAvailable,
    }));
  };

  const handleSave = async () => {
    const timelineField =
      formData.id === "internshipProgram"
        ? "selectionTimeline"
        : formData.id === "corporateLaunchpad"
          ? "deploymentCommitment"
          : null;
    if (timelineField && !isWholePositiveDays(formData[timelineField])) {
      toast.error("Enter a whole number of days greater than zero.");
      return;
    }

    if (
      formData.id === "internshipProgram" ||
      formData.id === "corporateLaunchpad"
    ) {
      const amountKey =
        formData.id === "internshipProgram" ? "programAmount" : "totalAmount";
      const minAllowed =
        formData.id === "corporateLaunchpad"
          ? Number(formData.registrationCharge) || 0
          : 0;
      const discountError = validateDiscountFields(formData, amountKey, minAllowed);
      if (discountError) {
        toast.error(discountError);
        return;
      }
    }

    if (formData.id === "careerSupport") {
      const badPlan = Object.entries(formData.plans || {}).find(([, plan]) => !isValidSessions(plan.sessions));
      if (badPlan) {
        toast.error(
          `Sessions for the ${badPlan[1].label || badPlan[0]} must be a whole number from 1 to ${MAX_PLAN_SESSIONS}.`
        );
        return;
      }
    }

    await onSave(formData);
    onClose();
  };

  const footer = (
    <>
      <button
        type="button"
        onClick={onClose}
        className="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl shadow-2xs transition-all cursor-pointer"
      >
        Cancel
      </button>

      <button
        type="button"
        onClick={handleSave}
        className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#012C95] to-[#0A52D6] hover:from-[#01237a] hover:to-[#0847b8] hover:-translate-y-px active:translate-y-0 rounded-xl shadow-lg shadow-blue-900/25 transition-all cursor-pointer"
      >
        <Save size={15} />
        <span>Save</span>
      </button>
    </>
  );

  return (
    <PricingModalShell
      onClose={onClose}
      title={
        formData.id === "corporateLaunchpad"
          ? "Edit Corporate Launchpad Settings"
          : `Edit ${formData.title}`
      }
      subtitle={
        SUBTITLES[formData.id] || "Update parameters, quotas, and service availability."
      }
      icon={
        <IconComponent
          className="w-5 h-5"
          fill={isStarIcon ? "currentColor" : "none"}
        />
      }
      footer={footer}
    >
      {/* Availability Toggle */}
      <div
        className={`rounded-2xl border p-4 flex items-center justify-between transition-colors ${
          formData.isAvailable
            ? "border-emerald-200/70 bg-gradient-to-r from-emerald-50/70 to-white"
            : "border-amber-200/70 bg-gradient-to-r from-amber-50/70 to-white"
        }`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
              formData.isAvailable ? "bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.15)]" : "bg-amber-500 shadow-[0_0_0_4px_rgba(245,158,11,0.15)]"
            }`}
          />
          <div className="space-y-0.5">
            <span className="text-xs font-semibold text-slate-800 block">
              Service Availability
            </span>

            <p className="text-[11px] text-slate-500 font-light">
              {availabilityMessage}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={formData.isAvailable}
          onClick={handleToggleAvailability}
          className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${toggleTrackClass}`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${toggleKnobClass}`}
          />
        </button>
      </div>

      {/* Dynamic Regular Form Fields */}
      {fields.length > 0 && (
        <div className={fieldsWrapperClass}>
          {fieldSections.map((section, sectionIndex) => (
            <div
              key={section.title || "fields"}
              className={
                section.title
                  ? "rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3.5"
                  : ""
              }
            >
              {section.title && (
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[10px] font-bold text-[#005DF6] ring-1 ring-inset ring-blue-100">
                    {sectionIndex + 1}
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-800">{section.title}</h4>
                    <p className="text-[11px] font-light text-slate-400">{section.hint}</p>
                  </div>
                </div>
              )}

              <div className={`grid grid-cols-1 gap-4 ${COLUMN_CLASS[section.columns] || "sm:grid-cols-2"}`}>
                {section.fields.map((f) => (
                  <div key={f.key} className={f.fullWidth ? "sm:col-span-full" : ""}>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      {f.label} {f.prefix ? `(${f.prefix})` : ""}
                    </label>

                    <PricingField
                      field={f}
                      formData={formData}
                      onChange={handleChange}
                    />
                  </div>
                ))}
              </div>

              {formData.id === "internshipProgram" && section.title === "Program fee & timeline" && (
                <div
                  className={`grid grid-cols-1 ${
                    internshipSummary.offerText ? "sm:grid-cols-3" : "sm:grid-cols-2"
                  } gap-2 rounded-xl bg-gradient-to-r from-blue-50/80 to-slate-50 p-3 ring-1 ring-inset ring-blue-100/70`}
                >
                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">Students pay</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#005DF6] tabular-nums">
                        {formatRupees(internshipSummary.effectiveFee)}
                      </span>
                      {internshipSummary.showStrikeActual && (
                        <span className="text-xs font-medium text-slate-400 line-through tabular-nums">
                          {formatRupees(internshipSummary.actualFee)}
                        </span>
                      )}
                      <DiscountPercentBadge label={internshipSummary.discountPctLabel} compact />
                    </div>
                  </div>
                  {internshipSummary.offerText && (
                    <div>
                      <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">Discount offer</span>
                      <span className="text-sm font-semibold text-slate-800">
                        {internshipSummary.offerText}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">Refundable if not selected within</span>
                    <span className="text-sm font-semibold text-slate-800 tabular-nums">
                      {internshipTimeline > 0 ? `${internshipTimeline} days` : "—"}
                    </span>
                  </div>
                </div>
              )}

              {formData.id === "corporateLaunchpad" && section.title === "Program fees" && (
                <div
                  className={`grid grid-cols-1 ${
                    launchpadSummary.offerText ? "sm:grid-cols-4" : "sm:grid-cols-3"
                  } gap-2 rounded-xl bg-gradient-to-r from-blue-50/80 to-slate-50 p-3 ring-1 ring-inset ring-blue-100/70`}
                >
                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">Total program fee</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-800 tabular-nums">
                        {formatRupees(launchpadSummary.effectiveFee)}
                      </span>
                      {launchpadSummary.showStrikeActual && (
                        <span className="text-xs font-medium text-slate-400 line-through tabular-nums">
                          {formatRupees(launchpadSummary.actualFee)}
                        </span>
                      )}
                      <DiscountPercentBadge label={launchpadSummary.discountPctLabel} compact />
                    </div>
                  </div>
                  {launchpadSummary.offerText && (
                    <div>
                      <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">Discount offer</span>
                      <span className="text-sm font-semibold text-slate-800">
                        {launchpadSummary.offerText}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">Payable now</span>
                    <span className="text-sm font-semibold text-[#005DF6] tabular-nums">{formatRupees(launchpadRegistration)}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">Remaining after selection</span>
                    <span className="text-sm font-semibold text-slate-800 tabular-nums">{formatRupees(launchpadRemaining)}</span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Specialized: Career Support Multi-Plan Inputs */}
      {formData.id === "careerSupport" && formData.plans && (
        <div className={fieldsWrapperClass}>
          <div className="space-y-4">
            <div className="border-b border-slate-200 pb-2">
              <h4 className="text-xs font-semibold text-slate-800">
                Career Support Plans &amp; What&apos;s Included
              </h4>
              <p className="text-[11px] text-slate-500 font-light mt-0.5">
                Configure the price, description, and included features for each plan. Features appear on the student Career Support dashboard.
              </p>
            </div>

            <div className="space-y-4">
              {Object.entries(formData.plans).map(([key, plan]) => {
                const featuresText = Array.isArray(plan.features)
                  ? plan.features.join("\n")
                  : "";

                return (
                  <div
                    key={key}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        {plan.label || key}
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        Plan ID: {key}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Price */}
                      <div>
                        <label htmlFor={`price-${key}`} className="block text-[11px] font-medium text-slate-600 mb-1">
                          Price (₹)
                        </label>
                        <div className="relative">
                          <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-slate-400 text-xs font-light">
                            ₹
                          </span>
                          <input
                            id={`price-${key}`}
                            type="number"
                            min="0"
                            disabled={!formData.isAvailable}
                            value={plan.price ?? ""}
                            onChange={(e) =>
                              handlePlanPriceChange(key, e.target.value)
                            }
                            className="w-full pl-6 pr-3 py-1.5 text-xs font-normal text-slate-800 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 bg-white"
                          />
                        </div>
                      </div>

                      {/* Sessions included */}
                      <div>
                        <label htmlFor={`sessions-${key}`} className="block text-[11px] font-medium text-slate-600 mb-1">
                          Sessions included
                        </label>
                        <input
                          id={`sessions-${key}`}
                          type="number"
                          min="1"
                          max={MAX_PLAN_SESSIONS}
                          step="1"
                          disabled={!formData.isAvailable}
                          value={plan.sessions ?? ""}
                          onChange={(e) => handlePlanSessionsChange(key, e.target.value)}
                          aria-invalid={!isValidSessions(plan.sessions)}
                          className={`w-full px-3 py-1.5 text-xs font-normal text-slate-800 border rounded-lg focus:outline-none bg-white ${
                            isValidSessions(plan.sessions)
                              ? "border-slate-200 focus:border-blue-500"
                              : "border-red-300 focus:border-red-400"
                          }`}
                        />
                        <span
                          className={`mt-1 block text-[10px] ${
                            isValidSessions(plan.sessions) ? "text-slate-400" : "text-red-500"
                          }`}
                        >
                          {isValidSessions(plan.sessions)
                            ? "A student gets this many when they buy the plan. Closing a ticket uses 1."
                            : `Enter a whole number from 1 to ${MAX_PLAN_SESSIONS}.`}
                        </span>
                      </div>

                      {/* Description */}
                      <div>
                        <label htmlFor={`desc-${key}`} className="block text-[11px] font-medium text-slate-600 mb-1">
                          Benefit Summary / Description
                        </label>
                        <input
                          id={`desc-${key}`}
                          type="text"
                          disabled={!formData.isAvailable}
                          value={plan.description || ""}
                          onChange={(e) =>
                            handlePlanDescriptionChange(key, e.target.value)
                          }
                          placeholder="e.g. Ongoing support for 3 months"
                          className="w-full px-3 py-1.5 text-xs font-normal text-slate-800 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 bg-white"
                        />
                      </div>
                    </div>

                    {/* Features & Benefits */}
                    <div>
                      <label htmlFor={`features-${key}`} className="block text-[11px] font-medium text-slate-600 mb-1">
                        What&apos;s Included Benefits (one per line)
                      </label>
                      <textarea
                        id={`features-${key}`}
                        rows={3}
                        disabled={!formData.isAvailable}
                        defaultValue={featuresText}
                        onChange={(e) =>
                          handlePlanFeaturesChange(key, e.target.value)
                        }
                        placeholder="Resume &amp; Profile Support&#10;1 on 1 Career Guidance&#10;Interview Support&#10;Direct Call/Email/WhatsApp"
                        className="w-full px-3 py-1.5 text-xs font-normal text-slate-800 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 bg-white resize-y"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Disabled Notice Textarea */}
      {!formData.isAvailable && (
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <label htmlFor="disabled-description" className="block text-xs font-medium text-amber-900">
            Disabled message (shown to users)
          </label>

          <textarea
            id="disabled-description"
            rows={3}
            value={formData.disabledDescription || ""}
            onChange={(e) => handleChange("disabledDescription", e.target.value)}
            placeholder="Enter message shown to candidates/recruiters..."
            className="w-full px-3 py-2 text-xs font-light text-slate-700 border border-amber-200 bg-amber-50/30 rounded-lg focus:outline-none focus:border-amber-400 resize-y"
          />
        </div>
      )}
    </PricingModalShell>
  );
}

const EditPricingModal = memo(EditPricingModalComponent);
export default EditPricingModal;