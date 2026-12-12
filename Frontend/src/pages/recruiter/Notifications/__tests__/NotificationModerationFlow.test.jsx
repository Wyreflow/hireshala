import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import CandidateNotificationDrawer from "../../../Candidate/Notifications/components/NotificationDrawer";
import ListingsTable from "../../PostOpportunity/ListingsTable";
import OpportunityCard from "../../Dashboard/component/OpportunityCard";
import RejectedOpportunitiesBanner from "../../common/RejectedOpportunitiesBanner";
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
          ],
          pagination: { total: 3 },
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

    fireEvent.click(screen.getByText("Job post approved by Admin"));

    await waitFor(() => {
      expect(markAsReadFn).toHaveBeenCalledWith("507f1f77bcf86cd799439010");
      expect(screen.getByTestId("location-display").textContent).toBe(
        "/recruiter/jobs/details?id=job-10"
      );
    });

    fireEvent.click(screen.getByText("Job Rejected"));

    await waitFor(() => {
      expect(markAsReadFn).toHaveBeenCalledWith("507f1f77bcf86cd799439011");
      expect(onClose).toHaveBeenCalled();
      expect(screen.getByTestId("location-display").textContent).toBe(
        "/recruiter/jobs/details?id=job-42"
      );
    });

    fireEvent.click(screen.getByText("Internship Deleted"));

    await waitFor(() => {
      expect(screen.getByTestId("location-display").textContent).toBe(
        "/recruiter/internships/details?id=int-99"
      );
    });
  });

  it("displays rejectionReason in ListingsTable, OpportunityCard, RejectedOpportunitiesBanner, and JobDetails", () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/recruiter/jobs/details" }]}>
        <RejectedOpportunitiesBanner
          rejectedItems={[
            {
              id: "job-rej-1",
              jobTitle: "Backend Developer",
              isInternship: false,
              rejectionReason: "Compensation range missing",
            },
          ]}
          onViewItem={vi.fn()}
        />
        <ListingsTable
          listings={[
            {
              id: "job-rej-1",
              _id: "job-rej-1",
              jobTitle: "Backend Developer",
              status: "Rejected",
              rawStatus: "REJECTED",
              rejectionReason: "Compensation range missing",
              location: "Remote",
              mode: "REMOTE",
              openings: 2,
              applicationsCount: 0,
              rawJob: {
                _id: "job-rej-1",
                status: "REJECTED",
                rejectionReason: "Compensation range missing",
              },
            },
          ]}
        />
        <OpportunityCard
          item={{
            id: "int-rej-1",
            title: "Design Intern",
            type: "Internship",
            isInternship: true,
            status: "Rejected",
            rawStatus: "REJECTED",
            rejectionReason: "Portfolio link required in description",
          }}
        />
        <Routes>
          <Route
            path="/recruiter/jobs/details"
            element={
              <JobDetails
                jobDetails={{
                  title: "Backend Developer",
                  status: "REJECTED",
                  rejectionReason: "Detailed compensation missing",
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByTestId("rejected-opportunities-banner")).toHaveTextContent(
      "Compensation range missing"
    );
    expect(screen.getAllByText(/Compensation range missing/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Portfolio link required in description/)).toBeInTheDocument();
    expect(screen.getByTestId("recruiter-rejection-reason-banner")).toHaveTextContent(
      "Detailed compensation missing"
    );
  });
});
