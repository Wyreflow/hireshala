import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import CandidateNotificationDrawer from "../../../Candidate/Notifications/components/NotificationDrawer";
import ListingsTable from "../../PostOpportunity/ListingsTable";
import OpportunityCard from "../../Dashboard/component/OpportunityCard";
import RejectedOpportunitiesBanner from "../../common/RejectedOpportunitiesBanner";
import OpportunityModerationBanners from "../../common/OpportunityModerationBanners";
import JobDetails from "../../Jobs/JobDetails/JobDetails";

vi.mock("../../../../hooks/useCandidateProfile", () => ({
  useCandidateProfile: () => ({ profile: { firstName: "Asha" }, isLoading: false }),
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-display">{`${location.pathname}${location.search}`}</div>;
}

describe("Recruiter Rejection Notification & Reason Display Flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders OPPORTUNITY_REJECTED and OPPORTUNITY_DELETED notifications with comment and navigates to target listing", async () => {
    const fetchNotificationsFn = vi.fn().mockResolvedValue({
      success: true,
      data: {
        data: {
          notifications: [
            {
              _id: "507f1f77bcf86cd799439010",
              type: "OPPORTUNITY_APPROVED",
              title: "Job post approved by Admin",
              message: "Your job post is now live.",
              isRead: false,
              createdAt: new Date().toISOString(),
              metadata: {
                opportunityId: "job-10",
                opportunityType: "JOB",
              },
            },
            {
              _id: "507f1f77bcf86cd799439011",
              type: "OPPORTUNITY_REJECTED",
              title: "Job Rejected",
              message: "Your job post requires updates.",
              isRead: false,
              createdAt: new Date().toISOString(),
              metadata: {
                opportunityId: "job-42",
                opportunityType: "JOB",
                rejectionReason: "Salary range must be clearly specified",
              },
            },
            {
              _id: "507f1f77bcf86cd799439012",
              type: "OPPORTUNITY_DELETED",
              title: "Internship Deleted",
              message: "Your internship post was removed.",
              isRead: true,
              createdAt: new Date().toISOString(),
              metadata: {
                opportunityId: "int-99",
                opportunityType: "INTERNSHIP",
                deletionReason: "Duplicate listing",
              },
            },
            {
              _id: "507f1f77bcf86cd799439013",
              type: "OPPORTUNITY_RECHECK",
              title: "Job needs improvement",
              message: "Admin asked for a few updates before approval.",
              isRead: false,
              createdAt: new Date().toISOString(),
              metadata: {
                opportunityId: "job-77",
                opportunityType: "JOB",
                recheckReason: "Clarify stipend and role responsibilities",
              },
            },
          ],
          pagination: { total: 4 },
        },
      },
    });
    const fetchUnreadCountFn = vi.fn().mockResolvedValue({
      success: true,
      data: { data: { unreadCount: 2 } },
    });
    const markAsReadFn = vi.fn().mockResolvedValue({ success: true });
    const onClose = vi.fn();

    render(
      <MemoryRouter initialEntries={["/recruiter/dashboard"]}>
        <LocationProbe />
        <CandidateNotificationDrawer
          isOpen
          onClose={onClose}
          isApiDriven
          fetchNotificationsFn={fetchNotificationsFn}
          fetchUnreadCountFn={fetchUnreadCountFn}
          markAsReadFn={markAsReadFn}
          markAllAsReadFn={vi.fn()}
          fetchProfileFn={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText("Job post approved by Admin")).toBeInTheDocument();
    expect(screen.getByTestId("notification-icon-approved")).toBeInTheDocument();
    expect(screen.getByText("Approved")).toBeInTheDocument();

    expect(screen.getByText("Job Rejected")).toBeInTheDocument();
    expect(screen.getByText("Your job post requires updates.")).toBeInTheDocument();
    expect(screen.getByText(/Salary range must be clearly specified/)).toBeInTheDocument();
    expect(screen.getByTestId("notification-icon-rejected")).toBeInTheDocument();
    expect(screen.getByTestId("notification-icon-deleted")).toBeInTheDocument();
    expect(screen.getByText("Rejected")).toBeInTheDocument();
    expect(screen.getByText("Deleted")).toBeInTheDocument();
    expect(screen.getByText(/Duplicate listing/)).toBeInTheDocument();
    expect(screen.getByTestId("notification-icon-recheck")).toBeInTheDocument();
    expect(screen.getByText("Recheck")).toBeInTheDocument();
    expect(screen.getByText(/Clarify stipend and role responsibilities/)).toBeInTheDocument();

    const routeAssertions = [
      ["Job post approved by Admin", "507f1f77bcf86cd799439010", "/recruiter/jobs/details?id=job-10", false],
      ["Job needs improvement", "507f1f77bcf86cd799439013", "/recruiter/jobs/details?id=job-77", false],
      ["Job Rejected", "507f1f77bcf86cd799439011", "/recruiter/jobs/details?id=job-42", true],
      ["Internship Deleted", null, "/recruiter/internships/details?id=int-99", false],
    ];

    for (const [title, readId, expectedPath, checkClose] of routeAssertions) {
      fireEvent.click(screen.getByText(title));
      await waitFor(() => {
        if (readId) expect(markAsReadFn).toHaveBeenCalledWith(readId);
        if (checkClose) expect(onClose).toHaveBeenCalled();
        expect(screen.getByTestId("location-display").textContent).toBe(expectedPath);
      });
    }
  });

  const renderModerationUi = ({ banner, listings, cardItem, detailsProps }) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: "/recruiter/jobs/details" }]}>
        {banner}
        <ListingsTable listings={listings} />
        <OpportunityCard item={cardItem} />
        <Routes>
          <Route path="/recruiter/jobs/details" element={<JobDetails jobDetails={detailsProps} />} />
        </Routes>
      </MemoryRouter>
    );

  const makeListing = (id, jobTitle, status, rawStatus, reasonKey, reason) => ({
    id, _id: id, jobTitle, status, rawStatus, [reasonKey]: reason,
    location: "Remote", mode: "REMOTE", openings: 2, applicationsCount: 0,
    rawJob: { _id: id, status: rawStatus, [reasonKey]: reason },
  });

  const makeCard = (id, title, status, rawStatus, reasonKey, reason) => ({
    id, title, type: "Internship", isInternship: true, status, rawStatus, [reasonKey]: reason,
  });

  it("displays rejectionReason in ListingsTable, OpportunityCard, RejectedOpportunitiesBanner, and JobDetails", () => {
    renderModerationUi({
      banner: (
        <RejectedOpportunitiesBanner
          rejectedItems={[{ id: "job-rej-1", jobTitle: "Backend Developer", isInternship: false, rejectionReason: "Compensation range missing" }]}
          onViewItem={vi.fn()}
        />
      ),
      listings: [makeListing("job-rej-1", "Backend Developer", "Rejected", "REJECTED", "rejectionReason", "Compensation range missing")],
      cardItem: makeCard("int-rej-1", "Design Intern", "Rejected", "REJECTED", "rejectionReason", "Portfolio link required in description"),
      detailsProps: { title: "Backend Developer", status: "REJECTED", rejectionReason: "Detailed compensation missing" },
    });

    expect(screen.getByTestId("rejected-opportunities-banner")).toHaveTextContent(
      "Compensation range missing"
    );
    expect(screen.getAllByText(/Compensation range missing/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Portfolio link required in description/)).toBeInTheDocument();
    expect(screen.getByTestId("recruiter-rejection-reason-banner")).toHaveTextContent(
      "Detailed compensation missing"
    );
  });

  it("displays RECHECK status and yellow reason indicators in ListingsTable, OpportunityCard, and JobDetails", () => {
    renderModerationUi({
      banner: (
        <OpportunityModerationBanners
          items={[{ id: "job-rec-1", jobTitle: "Platform Engineer", isInternship: false, status: "Recheck", rawStatus: "RECHECK", recheckReason: "Specify salary band and shift timings" }]}
        />
      ),
      listings: [makeListing("job-rec-1", "Platform Engineer", "Recheck", "RECHECK", "recheckReason", "Specify salary band and shift timings")],
      cardItem: makeCard("int-rec-1", "Data Intern", "Recheck", "RECHECK", "recheckReason", "Add project deliverables"),
      detailsProps: { title: "Platform Engineer", status: "RECHECK", recheckReason: "Detailed salary band missing" },
    });

    expect(screen.getByTestId("recheck-opportunities-banner")).toHaveTextContent(
      "Specify salary band and shift timings"
    );
    expect(screen.getAllByText(/Specify salary band and shift timings/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Recheck/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Add project deliverables/)).toBeInTheDocument();
    expect(screen.getByTestId("recruiter-recheck-reason-banner")).toHaveTextContent(
      "Detailed salary band missing"
    );
    expect(screen.getByTestId("recruiter-recheck-reason-banner").className).toContain("bg-amber-50");
  });
});
