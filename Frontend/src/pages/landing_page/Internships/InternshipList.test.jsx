import { render, screen } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach } from "vitest";
import InternshipList from "./InternshipList";

const hookState = vi.hoisted(() => ({ isLoadingMore: false, hasMore: false }));

vi.mock("../../../features/internships/hooks/useInternships", () => ({
  useInternships: () => ({
    searchVal: "",
    workMode: "all",
    visibleInternships: [{ id: "1", title: "Dev" }],
    filteredCount: 1,
    isLoading: false,
    hasMore: hookState.hasMore,
    isLoadingMore: hookState.isLoadingMore,
    loadMore: vi.fn(),
    handleSearchChange: vi.fn(),
    handleWorkModeChange: vi.fn(),
  }),
}));
vi.mock("../../../hooks/useSEO", () => ({ useSEO: vi.fn() }));
vi.mock("../../../hooks/useIntersectionObserver", () => ({
  useIntersectionObserver: () => ({ current: null }),
}));
vi.mock("../../../components/cards/OpportunityCard/OpportunityHero", () => ({ default: () => null }));
vi.mock("../../../components/cards/OpportunityCard/OpportunitySearch", () => ({ default: () => null }));
vi.mock("../../../components/cards/InternshipCard/SkeletonCard", () => ({ default: () => <div data-testid="skeleton" /> }));
vi.mock("../../../components/cards/OpportunityCard/OpportunityCard", () => ({
  default: ({ opportunity, onClick }) => (
    <button data-testid="card" onClick={() => onClick?.(opportunity)}>card</button>
  ),
}));

describe("InternshipList", () => {
  beforeEach(() => {
    hookState.isLoadingMore = false;
    hookState.hasMore = false;
  });

  it("renders opportunity cards", () => {
    render(<InternshipList />);
    expect(screen.getAllByTestId("card").length).toBeGreaterThan(0);
  });

  it("shows skeletons while loading more", () => {
    hookState.isLoadingMore = true;
    render(<InternshipList />);
    expect(screen.getAllByTestId("skeleton").length).toBe(4);
  });

  it("renders the scroll sentry when more items exist", () => {
    hookState.hasMore = true;
    const { container } = render(<InternshipList />);
    expect(container.querySelector(".pointer-events-none")).toBeTruthy();
  });
});
