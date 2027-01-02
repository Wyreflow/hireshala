import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import ViewHrModal from "../../PremiumJobsHrRecruiter/components/ViewHrModal";
import OpportunityDetailModal from "../components/OpportunityDetailModal";

describe("premium opportunity details", () => {
  it("shows the premium opportunity ID in the HR job list and view modal", () => {
    render(
      <ViewHrModal
        isOpen
        onClose={vi.fn()}
        hr={{
          name: "Ananya Sharma",
          hrId: "HSMR01",
          postedJobs: [
            {
              id: "mongo-job-id",
              jobId: "HSPO2",
              jobTitle: "Frontend Engineer",
              companyName: "Acme",
              category: "Fresher jobs",
              jobStatus: "Active",
            },
          ],
        }}
      />
    );

    expect(screen.getByText("HSPO2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    expect(screen.getAllByText("HSPO2")).toHaveLength(3);
  });

  it("renders opportunity descriptions as plain text", () => {
    render(
      <OpportunityDetailModal
        isOpen
        onClose={vi.fn()}
        opportunity={{
          profile: "Frontend Engineer",
          jobId: "HSPO2",
          description:
            "<p>Build &amp; maintain interfaces</p><ul><li>Ship features</li></ul>",
        }}
      />
    );

    expect(screen.getByText(/Build & maintain interfaces/)).toBeInTheDocument();
    expect(screen.getByText(/Ship features/)).toBeInTheDocument();
    expect(screen.queryByText(/<\/?p>/)).not.toBeInTheDocument();
  });
});
