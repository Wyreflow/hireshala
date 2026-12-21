import { useNavigate } from "react-router-dom";
import DeletedOpportunitiesBanner from "./DeletedOpportunitiesBanner";
import RejectedOpportunitiesBanner from "./RejectedOpportunitiesBanner";
import RecheckOpportunitiesBanner from "./RecheckOpportunitiesBanner";

/**
 * Combined notice wrapper rendering admin-deleted, admin-rejected, and recheck-required post banners
 * and navigating to the matching job or internship detail/edit page when clicked.
 */
const OpportunityModerationBanners = ({ items = [], basePath = "/recruiter" }) => {
  const navigate = useNavigate();

  const handleViewBannerItem = (item) => {
    const targetId = item.id || item._id;
    const rawData = item.rawJob || item.rawItem || item;
    const targetPath = item.isInternship
      ? `${basePath}/internships/details`
      : `${basePath}/jobs/details`;
    navigate(targetPath, {
      state: {
        jobData: rawData,
        jobId: targetId,
        internshipData: rawData,
        internshipId: targetId,
      },
    });
  };

  const handleEditRecheckItem = (item) => {
    const rawData = item.rawJob || item.rawItem || item;
    const targetPath = item.isInternship
      ? `${basePath}/post-internship`
      : `${basePath}/post-job`;
    navigate(targetPath, {
      state: {
        editItem: rawData,
      },
    });
  };

  const isRecruiterSelfDeleted = (item) =>
    String(item?.deletedByRole || item?.deletedBy || item?.rawJob?.deletedByRole || "")
      .trim()
      .toUpperCase() === "RECRUITER";

  const isRecheckItem = (item) => {
    const raw = String(item?.rawStatus || item?.status || "").trim().toUpperCase();
    return raw === "RECHECK" || raw === "RECHECK REQUIRED" || raw === "RECHECK / NEED IMPROVEMENT";
  };

  return (
    <>
      <RecheckOpportunitiesBanner
        recheckItems={items.filter(isRecheckItem)}
        onUpdateItem={handleEditRecheckItem}
      />
      <DeletedOpportunitiesBanner
        deletedItems={items.filter(
          (item) =>
            !isRecruiterSelfDeleted(item) &&
            (item.status === "Deleted by Admin" || item.rawStatus === "DELETED")
        )}
        onViewItem={handleViewBannerItem}
      />
      <RejectedOpportunitiesBanner
        rejectedItems={items.filter(
          (item) => item.status === "Rejected" || item.rawStatus === "REJECTED"
        )}
        onViewItem={handleViewBannerItem}
      />
    </>
  );
};

export default OpportunityModerationBanners;
