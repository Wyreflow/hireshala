import { useState } from "react";
import { Building2, X, Image as ImageIcon } from "lucide-react";
import { ProfileCard, CardHeader, DetailItem } from "./ProfileSection";

const CompanyDetails = ({ data, loginEmail = "", onEdit }) => {
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);

  if (!data) return null;

  const logoSrc = data.logo || null;

  const companyInitial =
    (data.organizationName?.trim()?.charAt(0) || "C").toLowerCase();

  return (
    <>
      <ProfileCard>
        <CardHeader
          icon={Building2}
          title="Company Information"
          subtitle="Organization details"
          onEdit={onEdit}
          editLabel="Edit"
        />

        {/* Company Organization Branding Header */}
        <div className="flex items-center gap-3.5 pb-5 mb-5 border-b border-slate-100">
          <button
            type="button"
            onClick={() => setIsLogoModalOpen(true)}
            title="View company logo"
            className="w-11 h-11 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center p-1 overflow-hidden shrink-0 cursor-pointer"
          >
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={data.organizationName || "Company Logo"}
                className="w-full h-full object-contain" loading="lazy" decoding="async" />
            ) : (
              <span className="font-bold text-slate-800 text-lg uppercase">
                {companyInitial}
              </span>
            )}
          </button>
          <div>
            <h3 className="text-sm font-bold text-slate-900 leading-snug">
              {data.organizationName || "Company Name"}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Registered organization
            </p>
          </div>
        </div>

        {/* Detail Items Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
          <div className="sm:col-span-2">
            <DetailItem
              label="Company Name"
              value={data.organizationName}
              fallback="Not provided"
            />
          </div>

          <DetailItem
            label="Official/Login Email"
            value={loginEmail || data.officeEmail || data.officialEmail}
            fallback="Not provided"
          />

          <DetailItem
            label="Contact Number"
            value={data.contactNo}
            fallback="Not provided"
          />

          <DetailItem
            label="WhatsApp Number"
            value={data.whatsappNo}
            fallback="Not provided"
          />

          <div className="sm:col-span-2">
            <DetailItem
              label="Website"
              value={data.websiteUrl}
              fallback="Not provided"
              isLink={Boolean(data.websiteUrl && data.websiteUrl !== "—")}
            />
          </div>

          <div className="sm:col-span-2">
            <DetailItem
              label="LinkedIn Company Page"
              value={data.linkedin}
              fallback="Not provided"
              isLink={Boolean(data.linkedin && data.linkedin !== "—")}
            />
          </div>

          <div className="sm:col-span-2">
            <DetailItem
              label="Instagram Profile"
              value={data.instagram}
              fallback="Not provided"
              isLink={Boolean(data.instagram && data.instagram !== "—")}
            />
          </div>

          <div className="sm:col-span-2">
            <DetailItem
              label="Twitter / X"
              value={data.twitter}
              fallback="Not provided"
              isLink={Boolean(data.twitter && data.twitter !== "—")}
            />
          </div>

          <div className="sm:col-span-2">
            <DetailItem
              label="Facebook"
              value={data.facebook}
              fallback="Not provided"
              isLink={Boolean(data.facebook && data.facebook !== "—")}
            />
          </div>

          <DetailItem
            label="Registration Number"
            value={data.registrationNumber}
            fallback="Not provided"
          />

          <DetailItem
            label="CIN Number"
            value={data.cinNumber}
            fallback="Not provided"
          />

          <DetailItem
            label="Year Founded"
            value={data.yearFounded}
            fallback="Not provided"
          />

          <DetailItem
            label="Company Size"
            value={data.companySize}
            fallback="Not provided"
          />

          <div className="sm:col-span-2">
            <DetailItem
              label="Headquarters Location"
              value={data.location}
              fallback="Not provided"
            />
          </div>

          <div className="sm:col-span-2">
            <DetailItem
              label="Full Company Address"
              value={data.fullAddress || data.companyDescription}
              fallback="Not provided"
            />
          </div>
        </div>
      </ProfileCard>

      {/* Company Logo Preview Modal (if modal needed) */}
      {isLogoModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative flex flex-col items-center">
            <button
              type="button"
              onClick={() => setIsLogoModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
            >
              <X size={20} />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-4 self-start">
              Company Logo Preview
            </h3>

            <div className="w-full h-56 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center overflow-hidden p-4">
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt="Company Logo"
                  className="max-h-full max-w-full object-contain" loading="lazy" decoding="async" />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <ImageIcon size={48} strokeWidth={1.5} />
                  <span className="text-sm font-medium">No logo uploaded</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsLogoModalOpen(false)}
              className="mt-5 w-full py-2.5 bg-[#0D5BEB] text-white rounded-xl font-semibold text-sm hover:bg-[#0B4FCB] transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default CompanyDetails;
