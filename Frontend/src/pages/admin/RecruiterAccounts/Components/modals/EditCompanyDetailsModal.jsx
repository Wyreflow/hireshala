import { X } from "lucide-react";

export default function EditCompanyDetailsModal({
  isOpen,
  onClose,
  companyForm,
  setCompanyForm,
  onSave,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-[2px] font-['Inter',sans-serif]">
      <div className="relative w-full max-w-xl bg-white rounded-xl shadow-xl border border-slate-200/80 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 shrink-0">
          <h3 className="text-base font-semibold text-slate-800">Edit Company Information</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={onSave} className="p-5 space-y-3 overflow-y-auto flex-1">
          {/* Row 1: Company Name & Official Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="company-name" className="block text-xs font-medium text-slate-600 mb-1">Company Name</label>
              <input
                id="company-name"
                type="text"
                required
                value={companyForm.company}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, company: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
            <div>
              <label htmlFor="company-official-email" className="block text-xs font-medium text-slate-600 mb-1">Official Email</label>
              <input
                id="company-official-email"
                type="email"
                required
                value={companyForm.officialEmail}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, officialEmail: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
          </div>

          {/* Row 2: Contact Number & WhatsApp Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="company-contact-number" className="block text-xs font-medium text-slate-600 mb-1">Contact Number</label>
              <input
                id="company-contact-number"
                type="text"
                value={companyForm.contactNumber}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, contactNumber: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
            <div>
              <label htmlFor="company-whatsapp-number" className="block text-xs font-medium text-slate-600 mb-1">WhatsApp Number</label>
              <input
                id="company-whatsapp-number"
                type="text"
                placeholder="Enter WhatsApp number"
                value={companyForm.whatsappNumber}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
          </div>

          {/* Row 3: Website URL & LinkedIn Company Page */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="company-website-url" className="block text-xs font-medium text-slate-600 mb-1">Website URL</label>
              <input
                id="company-website-url"
                type="text"
                value={companyForm.websiteUrl}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, websiteUrl: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
            <div>
              <label htmlFor="company-linkedin-page" className="block text-xs font-medium text-slate-600 mb-1">LinkedIn Company Page</label>
              <input
                id="company-linkedin-page"
                type="text"
                value={companyForm.linkedinCompanyPage}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, linkedinCompanyPage: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
          </div>

          {/* Row 4: Instagram Profile & CIN/REGISTRATION NUMBER */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="company-instagram-profile" className="block text-xs font-medium text-slate-600 mb-1">Instagram Profile</label>
              <input
                id="company-instagram-profile"
                type="text"
                placeholder="Enter Instagram URL"
                value={companyForm.instagramProfile}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, instagramProfile: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
            <div>
              <label htmlFor="company-registration-number" className="block text-xs font-medium text-slate-600 mb-1">CIN/REGISTRATION NUMBER</label>
              <input
                id="company-registration-number"
                type="text"
                placeholder="Enter CIN or registration number"
                value={companyForm.registrationNumber}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, registrationNumber: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
          </div>

          {/* Row 5: Year Founded */}
          <div>
            <label htmlFor="company-year-founded" className="block text-xs font-medium text-slate-600 mb-1">Year Founded</label>
            <input
              id="company-year-founded"
              type="text"
              placeholder="Enter year"
              value={companyForm.yearFounded}
              onChange={(e) =>
                setCompanyForm((prev) => ({ ...prev, yearFounded: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
            />
          </div>

          {/* Row 6: Company Size & Headquarters / Work Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="company-size" className="block text-xs font-medium text-slate-600 mb-1">Company Size</label>
              <select
                id="company-size"
                value={companyForm.companySize}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, companySize: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none bg-white cursor-pointer text-slate-700 font-normal"
              >
                <option value="Not provided">Not provided</option>
                <option value="1–10 employees">1–10 employees</option>
                <option value="11–50 employees">11–50 employees</option>
                <option value="51–200 employees">51–200 employees</option>
                <option value="201–500 employees">201–500 employees</option>
                <option value="500+ employees">500+ employees</option>
              </select>
            </div>
            <div>
              <label htmlFor="company-headquarters" className="block text-xs font-medium text-slate-600 mb-1">Headquarters / Work Mode</label>
              <input
                id="company-headquarters"
                type="text"
                value={companyForm.headquarters}
                onChange={(e) =>
                  setCompanyForm((prev) => ({ ...prev, headquarters: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none text-slate-700 font-normal"
              />
            </div>
          </div>

          {/* Row 7: Full Company Address */}
          <div>
            <label htmlFor="company-full-address" className="block text-xs font-medium text-slate-600 mb-1">Full Company Address</label>
            <textarea
              id="company-full-address"
              rows={3}
              value={companyForm.fullCompanyAddress}
              onChange={(e) =>
                setCompanyForm((prev) => ({ ...prev, fullCompanyAddress: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none resize-y text-slate-700 font-normal"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-normal text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4.5 py-2 text-xs font-medium text-white bg-[#0066FF] hover:bg-blue-600 rounded-lg transition-colors cursor-pointer"
            >
              Save Company Details
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

