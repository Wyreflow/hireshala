import ApplicantsModal from "../../../../components/admin/common/ApplicantsModal";
import { getAdminJobApplicants } from "../../../../services/admin/admin-jobs";
import { getAdminInternshipApplicants } from "../../../../services/admin/admin-internships";

/**
 * Applicants popup for Premium Opportunities (supports both Job and Internship records).
 */
export default function PremiumOpportunityApplicationsModal({ isOpen, onClose, opportunity }) {
  const isInternship = String(opportunity?.type || "").toLowerCase() === "internship";

  return (
    <ApplicantsModal
      isOpen={isOpen}
      onClose={onClose}
      entity={opportunity}
      entityId={opportunity?.id || opportunity?._id}
      fetcher={isInternship ? getAdminInternshipApplicants : getAdminJobApplicants}
      title={opportunity?.profile || "Opportunity"}
      company={opportunity?.companyName || opportunity?.recruiterName || "Company"}
      emptyText={
        isInternship
          ? "No candidates have applied to this internship yet."
          : "No candidates have applied to this job yet."
      }
    />
  );
}
