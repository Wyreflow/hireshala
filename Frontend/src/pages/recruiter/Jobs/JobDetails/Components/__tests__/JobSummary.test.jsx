import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import JobSummary from "../JobSummary";

describe("JobSummary requirements and eligibility", () => {
  it("renders duplicate requirements and eligibility only once", () => {
    render(
      <JobSummary
        requirements={[
          "Bachelor's degree in computer science, IT, or related fields.",
          "Strong problem-solving skills.",
        ]}
        eligibility={[
          " bachelor's degree in computer science, IT, or related fields. ",
          "Fresh graduates are welcome.",
        ]}
      />,
    );

    const section = screen
      .getByRole("heading", { name: "Requirements & Who Can Apply" })
      .parentElement;
    const items = within(section).getAllByRole("listitem");

    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent(
      "Bachelor's degree in computer science, IT, or related fields.",
    );
    expect(items[1]).toHaveTextContent("Strong problem-solving skills.");
    expect(items[2]).toHaveTextContent("Fresh graduates are welcome.");
  });
});
