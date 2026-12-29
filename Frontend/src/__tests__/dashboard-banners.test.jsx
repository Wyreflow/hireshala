
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const hookMock = vi.fn();

vi.mock("../hooks/useProgramPricing", () => ({
  default: () => hookMock(),
}));

vi.mock("../components/ProgramDisabledModal", () => ({
  default: ({ isOpen, programName, message, onClose }) =>
    isOpen ? (
      <div data-testid="disabled-modal">
        <span>{programName}</span>
        <span>{message}</span>
        <button onClick={onClose}>close notice</button>
      </div>
    ) : null,
}));

import BannerCTA from "../pages/Candidate/Dashboard/component/BannerCTA";
import Banner1 from "../pages/Candidate/Dashboard/component/Banner1";
import Banner2 from "../pages/Candidate/Dashboard/component/Banner2";

const renderRouter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("BannerCTA", () => {
  it("renders a link when no click handler is supplied", () => {
    renderRouter(<BannerCTA to="/target" label="Explore" />);

    expect(
      screen.getByRole("link", { name: /explore/i })
    ).toHaveAttribute("href", "/target");
  });

  it("renders a button and calls the handler when supplied", () => {
    const onClick = vi.fn();

    renderRouter(
      <BannerCTA to="/target" label="Notice" onClick={onClick} />
    );

    fireEvent.click(screen.getByRole("button", { name: /notice/i }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("dashboard banners", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Banner1 as active and navigable", () => {
    hookMock.mockReturnValue({
      corporateLaunchpad: {
        name: "Launchpad",
        isActive: true,
      },
    });

    renderRouter(<Banner1 />);

    expect(
      screen.getByRole("link", { name: /start your journey/i })
    ).toBeInTheDocument();

    expect(
      screen.getByText("STRUGGLING TO LAND YOUR FIRST JOB?")
    ).toBeInTheDocument();

    expect(screen.getByText("Program Highlights")).toBeInTheDocument();
  });

  it("opens the disabled notice from Banner1", () => {
    hookMock.mockReturnValue({
      corporateLaunchpad: {
        name: "Launchpad",
        isActive: false,
        disabledDescription: "Paused",
      },
    });

    renderRouter(<Banner1 />);

    fireEvent.click(
      screen.getByRole("button", { name: /program notice/i })
    );

    expect(screen.getByTestId("disabled-modal")).toHaveTextContent("Paused");

    fireEvent.click(
      screen.getByRole("button", { name: "close notice" })
    );

    expect(
      screen.queryByTestId("disabled-modal")
    ).not.toBeInTheDocument();
  });

  it("renders Banner2 in both available and disabled states", () => {
    hookMock.mockReturnValue({
      internshipProgram: null,
    });

    const { rerender } = renderRouter(<Banner2 />);

    expect(
      screen.getByRole("link", { name: /get started today/i })
    ).toBeInTheDocument();

    hookMock.mockReturnValue({
      internshipProgram: {
        name: "Internship",
        isActive: false,
        disabledDescription: "Batch full",
      },
    });

    rerender(
      <MemoryRouter>
        <Banner2 />
      </MemoryRouter>
    );

    const programNoticeButton = screen.getByRole("button", {
      name: /program notice/i,
    });

    expect(programNoticeButton).toBeInTheDocument();

    fireEvent.click(programNoticeButton);

    expect(
      screen.getByTestId("disabled-modal")
    ).toHaveTextContent("Batch full");
  });
});

