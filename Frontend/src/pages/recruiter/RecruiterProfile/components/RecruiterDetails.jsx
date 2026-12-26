import { UserRound } from "lucide-react";
import { ProfileCard, CardHeader, DetailItem } from "./ProfileSection";

const RecruiterDetails = ({ data, isManagedRecruiter = false }) => {
  if (!data) return null;

  const recruiterId = data.recruiterId || "—";
  const linkedinValue = data.linkedinUrl;

  return (
    <ProfileCard>
      <CardHeader
        icon={UserRound}
        title="Recruiter Information"
        subtitle="Your personal and professional details"
        rightBadge={
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-600 border border-blue-100">
            Personal
          </span>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
        <DetailItem label="Recruiter ID" value={recruiterId} />
        <DetailItem label="Full Name" value={`${data.firstName || ""} ${data.lastName || ""}`.trim() || "-"} />

        <DetailItem label="Personal / Work Email" value={data.personalEmailId} />
        <DetailItem label="Phone Number" value={data.contactNo} />

        {!isManagedRecruiter && (
          <DetailItem label="WhatsApp Number" value={data.whatsappNo} />
        )}
        <DetailItem label="Designation" value={data.designation} />

        {!isManagedRecruiter && (
          <>
            <DetailItem label="Employee ID" value={data.employeeId} />
            <DetailItem
              label="Work Location"
              value={data.location || (data.joiningDate ? `Joined: ${data.joiningDate}` : null)}
            />

            <div className="sm:col-span-2">
              <DetailItem
                label="LinkedIn Profile"
                value={linkedinValue}
                isLink={Boolean(linkedinValue)}
              />
            </div>
          </>
        )}
      </div>
    </ProfileCard>
  );
};

export default RecruiterDetails;