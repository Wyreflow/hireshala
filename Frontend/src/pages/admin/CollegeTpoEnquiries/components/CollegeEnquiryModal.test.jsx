import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { vi, test, expect, beforeEach, beforeAll } from "vitest";
import CollegeEnquiryModal from "./CollegeEnquiryModal";
import { createCollegeEnquiry } from "../../../../services/college/collegeEnquiry";

vi.mock("../../../../services/college/collegeEnquiry", () => ({
  createCollegeEnquiry: vi.fn(),
}));

beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  vi.clearAllMocks();
});

const byName = (name) => document.querySelector(`[name="${name}"]`);
const fill = (name, value) =>
  fireEvent.change(byName(name), { target: { value } });
const click = (name) =>
  fireEvent.click(screen.getByRole("button", { name }));
const submit = () => click(/submit enquiry/i);

const setup = (overrides = {}) => {
  const props = {
    isOpen: true,
    onClose: vi.fn(),
    onSuccess: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<CollegeEnquiryModal {...props} />) };
};

const fillValid = () => {
  fill("collegeName", "AKGEC");
  fill("state", "Delhi");
  fill("city", "Ghaziabad");
  click("B.Tech");
  fill("collegeEmail", "c@akgec.ac.in");
  fill("collegeContact", "9876543210");
  fill("tpoName", "Mr Sharma");
  fill("tpoEmail", "t@akgec.ac.in");
  fill("tpoContact", "9876543211");
  fill("coordinatorName", "Ms Rao");
  fill("coordinatorEmail", "co@akgec.ac.in");
  fill("coordinatorContact", "9876543212");
  fill("placementStrength", "120");
  fill("internshipStrength", "40");
  click("Internship");
};

test("renders nothing when closed", () => {
  const { container } = setup({ isOpen: false });
  expect(container).toBeEmptyDOMElement();
});

test("locks body scroll while open and restores it on unmount", () => {
  const { unmount } = setup();
  expect(document.body.style.overflow).toBe("hidden");
  unmount();
  expect(document.body.style.overflow).toBe("");
});

test("Escape closes the modal", () => {
  const { props } = setup();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(props.onClose).toHaveBeenCalled();
});

test("close button calls onClose", () => {
  const { props } = setup();
  click("Close");
  expect(props.onClose).toHaveBeenCalled();
});

test("clicking the overlay closes, clicking inside does not", () => {
  const { props } = setup();
  fireEvent.mouseDown(document.querySelector(".ce-modal"));
  expect(props.onClose).not.toHaveBeenCalled();
  fireEvent.click(document.querySelector(".ce-backdrop"));
  expect(props.onClose).toHaveBeenCalledTimes(1);
});

test("empty submit shows required-field errors and scrolls to the first", async () => {
  setup();
  submit();
  expect(screen.getByText("Enter the college name")).toBeInTheDocument();
  expect(screen.getByText("Select a state")).toBeInTheDocument();
  expect(screen.getByText("Enter the city")).toBeInTheDocument();
  expect(screen.getByText("Pick at least one course")).toBeInTheDocument();
  expect(screen.getByText("Pick at least one requirement")).toBeInTheDocument();
  expect(createCollegeEnquiry).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled()
  );
});

test("shows email and phone format errors", () => {
  setup();
  fill("collegeEmail", "bad");
  fill("collegeContact", "123");
  submit();
  expect(screen.getByText(/look right/i)).toBeInTheDocument();
  expect(screen.getByText(/valid 10-digit/i)).toBeInTheDocument();
});

test("typing in a field clears its error", () => {
  setup();
  submit();
  expect(screen.getByText("Enter the college name")).toBeInTheDocument();
  fill("collegeName", "AKGEC");
  expect(screen.queryByText("Enter the college name")).not.toBeInTheDocument();
});

test("phone field keeps digits only and max 10", () => {
  setup();
  fill("collegeContact", "98ab76543210xyz");
  expect(byName("collegeContact").value).toBe("9876543210");
});

test("chips toggle on and off", () => {
  setup();
  const chip = screen.getByRole("button", { name: "B.Tech" });
  fireEvent.click(chip);
  expect(chip).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(chip);
  expect(chip).toHaveAttribute("aria-pressed", "false");
});

test("notes counter updates", () => {
  setup();
  fill("additionalRequirements", "hello");
  expect(screen.getByText("5/500")).toBeInTheDocument();
});

test("form resets when reopened", () => {
  const { props, rerender } = setup();
  fill("collegeName", "Temp");
  rerender(<CollegeEnquiryModal {...props} isOpen={false} />);
  rerender(<CollegeEnquiryModal {...props} isOpen={true} />);
  expect(byName("collegeName").value).toBe("");
});

test("valid submit calls the API and onSuccess", async () => {
  createCollegeEnquiry.mockResolvedValue({ id: 1 });
  const { props } = setup();
  fillValid();
  submit();
  await waitFor(() => expect(props.onSuccess).toHaveBeenCalledWith({ id: 1 }));
  expect(createCollegeEnquiry).toHaveBeenCalledWith(
    expect.objectContaining({
      collegeName: "AKGEC",
      city: "Ghaziabad",
      placementStrength: 120,
      internshipStrength: 40,
    })
  );
});

test("shows the server message when the API fails", async () => {
  createCollegeEnquiry.mockRejectedValue({
    response: { data: { message: "Duplicate enquiry" } },
  });
  setup();
  fillValid();
  submit();
  expect(await screen.findByText("Duplicate enquiry")).toBeInTheDocument();
});

test("shows a fallback message when the API fails without details", async () => {
  createCollegeEnquiry.mockRejectedValue(new Error("boom"));
  setup();
  fillValid();
  submit();
  expect(await screen.findByText(/save the enquiry/i)).toBeInTheDocument();
});

test("shows Saving and ignores Escape while submitting", async () => {
  let finish;
  createCollegeEnquiry.mockReturnValue(
    new Promise((resolve) => (finish = resolve))
  );
  const { props } = setup();
  fillValid();
  submit();
  expect(await screen.findByText(/saving/i)).toBeInTheDocument();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(props.onClose).not.toHaveBeenCalled();
  await act(async () => finish({ id: 2 }));
});