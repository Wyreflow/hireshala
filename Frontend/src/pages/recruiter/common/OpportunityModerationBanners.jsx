import { useNavigate } from "react-router-dom";
import DeletedOpportunitiesBanner from "./DeletedOpportunitiesBanner";
import RejectedOpportunitiesBanner from "./RejectedOpportunitiesBanner";

/**
 * Combined notice wrapper rendering admin-deleted and admin-rejected post banners
 * and navigating to the matching job or internship detail page when clicked.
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

  return (
    <>
      <DeletedOpportunitiesBanner
        deletedItems={items.filter(
          (item) => item.status === "Deleted by Admin" || item.rawStatus === "DELETED"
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
