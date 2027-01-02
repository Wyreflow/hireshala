import "@testing-library/jest-dom/vitest";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import AppToaster from "../AppToaster";

describe("AppToaster", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    toast.remove();
    cleanup();
  });

  it("renders top-right toast card with close button and dismisses on click", async () => {
    render(<AppToaster />);

    act(() => {
      toast.error("Invalid email or password", { duration: 60000 });
    });

    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
    const progressBar = document.querySelector(".hireshala-toast-progress");
    expect(progressBar).toBeInTheDocument();
    expect(progressBar.style.getPropertyValue("--toast-duration")).toBe("60000ms");

    const closeBtn = screen.getByRole("button", { name: "Close notification" });
    expect(closeBtn).toBeInTheDocument();

    fireEvent.click(closeBtn);

    await waitFor(
      () => {
        expect(screen.queryByText("Invalid email or password")).not.toBeInTheDocument();
      },
      { timeout: 2500 }
    );
  });
});
