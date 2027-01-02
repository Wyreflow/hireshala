import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { AdminNavigationContext, useRouteModalId } from "../useRouteModalId";

function TestModalPage() {
  const { routeId, openRouteId, closeRouteId } = useRouteModalId("recruiter-accounts");
  return (
    <div>
      <span data-testid="route-id">{routeId || "none"}</span>
      <button type="button" onClick={() => openRouteId("rec-123")}>
        Open
      </button>
      <button type="button" onClick={closeRouteId}>
        Close
      </button>
    </div>
  );
}

function ProviderWrapper({ children }) {
  const navigate = useNavigate();
  return (
    <AdminNavigationContext.Provider value={navigate}>
      {children}
    </AdminNavigationContext.Provider>
  );
}

function RouterHarness({ initialEntry = "/admin/recruiter-accounts" }) {
  return (
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/admin/recruiter-accounts"
          element={
            <ProviderWrapper>
              <TestModalPage />
            </ProviderWrapper>
          }
        />
        <Route
          path="/admin/recruiter-accounts/:id"
          element={
            <ProviderWrapper>
              <TestModalPage />
            </ProviderWrapper>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("useRouteModalId", () => {
  it("updates URL route param when opening and closing modal inside Router", () => {
    render(<RouterHarness />);
    expect(screen.getByTestId("route-id")).toHaveTextContent("none");

    fireEvent.click(screen.getByText("Open"));
    expect(screen.getByTestId("route-id")).toHaveTextContent("rec-123");

    fireEvent.click(screen.getByText("Close"));
    expect(screen.getByTestId("route-id")).toHaveTextContent("none");
  });

  it("reads initial :id from URL on direct visit / refresh", () => {
    render(<RouterHarness initialEntry="/admin/recruiter-accounts/rec-999" />);
    expect(screen.getByTestId("route-id")).toHaveTextContent("rec-999");
  });

  it("falls back safely to local state outside Router", () => {
    render(<TestModalPage />);
    expect(screen.getByTestId("route-id")).toHaveTextContent("none");
    fireEvent.click(screen.getByText("Open"));
    expect(screen.getByTestId("route-id")).toHaveTextContent("rec-123");
    fireEvent.click(screen.getByText("Close"));
    expect(screen.getByTestId("route-id")).toHaveTextContent("none");
  });
});
