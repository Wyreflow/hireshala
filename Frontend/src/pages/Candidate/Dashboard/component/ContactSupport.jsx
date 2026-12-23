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
  ChevronDown,
} from "lucide-react";
import { submitNeedHelp } from "../../../../services/candidate/candidate-needhelp";
import toast from "react-hot-toast";
import {
  candidateProfile,
  getCandidateEmail,
} from "../../../../services/candidate/candidateServices";

const CONFETTI = [
  "left-[40px] top-[6px] w-0 h-0 border-l-[6px] border-r-[6px] border-b-[10px] border-l-transparent border-r-transparent border-b-[#22C55E]",
  "left-[14px] top-[40px] w-[10px] h-[10px] rotate-45 bg-[#3B82F6]",
  "left-[2px] top-[60px] w-[7px] h-[7px] rounded-full bg-[#F59E0B]",
  "left-[24px] top-[78px] w-0 h-0 border-l-[5px] border-r-[5px] border-b-[9px] border-l-transparent border-r-transparent border-b-[#EF4444]",
  "right-[34px] top-[4px] w-[8px] h-[8px] rotate-45 bg-[#22C55E]",
  "right-[12px] top-[56px] w-[7px] h-[7px] rounded-full bg-[#F59E0B]",
  "right-[0px] top-[74px] w-[12px] h-[8px] rotate-[35deg] bg-[#8B5CF6] rounded-[2px]",
];

const ticketId = () => {
  const [n] = crypto.getRandomValues(new Uint32Array(1));
  return `#TK-${10000 + (n % 90000)}`;
};

const submittedAt = () => {
  const date = new Date();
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
  const [submitError, setSubmitError] = useState("");
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await candidateProfile();
        const resEmail = await getCandidateEmail();

        const data = res?.data?.data;
        const dataEmail = resEmail?.data?.data;

        if (data) {
          const fullName = `${data.firstName || ""} ${data.lastName || ""}`.trim();
          const email = dataEmail?.email || data?.email || "";
          const phone =
            data.personal?.contactNumber ||
            data.personal?.whatsappNumber ||
            data.mobile ||
            "";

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
    setErrors({});
    setSubmitError("");
    setTicket(null);
    setLoading(false);
    onClose();
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setSubmitError("");
  };

  const validate = () => {
    const newErrors = {};

    if (!form.fullName.trim()) {
      newErrors.fullName = "Full name is required";
    }

    if (!form.email.trim()) {
      newErrors.email = "Email address is required";
    } else if (
      !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(form.email.trim())
    ) {
      newErrors.email = "Enter a valid email address";
    }

    const cleanPhone = form.contactNumber.replace(/\D/g, "").slice(-10);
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
    } else if (form.message.trim().length < 200) {
      newErrors.message = "Description must be at least 200 characters";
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
      const cleanPhone = form.contactNumber.replace(/\D/g, "").slice(-10);

      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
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

      toast.success(
        response.message || "Support request submitted successfully."
      );

      setTicket({
        id: ticketId(),
        at: submittedAt(),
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

  const successRow = (label, value, last = false) => (
    <div
      className={`flex items-center justify-between gap-3 py-3 ${
        !last ? "border-b border-[#E2E8F0]" : ""
      }`}
    >
      <span className="text-sm text-[#64748B] shrink-0">{label}</span>
      <span className="text-right min-w-0 truncate">{value}</span>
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
      <div className="fixed inset-0 z-[100001] flex items-center justify-center p-3 sm:p-5 overflow-y-auto pointer-events-none">
        <div className="pointer-events-auto w-full max-w-[1020px] max-h-[92vh] overflow-y-auto rounded-[24px] border border-[#DCE6FF] bg-[#F0F5FF] p-6 sm:p-8 shadow-[0px_25px_50px_-12px_rgba(0,0,0,0.25)]">
          {/* ================= HEADER ================= */}
          <div className="flex items-start justify-between gap-4 pb-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#172033]">
                Contact Us
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#667085]">
                Need help? Connect with the Hireshala support team through WhatsApp, email, call, or submit a support request.
              </p>
            </div>

            <button
              type="button"
              onClick={close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#64748B] shadow-sm transition hover:bg-[#E2E9FF] hover:text-[#172033]"
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
          </div>

          {/* ================= TOP ROW: 3 QUICK SUPPORT CARDS ================= */}
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. WhatsApp Support */}
            <a
              href="https://whatsapp.com/channel/0029Vb7zrOT7IUYPl2N8Qc1a"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3.5 rounded-2xl border border-[#E2E9FF] bg-white p-4 shadow-sm transition-all hover:border-[#0055FF]/40 hover:shadow-md"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF4FF] text-[#0055FF]">
                <MessageSquare size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#172033]">
                  WhatsApp Support
                </h3>
                <span className="text-xs font-semibold text-[#0055FF] hover:underline">
                  Chat with us on WhatsApp
                </span>
              </div>
            </a>

            {/* 2. Email Support */}
            <a
              href="mailto:support@Hireshala.com"
              className="flex items-center gap-3.5 rounded-2xl border border-[#E2E9FF] bg-white p-4 shadow-sm transition-all hover:border-[#0055FF]/40 hover:shadow-md"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF4FF] text-[#0055FF]">
                <Mail size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#172033]">
                  Email Support
                </h3>
                <span className="text-xs font-semibold text-[#0055FF] hover:underline">
                  support@Hireshala.com
                </span>
              </div>
            </a>

            {/* 3. Call Support */}
            <a
              href="tel:+911140993101"
              className="flex items-center gap-3.5 rounded-2xl border border-[#E2E9FF] bg-white p-4 shadow-sm transition-all hover:border-[#0055FF]/40 hover:shadow-md"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF4FF] text-[#0055FF]">
                <Phone size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#172033]">
                  Call Support
                </h3>
                <span className="text-xs font-semibold text-[#0055FF]">
                  +91 11-4099-3101
                </span>
              </div>
            </a>
          </div>

          {/* ================= MAIN FORM CARD ================= */}
          <div className="mt-6 rounded-[24px] border border-[#E2E9FF] bg-white p-6 sm:p-8 shadow-sm">
            {/* Form Title & Subtitle */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-[#172033]">
                Submit a Support Request
              </h3>
              <p className="mt-1 text-xs text-[#667085]">
                Your profile details are automatically filled in for faster support.
              </p>
            </div>

            {/* Form Fields */}
            <div className="space-y-4">
              {/* Row 1: Full Name + Email Address */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-fullName" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#334155]">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="contact-fullName"
                    type="text"
                    name="fullName"
                    value={form.fullName}
                    onChange={handleChange}
                    placeholder="Hireshala"
                    className={`w-full rounded-xl border ${
                      errors.fullName ? "border-red-500" : "border-[#E2E9FF]"
                    } bg-[#F8FAFD] px-4 py-3 text-sm text-[#172033] outline-none focus:border-[#0055FF]`}
                  />
                  {errors.fullName && (
                    <p className="mt-1 text-xs text-red-500">{errors.fullName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="contact-email" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#334155]">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="Hireshala.com@gmail.com"
                    className={`w-full rounded-xl border ${
                      errors.email ? "border-red-500" : "border-[#E2E9FF]"
                    } bg-[#F8FAFD] px-4 py-3 text-sm text-[#172033] outline-none focus:border-[#0055FF]`}
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs text-red-500">{errors.email}</p>
                  )}
                </div>
              </div>

              {/* Row 2: Contact Number + Support Subject */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-number" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#334155]">
                    Contact Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="contact-number"
                    type="text"
                    name="contactNumber"
                    value={form.contactNumber}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                    className={`w-full rounded-xl border ${
                      errors.contactNumber ? "border-red-500" : "border-[#E2E9FF]"
                    } bg-[#F8FAFD] px-4 py-3 text-sm text-[#172033] outline-none focus:border-[#0055FF]`}
                  />
                  {errors.contactNumber && (
                    <p className="mt-1 text-xs text-red-500">
                      {errors.contactNumber}
                    </p>
                  )}
                </div>
                  <div>
                    <label
                      htmlFor="contact-subject"
                      className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#334155]"
                    >
                      Support Subject <span className="text-red-500">*</span>
                    </label>

                    <input
                      id="contact-subject"
                      type="text"
                      name="subject"
                      value={form.subject}
                      onChange={handleChange}
                      placeholder="Enter your support subject"
                      className={`w-full rounded-xl border ${
                        errors.subject ? "border-red-500" : "border-[#E2E9FF]"
                      } bg-[#F8FAFD] px-4 py-3 text-sm text-[#172033] outline-none focus:border-[#0055FF]`}
                    />

                    {errors.subject && (
                      <p className="mt-1 text-xs text-red-500">
                        {errors.subject}
                      </p>
                    )}
                  </div>
                  {errors.subject && (
                    <p className="mt-1 text-xs text-red-500">{errors.subject}</p>
                  )}
              </div>

              {/* Row 3: Query Summary */}
              <div>
                <label htmlFor="contact-summary" className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#334155]">
                  Query Summary <span className="text-red-500">*</span>
                </label>
                <input
                  id="contact-summary"
                  type="text"
                  name="summary"
                  value={form.summary}
                  onChange={handleChange}
                  placeholder="Briefly tell us what you need help with"
                  className={`w-full rounded-xl border ${
                    errors.summary ? "border-red-500" : "border-[#E2E9FF]"
                  } bg-[#F8FAFD] px-4 py-3 text-sm text-[#172033] outline-none focus:border-[#0055FF]`}
                />
                {errors.summary && (
                  <p className="mt-1 text-xs text-red-500">{errors.summary}</p>
                )}
              </div>

              {/* Row 4: Message / Description */}
              <div>
                <label
                  htmlFor="contact-message"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#334155]"
                >
                  Message / Description <span className="text-red-500">*</span>
                </label>

                <textarea
                  id="contact-message"
                  name="message"
                  value={form.message}
                  onChange={handleChange}
                  rows={4}
                  maxLength={500}
                  placeholder="Describe your issue in 200 to 500 characters..."
                  className={`w-full resize-none rounded-xl border ${
                    errors.message ? "border-red-500" : "border-[#E2E9FF]"
                  } bg-[#F8FAFD] px-4 py-3 text-sm text-[#172033] outline-none focus:border-[#0055FF]`}
                />

                <div className="mt-1 flex items-center justify-between gap-2">
                  <div>
                    {errors.message && (
                      <p className="text-xs text-red-500">
                        {errors.message}
                      </p>
                    )}
                  </div>

                  <span
                    className={`text-xs ${
                      form.message.trim().length < 200
                        ? "text-red-500"
                        : "text-green-600"
                    }`}
                  >
                    {form.message.length}/500 characters
                  </span>
                </div>
              </div>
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
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0055FF] px-6 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#0046D5] hover:shadow-md active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin text-white" />}
                <span>{loading ? "Submitting..." : "Submit Support Request"}</span>
                {!loading && <ArrowRight size={18} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Success Modal */}
      {ticket && (
        <div className="fixed inset-0 z-[100002] flex items-center justify-center p-3 md:p-4">
          <Backdrop
            onClose={close}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />

          <div
            className="relative w-full max-w-[480px] max-h-[92vh] overflow-y-auto rounded-[24px] bg-white px-6 py-7 shadow-[0px_25px_50px_-12px_rgba(0,0,0,0.25)]"
            style={{ animation: "dissolve 300ms linear" }}
          >
            <button
              type="button"
              onClick={close}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#4B5563] hover:bg-[#F1F5F9]"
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

            <h4 className="mt-4 text-center text-xl font-bold text-[#0F172A]">
              Enquiry Submitted Successfully
            </h4>

            <p className="mt-2 text-center text-sm leading-relaxed text-[#475569]">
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