import { fireEvent, screen } from "@testing-library/react";

/**
 * Populates required EnrollmentModal fields and submits the payment trigger.
 */
export function fillAndProceedEnrollmentModal() {
  const fields = [
    ["fullName", "Aarav Kumar"],
    ["mobile", "9876543210"],
    ["email", "aarav@example.com"],
    ["candidateType", "Student"],
    ["joiningAvailability", "Immediately"],
  ];
  for (const [id, value] of fields) {
    fireEvent.change(document.getElementById(id), { target: { value } });
  }
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: /proceed to pay/i }));
}
