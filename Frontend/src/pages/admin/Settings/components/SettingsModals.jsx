import { useState } from "react";
import { X, Send, ChevronDown } from "lucide-react";
import toast from "react-hot-toast";
import UpdatePasswordModal from "../../../auth/UpdatePassword/UpdatePassword";

export const EditGeneralModal = ({
  isOpen,
  onClose,
  formData,
  setFormData,
  onSave,
}) => {
  const [errors, setErrors] = useState({});

  if (!isOpen) return null;

  const validate = () => {
    const newErrors = {};

    // Platform Name
    if (!formData.platformName || !formData.platformName.trim()) {
      newErrors.platformName = "Platform Name is required.";
    } else if (formData.platformName.trim().length < 2) {
      newErrors.platformName = "Platform Name must be at least 2 characters.";
    }

    // Platform Tagline
    if (!formData.platformTagline || !formData.platformTagline.trim()) {
      newErrors.platformTagline = "Platform Tagline is required.";
    } else if (formData.platformTagline.trim().length < 3) {
      newErrors.platformTagline = "Platform Tagline must be at least 3 characters.";
    }

    // Support Email
    const emailRegex = /^[a-zA-Z0-9._%+-]+@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/;
    if (!formData.supportEmail || !formData.supportEmail.trim()) {
      newErrors.supportEmail = "Support Email is required.";
    } else if (!emailRegex.test(formData.supportEmail.trim())) {
      newErrors.supportEmail = "Please enter a valid email address. Numbers are not allowed after .com";
    }

    // Contact Number
    if (!formData.contactNumber || !formData.contactNumber.trim()) {
      newErrors.contactNumber = "Contact Number is required.";
    } else if (formData.contactNumber.length < 10) {
      newErrors.contactNumber = "Contact Number must be a 10-digit number.";
    }

    // Official Website
    const websiteRegex = /^(?:https?:\/\/)?(?:www\.)?[\w-]+\.[\w-]{2,}/;
    if (!formData.officialWebsite || !formData.officialWebsite.trim()) {
      newErrors.officialWebsite = "Official Website is required.";
    } else if (!websiteRegex.test(formData.officialWebsite.trim())) {
      newErrors.officialWebsite = "Please enter a valid URL (e.g. www.Hireshala.com).";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) {
      onSave(e);
      setErrors({});
    } else {
      toast.error("Please resolve validation errors before saving.");
    }
  };

  const handleChange = (field, value) => {
    setFormData({ ...formData, [field]: value });
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const handleClose = () => {
    setErrors({});
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100">
          <h3 className="text-lg font-bold text-[#0F172A]">Edit General Settings</h3>
          <button
            type="button"
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 rounded-lg p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 pt-4">
          {/* Platform Name */}
          <div>
            <label htmlFor="settings-platform-name" className="block text-xs font-semibold text-gray-700 mb-1">
              Platform Name
            </label>
            <input
              id="settings-platform-name"
              type="text"
              value={formData.platformName || ""}
              onChange={(e) => handleChange("platformName", e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                errors.platformName
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
              placeholder="e.g. Hireshala"
            />
            {errors.platformName && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{errors.platformName}</p>
            )}
          </div>

          {/* Platform Tagline */}
          <div>
            <label htmlFor="settings-platform-tagline" className="block text-xs font-semibold text-gray-700 mb-1">
              Platform Tagline
            </label>
            <input
              id="settings-platform-tagline"
              type="text"
              value={formData.platformTagline || ""}
              onChange={(e) => handleChange("platformTagline", e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                errors.platformTagline
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
              placeholder="e.g. Recruit. Connect. Grow."
            />
            {errors.platformTagline && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{errors.platformTagline}</p>
            )}
          </div>

          {/* Support Email */}
          <div>
            <label htmlFor="settings-support-email" className="block text-xs font-semibold text-gray-700 mb-1">
              Support Email
            </label>
            <input
              id="settings-support-email"
              type="email"
              value={formData.supportEmail || ""}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/(\.[a-zA-Z]+)\d+$/g, "$1");
                handleChange("supportEmail", cleaned);
              }}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                errors.supportEmail
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
              placeholder="e.g. support@Hireshala.com"
            />
            {errors.supportEmail && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{errors.supportEmail}</p>
            )}
          </div>

          {/* Contact Number */}
          <div>
            <label htmlFor="settings-contact-number" className="block text-xs font-semibold text-gray-700 mb-1">
              Contact Number
            </label>
            <input
              id="settings-contact-number"
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={formData.contactNumber || ""}
              onChange={(e) => {
                const numericOnly = e.target.value.replace(/\D/g, "");
                handleChange("contactNumber", numericOnly);
              }}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                errors.contactNumber
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
              placeholder="e.g. 9876543210"
            />
            {errors.contactNumber && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{errors.contactNumber}</p>
            )}
          </div>

          {/* Official Website */}
          <div>
            <label htmlFor="settings-official-website" className="block text-xs font-semibold text-gray-700 mb-1">
              Official Website
            </label>
            <input
              id="settings-official-website"
              type="text"
              value={formData.officialWebsite || ""}
              onChange={(e) => handleChange("officialWebsite", e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                errors.officialWebsite
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
              placeholder="e.g. www.Hireshala.com"
            />
            {errors.officialWebsite && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{errors.officialWebsite}</p>
            )}
          </div>

          {/* Default Pagination Limit */}
          <div>
            <label htmlFor="settings-pagination-limit" className="block text-xs font-semibold text-gray-700 mb-1">
              Default Pagination Limit
            </label>
            <div className="relative">
              <select
                id="settings-pagination-limit"
                value={formData.defaultPaginationLimit || "25 items per page"}
                onChange={(e) => handleChange("defaultPaginationLimit", e.target.value)}
                className="w-full appearance-none border border-gray-300 rounded-lg pl-3.5 pr-10 py-2 text-sm focus:outline-none focus:border-blue-500 bg-white cursor-pointer"
              >
                <option value="10 items per page">10 items per page</option>
                <option value="25 items per page">25 items per page</option>
                <option value="50 items per page">50 items per page</option>
                <option value="100 items per page">100 items per page</option>
              </select>
              <ChevronDown className="w-4 h-4 text-gray-500 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[linear-gradient(180deg,#003996_0%,#005DF6_100%)] hover:opacity-95 text-white text-xs font-semibold cursor-pointer shadow-xs transition-opacity"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const SendTestMailModal = ({
  isOpen,
  onClose,
  email,
  setEmail,
  onSend,
}) => {
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const emailRegex = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
    if (!email || !email.trim()) {
      setError("Email address is required.");
      return;
    }
    if (!emailRegex.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    setError("");
    onSend(e);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100">
          <h3 className="text-lg font-bold text-[#0F172A]">Send Test Email</h3>
          <button
            type="button"
            onClick={() => {
              setError("");
              onClose();
            }}
            className="text-gray-400 hover:text-gray-600 rounded-lg p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 pt-4">
          <div>
            <label htmlFor="settings-test-email" className="block text-xs font-semibold text-gray-700 mb-1">
              Recipient Email Address
            </label>
            <input
              id="settings-test-email"
              type="email"
              value={email || ""}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                error
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
              placeholder="name@Hireshala.com"
            />
            {error && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{error}</p>
            )}
          </div>

          <p className="text-xs text-gray-500">
            This will trigger a test deliverability email using current SMTP relay configuration (`smtp.Hireshala.com:587`).
          </p>

          <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => {
                setError("");
                onClose();
              }}
              className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 flex items-center gap-1.5 cursor-pointer"
            >
              <Send size={14} />
              <span>Send Test</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const UpdateProfileModal = ({
  isOpen,
  onClose,
  profileData,
  setProfileData,
  onSave,
}) => {
  const [errors, setErrors] = useState({});

  if (!isOpen) return null;

  const validate = () => {
    const newErrors = {};
    if (!profileData.name || !profileData.name.trim()) {
      newErrors.name = "Admin Name is required.";
    } else if (profileData.name.trim().length < 2) {
      newErrors.name = "Admin Name must be at least 2 characters.";
    }

    const emailRegex = /^[a-zA-Z0-9._%+-]+@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/;
    if (!profileData.email || !profileData.email.trim()) {
      newErrors.email = "Email address is required.";
    } else if (!emailRegex.test(profileData.email.trim())) {
      newErrors.email = "Please enter a valid email address. Numbers are not allowed after .com";
    }

    const phoneDigits = profileData.phone ? profileData.phone.replace(/\D/g, "") : "";
    if (!profileData.phone || !profileData.phone.trim()) {
      newErrors.phone = "Phone number is required.";
    } else if (phoneDigits.length < 10) {
      newErrors.phone = "Phone number must contain at least 10 digits.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) {
      onSave(e);
      setErrors({});
    } else {
      toast.error("Please fix profile errors before saving.");
    }
  };

  const handleChange = (field, value) => {
    setProfileData({ ...profileData, [field]: value });
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-100">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100">
          <h3 className="text-lg font-bold text-[#0F172A]">Update Admin Profile</h3>
          <button
            type="button"
            onClick={() => {
              setErrors({});
              onClose();
            }}
            className="text-gray-400 hover:text-gray-600 rounded-lg p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 pt-4">
          <div>
            <label htmlFor="settings-admin-name" className="block text-xs font-semibold text-gray-700 mb-1">
              Admin Name
            </label>
            <input
              id="settings-admin-name"
              type="text"
              value={profileData.name || ""}
              onChange={(e) => handleChange("name", e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                errors.name
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
            />
            {errors.name && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{errors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="settings-admin-email" className="block text-xs font-semibold text-gray-700 mb-1">
              Email Address
            </label>
            <input
              id="settings-admin-email"
              type="email"
              value={profileData.email || ""}
              onChange={(e) => handleChange("email", e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                errors.email
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
            />
            {errors.email && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{errors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="settings-admin-phone" className="block text-xs font-semibold text-gray-700 mb-1">
              Phone Number
            </label>
            <input
              id="settings-admin-phone"
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={profileData.phone || ""}
              onChange={(e) => {
                const numericOnly = e.target.value.replace(/\D/g, "");
                handleChange("phone", numericOnly);
              }}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none transition-all ${
                errors.phone
                  ? "border-red-500 bg-red-50/20 text-red-900 focus:border-red-500"
                  : "border-gray-300 focus:border-blue-500"
              }`}
              placeholder="e.g. 9812345678"
            />
            {errors.phone && (
              <p className="text-[11px] text-red-500 mt-1 font-medium">{errors.phone}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => {
                setErrors({});
                onClose();
              }}
              className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[linear-gradient(180deg,#003996_0%,#005DF6_100%)] hover:opacity-95 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer shadow-xs transition-opacity"
            >
              Update Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const ChangePasswordModal = ({
  isOpen,
  onClose,
  onSave,
}) => {
  if (!isOpen) return null;

  return (
    <UpdatePasswordModal
      isOpen={isOpen}
      portal="admin"
      onClose={onClose}
      onSubmit={(data) => {
        if (onSave) onSave(data);
        onClose();
      }}
    />
  );
};
