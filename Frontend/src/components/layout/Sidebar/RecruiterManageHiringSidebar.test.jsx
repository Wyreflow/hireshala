import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RecruiterManageHiringSidebar from "./RecruiterManageHiringSidebar";
import RecruiterSidebar from "./RecruiterSidebar";

describe("RecruiterManageHiringSidebar", () => {
  it("shows Premium-HR-Recruiter instead of Navigation in desktop and mobile headers", () => {
    const onToggleCollapse = vi.fn();
    const closeSidebar = vi.fn();

    render(
      <MemoryRouter initialEntries={["/premium-hr-recruiter/dashboard"]}>
        <RecruiterManageHiringSidebar
          isCollapsed={false}
          onToggleCollapse={onToggleCollapse}
          closeSidebar={closeSidebar}
        />
      </MemoryRouter>
    );

    expect(screen.getAllByText("Premium-HR-Recruiter")).toHaveLength(2);
    expect(screen.queryByText("Navigation")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Close sidebar menu" }));
    expect(closeSidebar).toHaveBeenCalledTimes(1);
  });

  it("hides the label when collapsed", () => {
    render(
      <MemoryRouter initialEntries={["/premium-hr-recruiter/jobs"]}>
        <RecruiterManageHiringSidebar isCollapsed onToggleCollapse={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.queryByText("Premium-HR-Recruiter")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });

  it("hides Applications in both Managed Hiring sidebar and standard Recruiter sidebar", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/premium-hr-recruiter/dashboard"]}>
        <RecruiterManageHiringSidebar isCollapsed={false} onToggleCollapse={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.queryByRole("link", { name: "Applications" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Jobs & Internships" })).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter initialEntries={["/recruiter/jobs"]}>
        <RecruiterSidebar isCollapsed={false} onToggleCollapse={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.queryByRole("link", { name: "Applications" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Jobs & Internships" })).toBeInTheDocument();
  });
});
