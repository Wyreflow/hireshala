import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
import WorkModeField from "../components/WorkModeField";
import { toggleWorkModeSelection } from "../postingHelpers";

function ControlledWorkModeField({ initialModes = ["On-site"], error = "" }) {
  const [selectedModes, setSelectedModes] = useState(initialModes);
  return (
    <WorkModeField
      selectedModes={selectedModes}
      onToggle={(modeId) =>
        setSelectedModes((prev) => toggleWorkModeSelection(prev, modeId))
      }
      error={error}
    />
  );
}

describe("WorkModeField", () => {
  it("keeps at least one work mode selected when trying to uncheck the only selected option", () => {
    render(<ControlledWorkModeField initialModes={["On-site"]} />);

    const onsiteCb = screen.getByRole("checkbox", { name: "On-site" });
    const remoteCb = screen.getByRole("checkbox", { name: "Remote" });

    expect(onsiteCb).toBeChecked();
    fireEvent.click(onsiteCb);

    expect(onsiteCb).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent(
      "At least one work mode must be selected.",
    );

    fireEvent.click(remoteCb);
    expect(remoteCb).toBeChecked();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.click(onsiteCb);
    expect(onsiteCb).not.toBeChecked();
    expect(remoteCb).toBeChecked();
  });

  it("displays an inline error alert when no work mode is selected and an error is provided", () => {
    const onToggle = vi.fn();
    render(
      <WorkModeField
        selectedModes={[]}
        onToggle={onToggle}
        error="Please select at least one Work Mode."
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please select at least one Work Mode.",
    );
    expect(screen.getByRole("checkbox", { name: "Remote" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
});
