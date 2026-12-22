import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CompanyLogo from "../CompanyLogo";
import LogoAvatar from "../../../../pages/Candidate/Internships/ExploreInternship/components/LogoAvatar";

describe("company logo fallbacks", () => {
  it("shows a building icon for an unlisted company without a logo", () => {
    render(<CompanyLogo company="Acme Labs" />);

    expect(
      screen.getByRole("img", { name: "Acme Labs logo placeholder" }),
    ).toBeInTheDocument();
  });

  it("keeps a supplied company logo", () => {
    render(<CompanyLogo company="Acme Labs" logo="https://example.com/acme.png" />);

    expect(screen.getByRole("img", { name: "Acme Labs" })).toHaveAttribute(
      "src",
      "https://example.com/acme.png",
    );
  });

  it("uses the HireShala logo for HireShala-branded opportunities", () => {
    render(<CompanyLogo company="HireShala" />);

    expect(screen.getByRole("img", { name: "HireShala" })).toBeInTheDocument();
  });

  it("shows a building icon in the candidate opportunity explorer for an unlisted company", () => {
    render(<LogoAvatar item={{ company: "Acme Labs" }} />);

    expect(
      screen.getByRole("img", { name: "Acme Labs logo placeholder" }),
    ).toBeInTheDocument();
  });

  it("keeps the HireShala logo for HireShala-branded opportunities in the explorer", () => {
    render(<LogoAvatar item={{ company: "HireShala" }} />);

    expect(screen.getByRole("img", { name: "HireShala logo" })).toBeInTheDocument();
  });
});
