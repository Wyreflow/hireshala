import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import AnimatedPromoBanner from "./AnimatedPromoBanner";

vi.mock("./Banner1", () => ({
  default: ({ isActive }) => (
    <div data-testid="banner1" data-active={String(isActive)} />
  ),
}));
vi.mock("./Banner2", () => ({
  default: ({ isActive }) => (
    <div data-testid="banner2" data-active={String(isActive)} />
  ),
}));
vi.mock("./Banner3", () => ({
  default: ({ isActive }) => (
    <div data-testid="banner3" data-active={String(isActive)} />
  ),
}));
vi.mock("./Banner4", () => ({
  default: ({ isActive }) => (
    <div data-testid="banner4" data-active={String(isActive)} />
  ),
}));

const advance = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const dot = (n) => screen.getByRole("button", { name: `Go to slide ${n}` });
const getTrack = () =>
  screen.getAllByTestId("banner1")[0].parentElement.parentElement;

describe("AnimatedPromoBanner", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("renders five slides in exact order (Banner1, Banner2, Banner3, Banner4, clone) and four dots", () => {
    render(<AnimatedPromoBanner />);
    const track = getTrack();
    const order = Array.from(track.children).map(
      (slide) => slide.firstElementChild.getAttribute("data-testid")
    );
    expect(order).toEqual([
      "banner1",
      "banner2",
      "banner3",
      "banner4",
      "banner1",
    ]);
    expect(dot(1)).toHaveClass("w-4");
    expect(dot(2)).not.toHaveClass("w-4");
    expect(dot(3)).not.toHaveClass("w-4");
    expect(dot(4)).not.toHaveClass("w-4");
  });

  it("auto-advances through all four slides in exact order", () => {
    render(<AnimatedPromoBanner />);
    expect(screen.getAllByTestId("banner1")[0]).toHaveAttribute(
      "data-active",
      "true"
    );

    advance(4500);
    expect(dot(2)).toHaveClass("w-4");
    expect(screen.getByTestId("banner2")).toHaveAttribute("data-active", "true");

    advance(4500);
    expect(dot(3)).toHaveClass("w-4");
    expect(screen.getByTestId("banner3")).toHaveAttribute("data-active", "true");

    advance(4500);
    expect(dot(4)).toHaveClass("w-4");
    expect(screen.getByTestId("banner4")).toHaveAttribute("data-active", "true");
  });

  it("jumps to any slide when a dot is clicked", () => {
    render(<AnimatedPromoBanner />);
    fireEvent.click(dot(3));
    expect(dot(3)).toHaveClass("w-4");
    expect(screen.getByTestId("banner3")).toHaveAttribute("data-active", "true");

    fireEvent.click(dot(4));
    expect(dot(4)).toHaveClass("w-4");
    expect(screen.getByTestId("banner4")).toHaveAttribute("data-active", "true");

    fireEvent.click(dot(1));
    expect(dot(1)).toHaveClass("w-4");
    expect(screen.getAllByTestId("banner1")[0]).toHaveAttribute(
      "data-active",
      "true"
    );
  });

  it("supports touch swipe gestures in both directions", () => {
    const { container } = render(<AnimatedPromoBanner />);
    const carousel = container.firstChild;

    // Swipe left -> next slide (slide 2: Banner2)
    fireEvent.touchStart(carousel, {
      touches: [{ clientX: 250, clientY: 120 }],
    });
    fireEvent.touchMove(carousel, {
      touches: [{ clientX: 150, clientY: 125 }],
    });
    fireEvent.touchEnd(carousel);
    expect(dot(2)).toHaveClass("w-4");
    expect(screen.getByTestId("banner2")).toHaveAttribute("data-active", "true");

    // Swipe right -> previous slide (slide 1: Banner1)
    fireEvent.touchStart(carousel, {
      touches: [{ clientX: 100, clientY: 120 }],
    });
    fireEvent.touchMove(carousel, {
      touches: [{ clientX: 210, clientY: 124 }],
    });
    fireEvent.touchEnd(carousel);
    expect(dot(1)).toHaveClass("w-4");

    // Swipe right from first slide -> wraps to slide 4 (Banner4)
    fireEvent.touchStart(carousel, {
      touches: [{ clientX: 100, clientY: 120 }],
    });
    fireEvent.touchMove(carousel, {
      touches: [{ clientX: 210, clientY: 120 }],
    });
    fireEvent.touchEnd(carousel);
    expect(dot(4)).toHaveClass("w-4");
    expect(screen.getByTestId("banner4")).toHaveAttribute("data-active", "true");
  });

  it("pauses on hover and resumes on leave", () => {
    const { container } = render(<AnimatedPromoBanner />);
    fireEvent.mouseEnter(container.firstChild);
    advance(10000);
    expect(dot(1)).toHaveClass("w-4");

    fireEvent.mouseLeave(container.firstChild);
    advance(4500);
    expect(dot(2)).toHaveClass("w-4");
  });

  it("resets to slide 0 on transition end after the clone slide", () => {
    render(<AnimatedPromoBanner />);
    advance(18000); // slide 4 (the cloned first banner)
    expect(getTrack().className).toContain("transition-transform");

    fireEvent.transitionEnd(getTrack());
    expect(getTrack().className).not.toContain("transition-transform");
    expect(dot(1)).toHaveClass("w-4");
  });

  it("ignores transition end on other slides", () => {
    render(<AnimatedPromoBanner />);
    fireEvent.transitionEnd(getTrack());
    expect(getTrack().className).toContain("transition-transform");
  });

  it("falls back to a timer reset when transitionend never fires", () => {
    render(<AnimatedPromoBanner />);
    advance(18000);
    advance(850);
    expect(getTrack().className).not.toContain("transition-transform");
    expect(dot(1)).toHaveClass("w-4");
  });

  it("clears the interval on unmount", () => {
    const { unmount } = render(<AnimatedPromoBanner />);
    unmount();
    expect(() => advance(10000)).not.toThrow();
  });
});
