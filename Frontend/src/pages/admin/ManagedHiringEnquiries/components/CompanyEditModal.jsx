import { useState } from "react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import { X, CheckCircle2 } from "lucide-react";

const getInitialCompanyForm = (enquiry) => ({
  companyName: enquiry?.companyName || "",
  contactPerson: enquiry?.contactPerson || "",
  workEmail: enquiry?.workEmail || "",
  mobileNo: enquiry?.mobileNo || "",
  hiringType: enquiry?.hiringType || "Full-time",
  jobRole: enquiry?.jobRole || "",
  openings: enquiry?.openings || 1,
  jobLocation: enquiry?.jobLocation || "",
  salaryRange: enquiry?.salaryRange || "",
  timeline: enquiry?.timeline || "1–2 months",
  notes: enquiry?.notes || "",
});

export default function CompanyEditModal({ isOpen, onClose, enquiry, onSave }) {
  const scheduleTimeout = useSafeTimeout();
  const [prevEnquiryId, setPrevEnquiryId] = useState(null);
  const [formData, setFormData] = useState(() => getInitialCompanyForm(enquiry));
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (enquiry && enquiry.id !== prevEnquiryId) {
    setPrevEnquiryId(enquiry.id);
    setFormData(getInitialCompanyForm(enquiry));
    setSavedSuccess(false);
  }

  if (!isOpen || !enquiry) return null;

  const handleChange = (field, val) => {
    setFormData((prev) => ({ ...prev, [field]: val }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(enquiry.id, formData);
    setSavedSuccess(true);
    scheduleTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto">
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 cursor-default"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-[#F8FAFC]">
          <h3 className="text-sm font-bold text-[#0F172A]">
            Edit Company Enquiry: {enquiry.companyName}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="edit-company-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Company Name
              </label>
              <input
                id="edit-company-name"
                type="text"
                value={formData.companyName}
                onChange={(e) => handleChange("companyName", e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-company-contact"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Contact Person
              </label>
              <input
                id="edit-company-contact"
                type="text"
                value={formData.contactPerson}
                onChange={(e) => handleChange("contactPerson", e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-company-email"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Work Email
              </label>
              <input
                id="edit-company-email"
                type="email"
                value={formData.workEmail}
                onChange={(e) => handleChange("workEmail", e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-company-mobile"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mobile No.
              </label>
              <input
                id="edit-company-mobile"
                type="text"
                value={formData.mobileNo}
                onChange={(e) => handleChange("mobileNo", e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="edit-company-hiring-type"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Hiring Type
              </label>
              <select
                id="edit-company-hiring-type"
                value={formData.hiringType}
                onChange={(e) => handleChange("hiringType", e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white"
              >
                <option value="Full-time">Full-time</option>
                <option value="Internship">Internship</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-company-job-role"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Job Role
              </label>
              <input
                id="edit-company-job-role"
                type="text"
                value={formData.jobRole}
                onChange={(e) => handleChange("jobRole", e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label
                htmlFor="edit-company-openings"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                No. of Openings
              </label>
              <input
                id="edit-company-openings"
                type="number"
                value={formData.openings}
                onChange={(e) => handleChange("openings", Number(e.target.value))}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
                min={1}
              />
            </div>

            <div>
              <label
                htmlFor="edit-company-location"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Job Location
              </label>
              <input
                id="edit-company-location"
                type="text"
                value={formData.jobLocation}
                onChange={(e) => handleChange("jobLocation", e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-company-notes"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Internal Notes
            </label>
            <textarea
              id="edit-company-notes"
              rows={3}
              value={formData.notes}
              onChange={(e) => handleChange("notes", e.target.value)}
              className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB] resize-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <div>
              {savedSuccess && (
                <span className="text-xs text-emerald-600 font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 size={14} /> Updated successfully!
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] shadow-xs cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
