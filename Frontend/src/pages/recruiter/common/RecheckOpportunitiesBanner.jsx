import { AlertTriangle } from "lucide-react";
import OpportunityNoticeBanner from "./OpportunityNoticeBanner";

/**
 * Displays an alert banner in the Recruiter Portal when Admin sends
 * one or more job/internship posts back for recheck, with the reason and Update & Resubmit action.
 */
const RecheckOpportunitiesBanner = ({ recheckItems = [], onUpdateItem }) => (
  <OpportunityNoticeBanner
    items={recheckItems}
    testId="recheck-opportunities-banner"
    singularHeading="1 Post Requires Recheck"
    pluralHeading={(count) => `${count} Posts Require Recheck`}
    badgeLabel="RECHECK REQUIRED"
    description="Review Admin's feedback below and click Update & Resubmit to correct and send back for verification:"
    icon={AlertTriangle}
    reasonField="recheckReason"
    fallbackReason="Needs improvement before approval."
    tone="amber"
    actionLabel="Update & Resubmit"
    onViewItem={onUpdateItem}
  />
);

export default RecheckOpportunitiesBanner;
