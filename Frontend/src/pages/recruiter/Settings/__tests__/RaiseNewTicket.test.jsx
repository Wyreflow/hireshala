import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  createTicket: vi.fn(),
}));

vi.mock(
  "../../../../services/candidate/recruiter-support-tickets",
  () => ({
    createTicket: mocks.createTicket,
  })
);

import RaiseNewTicket from "../components/RaiseNewTicket";

const SUBJECT_WITH_SYMBOLS =
  "Login issue 404 - Payment #12345 @ 10:30 AM!";
const DESCRIPTION_WITH_SYMBOLS =
  "Payment failed - Transaction ID: #12345. Error: API response is 500 (Internal Server Error).";

const selectCategory = async (user, label = "Job Posting Issue") => {
  await user.click(
    screen.getByRole("button", { name: /category issue/i })
  );
  await user.click(screen.getByRole("option", { name: label }));
};

beforeEach(() => {
  mocks.createTicket.mockReset();
});

describe("RaiseNewTicket", () => {
  it("accepts numbers and special characters in Subject Summary", async () => {
    const user = userEvent.setup();
    render(<RaiseNewTicket />);

    const subject = screen.getByLabelText("Subject Summary");
    await user.type(subject, SUBJECT_WITH_SYMBOLS);

    expect(subject).toHaveValue(SUBJECT_WITH_SYMBOLS);
  });

  it("accepts numbers and special characters in Detailed Issue Description", async () => {
    const user = userEvent.setup();
    render(<RaiseNewTicket />);

    const description = screen.getByLabelText(
      "Detailed Issue Description"
    );
    await user.type(description, DESCRIPTION_WITH_SYMBOLS);

    expect(description).toHaveValue(DESCRIPTION_WITH_SYMBOLS);
  });

  it("preserves mixed text, numbers, and symbols in both fields", async () => {
    const user = userEvent.setup();
    render(<RaiseNewTicket />);

    const subject = screen.getByLabelText("Subject Summary");
    const description = screen.getByLabelText(
      "Detailed Issue Description"
    );

    await user.type(subject, SUBJECT_WITH_SYMBOLS);
    await user.type(description, DESCRIPTION_WITH_SYMBOLS);

    expect(subject).toHaveValue(SUBJECT_WITH_SYMBOLS);
    expect(description).toHaveValue(DESCRIPTION_WITH_SYMBOLS);
  });

  it("submits the entered values without modifying them", async () => {
    const user = userEvent.setup();
    const onTicketCreated = vi.fn();

    mocks.createTicket.mockResolvedValue({
      success: true,
      data: {
        data: {
          ticketNumber: "TKT-12345",
          category: "JOB_POSTING",
          subject: SUBJECT_WITH_SYMBOLS,
          createdAt: "2026-12-11T10:30:00.000Z",
        },
      },
    });

    render(<RaiseNewTicket onTicketCreated={onTicketCreated} />);

    await selectCategory(user);
    await user.type(
      screen.getByLabelText("Subject Summary"),
      SUBJECT_WITH_SYMBOLS
    );
    await user.type(
      screen.getByLabelText("Detailed Issue Description"),
      DESCRIPTION_WITH_SYMBOLS
    );
    await user.click(
      screen.getByRole("button", { name: /submit support request/i })
    );

    await waitFor(() => {
      expect(mocks.createTicket).toHaveBeenCalledWith({
        category: "JOB_POSTING",
        subject: SUBJECT_WITH_SYMBOLS,
        description: DESCRIPTION_WITH_SYMBOLS,
      });
    });

    expect(onTicketCreated).toHaveBeenCalledTimes(1);
  });

  it("still enforces required-field validation", async () => {
    const user = userEvent.setup();
    render(<RaiseNewTicket />);

    await user.click(
      screen.getByRole("button", { name: /submit support request/i })
    );

    expect(
      await screen.findByText("Please select a category")
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Subject must be at least 5 characters")
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Description must be at least 10 characters"
      )
    ).toBeInTheDocument();

    expect(mocks.createTicket).not.toHaveBeenCalled();
  });

  it("still enforces the existing length limits", async () => {
    const user = userEvent.setup();
    render(<RaiseNewTicket />);

    fireEvent.change(screen.getByLabelText("Subject Summary"), {
      target: { value: "a".repeat(151) },
    });
    fireEvent.change(
      screen.getByLabelText("Detailed Issue Description"),
      {
        target: { value: "a".repeat(2001) },
      }
    );

    await user.click(
      screen.getByRole("button", { name: /submit support request/i })
    );

    expect(
      await screen.findByText(
        "Subject must not exceed 150 characters"
      )
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Description must not exceed 2000 characters"
      )
    ).toBeInTheDocument();

    expect(mocks.createTicket).not.toHaveBeenCalled();
  });
});
