import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { clearPincodeLookupCache } from "../utils/pincodeValidation";

const { mockNavigate, mockUpdatePersonal, mockGetProfile, mockLookupPincode } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockUpdatePersonal: vi.fn(),
  mockGetProfile: vi.fn(),
  mockLookupPincode: vi.fn(),
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock("../../../../services/candidate/candidateServices.js", () => ({
  updateCandidatePersonal: mockUpdatePersonal,
  getCandidateProfile: mockGetProfile,
  lookupCandidatePincode: mockLookupPincode,
}));

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

import PersonalInfo from "../steps/PersonalInfo";

const basePersonal = {
  firstName: "Asha",
  lastName: "Rao",
  email: "asha@example.com",
  gender: "Female",
  dateOfBirth: "2002-05-10",
  contactNumber: "9876543210",
  whatsappNumber: "9876543210",
  currentAddress: {
    state: "Maharashtra",
    city: "Mumbai",
    pincode: "400001",
    addressLine1: "12 MG Road",
  },
  permanentAddress: {
    state: "Karnataka",
    city: "Bengaluru",
    pincode: "560001",
    addressLine1: "45 Brigade Road",
    sameAsCurrent: false,
  },
};

const setupPincodeMock = () => {
  mockLookupPincode.mockImplementation(async (pin) => {
    const directory = {
      "400001": {
        valid: true,
        pincode: "400001",
        state: "Maharashtra",
        districts: ["Mumbai"],
        cities: ["Mumbai"],
      },
      "411001": {
        valid: true,
        pincode: "411001",
        state: "Maharashtra",
        districts: ["Pune"],
        cities: ["Pune"],
      },
      "560001": {
        valid: true,
        pincode: "560001",
        state: "Karnataka",
        districts: ["Bengaluru Urban"],
        cities: ["Bengaluru"],
      },
      "201301": {
        valid: true,
        pincode: "201301",
        state: "Uttar Pradesh",
        districts: ["Ghaziabad", "Gautam Buddha Nagar"],
        cities: ["Noida", "Ghaziabad"],
      },
      "570001": {
        valid: true,
        pincode: "570001",
        state: "Karnataka",
        districts: ["Mysuru"],
        cities: ["Mysuru"],
      },
    };
    if (directory[pin]) {
      return { success: true, data: { data: directory[pin] } };
    }
    return {
      success: true,
      data: { data: { valid: false, state: null, districts: [], cities: [] } },
    };
  });
};

describe("PersonalInfo address pincode matching", () => {
  beforeEach(() => {
    clearPincodeLookupCache();
    localStorage.clear();
    mockNavigate.mockReset();
    mockUpdatePersonal.mockReset().mockResolvedValue({ success: true });
    mockGetProfile.mockReset().mockResolvedValue({
      success: true,
      data: {
        firstName: basePersonal.firstName,
        lastName: basePersonal.lastName,
        email: basePersonal.email,
        personal: basePersonal,
      },
    });
    mockLookupPincode.mockReset();
    setupPincodeMock();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  it("blocks Save & Continue and shows red error when edited Current or Permanent Pin Code mismatches State", async () => {
    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    const currentPin = await screen.findByDisplayValue("400001");
    const permanentPin = await screen.findByDisplayValue("560001");

    fireEvent.change(currentPin, { target: { name: "currentPin", value: "110001" } });
    fireEvent.change(permanentPin, { target: { name: "permanentPin", value: "400001" } });

    await waitFor(() => {
      expect(screen.getAllByText("Pin Code does not match the selected State")).toHaveLength(2);
    });

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    await waitFor(() => {
      expect(mockUpdatePersonal).not.toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalled();
    });
  });

  it("shows red city mismatch error and blocks proceed until Pin Code matches City, then proceeds once fixed", async () => {
    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    const currentPin = await screen.findByDisplayValue("400001");

    fireEvent.change(currentPin, { target: { name: "currentPin", value: "411001" } });

    expect(await screen.findByText("Pin Code does not match the entered City")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    await waitFor(() => {
      expect(mockUpdatePersonal).not.toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalled();
    });

    fireEvent.change(currentPin, { target: { name: "currentPin", value: "400001" } });

    await waitFor(() => {
      expect(screen.queryByText("Pin Code does not match the entered City")).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    await waitFor(() => {
      expect(mockUpdatePersonal).toHaveBeenCalledTimes(1);
      expect(mockNavigate).toHaveBeenCalledWith("/academic-credentials");
    });
  });

  it("auto-populates empty State and City from backend lookup without hiding mismatched edits", async () => {
    mockGetProfile.mockResolvedValue({
      success: true,
      data: {
        firstName: "Asha",
        lastName: "Rao",
        email: "asha@example.com",
        personal: {
          ...basePersonal,
          currentAddress: { state: "", city: "", pincode: "", addressLine1: "Sector 18" },
        },
      },
    });

    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    const currentPin = (await screen.findAllByPlaceholderText("6 digit Pin Code"))[0];
    fireEvent.change(currentPin, { target: { name: "currentPin", value: "201301" } });

    await waitFor(() => {
      expect(mockLookupPincode).toHaveBeenCalledWith("201301");
      expect(screen.getByText("Noida")).toBeInTheDocument();
      expect(screen.getByText("Uttar Pradesh")).toBeInTheDocument();
    });
  });

  it("maps backend VALIDATION_ERROR field errors directly to Pin Code fields on submit", async () => {
    mockUpdatePersonal.mockResolvedValueOnce({
      success: false,
      message: "Pincode 400001 belongs to Maharashtra, not Karnataka",
      fieldErrors: [
        { field: "currentPin", message: "Pincode 400001 belongs to Maharashtra, not Karnataka" },
      ],
    });

    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    await screen.findByDisplayValue("400001");
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    expect(
      await screen.findByText("Pincode 400001 belongs to Maharashtra, not Karnataka")
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("rejects leading-zero 6-digit Pin Code and mirrors validation when Same as Current Address is checked", async () => {
    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    await screen.findByDisplayValue("400001");
    const sameCheckbox = screen.getByLabelText("Same as Current Address");
    fireEvent.click(sameCheckbox);

    const currentPin = screen.getAllByDisplayValue("400001")[0];
    fireEvent.change(currentPin, { target: { name: "currentPin", value: "012345" } });

    await waitFor(() => {
      expect(screen.getAllByText("Enter a valid 6-digit Pin Code")).toHaveLength(2);
    });

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    await waitFor(() => {
      expect(mockUpdatePersonal).not.toHaveBeenCalled();
      expect(mockNavigate).not.toHaveBeenCalled();
    });
  });

  it("re-validates Pin Code when City or State changes, blocks Permanent Pin mismatch on submit, and handles API 400 error rejections", async () => {
    const { container } = render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    await screen.findByText("Mumbai");
    const currentCityTrigger = container.querySelector('button[name="currentCity"]');
    const permanentPin = screen.getByDisplayValue("560001");
    const permanentStateTrigger = container.querySelector('button[name="permanentState"]');

    // Selecting a different City triggers immediate re-verification against currentPin (400001 -> Mumbai)
    fireEvent.click(currentCityTrigger);
    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.includes("Pune")
      )
    );
    expect(await screen.findByText("Pin Code does not match the entered City")).toBeInTheDocument();

    fireEvent.click(currentCityTrigger);
    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.includes("Mumbai")
      )
    );
    await waitFor(() => {
      expect(screen.queryByText("Pin Code does not match the entered City")).toBeNull();
    });

    // Editing permanentPin with valid Karnataka prefix (570001 = Mysuru) while city is Bengaluru blocks Save & Continue
    fireEvent.change(permanentPin, { target: { name: "permanentPin", value: "570001" } });
    expect(await screen.findByText("Pin Code does not match the entered City")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    await waitFor(() => {
      expect(mockUpdatePersonal).not.toHaveBeenCalled();
    });

    // Editing permanentState clears permanentCity and re-triggers verification when PIN is 6 digits
    fireEvent.click(permanentStateTrigger);
    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.includes("Maharashtra")
      )
    );
    expect(await screen.findByText("Pin Code does not match the selected State")).toBeInTheDocument();

    fireEvent.click(permanentStateTrigger);
    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.includes("Karnataka")
      )
    );
    const permanentCityTrigger = container.querySelector('button[name="permanentCity"]');
    fireEvent.click(permanentCityTrigger);
    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.includes("Bengaluru")
      )
    );
    fireEvent.change(permanentPin, { target: { name: "permanentPin", value: "560001" } });
    await waitFor(() => {
      expect(screen.queryByText("Pin Code does not match the selected State")).toBeNull();
    });

    // Backend Axios rejection with VALIDATION_ERROR maps onto permanentPin
    mockUpdatePersonal.mockRejectedValueOnce({
      response: {
        data: {
          message: "Pincode 560001 mismatch",
          errors: [{ field: "permanentPin", message: "Pincode 560001 mismatch" }],
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    expect(await screen.findByText("Pincode 560001 mismatch")).toBeInTheDocument();
  });

  it("auto-populates both Current and Permanent State/City when Same as Current Address is enabled", async () => {
    mockGetProfile.mockResolvedValue({
      success: true,
      data: {
        firstName: "Asha",
        lastName: "Rao",
        email: "asha@example.com",
        personal: {
          ...basePersonal,
          currentAddress: { state: "", city: "", pincode: "", addressLine1: "Sector 18" },
          permanentAddress: { state: "", city: "", pincode: "", addressLine1: "", sameAsCurrent: true },
        },
      },
    });

    const { container } = render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    const sameCheckbox = await screen.findByLabelText("Same as Current Address");
    await waitFor(() => expect(sameCheckbox).toBeChecked());

    const currentPin = container.querySelector('input[name="currentPin"]');
    const currentAddress = container.querySelector('[name="currentAddress"]');
    fireEvent.change(currentAddress, { target: { name: "currentAddress", value: "Sector 18 Noida" } });
    fireEvent.change(currentPin, { target: { name: "currentPin", value: "201301" } });

    await waitFor(() => {
      expect(screen.getAllByText("Noida")).toHaveLength(2);
    });
  });

  it("accepts 150 characters in both address fields and shows their counters", async () => {
    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    const [currentAddress, permanentAddress] = await screen.findAllByLabelText(
      /Full Address/i,
      { selector: "textarea" },
    );
    const exactLimit = "A".repeat(150);

    expect(currentAddress).toHaveAttribute("maxLength", "150");
    expect(permanentAddress).toHaveAttribute("maxLength", "150");

    fireEvent.change(currentAddress, { target: { value: exactLimit } });
    fireEvent.change(permanentAddress, { target: { value: exactLimit } });

    expect(currentAddress).toHaveValue(exactLimit);
    expect(permanentAddress).toHaveValue(exactLimit);
    expect(screen.getAllByText("150/150")).toHaveLength(2);
  });

  it("clamps both address fields to 150 characters and mirrors the capped current address", async () => {
    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    const [currentAddress, permanentAddress] = await screen.findAllByLabelText(
      /Full Address/i,
      { selector: "textarea" },
    );
    const sameCheckbox = screen.getByLabelText("Same as Current Address");
    const overLimit = "B".repeat(151);

    fireEvent.change(currentAddress, { target: { value: overLimit } });
    fireEvent.change(permanentAddress, { target: { value: overLimit } });

    expect(currentAddress).toHaveValue("B".repeat(150));
    expect(permanentAddress).toHaveValue("B".repeat(150));
    expect(screen.getAllByText("150/150")).toHaveLength(2);

    fireEvent.click(sameCheckbox);
    expect(sameCheckbox).toBeChecked();
    expect(currentAddress).toHaveValue("B".repeat(150));
    expect(permanentAddress).toHaveValue("B".repeat(150));
    expect(permanentAddress).toBeDisabled();
  });

  it("mirrors the clamped Current Address when Same as Current Address is enabled", async () => {
    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    const [currentAddress, permanentAddress] = await screen.findAllByLabelText(
      /Full Address/i,
      { selector: "textarea" },
    );
    const sameCheckbox = screen.getByLabelText("Same as Current Address");
    const overLimit = "C".repeat(151);

    fireEvent.click(sameCheckbox);
    expect(sameCheckbox).toBeChecked();

    fireEvent.change(currentAddress, { target: { value: overLimit } });

    expect(currentAddress).toHaveValue("C".repeat(150));
    expect(permanentAddress).toHaveValue("C".repeat(150));
    expect(screen.getAllByText("150/150")).toHaveLength(2);
  });

  it("accepts 462021 for Madhya Pradesh / BHOPAL in both Current and Permanent Address when lookup is unverified and keeps PIN as string", async () => {
    mockLookupPincode.mockImplementation(async (pin) => {
      if (pin === "462021") {
        return {
          success: true,
          data: { data: { valid: null, state: null, districts: [], cities: [] } },
        };
      }
      return { success: true, data: { data: { valid: null, state: null, districts: [], cities: [] } } };
    });

    mockGetProfile.mockResolvedValue({
      success: true,
      data: {
        firstName: "Asha",
        lastName: "Rao",
        email: "asha@example.com",
        personal: {
          ...basePersonal,
          currentAddress: {
            state: "Madhya Pradesh",
            city: "BHOPAL",
            pincode: "462021",
            addressLine1: "BHEL Township",
          },
          permanentAddress: {
            state: "Madhya Pradesh",
            city: "BHOPAL",
            pincode: "462021",
            addressLine1: "BHEL Township",
            sameAsCurrent: false,
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByDisplayValue("462021")).toHaveLength(2);
    });

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));

    await waitFor(() => {
      expect(mockUpdatePersonal).toHaveBeenCalledTimes(1);
    });

    const submitted = mockUpdatePersonal.mock.calls[0][0];
    expect(submitted.currentAddress.pincode).toBe("462021");
    expect(typeof submitted.currentAddress.pincode).toBe("string");
    expect(submitted.permanentAddress.pincode).toBe("462021");
    expect(typeof submitted.permanentAddress.pincode).toBe("string");
    expect(screen.queryByText("Enter a valid Indian Pin Code")).toBeNull();
  });

  it("disables City before State selection, filters City by State, clears City on State change, retains PIN without repopulating old City, and submits valid payload", async () => {
    mockGetProfile.mockResolvedValue({
      success: true,
      data: {
        firstName: "Asha",
        lastName: "Rao",
        email: "asha@example.com",
        personal: {
          ...basePersonal,
          currentAddress: { state: "", city: "", pincode: "", addressLine1: "12 MG Road" },
          permanentAddress: { state: "", city: "", pincode: "", addressLine1: "45 Brigade Road", sameAsCurrent: false },
        },
      },
    });

    const { container } = render(
      <MemoryRouter>
        <PersonalInfo />
      </MemoryRouter>
    );

    const currentStateTrigger = await waitFor(() => {
      const btn = container.querySelector('button[name="currentState"]');
      expect(btn).toBeInTheDocument();
      return btn;
    });
    const currentCityTrigger = container.querySelector('button[name="currentCity"]');
    const currentPinInput = container.querySelector('input[name="currentPin"]');

    // City is disabled before State is selected
    expect(currentCityTrigger).toBeDisabled();

    // Select Maharashtra -> City enables and lists Maharashtra cities (Mumbai, Pune), not Bengaluru
    fireEvent.click(currentStateTrigger);
    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.trim() === "Maharashtra"
      )
    );
    expect(currentCityTrigger).toBeEnabled();
    fireEvent.click(currentCityTrigger);
    const mhOptions = Array.from(document.querySelectorAll('[role="option"]')).map((el) => el.textContent);
    expect(mhOptions).toContain("Mumbai");
    expect(mhOptions).toContain("Pune");
    expect(mhOptions).not.toContain("Bengaluru");

    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.trim() === "Mumbai"
      )
    );
    expect(currentCityTrigger).toHaveTextContent("Mumbai");

    // Enter matching PIN 400001
    fireEvent.change(currentPinInput, { target: { name: "currentPin", value: "400001" } });
    await waitFor(() => expect(mockLookupPincode).toHaveBeenCalledWith("400001"));

    // Enable Same as Current Address -> mirrors Maharashtra, Mumbai, 400001
    const sameCheckbox = screen.getByLabelText("Same as Current Address");
    fireEvent.click(sameCheckbox);
    const permanentCityTrigger = container.querySelector('button[name="permanentCity"]');
    expect(permanentCityTrigger).toBeDisabled();
    expect(permanentCityTrigger).toHaveTextContent("Mumbai");

    // Change Current State to Karnataka while 400001 is still in PIN:
    // 1. Both currentCity and mirrored permanentCity are cleared
    // 2. PIN 400001 is retained (not cleared), and old PIN lookup does NOT repopulate Mumbai
    fireEvent.click(currentStateTrigger);
    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.trim() === "Karnataka"
      )
    );
    expect(currentPinInput).toHaveValue("400001");
    expect(currentCityTrigger).toHaveTextContent("Select City");
    expect(permanentCityTrigger).toHaveTextContent("Select City");
    expect(await screen.findAllByText("Pin Code does not match the selected State")).toHaveLength(2);

    // User can still freely select a Karnataka City without deleting PIN first
    fireEvent.click(currentCityTrigger);
    fireEvent.click(
      Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent.trim() === "Bengaluru"
      )
    );
    expect(currentCityTrigger).toHaveTextContent("Bengaluru");

    // Update PIN to 560001 and submit -> succeeds with clean string values
    fireEvent.change(currentPinInput, { target: { name: "currentPin", value: "560001" } });
    await waitFor(() => {
      expect(screen.queryByText("Pin Code does not match the selected State")).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: /Save & Continue/i }));
    await waitFor(() => {
      expect(mockUpdatePersonal).toHaveBeenCalledTimes(1);
    });
    expect(mockUpdatePersonal.mock.calls[0][0].currentAddress).toMatchObject({
      state: "Karnataka",
      city: "Bengaluru",
      pincode: "560001",
    });
    expect(mockUpdatePersonal.mock.calls[0][0].permanentAddress).toMatchObject({
      state: "Karnataka",
      city: "Bengaluru",
      pincode: "560001",
      sameAsCurrent: true,
    });
  });
});
