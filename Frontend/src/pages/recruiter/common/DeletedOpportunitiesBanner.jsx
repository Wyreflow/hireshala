import { Trash2 } from "lucide-react";
import OpportunityNoticeBanner from "./OpportunityNoticeBanner";

/**
 * Displays a prominent alert banner in the Recruiter Portal when Admin has
 * deleted one or more of the recruiter's job/internship posts, including the reason.
 */
const DeletedOpportunitiesBanner = ({ deletedItems = [], onViewItem }) => (
  <OpportunityNoticeBanner
    items={deletedItems}
    testId="deleted-opportunities-banner"
    singularHeading="1 Post Deleted by Admin"
    pluralHeading={(count) => `${count} Posts Deleted by Admin`}
    badgeLabel="Action Notice"
    description="Removed from candidate listings. Review the reason provided by Admin below:"
    icon={Trash2}
    reasonField="deletionReason"
    fallbackReason="Removed by administrator."
    onViewItem={onViewItem}
  />
);

export default DeletedOpportunitiesBanner;
