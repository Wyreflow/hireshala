import { useState } from "react";
import { X, ArrowRight, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { submitNeedHelp } from "../../../../../services/candidate/candidate-needhelp";
import Select from "../../../../../components/Common_ui/Select/Select";
import { useCandidateProfile } from "../../../../../hooks/useCandidateProfile";

const PROFILE_OPTIONS = [
  "Software Development",
  "Web Development",
  "Mobile App Development",
  "Data Analytics",
  "Artificial Intelligence / Machine Learning",
  "Digital Marketing",
  "Human Resources / Recruitment",
  "Business Development / Sales",
  "Finance / Accounting",
  "Graphic Design / UI/UX",
  "Content Writing",
  "Other / Need Guidance",
];

export default function InternshipEnquiryModal({ isOpen, onClose }) {
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phoneNumber: "",
    whatsappNumber: "",
    profile: "",
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const { profile, isLoading: isProfileLoading } = useCandidateProfile({
    enabled: isOpen,
  });

  const prefillName = `${profile.firstName || ""} ${profile.lastName || ""}`.trim();
  const prefillEmail = profile.email || "";
  const prefillKey = `${isOpen}|${isProfileLoading}|${prefillName}|${prefillEmail}`;
  const [prevPrefillKey, setPrevPrefillKey] = useState("");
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
    if (!formData.email.trim()) {
      newErrors.email = "Email address is required";
    } else if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address";
    }
    const cleanPhone = formData.phoneNumber.replace(/\D/g, "").slice(-10);
    if (!formData.phoneNumber.trim()) {
      newErrors.phoneNumber = "Phone number is required";
    } else if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      newErrors.phoneNumber = "Please enter a valid 10-digit Indian mobile number";
    }
    if (formData.whatsappNumber.trim()) {
      const cleanWhatsapp = formData.whatsappNumber.replace(/\D/g, "").slice(-10);
      if (!/^[6-9]\d{9}$/.test(cleanWhatsapp)) {
        newErrors.whatsappNumber = "Please enter a valid 10-digit Indian mobile number";
      }
    }
    if (!formData.profile) {
      newErrors.profile = "Please select your preferred profile";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const cleanPhone = formData.phoneNumber.replace(/\D/g, "").slice(-10);
      const cleanWhatsapp = formData.whatsappNumber.trim()
        ? formData.whatsappNumber.replace(/\D/g, "").slice(-10)
        : cleanPhone;

      const profileName = formData.profile.trim();
      const messageText = formData.message.trim();
      const defaultDesc = `I would like to enquire about the ${profileName} Internship Program.`;
      const finalMessage = messageText.length >= 5 ? messageText : defaultDesc;

      const payload = {
        fullName: formData.fullName.trim(),
        email: formData.email.trim().toLowerCase(),
        whatsappNumber: cleanWhatsapp,
        program: "PREMIUM_INTERNSHIP",
        supportSubject: profileName,
        subject: profileName,
        querySummary: `Enquiry for ${profileName}`,
        summary: `Enquiry for ${profileName}`,
        messageDescription: finalMessage,
        message: finalMessage,
      };

      const res = await submitNeedHelp(payload);
      if (res && res.success !== false) {
        toast.success(
          "Your enquiry has been submitted! Our team will contact you shortly."
        );
        onClose();
        setFormData({
          fullName: "",
          email: "",
          phoneNumber: "",
          whatsappNumber: "",
          profile: "",
          message: "",
        });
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
      <div className="relative z-10 w-full max-w-[580px] bg-white rounded-3xl shadow-2xl border border-slate-100 animate-scaleUp">
        {/* Header */}
        <div className="p-6 sm:p-7 pb-4 sm:pb-5 flex items-start justify-between gap-4 border-b border-slate-100 rounded-t-3xl bg-white">
          <div>
            <h2 className="font-hanken font-bold text-2xl sm:text-[26px] text-slate-900 tracking-tight leading-tight">
              Internship Program Enquiry
            </h2>
            <p className="font-hanken mt-1 text-xs sm:text-sm text-slate-500 font-normal">
              Complete the form and tell us how we can help.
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
        <form onSubmit={handleSubmit} className="p-6 sm:p-7 pt-5 space-y-4 font-hanken">
          {isProfileLoading && (
            <p role="status" className="text-sm text-slate-500">
              Loading profile...
            </p>
          )}
          {/* Row 1: Full Name & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="enquiry-fullName" className="block text-xs sm:text-[13px] font-bold text-slate-900 mb-1.5">
                Full Name *
              </label>
              <input
                id="enquiry-fullName"
                type="text"
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                placeholder="Enter your full name"
                className={`w-full h-11 px-3.5 text-xs sm:text-sm rounded-xl border ${
                  errors.fullName ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-[#2563EB]"
                } bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors`}
              />
              {errors.fullName && (
                <p className="mt-1 text-[11px] text-red-500 font-medium">{errors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="enquiry-email" className="block text-xs sm:text-[13px] font-bold text-slate-900 mb-1.5">
                Email ID *
              </label>
              <input
                id="enquiry-email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="you@example.com"
                className={`w-full h-11 px-3.5 text-xs sm:text-sm rounded-xl border ${
                  errors.email ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-[#2563EB]"
                } bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors`}
              />
              {errors.email && (
                <p className="mt-1 text-[11px] text-red-500 font-medium">{errors.email}</p>
              )}
            </div>
          </div>

          {/* Row 2: Phone Number & WhatsApp Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="enquiry-phone" className="block text-xs sm:text-[13px] font-bold text-slate-900 mb-1.5">
                Phone Number *
              </label>
              <input
                id="enquiry-phone"
                type="tel"
                name="phoneNumber"
                value={formData.phoneNumber}
                onChange={handleChange}
                placeholder="Your contact number"
                className={`w-full h-11 px-3.5 text-xs sm:text-sm rounded-xl border ${
                  errors.phoneNumber ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-[#2563EB]"
                } bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors`}
              />
              {errors.phoneNumber && (
                <p className="mt-1 text-[11px] text-red-500 font-medium">{errors.phoneNumber}</p>
              )}
            </div>

            <div>
              <label htmlFor="enquiry-whatsapp" className="block text-xs sm:text-[13px] font-bold text-slate-900 mb-1.5">
                WhatsApp Number
              </label>
              <input
                id="enquiry-whatsapp"
                type="tel"
                name="whatsappNumber"
                value={formData.whatsappNumber}
                onChange={handleChange}
                placeholder="Your WhatsApp number"
                className={`w-full h-11 px-3.5 text-xs sm:text-sm rounded-xl border ${
                  errors.whatsappNumber ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-[#2563EB]"
                } bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors`}
              />
              {errors.whatsappNumber && (
                <p className="mt-1 text-[11px] text-red-500 font-medium">{errors.whatsappNumber}</p>
              )}
            </div>
          </div>

          {/* Row 3: Profile Select */}
          <div>
            <Select
              label="Which internship profile are you looking for?"
              required
              value={formData.profile}
              onChange={(val) => {
                setFormData((prev) => ({ ...prev, profile: val }));
                if (errors.profile) setErrors((prev) => ({ ...prev, profile: "" }));
              }}
              options={PROFILE_OPTIONS}
              placeholder="Select your preferred profile"
              error={errors.profile}
            />
          </div>

          {/* Row 4: Message / Question Textarea */}
          <div>
            <label htmlFor="enquiry-message" className="block text-xs sm:text-[13px] font-bold text-slate-900 mb-1.5">
              Your Message / Questions
            </label>
            <textarea
              id="enquiry-message"
              name="message"
              rows={3}
              value={formData.message}
              onChange={handleChange}
              placeholder="Tell us about your requirements or questions..."
              className="w-full p-3.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:border-[#2563EB] bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors resize-none"
            />
          </div>

          {/* Footer Buttons */}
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
