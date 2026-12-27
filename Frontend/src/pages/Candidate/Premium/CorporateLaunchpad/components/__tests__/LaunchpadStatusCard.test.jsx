import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";

const getStatus = vi.hoisted(() => vi.fn());

vi.mock("../../../../../../services/candidate/corporateLaunchpadServices", () => ({
  getCorporateLaunchpadStatus: getStatus,
}));

import LaunchpadStatusCard from "../LaunchpadStatusCard";

const reply = (data) => ({ success: true, data: { data } });

const registered = (over = {}) => ({
  registered: true,
  enrollmentId: "LPE-2026-0007",
  selectedProfile: "Data Science",
  selectedCandidateType: "Student",
  status: { code: "PENDING", label: "Not Approved" },
  history: [
    { key: "registered", label: "Registered and paid the registration fee", date: "2026-12-01T10:00:00.000Z", state: "done" },
    { key: "review", label: "Reviewed by the Hireshala team", date: null, state: "current" },
    { key: "decision", label: "Approved for deployment", date: null, state: "upcoming" },
    { key: "completed", label: "Program payment completed", date: null, state: "upcoming" },
  ],
  ...over,
});

const renderCard = () => render(<LaunchpadStatusCard />);

describe("LaunchpadStatusCard", () => {
  beforeEach(() => {
    getStatus.mockReset();
  });

  afterEach(cleanup);

  it("shows the chosen profile, the status and the history of a registered candidate", async () => {
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();

    expect(await screen.findByText("Data Science")).toBeInTheDocument();
    expect(screen.getByText("Student")).toBeInTheDocument();
    expect(screen.getByText("LPE-2026-0007")).toBeInTheDocument();
    expect(screen.getByText("Not Approved")).toBeInTheDocument();
    expect(screen.getByText("Registered and paid the registration fee")).toBeInTheDocument();
    // Once as the step's date and once as "Registered on".
    expect(screen.getAllByText("01 Dec 2026")).toHaveLength(2);
    expect(screen.getByText("Program payment completed")).toBeInTheDocument();
  });

  it("lists the facts of the registration with labels", async () => {
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();

    await screen.findByText("Data Science");
    for (const label of ["Profile", "Candidate type", "Enrollment ID", "Registered on"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("leaves out a fact it does not have instead of showing a blank", async () => {
    getStatus.mockResolvedValue(
      reply(registered({ selectedProfile: null, selectedCandidateType: null, enrollmentId: null }))
    );

    renderCard();

    expect(await screen.findByText("Registered on")).toBeInTheDocument();
    for (const label of ["Profile", "Candidate type", "Enrollment ID"]) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
  });

  it("never mentions an application form, and has no link to one", async () => {
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();

    await screen.findByText("Data Science");
    expect(screen.queryByText(/application form/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("says in plain words where the registration stands", async () => {
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();

    expect(await screen.findByText("Your registration is with our team")).toBeInTheDocument();
    expect(screen.getByText("1 of 4 steps done")).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
  });

  it("shows all four steps in a single list", async () => {
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();

    await screen.findByText("Data Science");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("joins the steps with a line: green once a step is done, dashed from the step in progress", async () => {
    getStatus.mockResolvedValue(
      reply(
        registered({
          history: [
            { key: "registered", label: "Registered", date: "2026-12-01T10:00:00.000Z", state: "done" },
            { key: "review", label: "Reviewed", date: "2026-12-02T10:00:00.000Z", state: "done" },
            { key: "decision", label: "Decided", date: null, state: "current" },
            { key: "completed", label: "Completed", date: null, state: "upcoming" },
          ],
        })
      )
    );

    const { container } = renderCard();
    await screen.findByText("Registered");

    // One line per gap between steps, drawn twice (one for narrow screens, one for wide).
    const lines = Array.from(container.querySelectorAll("li > span[aria-hidden='true']"));
    expect(lines).toHaveLength(6);

    const horizontal = lines.filter((line) => line.className.includes("lg:block"));
    expect(horizontal[0].style.background).toContain("linear-gradient");
    expect(horizontal[0].style.background).not.toContain("repeating");
    expect(horizontal[1].style.background).toContain("linear-gradient");
    expect(horizontal[2].style.background).toContain("repeating-linear-gradient");
  });

  it("explains each step when it is hovered or focused, through a real button", async () => {
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();
    await screen.findByText("Data Science");

    const tooltips = screen.getAllByRole("tooltip");
    expect(tooltips).toHaveLength(4);
    tooltips.forEach((tooltip) => {
      const control = document.querySelector(`[aria-describedby="${tooltip.id}"]`);
      expect(control.tagName).toBe("BUTTON");
      expect(tooltip.textContent.length).toBeGreaterThan(10);
    });
    expect(screen.getByText("The Hireshala team looks at your registration.")).toBeInTheDocument();
    // The list items themselves are not tab stops; only the controls inside them are.
    screen.getAllByRole("listitem").forEach((item) => expect(item).not.toHaveAttribute("tabindex"));
  });

  it("copies the enrollment ID and says so", async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: "Copy enrollment ID" }));

    expect(writeText).toHaveBeenCalledWith("LPE-2026-0007");
    expect(await screen.findByRole("button", { name: "Enrollment ID copied" })).toBeInTheDocument();
  });

  it("does nothing awkward when the browser refuses to copy", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: "Copy enrollment ID" }));

    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Copy enrollment ID" })).toBeInTheDocument();
  });

  it("checks for a new decision when refresh is pressed", async () => {
    getStatus.mockResolvedValue(reply(registered()));

    renderCard();
    await screen.findByText("Not Approved");
    expect(getStatus).toHaveBeenCalledTimes(1);

    getStatus.mockResolvedValue(
      reply(registered({ status: { code: "ONGOING", label: "Approved/Payment Due" } }))
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh status" }));

    expect(await screen.findByText("Approved/Payment Due")).toBeInTheDocument();
    expect(getStatus).toHaveBeenCalledTimes(2);
  });

  it("headlines an approval and a rejection differently, without inventing a reason", async () => {
    getStatus.mockResolvedValue(
      reply(registered({ status: { code: "ONGOING", label: "Approved/Payment Due" } }))
    );
    const approved = renderCard();
    expect(await screen.findByText("You are approved")).toBeInTheDocument();
    approved.unmount();

    getStatus.mockResolvedValue(reply(registered({ status: { code: "REJECTED", label: "Rejected" } })));
    renderCard();
    expect(await screen.findByText("Your registration was not approved")).toBeInTheDocument();
  });

  it("shows the approved status once the team has approved", async () => {
    getStatus.mockResolvedValue(
      reply(registered({ status: { code: "ONGOING", label: "Approved/Payment Due" } }))
    );

    renderCard();

    expect(await screen.findByText("Approved/Payment Due")).toBeInTheDocument();
  });

  it("shows the Onboarded status and headline when enrollment is onboarded", async () => {
    getStatus.mockResolvedValue(
      reply(registered({ status: { code: "ONBOARDED", label: "Onboarded" } }))
    );

    renderCard();

    expect(await screen.findByText("Onboarded")).toBeInTheDocument();
    expect(screen.getByText("You have been onboarded")).toBeInTheDocument();
  });

  it("shows a rejection plainly", async () => {
    getStatus.mockResolvedValue(
      reply(
        registered({
          status: { code: "REJECTED", label: "Rejected" },
          history: [
            { key: "registered", label: "Registered and paid the registration fee", date: null, state: "done" },
            { key: "decision", label: "Application not approved", date: "2026-12-04T09:00:00.000Z", state: "rejected" },
          ],
        })
      )
    );

    renderCard();

    expect(await screen.findByText("Rejected")).toBeInTheDocument();
    expect(screen.getByText("Application not approved")).toBeInTheDocument();
    expect(screen.getByText("04 Dec 2026")).toBeInTheDocument();
  });

  it("displays the rejection reason beside the Rejected capsule when provided", async () => {
    getStatus.mockResolvedValue(
      reply(
        registered({
          status: { code: "REJECTED", label: "Rejected" },
          rejectionReason: "Incomplete portfolio link",
          history: [
            { key: "registered", label: "Registered and paid the registration fee", date: null, state: "done" },
            { key: "decision", label: "Application not approved", date: "2026-12-04T09:00:00.000Z", state: "rejected" },
          ],
        })
      )
    );

    renderCard();

    expect(await screen.findByText("Rejected")).toBeInTheDocument();
    expect(screen.getByText("Reason: Incomplete portfolio link")).toBeInTheDocument();
  });

  it("renders nothing for someone who has not registered", async () => {
    getStatus.mockResolvedValue(reply({ registered: false }));

    const { container } = renderCard();

    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when the status cannot be loaded", async () => {
    getStatus.mockResolvedValue({ success: false, data: null });

    const { container } = renderCard();

    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing if the request throws", async () => {
    getStatus.mockRejectedValue(new Error("offline"));

    const { container } = renderCard();

    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
