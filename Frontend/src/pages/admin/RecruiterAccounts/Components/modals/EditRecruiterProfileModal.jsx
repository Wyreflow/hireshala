import { useState } from "react";
import { X } from "lucide-react";
import {
  DESIGNATION_MAX_LENGTH,
  EMPLOYEE_ID_MAX_LENGTH,
  validateRecruiterDesignation,
  validateRecruiterEmployeeId,
} from "../../../../../utils/helper/validation";

export default function EditRecruiterProfileModal({
  isOpen,
  onClose,
  profileForm,
  setProfileForm,
  onSave,
}) {
  const [fieldErrors, setFieldErrors] = useState({
    designation: "",
    employeeId: "",
  });

  if (!isOpen) return null;

  const handleClose = () => {
    setFieldErrors({ designation: "", employeeId: "" });
    onClose();
  };

  const handleDesignationChange = (value) => {
    setProfileForm((prev) => ({ ...prev, designation: value }));
    setFieldErrors((prev) => ({
      ...prev,
      designation: validateRecruiterDesignation(value, { required: false }),
    }));
  };

  const handleEmployeeIdChange = (value) => {
    setProfileForm((prev) => ({ ...prev, employeeId: value }));
    setFieldErrors((prev) => ({
      ...prev,
      employeeId: validateRecruiterEmployeeId(value),
    }));
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    const designationError = validateRecruiterDesignation(profileForm.designation, {
      required: false,
    });
    const employeeIdError = validateRecruiterEmployeeId(profileForm.employeeId);

    if (designationError || employeeIdError) {
      setFieldErrors({
        designation: designationError,
        employeeId: employeeIdError,
      });
      return;
    }

    setFieldErrors({ designation: "", employeeId: "" });
    onSave(e);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-[2px] font-['Inter',sans-serif]">
      <div className="relative w-full max-w-xl bg-white rounded-xl shadow-xl border border-slate-200/80 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-800">Edit Recruiter Profile</h3>
          <button
            type="button"
            onClick={handleClose}
            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleFormSubmit} className="p-5 space-y-3">
          {/* Row 1: First Name & Last Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="recruiter-first-name" className="block text-xs font-medium text-slate-600 mb-1">First Name</label>
              <input
                id="recruiter-first-name"
                type="text"
                required
                value={profileForm.firstName}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, firstName: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
            <div>
              <label htmlFor="recruiter-last-name" className="block text-xs font-medium text-slate-600 mb-1">Last Name</label>
              <input
                id="recruiter-last-name"
                type="text"
                required
                value={profileForm.lastName}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, lastName: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
          </div>

          {/* Row 2: Work Email & Phone Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="recruiter-work-email" className="block text-xs font-medium text-slate-600 mb-1">Work Email</label>
              <input
                id="recruiter-work-email"
                type="email"
                required
                value={profileForm.workEmail}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, workEmail: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
            <div>
              <label htmlFor="recruiter-phone-number" className="block text-xs font-medium text-slate-600 mb-1">Phone Number</label>
              <input
                id="recruiter-phone-number"
                type="text"
                required
                value={profileForm.phone}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, phone: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
          </div>

          {/* Row 3: WhatsApp Number & Designation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="recruiter-whatsapp-number" className="block text-xs font-medium text-slate-600 mb-1">WhatsApp Number</label>
              <input
                id="recruiter-whatsapp-number"
                type="text"
                value={profileForm.whatsapp}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, whatsapp: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
            <div>
              <label htmlFor="recruiter-designation" className="block text-xs font-medium text-slate-600 mb-1">Designation</label>
              <input
                id="recruiter-designation"
                type="text"
                maxLength={DESIGNATION_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.designation)}
                value={profileForm.designation}
                onChange={(e) => handleDesignationChange(e.target.value)}
                className={`w-full px-3 py-2 text-xs border rounded-lg outline-none text-slate-700 font-normal ${
                  fieldErrors.designation
                    ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-100"
                    : "border-slate-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-100"
                }`}
              />
              {fieldErrors.designation && (
                <p role="alert" className="text-[11px] text-red-500 mt-1 font-medium">
                  {fieldErrors.designation}
                </p>
              )}
            </div>
          </div>

          {/* Row 4: Employee ID & Work Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="recruiter-employee-id" className="block text-xs font-medium text-slate-600 mb-1">Employee ID</label>
              <input
                id="recruiter-employee-id"
                type="text"
                maxLength={EMPLOYEE_ID_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.employeeId)}
                value={profileForm.employeeId}
                onChange={(e) => handleEmployeeIdChange(e.target.value)}
                className={`w-full px-3 py-2 text-xs border rounded-lg outline-none text-slate-700 font-normal ${
                  fieldErrors.employeeId
                    ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-100"
                    : "border-slate-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-100"
                }`}
              />
              {fieldErrors.employeeId && (
                <p role="alert" className="text-[11px] text-red-500 mt-1 font-medium">
                  {fieldErrors.employeeId}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="recruiter-work-location" className="block text-xs font-medium text-slate-600 mb-1">Work Location</label>
              <input
                id="recruiter-work-location"
                type="text"
                value={profileForm.location}
                onChange={(e) =>
                  setProfileForm((prev) => ({ ...prev, location: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
          </div>

          {/* Row 5: LinkedIn Profile URL */}
          <div>
            <label htmlFor="recruiter-linkedin-url" className="block text-xs font-medium text-slate-600 mb-1">LinkedIn Profile URL</label>
            <input
              id="recruiter-linkedin-url"
              type="text"
              value={profileForm.linkedinUrl}
              onChange={(e) =>
                setProfileForm((prev) => ({ ...prev, linkedinUrl: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-xs font-normal text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4.5 py-2 text-xs font-medium text-white bg-[#0066FF] hover:bg-blue-600 rounded-lg transition-colors cursor-pointer"
            >
              Save Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

