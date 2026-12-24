import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RouteErrorBoundary from "../RouteErrorBoundary";

const mockAttemptChunkRecoveryReload = vi.fn();
const mockIsChunkLoadError = vi.fn(() => false);

vi.mock("../../../utils/chunkRecovery", () => ({
  attemptChunkRecoveryReload: (...args) => mockAttemptChunkRecoveryReload(...args),
  isChunkLoadError: (...args) => mockIsChunkLoadError(...args),
}));

function Bomb({ shouldThrow = true, message = "Boom!" }) {
  if (shouldThrow) {
    throw new Error(message);
  }
  return <div>Recovered Content</div>;
}

describe("RouteErrorBoundary", () => {
  let consoleErrorSpy;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockIsChunkLoadError.mockReturnValue(false);
    mockAttemptChunkRecoveryReload.mockClear();
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("logs non-chunk errors with scope and renders portal fallback with Try Again", () => {
    render(
      <RouteErrorBoundary resetKey="/admin/users" fullScreen={false} scope="AdminPortal">
        <Bomb message="Render crash" />
      </RouteErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload Page" })).toBeInTheDocument();

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[RouteErrorBoundary:AdminPortal]",
      "Caught route error:",
      expect.objectContaining({ message: "Render crash" }),
      expect.objectContaining({ componentStack: expect.any(String) }),
    );
    expect(mockAttemptChunkRecoveryReload).not.toHaveBeenCalled();
  });

  it("resets error state when Try Again is clicked", () => {
    let shouldThrow = true;
    function ToggleBomb() {
      return <Bomb shouldThrow={shouldThrow} />;
    }

    render(
      <RouteErrorBoundary resetKey="/student/dashboard" fullScreen={false} scope="CandidatePortal">
        <ToggleBomb />
      </RouteErrorBoundary>,
    );

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: "Try Again" }));
    expect(screen.getByText("Recovered Content")).toBeInTheDocument();
  });

  it("resets error state when resetKey changes", () => {
    const { rerender } = render(
      <RouteErrorBoundary resetKey="/recruiter/a" fullScreen={false}>
        <Bomb shouldThrow />
      </RouteErrorBoundary>,
    );

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    rerender(
      <RouteErrorBoundary resetKey="/recruiter/b" fullScreen={false}>
        <Bomb shouldThrow={false} />
      </RouteErrorBoundary>,
    );

    expect(screen.getByText("Recovered Content")).toBeInTheDocument();
  });

  it("triggers chunk recovery reload for chunk load errors", () => {
    mockIsChunkLoadError.mockReturnValue(true);

    render(
      <RouteErrorBoundary resetKey="/admin/dashboard">
        <Bomb message="Failed to fetch dynamically imported module" />
      </RouteErrorBoundary>,
    );

    expect(mockAttemptChunkRecoveryReload).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Try Again" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload Page" })).toBeInTheDocument();
  });
});
