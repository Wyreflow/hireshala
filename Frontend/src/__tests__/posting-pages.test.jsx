import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../hooks/usePostingQuota", () => ({
  default: () => ({ total: 5, used: 1, remaining: 4, paidPrice: "₹2,999" }),
}));

vi.mock("../hooks/useProgramPricing", () => ({
  default: () => ({
    freeJobPost: { jobPostsPerMonth: 5 },
    paidJobPost: { price: 2999 },
  }),
}));

vi.mock("../services/recruiter/recruiter-job", () => ({
  getRecruiterJobCategories: vi.fn().mockResolvedValue({ success: true, data: [] }),
  getJobOpportunityById: vi.fn().mockResolvedValue({ success: true, data: {} }),
  saveJobOpportunity: vi.fn().mockResolvedValue({ success: true, data: {} }),
}));

vi.mock("../services/recruiter/recruiter-internship", () => ({
  getInternshipOpportunityById: vi.fn().mockResolvedValue({ success: true, data: {} }),
  saveInternshipOpportunity: vi.fn().mockResolvedValue({ success: true, data: {} }),
}));

vi.mock("../pages/recruiter/Navbar/RecruiterNavbar", () => ({
  default: () => <div>Navbar</div>,
}));

import PostJob from "../pages/recruiter/PostOpportunity/PostJob";
import PostInternship from "../pages/recruiter/PostOpportunity/PostInternship";

describe("PostJob and PostInternship pages", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders PostJob page and handles draft button click", async () => {
    render(
      <MemoryRouter>
        <PostJob />
      </MemoryRouter>
    );
    expect(screen.getByText("Fill in the details to start finding the best talent")).toBeInTheDocument();
    const draftBtn = screen.getByRole("button", { name: /save as draft/i });
    fireEvent.click(draftBtn);
    const form = document.querySelector("#post-job-form");
    fireEvent.submit(form);
  });

  it("renders PostInternship page and handles draft button click", async () => {
    render(
      <MemoryRouter>
        <PostInternship />
      </MemoryRouter>
    );
    expect(screen.getByText("Share your internship and connect with the right talent")).toBeInTheDocument();
    const draftBtn = screen.getByRole("button", { name: /save as draft/i });
    fireEvent.click(draftBtn);
    const form = document.querySelector("#post-internship-form");
    fireEvent.submit(form);
  });
});
