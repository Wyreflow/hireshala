import { useState, useMemo } from "react";
import { X, ArrowRight, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import PrivateApi from "../../../../../utils/privateApi";
import Select from "../../../../../components/Common_ui/Select/Select";
import { useCandidateProfile } from "../../../../../hooks/useCandidateProfile";
import { formatRupees, readLaunchpadPricing } from "../utils/launchpadPricing";

// Display label -> API enum value
const buildTopics = (programData) => {
  const pricing = readLaunchpadPricing(programData);
  const registrationLabel =
    pricing.isConfigured && pricing.registrationCharge > 0
      ? `${formatRupees(pricing.registrationCharge)} registration fee`
      : "Registration fee";

  const deploymentDays = Number(programData?.deploymentCommitment);
  const deploymentLabel =
    Number.isFinite(deploymentDays) && deploymentDays > 0
      ? `${deploymentDays}-day deployment commitment`
      : "Deployment commitment";

  return [
    { label: registrationLabel, value: "REGISTRATION_FEE" },
    { label: "Total program fee and payment schedule", value: "PROGRAM_FEE_AND_PAYMENT" },
    { label: deploymentLabel, value: "DEPLOYMENT_COMMITMENT" },
    { label: "Refund policy", value: "REFUND_POLICY" },
    { label: "Eligibility and preferred domain", value: "ELIGIBILITY_AND_PREFERRED_DOMAIN" },
    { label: "Program details", value: "PROGRAM_DETAILS" },
    { label: "Other question", value: "PROGRAM_DETAILS" },
  ];
};

const EMPTY_FORM = {
  fullName: "",
  mobileNumber: "",
  email: "",
  topic: "",
  question: "",
};

const LABEL_CLASS = "block text-xs sm:text-[13px] font-bold text-slate-900 mb-1.5";

const fieldClass = (hasError, sizing) =>
  `${sizing} text-xs sm:text-sm rounded-xl border ${hasError ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-[#2563EB]"
  } bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors`;

function FormField({ label, error, multiline = false, ...inputProps }) {
  return (
    <div>
      <label className={LABEL_CLASS}>{label}</label>
      {multiline ? (
        <textarea
          {...inputProps}
          className={`${fieldClass(error, "w-full p-3.5")} resize-none`}
        />
      ) : (
        <input {...inputProps} className={fieldClass(error, "w-full h-11 px-3.5")} />
      )}
      {error && <p className="mt-1 text-[11px] text-red-500 font-medium">{error}</p>}
    </div>
  );
}

export default function CorporateHelpModal({ isOpen, onClose, programData }) {
  const { profile, isLoading: isProfileLoading } = useCandidateProfile({
    enabled: isOpen,
  });
  const prefillName = `${profile.firstName || ""} ${profile.lastName || ""}`.trim();
  const prefillEmail = profile.email || "";
  const [formData, setFormData] = useState(() => ({
    ...EMPTY_FORM,
    ...(isOpen && !isProfileLoading
      ? { fullName: prefillName, email: prefillEmail }
      : {}),
  }));
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const topics = useMemo(() => buildTopics(programData), [programData]);
  const topicOptions = useMemo(() => topics.map((t) => t.label), [topics]);

  const prefillKey = `${isOpen}|${isProfileLoading}|${prefillName}|${prefillEmail}`;
  const [prevPrefillKey, setPrevPrefillKey] = useState(prefillKey);
  if (prefillKey !== prevPrefillKey) {
    setPrevPrefillKey(prefillKey);
    if (isOpen && !isProfileLoading) {
      setFormData((prev) => ({
        ...prev,
        fullName: prev.fullName || prefillName,
        email: prev.email || prefillEmail,
      }));
      setErrors({});
    }
  }

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.fullName.trim()) newErrors.fullName = "Full name is required";
    if (!formData.mobileNumber.trim()) {
      newErrors.mobileNumber = "Mobile number is required";
    } else if (!/^\d{10}$/.test(formData.mobileNumber.replace(/\D/g, ""))) {
      newErrors.mobileNumber = "Please enter a valid 10-digit mobile number";
    }
    if (!formData.email.trim()) {
      newErrors.email = "Email address is required";
    } else if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address";
    }
    if (!formData.topic) newErrors.topic = "Please select a topic";
    if (!formData.question.trim())
      newErrors.question = "Please enter your question";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const topic = topics.find((t) => t.label === formData.topic)?.value;
      if (!topic) {
        setErrors((prev) => ({ ...prev, topic: "Please select a valid topic" }));
        return;
      }

      const payload = {
        fullName: formData.fullName.trim(),
        mobileNumber: formData.mobileNumber.trim(),
        email: formData.email.trim(),
        topic,
        question: formData.question.trim(),
      };

      const response = await PrivateApi.post(
        "/premium/corporate-launchpad/help-enquiries",
        payload,
      );
      const res = response.data;

      if (res && res.success !== false) {
        toast.success(
          "Your enquiry has been submitted! Our team will contact you shortly."
        );
        onClose();
        setFormData(EMPTY_FORM);
      } else {
        toast.error(res?.message || "Failed to submit enquiry. Please try again.");
      }
    } catch (err) {
      console.error("Enquiry submission error:", err);
      toast.error("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs border-0 cursor-default"
      />
      <div className="relative z-10 w-full max-w-[560px] bg-white rounded-3xl shadow-2xl border border-slate-100 animate-scaleUp">
        {/* Header */}
        <div className="p-6 sm:p-7 pb-4 sm:pb-5 flex items-start justify-between gap-4 border-b border-slate-100 rounded-t-3xl bg-white">
          <div>
            <h2 className="font-bold text-2xl sm:text-[26px] text-slate-900 tracking-tight leading-tight">
              Help & Enquiry
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
              Ask us about fees, deployment, eligibility or refunds.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 sm:p-7 pt-5 space-y-4">
          {isProfileLoading && (
            <p role="status" className="text-sm text-slate-500">
              Loading profile...
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Full Name *"
              type="text"
              name="fullName"
              value={formData.fullName}
              onChange={handleChange}
              placeholder="Your name"
              error={errors.fullName}
            />
            <FormField
              label="Mobile Number *"
              type="tel"
              name="mobileNumber"
              value={formData.mobileNumber}
              onChange={handleChange}
              placeholder="Your mobile number"
              error={errors.mobileNumber}
            />
          </div>

          <FormField
            label="Email Address *"
            type="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="you@example.com"
            error={errors.email}
          />

          {/* Topic Select */}
          <div>
            <Select
              label="What would you like to know?"
              required
              value={formData.topic}
              onChange={(val) => {
                setFormData((prev) => ({ ...prev, topic: val }));
                if (errors.topic) setErrors((prev) => ({ ...prev, topic: "" }));
              }}
              options={topicOptions}
              placeholder="Select a topic"
              error={errors.topic}
            />
          </div>

          <FormField
            multiline
            label="Your Question *"
            name="question"
            rows={4}
            value={formData.question}
            onChange={handleChange}
            placeholder="Write your question here..."
            error={errors.question}
          />

          {/* Footer Actions */}
          <div className="pt-3 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-11 px-6 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="h-11 px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 shadow-[0_4px_15px_rgba(37,99,235,0.25)] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin stroke-[2.5]" />
                  <span>Loading...</span>
                </>
              ) : (
                <>
                  <span>Submit Enquiry</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
