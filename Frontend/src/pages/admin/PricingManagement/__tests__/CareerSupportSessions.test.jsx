import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  getModels: vi.fn(),
  updateModel: vi.fn(),
  announce: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../../../../services/programPricing.service", () => ({
  getAdminPricingModels: mocks.getModels,
  updateAdminPricingModel: mocks.updateModel,
}));
vi.mock("../../../../hooks/useProgramPricing", () => ({
  announceProgramPricingChange: mocks.announce,
}));
vi.mock("react-hot-toast", () => ({
  default: { success: mocks.toastSuccess, error: mocks.toastError },
}));

import PricingManagement from "../PricingManagement";
import EditPricingModal from "../components/EditPricingModal";
import PricingCard from "../components/PricingCard";

const plans = (sessions = {}) => ({
  oneMonth: { price: 199, isAvailable: true, label: "1 month plan", description: "d1", features: ["a"], ...sessions.oneMonth },
  threeMonths: { price: 499, isAvailable: true, label: "3 months plan", description: "d3", features: ["b"], ...sessions.threeMonths },
  sixMonths: { price: 599, isAvailable: true, label: "6 months plan", description: "d6", features: ["c"], ...sessions.sixMonths },
  oneYear: { price: 999, isAvailable: true, label: "1 year plan", description: "d12", features: ["d"], ...sessions.oneYear },
});

const section = (planSet) => ({
  id: "careerSupport",
  title: "Career Support",
  subtitle: "Plans",
  iconType: "careerSupport",
  section: "candidate",
  isAvailable: true,
  plans: planSet,
});

const sessionsBox = (planKey) => document.getElementById(`sessions-${planKey}`);

describe("Career Support plans: sessions included", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
  });

  afterEach(cleanup);

  it("has a Sessions included box on every plan, with what is saved", () => {
    const set = plans({ oneMonth: { sessions: 3 }, threeMonths: { sessions: 8 }, sixMonths: { sessions: 12 }, oneYear: { sessions: 40 } });
    render(<EditPricingModal section={section(set)} isOpen onClose={vi.fn()} onSave={vi.fn()} />);

    expect(screen.getAllByText("Sessions included")).toHaveLength(4);
    expect(["oneMonth", "threeMonths", "sixMonths", "oneYear"].map((key) => sessionsBox(key).value)).toEqual([
      "3", "8", "12", "40",
    ]);
  });

  it("saves the numbers the admin typed, as whole numbers", async () => {
    const onSave = vi.fn().mockResolvedValue();
    const set = plans({ oneMonth: { sessions: 2 }, threeMonths: { sessions: 5 }, sixMonths: { sessions: 10 }, oneYear: { sessions: 20 } });
    render(<EditPricingModal section={section(set)} isOpen onClose={vi.fn()} onSave={onSave} />);

    fireEvent.change(sessionsBox("oneMonth"), { target: { value: "4" } });
    fireEvent.change(sessionsBox("oneYear"), { target: { value: "24" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const saved = onSave.mock.calls[0][0].plans;
    expect(saved.oneMonth.sessions).toBe(4);
    expect(saved.threeMonths.sessions).toBe(5);
    expect(saved.oneYear.sessions).toBe(24);
  });

  it.each([
    ["zero", "0"],
    ["a negative number", "-3"],
    ["a decimal", "2.5"],
    ["more than 100", "101"],
    ["nothing", ""],
  ])("refuses to save %s and says which plan to fix", async (_label, value) => {
    const onSave = vi.fn();
    const set = plans({ oneMonth: { sessions: 2 }, threeMonths: { sessions: 5 }, sixMonths: { sessions: 10 }, oneYear: { sessions: 20 } });
    render(<EditPricingModal section={section(set)} isOpen onClose={vi.fn()} onSave={onSave} />);

    fireEvent.change(sessionsBox("threeMonths"), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(onSave).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining("3 months plan"));
    expect(screen.getByText(/enter a whole number from 1 to 100/i)).toBeInTheDocument();
  });

  it("tells the admin what the number means", () => {
    const set = plans({ oneMonth: { sessions: 2 } });
    render(<EditPricingModal section={section(set)} isOpen onClose={vi.fn()} onSave={vi.fn()} />);

    expect(screen.getAllByText(/closing a ticket uses 1/i).length).toBeGreaterThan(0);
  });

  it("shows each plan's sessions on the pricing page card", () => {
    render(
      <PricingCard
        data={section(plans({ oneMonth: { sessions: 1 }, threeMonths: { sessions: 5 } }))}
        onEdit={vi.fn()}
        onToggle={vi.fn()}
      />
    );

    expect(screen.getByText("1 session")).toBeInTheDocument();
    expect(screen.getByText("5 sessions")).toBeInTheDocument();
  });

  it("round trip: plans with no saved number show the usual ones, and the edit is sent to the server", async () => {
    mocks.getModels.mockResolvedValue([
      { _id: "cg1", key: "CAREER_GUIDANCE", name: "Career Support", description: "x", isActive: true, plans: plans() },
    ]);
    mocks.updateModel.mockResolvedValue({});

    render(<PricingManagement />);
    const heading = await screen.findByText("Career Support");
    fireEvent.click(within(heading.closest("div.bg-white")).getByRole("button", { name: /edit settings/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));

    // Nothing was saved yet, so the boxes show the usual allocation for each plan.
    expect(["oneMonth", "threeMonths", "sixMonths", "oneYear"].map((key) => sessionsBox(key).value)).toEqual([
      "2", "5", "10", "20",
    ]);

    fireEvent.change(sessionsBox("oneMonth"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(mocks.updateModel).toHaveBeenCalledTimes(1));
    const [id, payload] = mocks.updateModel.mock.calls[0];
    expect(id).toBe("cg1");
    expect(payload.plans.oneMonth.sessions).toBe(3);
    expect(payload.plans.threeMonths.sessions).toBe(5);
    expect(payload.plans.sixMonths.sessions).toBe(10);
    expect(payload.plans.oneYear.sessions).toBe(20);
    // The prices and wording are sent along unchanged.
    expect(payload.plans.oneMonth.price).toBe(199);
    expect(payload.plans.oneMonth.label).toBe("1 month plan");
    expect(mocks.announce).toHaveBeenCalled();
  });

  it("keeps a number the admin saved earlier", async () => {
    mocks.getModels.mockResolvedValue([
      {
        _id: "cg1",
        key: "CAREER_GUIDANCE",
        name: "Career Support",
        description: "x",
        isActive: true,
        plans: plans({ oneMonth: { sessions: 7 } }),
      },
    ]);

    render(<PricingManagement />);
    const heading = await screen.findByText("Career Support");
    fireEvent.click(within(heading.closest("div.bg-white")).getByRole("button", { name: /edit settings/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes, Edit" }));

    expect(sessionsBox("oneMonth").value).toBe("7");
    expect(sessionsBox("threeMonths").value).toBe("5");
  });
});
