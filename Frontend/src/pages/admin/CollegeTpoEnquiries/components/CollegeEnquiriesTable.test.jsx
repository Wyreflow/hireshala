import { render, screen, fireEvent } from "@testing-library/react";
import { vi, test, expect } from "vitest";
import CollegeEnquiriesTable from "./CollegeEnquiriesTable";

const makeProps = (overrides = {}) => ({
  enquiries: [],
  search: "",
  onSearchChange: vi.fn(),
  statusFilter: "All",
  onStatusFilterChange: vi.fn(),
  requirementFilter: "All",
  onRequirementFilterChange: vi.fn(),
  stateFilter: "All",
  onStateFilterChange: vi.fn(),
  states: ["Delhi", "Karnataka"],
  onViewDetails: vi.fn(),
  onExportCSV: vi.fn(),
  ...overrides,
});

const makeRow = (id, status) => ({
  id,
  collegeName: `College ${id}`,
  tpoName: `TPO ${id}`,
  collegeEmail: `c${id}@mail.com`,
  tpoEmail: `t${id}@mail.com`,
  city: "Delhi",
  state: "Delhi",
  status,
  courses: ["B.Tech"],
  requirements: ["Internship"],
  createdAt: "2026-11-01T10:00:00Z",
});



test("shows plural record count", () => {
  render(<CollegeEnquiriesTable {...makeProps()} />);
  expect(screen.getByText("0 records")).toBeInTheDocument();
});

test("shows singular record count", () => {
  const props = makeProps({ enquiries: [makeRow(1, "New")] });
  render(<CollegeEnquiriesTable {...props} />);
  expect(screen.getByText("1 record")).toBeInTheDocument();
});

test("typing in search calls onSearchChange", () => {
  const props = makeProps();
  render(<CollegeEnquiriesTable {...props} />);
  fireEvent.change(screen.getByPlaceholderText(/search college/i), {
    target: { value: "akgec" },
  });
  expect(props.onSearchChange).toHaveBeenCalledWith("akgec");
});

test("changing status dropdown calls onStatusFilterChange", () => {
  const props = makeProps();
  render(<CollegeEnquiriesTable {...props} />);
  fireEvent.change(screen.getByDisplayValue("All statuses"), {
    target: { value: "Contacted" },
  });
  expect(props.onStatusFilterChange).toHaveBeenCalledWith("Contacted");
});

test("renders requirement and state options provided by the enquiries", () => {
  const props = makeProps({
    requirements: ["Career Program"],
    states: ["Madhya Pradesh"],
  });
  render(<CollegeEnquiriesTable {...props} />);

  expect(screen.getByRole("option", { name: "Career Program" })).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Madhya Pradesh" })).toBeInTheDocument();
});

test("renders every status badge, including unknown status", () => {
  const rows = [
    makeRow(1, "New"),
    makeRow(2, "In Progress"),
    makeRow(3, "Contacted"),
    makeRow(4, "Archived"),
  ];
  render(<CollegeEnquiriesTable {...makeProps({ enquiries: rows })} />);
  expect(screen.getByText("Archived")).toBeInTheDocument();
});
test("renders contact numbers with correct telephone links", () => {
  const row = {
    ...makeRow(1, "New"),
    collegeContact: "9876543210",
    tpoContact: "9999999999",
    coordinatorContact: "8888888888",
  };

  render(<CollegeEnquiriesTable {...makeProps({ enquiries: [row] })} />);

  expect(screen.getByRole("link", { name: "9876543210" }))
    .toHaveAttribute("href", "tel:9876543210");

  expect(screen.getByRole("link", { name: "9999999999" }))
    .toHaveAttribute("href", "tel:9999999999");

  expect(screen.getByRole("link", { name: "8888888888" }))
    .toHaveAttribute("href", "tel:8888888888");
});
test("renders email addresses with correct mailto links", () => {
  const row = {
    ...makeRow(1, "New"),
    collegeEmail: "college@example.com",
    tpoEmail: "tpo@example.com",
    coordinatorEmail: "coordinator@example.com",
  };

  render(<CollegeEnquiriesTable {...makeProps({ enquiries: [row] })} />);

  expect(screen.getByRole("link", { name: "college@example.com" }))
    .toHaveAttribute("href", "mailto:college@example.com");

  expect(screen.getByRole("link", { name: "tpo@example.com" }))
    .toHaveAttribute("href", "mailto:tpo@example.com");

  expect(screen.getByRole("link", { name: "coordinator@example.com" }))
    .toHaveAttribute("href", "mailto:coordinator@example.com");
});
test("displays placement and internship student counts", () => {
  const row = {
    ...makeRow(1, "New"),
    placementStrength: 50,
    internshipStrength: 25,
  };

  render(<CollegeEnquiriesTable {...makeProps({ enquiries: [row] })} />);

  expect(screen.getByText("50")).toBeInTheDocument();
  expect(screen.getByText("25")).toBeInTheDocument();
});

test("places Pending Days column left of Status and sorts by clicking column header", () => {
  const onPendingDaysSortChange = vi.fn();
  const row = { ...makeRow(1, "New"), pendingDays: 4 };
  render(
    <CollegeEnquiriesTable
      {...makeProps({
        enquiries: [row],
        pendingDaysSort: "default",
        onPendingDaysSortChange,
      })}
    />
  );

  expect(screen.queryByDisplayValue("Sort: Pending Days")).not.toBeInTheDocument();
  const thTexts = screen.getAllByRole("columnheader").map((el) => el.textContent.trim());
  expect(thTexts.indexOf("Status")).toBe(thTexts.indexOf("Pending Days") + 1);
  expect(screen.getByText("4 Days")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("columnheader", { name: /Pending Days/i }));
  expect(onPendingDaysSortChange).toHaveBeenCalledWith("asc");
});
