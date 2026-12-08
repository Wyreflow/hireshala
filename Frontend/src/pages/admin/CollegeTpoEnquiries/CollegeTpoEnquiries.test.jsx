import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { vi, test, expect } from "vitest";
import CollegeEnquiries from "./CollegeTpoEnquiries";
import { getAllCollegeEnquiries } from "../../../services/college/collegeEnquiry";

vi.mock("../../../services/college/collegeEnquiry", () => ({
  getAllCollegeEnquiries: vi.fn(),
  createCollegeEnquiry: vi.fn(),
}));

const base = {
  tpoName: "TPO",
  collegeEmail: "a@x.com",
  tpoEmail: "t@x.com",
  city: "Delhi",
  state: "Delhi",
  courses: ["B.Tech"],
  requirements: ["Internship"],
};

const rows = [
  { ...base, id: 1, collegeName: "Alpha College", status: "New", createdAt: new Date().toISOString() },
  { ...base, _id: 2, collegeName: "Beta Institute", status: "Contacted", createdAt: "2020-01-01T00:00:00Z" },
  { ...base, id: 3, collegeName: "Gamma", status: "New", createdAt: "not-a-date" },
];

const loaded = async () => {
  await waitFor(() => expect(getAllCollegeEnquiries).toHaveBeenCalled());
};

test("loads and lists enquiries", async () => {
  getAllCollegeEnquiries.mockResolvedValue({ data: { enquiries: rows, total: 3 } });
  render(<CollegeEnquiries />);
  expect(await screen.findByText("3 records")).toBeInTheDocument();
});

test("handles a response with enquiries at the top level", async () => {
  getAllCollegeEnquiries.mockResolvedValue({ enquiries: rows });
  render(<CollegeEnquiries />);
  expect(await screen.findByText("3 records")).toBeInTheDocument();
});

test("handles an unexpected response shape", async () => {
  getAllCollegeEnquiries.mockResolvedValue({ data: "oops" });
  render(<CollegeEnquiries />);
  await loaded();
  expect(await screen.findByText("0 records")).toBeInTheDocument();
});

test("handles an API error", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  getAllCollegeEnquiries.mockRejectedValue(new Error("fail"));
  render(<CollegeEnquiries />);
  await loaded();
  await waitFor(() => expect(spy).toHaveBeenCalled());
  expect(screen.getByText("0 records")).toBeInTheDocument();
  spy.mockRestore();
});

test("search filters the list", async () => {
  getAllCollegeEnquiries.mockResolvedValue({ data: { enquiries: rows, total: 3 } });
  render(<CollegeEnquiries />);
  await screen.findByText("3 records");
  fireEvent.change(screen.getByPlaceholderText(/search college/i), {
    target: { value: "alpha" },
  });
  expect(await screen.findByText("1 record")).toBeInTheDocument();
});

test("status filters match API status codes", async () => {
  getAllCollegeEnquiries.mockResolvedValue({
    data: {
      enquiries: [
        { ...base, id: "new", collegeName: "New College", status: "NEW" },
        { ...base, id: "in-progress", collegeName: "In Progress College", status: "IN_PROGRESS" },
        { ...base, id: "contacted", collegeName: "Contacted College", status: "CONTACTED" },
      ],
      total: 3,
    },
  });

  render(<CollegeEnquiries />);
  const statusFilter = await screen.findByDisplayValue("All statuses");

  for (const [status, collegeName] of [
    ["New", "New College"],
    ["In Progress", "In Progress College"],
    ["Contacted", "Contacted College"],
  ]) {
    fireEvent.change(statusFilter, { target: { value: status } });
    expect(await screen.findByText("1 record")).toBeInTheDocument();
    expect(screen.getByText(collegeName)).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(2);
  }
});

test("displays contact numbers and student counts from API fields", async () => {
  getAllCollegeEnquiries.mockResolvedValue({
    data: {
      enquiries: [
        {
          ...base,
          _id: "test-1",
          collegeName: "Test College",
          collegeContactNumber: "9876543210",
          tpoContactNumber: "9999999999",
          coordinatorContactNumber: "8888888888",
          studentsReadyForPlacement: 34,
          studentsReadyForInternship: 15,
          status: "New",
        },
      ],
      total: 1,
    },
  });

  render(<CollegeEnquiries />);

  expect(await screen.findByText("9876543210")).toBeInTheDocument();
  expect(screen.getByText("9999999999")).toBeInTheDocument();
  expect(screen.getByText("8888888888")).toBeInTheDocument();
  expect(screen.getByText("34")).toBeInTheDocument();
  expect(screen.getByText("15")).toBeInTheDocument();
});
test("falls back to legacy contact and count fields and renders status/requirement branches", async () => {
  getAllCollegeEnquiries.mockResolvedValue({
    data: {
      enquiries: [
        {
          ...base,
          id: "legacy-1",
          collegeName: "Legacy College",
          collegeContact: "7777777777",
          tpoContact: "6666666666",
          coordinatorName: "Coord A",
          coordinatorEmail: "coord@x.com",
          coordinatorContact: "5555555555",
          placementStrength: 50,
          internshipStrength: 25,
          requirements: ["Internship", "Campus Placement", "Other"],
          submittedDate: "10 Nov 2026",
          createdAt: undefined,
          status: "In Progress",
        },
      ],
    },
  });

  render(<CollegeEnquiries />);

  expect(await screen.findByText("7777777777")).toBeInTheDocument();
  expect(screen.getByText("6666666666")).toBeInTheDocument();
  expect(screen.getByText("5555555555")).toBeInTheDocument();
  const row = (await screen.findByText("Legacy College")).closest("tr");
  expect(within(row).getByText("50")).toBeInTheDocument();
  expect(within(row).getByText("25")).toBeInTheDocument();
  expect(screen.getByText("+1")).toBeInTheDocument();
  expect(screen.getByText("10 Nov 2026")).toBeInTheDocument();
  expect(screen.getAllByText("In Progress").length).toBeGreaterThan(0);
});
test("handles missing contact fields, non-array requirements, and default status", async () => {
  getAllCollegeEnquiries.mockResolvedValue({
    data: {
      enquiries: [
        {
          ...base,
          id: "empty-fields-1",
          collegeName: "Minimal College",
          requirements: null,
          createdAt: undefined,
          status: "Pending",
        },
      ],
    },
  });

  render(<CollegeEnquiries />);

  expect(await screen.findByText("Minimal College")).toBeInTheDocument();
  expect(screen.getByText("Pending")).toBeInTheDocument();
  expect(screen.getByText("—")).toBeInTheDocument();
});

