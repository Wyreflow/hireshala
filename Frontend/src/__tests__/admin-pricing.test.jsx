import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("react-hot-toast", () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../services/programPricing.service", () => ({
  getAdminPricingModels: vi.fn(),
  updateAdminPricingModel: vi.fn(),
  getPublicProgramPricing: vi.fn().mockResolvedValue({ success: true, data: [] }),
}));
vi.mock("../pages/admin/PricingManagement/components/PricingCard", () => ({
  default: ({ data, onEdit, onToggle }) => (
    <div data-testid={`card-${data.id}`}>
      <span>{data.title}</span>
      <button onClick={() => onEdit(data)}>edit {data.id}</button>
      <button onClick={() => onToggle(data.id)}>toggle {data.id}</button>
    </div>
  ),
}));


import PricingControls from "../pages/admin/PricingManagement/PricingManagement";
import EditPricingModal from "../pages/admin/PricingManagement/components/EditPricingModal";
import { initialPricingData, SECTION_FIELD_CONFIG } from "../pages/admin/PricingManagement/data/pricingControlsData";
import { getAdminPricingModels, updateAdminPricingModel } from "../services/programPricing.service";
import toast from "react-hot-toast";

const models = [
  {
    _id: "int-1",
    key: "INTERNSHIP_PROGRAM",
    name: "Premium Internship",
    price: 15000,
    selectionTimeline: 100,
    description: "Internship details",
    disabledDescription: "Closed",
    isActive: true,
  },
  {
    _id: "corp-1",
    key: "CAREER_LAUNCHPAD",
    name: "Career Launchpad",
    price: 120000,
    programDuration: 12,
    registrationCharge: 1000,
    candidateWaitlist: 500,
    deploymentCommitment: 60,
    description: "Launchpad details",
    disabledDescription: "Paused",
    isActive: false,
  },
  { _id: "ignored", key: "UNKNOWN", name: "Ignore me", isActive: true },
];

describe("pricingControlsData", () => {
  it("contains every section used by the pricing UI", () => {
    expect(initialPricingData.internshipProgram.section).toBe("candidate");
    expect(initialPricingData.corporateLaunchpad.registrationCharge).toBe(0);
    expect(SECTION_FIELD_CONFIG.paidJobPost.some((field) => field.type === "select")).toBe(true);
    expect(SECTION_FIELD_CONFIG.corporateLaunchpad.length).toBeGreaterThan(5);
  });
});

describe("PricingControls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    getAdminPricingModels.mockResolvedValue(models);
  });

  it("shows loading then maps API records into recruiter/candidate cards", async () => {
    const { container } = render(<PricingControls />);
    expect(screen.getByText("Loading pricing settings...")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Candidate programs & services")).toBeInTheDocument());
    expect(screen.getByTestId("card-internshipProgram")).toHaveTextContent("Premium Internship");
    expect(screen.getByTestId("card-corporateLaunchpad")).toHaveTextContent("Career Launchpad");
    expect(container).toHaveTextContent("2 sections");
  });

  it("keeps default pricing sections visible when server loading fails", async () => {
  getAdminPricingModels.mockRejectedValueOnce(new Error("offline"));

  render(<PricingControls />);

  await waitFor(() => {
    expect(
      screen.queryByText("Loading pricing settings...")
    ).not.toBeInTheDocument();
  });

  expect(
    screen.getByText("Candidate programs & services")
  ).toBeInTheDocument();
});

  it("opens edit modal and saves an API-backed program", async () => {
  render(<PricingControls />);

  await waitFor(() => {
    expect(screen.getByTestId("card-internshipProgram")).toBeInTheDocument();
  });

  fireEvent.click(
    screen.getByRole("button", { name: "edit internshipProgram" })
  );
  fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));

  const programNameInput = screen.getByDisplayValue("Premium Internship");

  fireEvent.change(programNameInput, {
    target: { value: "Premium Internship Updated" },
  });

  updateAdminPricingModel.mockResolvedValueOnce({});

  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => {
    expect(updateAdminPricingModel).toHaveBeenCalledWith(
      "int-1",
      expect.objectContaining({
        name: "Premium Internship Updated",
      })
    );
  });

  expect(
    screen.queryByRole("button", { name: "Save section" })
  ).not.toBeInTheDocument();
});

  it("retains a saved timeline when reopened and after loading pricing again", async () => {
    const openEditor = async () => {
      fireEvent.click(await screen.findByRole("button", { name: "edit internshipProgram" }));
      fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));
    };
    updateAdminPricingModel.mockImplementationOnce(async (_, payload) => {
      getAdminPricingModels.mockResolvedValueOnce([{ ...models[0], ...payload }, models[1]]);
    });
    const view = render(<PricingControls />);
    await openEditor();
    fireEvent.change(screen.getByDisplayValue("100"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save" })).toBeNull());
    expect(updateAdminPricingModel).toHaveBeenCalledWith(
      "int-1", expect.objectContaining({ selectionTimeline: 20, price: 15000 })
    );
    await openEditor();
    expect(screen.getByDisplayValue("20")).toBeInTheDocument();
    view.unmount();
    render(<PricingControls />);
    await openEditor();
    expect(screen.getByDisplayValue("20")).toBeInTheDocument();
  });

  it("uses the same JOB_POSTING record as the dashboard when both pricing keys exist", async () => {
    getAdminPricingModels.mockResolvedValue([
      {
        _id: "paid-job-post-id",
        key: "PAID_JOB_POST",
        name: "Paid Job Post",
        price: 2999,
        applicationsPerJob: 1000,
        visibilityDuration: 30,
        isActive: true,
      },
      {
        _id: "job-posting-id",
        key: "JOB_POSTING",
        name: "Job Posting",
        price: 299,
        applicationsPerJob: 5000,
        visibilityDuration: 30,
        isActive: true,
      },
    ]);
    updateAdminPricingModel.mockResolvedValueOnce({});

    render(<PricingControls />);
    await waitFor(() => screen.getByTestId("card-paidJobPost"));
    fireEvent.click(screen.getByRole("button", { name: "edit paidJobPost" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));

    expect(screen.getByDisplayValue("299")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(updateAdminPricingModel).toHaveBeenCalledWith(
        "job-posting-id",
        expect.objectContaining({ price: 299 })
      )
    );
  });

  it("saves the Internship Program without sending profiles, even when the server has some", async () => {
    getAdminPricingModels.mockResolvedValue([
      { ...models[0], profiles: [{ profileName: "Cyber Security", locationAndWorkmode: "Remote", description: "x" }] },
      models[1],
    ]);
    updateAdminPricingModel.mockResolvedValueOnce({});

    render(<PricingControls />);
    await waitFor(() => screen.getByTestId("card-internshipProgram"));
    fireEvent.click(screen.getByRole("button", { name: "edit internshipProgram" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));
    expect(screen.queryByDisplayValue("Cyber Security")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(updateAdminPricingModel).toHaveBeenCalled());
    expect(updateAdminPricingModel.mock.calls[0][1]).not.toHaveProperty("profiles");
  });

  it("toggles API-backed availability and handles a missing pricing id", async () => {
    const first = render(<PricingControls />);
    await waitFor(() => screen.getByTestId("card-corporateLaunchpad"));
    updateAdminPricingModel.mockResolvedValueOnce({});
    fireEvent.click(screen.getByRole("button", { name: "toggle corporateLaunchpad" }));
    fireEvent.click(await screen.findByRole("button", { name: "Enable" }));
    await waitFor(() => expect(updateAdminPricingModel).toHaveBeenCalledWith("corp-1", { isActive: true }));

    first.unmount();
    const saved = JSON.stringify({ ...initialPricingData, internshipProgram: { ...initialPricingData.internshipProgram, title: "No Id" } });
    localStorage.setItem("hireshala_pricing_controls", saved);
    getAdminPricingModels.mockResolvedValueOnce([]);
    const { unmount } = render(<PricingControls />);
    await waitFor(() => screen.getByTestId("card-internshipProgram"));
    fireEvent.click(screen.getByRole("button", { name: "toggle internshipProgram" }));
    unmount();
  });
});

describe("EditPricingModal", () => {
  const section = { ...initialPricingData.paidJobPost };

  it("renders dynamic fields and converts number/currency/select input values", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<EditPricingModal section={section} isOpen onClose={onClose} onSave={onSave} />);
    expect(screen.getByText("Price per job (₹)")).toBeInTheDocument();
    const inputs = screen.getAllByRole("spinbutton");
    fireEvent.change(inputs[0], { target: { value: "4999" } });
    fireEvent.change(inputs[1], { target: { value: "" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Unlimited" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ pricePerJob: 4999, applicationsPerJob: "", applicationCapacity: "Unlimited" })));
    expect(onClose).toHaveBeenCalled();
  });


  it("covers textarea, text and help-text fields", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<EditPricingModal section={{ ...initialPricingData.internshipProgram, isAvailable: true, programAmount: 5000, selectionTimeline: 100, programName: "Internship", description: "Details" }} isOpen onClose={vi.fn()} onSave={onSave} />);
    const textboxes = screen.getAllByRole("textbox");
    expect(textboxes.length).toBeGreaterThanOrEqual(2);
    fireEvent.change(textboxes[0], { target: { value: "New program" } });
    fireEvent.change(textboxes[1], { target: { value: "New details" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ programName: "New program", description: "New details" })));

    render(<EditPricingModal section={initialPricingData.freeJobPost} isOpen onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByText("How long the job post remains visible.")).toBeInTheDocument();
  });

  it("covers career-support plan inputs and disabled-state message", () => {
    const career = { ...initialPricingData.careerSupport };
    render(<EditPricingModal section={career} isOpen onClose={vi.fn()} onSave={vi.fn()} />);
    const prices = screen.getAllByRole("spinbutton");
    fireEvent.change(prices[0], { target: { value: "0" } });
    fireEvent.click(screen.getByRole("switch"));
    expect(screen.getByText(/Service is disabled and hidden/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/message shown to candidates/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/message shown to candidates/i), { target: { value: "Temporarily unavailable" } });
    expect(screen.getByDisplayValue("Temporarily unavailable")).toBeInTheDocument();
  });

  it("renders nothing for a closed modal and supports cancel", () => {
    const { rerender } = render(<EditPricingModal section={section} isOpen={false} onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.queryByText("Price per job (₹)")).not.toBeInTheDocument();
    const onClose = vi.fn();
    rerender(<EditPricingModal section={section} isOpen onClose={onClose} onSave={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });

  it.each([1, 20, 30, 50, 99, 100])("saves a %i-day internship timeline", (days) => {
    const onSave = vi.fn();
    const section = { ...initialPricingData.internshipProgram, isAvailable: true };
    const { container } = render(
      <EditPricingModal section={section} isOpen onClose={vi.fn()} onSave={onSave} />
    );
    const input = container.querySelector('input[min="1"]');
    fireEvent.change(input, { target: { value: String(days) } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(Number(onSave.mock.calls[0][0].selectionTimeline)).toBe(days);
  });

  it.each([0, -1, 1.5, "", "abc"])("rejects invalid internship timeline %s", (selectionTimeline) => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
      <EditPricingModal
        section={{
          ...initialPricingData.internshipProgram,
          isAvailable: true,
          selectionTimeline,
        }}
        isOpen
        onClose={onClose}
        onSave={onSave}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(toast.error).toHaveBeenCalledWith(
      "Enter a whole number of days greater than zero."
    );
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([30, 60, 120, 365, 1000])(
    "saves any positive whole-number Corporate Launchpad deployment commitment (%i days) without a fixed max",
    async (days) => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();
      const launchpadSection = {
        ...initialPricingData.corporateLaunchpad,
        isAvailable: true,
        totalAmount: 120000,
        programDuration: 12,
      };
      render(
        <EditPricingModal section={launchpadSection} isOpen onClose={onClose} onSave={onSave} />
      );

      const spinbuttons = screen.getAllByRole("spinbutton");
      const commitmentInput = spinbuttons.find((el) => el.value === "60");
      expect(commitmentInput).toBeTruthy();

      fireEvent.change(commitmentInput, { target: { value: String(days) } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith(
          expect.objectContaining({ deploymentCommitment: days })
        );
        expect(onClose).toHaveBeenCalled();
      });
    }
  );

  it.each([0, -1, -30, 1.5, ""])(
    "rejects invalid Corporate Launchpad deployment commitment (%s)",
    (deploymentCommitment) => {
      const onSave = vi.fn();
      const onClose = vi.fn();
      render(
        <EditPricingModal
          section={{
            ...initialPricingData.corporateLaunchpad,
            isAvailable: true,
            totalAmount: 120000,
            programDuration: 12,
            deploymentCommitment,
          }}
          isOpen
          onClose={onClose}
          onSave={onSave}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(toast.error).toHaveBeenCalledWith(
        "Enter a whole number of days greater than zero."
      );
      expect(onSave).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    }
  );

  it("saves internship discounted price and duration days and shows crossed-out actual price in preview", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <EditPricingModal
        section={{
          ...initialPricingData.internshipProgram,
          isAvailable: true,
          programAmount: 5000,
          selectionTimeline: 34,
        }}
        isOpen
        onClose={onClose}
        onSave={onSave}
      />
    );

    const spinbuttons = screen.getAllByRole("spinbutton");
    // [0]=Actual amount, [1]=Selection timeline, [2]=Discounted amount, [3]=Discount duration
    fireEvent.change(spinbuttons[2], { target: { value: "3000" } });
    fireEvent.change(spinbuttons[3], { target: { value: "7" } });

    expect(screen.getByText("₹3,000", { selector: "span.tabular-nums" })).toBeInTheDocument();
    expect(screen.getByText("₹5,000", { selector: "span.line-through" })).toBeInTheDocument();
    expect(screen.getByText("40% OFF")).toBeInTheDocument();
    expect(screen.getByText("7 days, then ₹5,000")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          programAmount: 5000,
          discountedAmount: 3000,
          discountDurationDays: 7,
        })
      );
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("rejects invalid internship discount combinations", () => {
    const onSave = vi.fn();
    render(
      <EditPricingModal
        section={{
          ...initialPricingData.internshipProgram,
          isAvailable: true,
          programAmount: 3000,
          discountedAmount: 3500,
          discountDurationDays: 7,
          selectionTimeline: 34,
        }}
        isOpen
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(toast.error).toHaveBeenCalledWith(
      "Discounted amount must be less than actual amount."
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows remaining days left for an active saved discount in EditPricingModal", () => {
    const futureExpiry = new Date(Date.now() + 4 * 86_400_000).toISOString();
    render(
      <EditPricingModal
        section={{
          ...initialPricingData.internshipProgram,
          isAvailable: true,
          programAmount: 5000,
          discountedAmount: 3000,
          discountDurationDays: 7,
          discountExpiresAt: futureExpiry,
          discountDaysLeft: 4,
          selectionTimeline: 34,
        }}
        isOpen
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    expect(screen.getByText(/4 days left/i)).toBeInTheDocument();
  });
});
