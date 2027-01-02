import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Mail,
  Phone,
  MessageSquare,
  X,
  Check,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { submitNeedHelp } from "../../../../services/candidate/candidate-needhelp";
import toast from "react-hot-toast";
import {
  candidateProfile,
  getCandidateEmail,
} from "../../../../services/candidate/candidateServices";
import {
  isValidEmailSyntax,
  normalizeEmail,
} from "../../../../utils/helper/validation";

const CONFETTI = [
  "left-[40px] top-[6px] w-0 h-0 border-l-[6px] border-r-[6px] border-b-[10px] border-l-transparent border-r-transparent border-b-[#22C55E]",
  "left-[14px] top-[40px] w-[10px] h-[10px] rotate-45 bg-[#3B82F6]",
  "left-[2px] top-[60px] w-[7px] h-[7px] rounded-full bg-[#F59E0B]",
  "left-[24px] top-[78px] w-0 h-0 border-l-[5px] border-r-[5px] border-b-[9px] border-l-transparent border-r-transparent border-b-[#EF4444]",
  "right-[34px] top-[4px] w-[8px] h-[8px] rotate-45 bg-[#22C55E]",
  "right-[12px] top-[56px] w-[7px] h-[7px] rounded-full bg-[#F59E0B]",
  "right-[0px] top-[74px] w-[12px] h-[8px] rotate-[35deg] bg-[#8B5CF6] rounded-[2px]",
];

const QUICK_SUPPORT_CARDS = [
  {
    key: "whatsapp",
    title: "WhatsApp Support",
    subtitle: "Chat with us on WhatsApp",
    href: "https://whatsapp.com/channel/0029Vb7zrOT7IUYPl2N8Qc1a",
    Icon: MessageSquare,
    external: true,
    underline: true,
  },
  {
    key: "email",
    title: "Email Support",
    subtitle: "support@Hireshala.com",
    href: "mailto:support@Hireshala.com",
    Icon: Mail,
    external: false,
    underline: true,
  },
  {
    key: "call",
    title: "Call Support",
    subtitle: "+91 11-4099-3101",
    href: "tel:+911140993101",
    Icon: Phone,
    external: false,
    underline: false,
  },
];

const getFieldClassName = (hasError, extraClasses = "") =>
  `w-full min-w-0 rounded-xl border ${
    hasError ? "border-red-500" : "border-[#E2E9FF]"
  } bg-[#F8FAFD] px-3.5 py-2.5 sm:px-4 sm:py-3 text-sm text-[#172033] outline-none focus:border-[#0055FF] ${extraClasses}`.trim();

const FormField = ({ id, label, error, className = "min-w-0", children }) => (
  <div className={className}>
    <label
      htmlFor={id}
      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#334155]"
    >
      {label} <span className="text-red-500">*</span>
    </label>
    {children}
    {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
  </div>
);

const ticketId = () => {
  const [n] = crypto.getRandomValues(new Uint32Array(1));
  return `#TK-${10000 + (n % 90000)}`;
};

const submittedAt = (value) => {
  const parsed = value ? new Date(value) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return `${date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })} • ${date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
};

const Backdrop = ({ onClose, className }) => (
  <button
    type="button"
    onClick={onClose}
    aria-label="Close dialog"
    className={`${className} w-full h-full cursor-default`}
  />
);

export default function ContactSupport({ isOpen, onClose }) {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    contactNumber: "",
    subject: "",
    summary: "",
    message: "",
  });

  const [errors, setErrors] = useState({});
  const [lockedEmail, setLockedEmail] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(false);

  const isEmailLocked = Boolean(lockedEmail);

  useEffect(() => {
    let isMounted = true;

    const fetchProfile = async () => {
      try {
        const res = await candidateProfile();
        const resEmail = await getCandidateEmail();

        const data = res?.data?.data;
        const dataEmail = resEmail?.data?.data;

        if (isMounted && data) {
          const fullName = `${data.firstName || ""} ${data.lastName || ""}`.trim();
          const email = String(
            dataEmail?.email || data?.email || data?.userId?.email || ""
          ).trim();
          const rawPhone =
            data.personal?.contactNumber ||
            data.personal?.whatsappNumber ||
            data.mobile ||
            "";
          const phoneDigits = String(rawPhone).replace(/\D/g, "");
          const phone =
            phoneDigits.length > 10 ? phoneDigits.slice(-10) : phoneDigits;

          if (email) {
            setLockedEmail(email);
          }

          setForm((prev) => ({
            ...prev,
            fullName: fullName || prev.fullName,
            email: email || prev.email,
            contactNumber: phone || prev.contactNumber,
          }));
        }
      } catch (error) {
        console.error("Failed to fetch profile for contact support", error);
      }
    };

    if (isOpen) {
      void fetchProfile();
    }

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const close = () => {
    setForm({
      fullName: "",
      email: "",
      contactNumber: "",
      subject: "",
      summary: "",
      message: "",
    });
    setLockedEmail("");
    setErrors({});
    setSubmitError("");
    setTicket(null);
    setLoading(false);
    onClose();
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "email" && isEmailLocked) {
      return;
    }
    const nextValue =
      name === "contactNumber"
        ? String(value ?? "").replace(/\D/g, "").slice(0, 10)
        : value;
    setForm((prev) => ({ ...prev, [name]: nextValue }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setSubmitError("");
  };

  const validate = () => {
    const newErrors = {};

    if (!form.fullName.trim()) {
      newErrors.fullName = "Full name is required";
    }

    const emailValue = isEmailLocked ? lockedEmail : form.email;
    if (!emailValue.trim()) {
      newErrors.email = "Email address is required";
    } else if (!isValidEmailSyntax(emailValue)) {
      newErrors.email = "Enter a valid email address";
    }

    const cleanPhone = form.contactNumber.replace(/\D/g, "").slice(0, 10);
    if (!form.contactNumber.trim()) {
      newErrors.contactNumber = "Contact number is required";
    } else if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      newErrors.contactNumber = "Please enter a valid 10-digit mobile number";
    }

    if (!form.subject) {
      newErrors.subject = "Please select a support subject";
    }

    if (!form.summary.trim()) {
      newErrors.summary = "Query summary is required";
    }

    if (!form.message.trim()) {
      newErrors.message = "Message / Description is required";
    } else if (form.message.trim().length < 50) {
      newErrors.message = "Description must be at least 50 characters";
    } else if (form.message.trim().length > 500) {
      newErrors.message = "Description cannot exceed 500 characters";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setSubmitError("");
    setLoading(true);

    try {
      const effectiveEmail = isEmailLocked ? lockedEmail : form.email;
      const cleanPhone = form.contactNumber.replace(/\D/g, "").slice(0, 10);

      const payload = {
        fullName: form.fullName.trim(),
        email: normalizeEmail(effectiveEmail),
        whatsappNumber: cleanPhone,
        supportSubject: form.subject,
        subject: form.subject,
        querySummary: form.summary.trim(),
        summary: form.summary.trim(),
        messageDescription: form.message.trim(),
        message: form.message.trim(),
        program: "GENERAL",
        interest: `${form.subject} - ${form.summary}: ${form.message}`,
      };

      const response = await submitNeedHelp(payload, true);

      if (response?.success === false) {
        const message =
          response.message || "Something went wrong. Please try again.";
        setSubmitError(message);
        toast.error(message);
        setLoading(false);
        return;
      }

      const payloadRoot = response?.data || {};
      const record =
        (payloadRoot?.data && typeof payloadRoot.data === "object"
          ? payloadRoot.data
          : null) ||
        (typeof payloadRoot === "object" ? payloadRoot : null) ||
        response ||
        {};
      const resolvedTicketId =
        record.ticketId ||
        payloadRoot.ticketId ||
        response?.ticketId ||
        record.enquiryId ||
        payloadRoot.enquiryId ||
        response?.enquiryId ||
        ticketId();
      const successMessage =
        (response?.message && response.message !== "Success"
          ? response.message
          : null) ||
        payloadRoot?.message ||
        "Support request submitted successfully.";

      toast.success(successMessage);

      setTicket({
        id: resolvedTicketId,
        at: submittedAt(record.createdAt || payloadRoot.createdAt),
      });
    } catch (error) {
      console.error("Support request submission failed:", error);
      const message =
        error.response?.data?.message ||
        error.message ||
        "Failed to submit support request. Please try again.";
      setSubmitError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const renderTextInput = ({
    id,
    name,
    label,
    placeholder,
    type = "text",
    wrapperClassName,
    onBlur,
    disabled = false,
    valueOverride,
    inputMode,
    pattern,
    maxLength,
    autoComplete,
    hint,
  }) => (
    <FormField
      id={id}
      label={label}
      error={errors[name]}
      className={wrapperClassName}
    >
      <input
        id={id}
        type={type}
        name={name}
        value={valueOverride !== undefined ? valueOverride : form[name]}
        onChange={handleChange}
        onBlur={onBlur}
        disabled={disabled}
        inputMode={inputMode}
        pattern={pattern}
        maxLength={maxLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={Boolean(errors[name])}
        className={getFieldClassName(
          errors[name],
          disabled ? "!bg-[#F1F5F9] !text-[#475569] cursor-not-allowed opacity-90" : ""
        )}
      />
      {hint && (
        <p className="mt-1 text-[11px] text-[#64748B]">{hint}</p>
      )}
    </FormField>
  );

  const successRow = (label, value, last = false) => (
    <div
      className={`flex items-center justify-between gap-2 sm:gap-3 py-2.5 sm:py-3 ${
        !last ? "border-b border-[#E2E8F0]" : ""
      }`}
    >
      <span className="text-xs sm:text-sm text-[#64748B] shrink-0">{label}</span>
      <span className="text-xs sm:text-sm text-right min-w-0 truncate">{value}</span>
    </div>
  );

  return createPortal(
    <>
      <style>{`
        @keyframes dissolve {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>

      {/* Backdrop */}
      <Backdrop
        onClose={close}
        className="fixed inset-0 z-[100000] bg-black/50 backdrop-blur-sm transition-all duration-300"
      />

      {/* Modal Container */}
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-[100001] flex items-center justify-center p-2.5 sm:p-5 pointer-events-none"
      >
        <div className="pointer-events-auto flex flex-col w-full max-w-[1020px] max-h-[calc(100dvh-1.25rem)] sm:max-h-[92vh] overflow-hidden rounded-2xl sm:rounded-[24px] border border-[#DCE6FF] bg-[#F0F5FF] shadow-[0px_25px_50px_-12px_rgba(0,0,0,0.25)] min-w-0">
          {/* ================= HEADER ================= */}
          <div className="shrink-0 flex items-start justify-between gap-3 sm:gap-4 px-4 pt-4 pb-3 sm:px-8 sm:pt-8 sm:pb-4 border-b border-[#DCE6FF]/70 sm:border-b-0">
            <div className="min-w-0">
              <h2 className="text-xl sm:text-3xl font-bold text-[#172033]">
                Contact Us
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#667085] leading-relaxed">
                Need help? Connect with the Hireshala support team through WhatsApp, email, call, or submit a support request.
              </p>
            </div>

            <button
              type="button"
              onClick={close}
              className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#64748B] shadow-sm transition hover:bg-[#E2E9FF] hover:text-[#172033]"
              aria-label="Close dialog"
            >
              <X size={18} className="sm:w-5 sm:h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-4 pt-3 sm:px-8 sm:pb-8 sm:pt-2 min-w-0 break-words [overflow-wrap:anywhere]">
            {/* ================= TOP ROW: 3 QUICK SUPPORT CARDS ================= */}
            <div className="grid grid-cols-3 gap-2 md:gap-4">
              {QUICK_SUPPORT_CARDS.map(
                ({ key, title, subtitle, href, Icon, external, underline }) => (
                  <a
                    key={key}
                    href={href}
                    target={external ? "_blank" : undefined}
                    rel={external ? "noreferrer" : undefined}
                    className="flex flex-col md:flex-row items-center text-center md:text-left gap-1.5 md:gap-3.5 rounded-xl md:rounded-2xl border border-[#E2E9FF] bg-white p-2.5 sm:p-3 md:p-4 shadow-sm transition-all hover:border-[#0055FF]/40 hover:shadow-md min-w-0"
                  >
                    <div className="flex h-8 w-8 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-lg md:rounded-xl bg-[#EFF4FF] text-[#0055FF]">
                      <Icon size={17} className="md:w-5 md:h-5" />
                    </div>
                    <div className="min-w-0 w-full md:flex-1">
                      <h3 className="text-[11px] sm:text-xs md:text-sm font-bold leading-tight text-[#172033]">
                        {title}
                      </h3>
                      <span
                        className={`hidden md:block truncate text-xs font-semibold text-[#0055FF] ${
                          underline ? "hover:underline" : ""
                        }`}
                      >
                        {subtitle}
                      </span>
                    </div>
                  </a>
                )
              )}
            </div>

            {/* ================= MAIN FORM CARD ================= */}
            <div className="mt-3 sm:mt-5 rounded-xl sm:rounded-[24px] border border-[#E2E9FF] bg-white p-3.5 sm:p-8 shadow-sm">
              {/* Form Title & Subtitle */}
              <div className="mb-4 sm:mb-6">
                <h3 className="text-base sm:text-lg font-bold text-[#172033]">
                  Submit a Support Request
                </h3>
                <p className="mt-1 text-xs text-[#667085]">
                  Your profile details are automatically filled in for faster support.
                </p>
              </div>

            {/* Form Fields */}
            <div className="space-y-3.5 sm:space-y-4">
              {/* Row 1: Full Name + Email Address */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {renderTextInput({
                  id: "contact-fullName",
                  name: "fullName",
                  label: "Full Name",
                  placeholder: "Hireshala",
                })}
                {renderTextInput({
                  id: "contact-email",
                  name: "email",
                  type: "email",
                  label: "Email Address",
                  placeholder: "Hireshala.com@gmail.com",
                  valueOverride: isEmailLocked ? lockedEmail : undefined,
                  disabled: isEmailLocked,
                  hint: isEmailLocked ? "Linked to your account" : undefined,
                  onBlur: () => {
                    if (
                      !isEmailLocked &&
                      form.email.trim() &&
                      !isValidEmailSyntax(form.email)
                    ) {
                      setErrors((prev) => ({
                        ...prev,
                        email: "Enter a valid email address",
                      }));
                    }
                  },
                })}
              </div>

              {/* Row 2: Contact Number + Support Subject */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {renderTextInput({
                  id: "contact-number",
                  name: "contactNumber",
                  type: "tel",
                  inputMode: "numeric",
                  pattern: "[0-9]{10}",
                  maxLength: 10,
                  autoComplete: "tel-national",
                  label: "Contact Number",
                  placeholder: "+91 98765 43210",
                })}
                {renderTextInput({
                  id: "contact-subject",
                  name: "subject",
                  label: "Support Subject",
                  placeholder: "Enter your support subject",
                })}
              </div>

              {/* Row 3: Query Summary */}
              {renderTextInput({
                id: "contact-summary",
                name: "summary",
                label: "Query Summary",
                placeholder: "Briefly tell us what you need help with",
                wrapperClassName: "",
              })}

              {/* Row 4: Message / Description */}
              <FormField
                id="contact-message"
                label="Message / Description"
                className=""
              >
                <textarea
                  id="contact-message"
                  name="message"
                  value={form.message}
                  onChange={handleChange}
                  rows={4}
                  maxLength={500}
                  placeholder="Describe your issue in 50 to 500 characters..."
                  className={getFieldClassName(errors.message, "resize-none")}
                />

                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    {errors.message && (
                      <p className="text-xs text-red-500">{errors.message}</p>
                    )}
                  </div>

                  <span
                    className={`ml-auto text-xs ${
                      form.message.trim().length < 50
                        ? "text-red-500"
                        : "text-green-600"
                    }`}
                  >
                    {form.message.length}/500 characters
                  </span>
                </div>
              </FormField>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm font-medium text-red-700"
              >
                {submitError}
              </div>
            )}

            {/* Bottom Button Row */}
              <div className="mt-5 sm:mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0055FF] px-5 py-3 sm:px-6 sm:py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#0046D5] hover:shadow-md active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin text-white" />}
                  <span>{loading ? "Submitting..." : "Submit Support Request"}</span>
                  {!loading && <ArrowRight size={18} />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Success Modal */}
      {ticket && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100002] flex items-center justify-center p-2.5 sm:p-4"
        >
          <Backdrop
            onClose={close}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />

          <div
            className="relative w-full max-w-[480px] max-h-[94dvh] sm:max-h-[92vh] overflow-y-auto overflow-x-hidden overscroll-contain rounded-2xl sm:rounded-[24px] bg-white px-4 py-6 sm:px-6 sm:py-7 shadow-[0px_25px_50px_-12px_rgba(0,0,0,0.25)] min-w-0 break-words [overflow-wrap:anywhere]"
            style={{ animation: "dissolve 300ms linear" }}
          >
            <button
              type="button"
              onClick={close}
              className="absolute right-3.5 top-3.5 sm:right-4 sm:top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#4B5563] hover:bg-[#F1F5F9]"
            >
              <X size={20} />
            </button>

            {/* Success Icon */}
            <div className="relative mx-auto h-[100px] w-[170px]">
              <span className="absolute left-1/2 top-1/2 h-[94px] w-[94px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#DCFCE7]" />
              <span className="absolute left-1/2 top-1/2 flex h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#22C55E]">
                <Check size={40} strokeWidth={3.5} className="text-white" />
              </span>
              {CONFETTI.map((c) => (
                <span key={c} className={`absolute ${c}`} />
              ))}
            </div>

            <h4 className="mt-4 text-center text-lg sm:text-xl font-bold text-[#0F172A]">
              Enquiry Submitted Successfully
            </h4>

            <p className="mt-2 text-center text-xs sm:text-sm leading-relaxed text-[#475569]">
              Thank you for contacting our support team. We have received your enquiry and will respond via your registered email.
            </p>

            <div className="mt-5 rounded-2xl border border-[#E2E8F0] px-4">
              {successRow("Ticket ID", <b>{ticket.id}</b>)}
              {successRow("Submitted", <span>{ticket.at}</span>)}
              {successRow(
                "Status",
                <span className="rounded-md bg-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold uppercase text-[#475569]">
                  Under Review
                </span>,
                true
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                close();
                navigate("/student/dashboard");
              }}
              className="mx-auto mt-6 flex h-11 w-full items-center justify-center rounded-xl bg-[#0055FF] text-sm font-semibold text-white transition hover:bg-[#0046D5]"
            >
              Go to Dashboard
            </button>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}