import { AlertCircle } from "lucide-react";
import OpportunityNoticeBanner from "./OpportunityNoticeBanner";

/**
 * Displays an alert banner in the Recruiter Portal when Admin has rejected
 * one or more of the recruiter's job/internship posts, including the rejection comment.
 */
const RejectedOpportunitiesBanner = ({ rejectedItems = [], onViewItem }) => (
  <OpportunityNoticeBanner
    items={rejectedItems}
    testId="rejected-opportunities-banner"
    singularHeading="1 Post Rejected by Admin"
    pluralHeading={(count) => `${count} Posts Rejected by Admin`}
    badgeLabel="Rejection Notice"
    description="Review the rejection comment provided by Admin below:"
    icon={AlertCircle}
    reasonField="rejectionReason"
    fallbackReason="Rejected by administrator."
    onViewItem={onViewItem}
  />
);

export default RejectedOpportunitiesBanner;
