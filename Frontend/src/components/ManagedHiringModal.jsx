import { useState } from "react";
import { useSafeTimeout } from "../hooks/useSafeTimeout";
import { createPortal } from "react-dom";
import { X, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { reqEnq } from "../services/recruiter/recruiter-enq";

export default function ManagedHiringModal({ isOpen, onClose }) {
  const scheduleTimeout = useSafeTimeout();
  const [formData, setFormData] = useState({
    recruiterFullName: "",
    designation: "",
    companyName: "",
    contactNumber: "",
    officialEmail: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  console.log("ManagedHiringModal - isOpen:", isOpen);

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.recruiterFullName.trim()) {
      newErrors.recruiterFullName = "Full name is required";
    }

    if (!formData.designation.trim()) {
      newErrors.designation = "Designation is required";
    }

    if (!formData.companyName.trim()) {
      newErrors.companyName = "Company name is required";
    }

    if (!formData.contactNumber.trim()) {
      newErrors.contactNumber = "Contact number is required";
    } else if (!/^\d{10}$/.test(formData.contactNumber)) {
      newErrors.contactNumber = "Contact number must be 10 digits";
    }

    if (!formData.officialEmail.trim()) {
      newErrors.officialEmail = "Official email is required";
    } else if (!/^[^\s@.]+(?:\.[^\s@.]+)*@[^\s@.]+(?:\.[^\s@.]+)+$/.test(formData.officialEmail)) {
      newErrors.officialEmail = "Please enter a valid email";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    // Clear error for this field when user starts typing
    if (errors[name]) {
      setErrors((prev) => ({
        ...prev,
        [name]: "",
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    console.log("Form submitted!");
    console.log("Form data:", formData);

    if (!validateForm()) {
      toast.error("Please fill in all required fields correctly");
      return;
    }

    setIsSubmitting(true);

    // Show loading toast
    const loadingToast = toast.loading("Submitting your enquiry...");

    try {
      console.log("Submitting enquiry with data:", formData);
      const result = await reqEnq(formData);
      console.log("API Response:", result);

      // Dismiss loading toast
      toast.dismiss(loadingToast);

      if (result.success) {
        toast.success("Your enquiry has been submitted successfully! We'll get back to you soon.", {
          duration: 4000,
          icon: "✅",
        });
        
        // Reset form
        setFormData({
          recruiterFullName: "",
          designation: "",
          companyName: "",
          contactNumber: "",
          officialEmail: "",
        });
        
        // Close modal after short delay
        scheduleTimeout(() => {
          onClose();
        }, 1500);
      } else {
        toast.error(result.message || "Failed to submit enquiry. Please try again.", {
          duration: 4000,
        });
      }
    } catch (error) {
      // Dismiss loading toast
      toast.dismiss(loadingToast);
      
      console.error("Enquiry submission error:", error);
      toast.error("An error occurred. Please try again later.", {
        duration: 4000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 px-4">
      <div className="w-full max-w-[540px] bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#012C95] to-[#0142C8] px-6 py-5 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">
              Enquire about Premium Opportunities
            </h2>
            <p className="text-sm text-white/90 mt-1">
              Get personalized enterprise hiring solutions tailored to your
              recruitment needs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white hover:bg-white/20 rounded-lg p-1.5 transition-colors shrink-0"
            aria-label="Close modal"
          >
            <X size={24} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Recruiter Full Name */}
          <div>
            <label
              htmlFor="recruiterFullName"
              className="block text-sm font-semibold text-[#2D3748] mb-2"
            >
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="recruiterFullName"
              name="recruiterFullName"
              value={formData.recruiterFullName}
              onChange={handleChange}
              placeholder="Enter your full name"
              className={`w-full px-4 py-2.5 border ${
                errors.recruiterFullName ? "border-red-500" : "border-[#C3C6D5]"
              } rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012C95] focus:border-transparent transition`}
            />
            {errors.recruiterFullName && (
              <p className="text-red-500 text-xs mt-1">
                {errors.recruiterFullName}
              </p>
            )}
          </div>

          {/* Designation */}
          <div>
            <label
              htmlFor="designation"
              className="block text-sm font-semibold text-[#2D3748] mb-2"
            >
              Designation <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="designation"
              name="designation"
              value={formData.designation}
              onChange={handleChange}
              placeholder="e.g., HR Manager"
              className={`w-full px-4 py-2.5 border ${
                errors.designation ? "border-red-500" : "border-[#C3C6D5]"
              } rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012C95] focus:border-transparent transition`}
            />
            {errors.designation && (
              <p className="text-red-500 text-xs mt-1">{errors.designation}</p>
            )}
          </div>

          {/* Company Name */}
          <div>
            <label
              htmlFor="companyName"
              className="block text-sm font-semibold text-[#2D3748] mb-2"
            >
              Company Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="companyName"
              name="companyName"
              value={formData.companyName}
              onChange={handleChange}
              placeholder="Enter your company name"
              className={`w-full px-4 py-2.5 border ${
                errors.companyName ? "border-red-500" : "border-[#C3C6D5]"
              } rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012C95] focus:border-transparent transition`}
            />
            {errors.companyName && (
              <p className="text-red-500 text-xs mt-1">{errors.companyName}</p>
            )}
          </div>

          {/* Contact Number */}
          <div>
            <label
              htmlFor="contactNumber"
              className="block text-sm font-semibold text-[#2D3748] mb-2"
            >
              Contact Number <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              id="contactNumber"
              name="contactNumber"
              value={formData.contactNumber}
              onChange={handleChange}
              placeholder="10-digit mobile number"
              maxLength="10"
              className={`w-full px-4 py-2.5 border ${
                errors.contactNumber ? "border-red-500" : "border-[#C3C6D5]"
              } rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012C95] focus:border-transparent transition`}
            />
            {errors.contactNumber && (
              <p className="text-red-500 text-xs mt-1">
                {errors.contactNumber}
              </p>
            )}
          </div>

          {/* Official Email */}
          <div>
            <label
              htmlFor="officialEmail"
              className="block text-sm font-semibold text-[#2D3748] mb-2"
            >
              Official Email <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              id="officialEmail"
              name="officialEmail"
              value={formData.officialEmail}
              onChange={handleChange}
              placeholder="your.email@company.com"
              className={`w-full px-4 py-2.5 border ${
                errors.officialEmail ? "border-red-500" : "border-[#C3C6D5]"
              } rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012C95] focus:border-transparent transition`}
            />
            {errors.officialEmail && (
              <p className="text-red-500 text-xs mt-1">
                {errors.officialEmail}
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 h-[44px] rounded-lg bg-[#012C95] text-white font-semibold text-[15px] hover:bg-[#0142C8] transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                "Submit Enquiry"
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 h-[44px] rounded-lg border border-[#C3C6D5] text-[#2D3748] font-semibold text-[15px] hover:bg-[#F1F5F9] transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
