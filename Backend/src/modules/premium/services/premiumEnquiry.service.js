import { randomInt } from "node:crypto";
import premiumEnquiry from "../repositories/premiumEnquiry.repository.js";
import ApiError from "../../../utils/apiError.util.js";
import EnquiryCounter from "../models/enquiryCounter.model.js";
import {
  isValidEmailSyntax,
  normalizeEmail,
} from "../../../utils/validation.util.js";

const generateEnquiryId = async (program) => {
  const year = new Date().getFullYear();

  const prefixMap = {
    PREMIUM_INTERNSHIP: "PIP",
    CORPORATE_LAUNCHPAD: "CLP",
    GENERAL: "GEN",
  };

  const prefix = prefixMap[program];

  if (!prefix) {
    throw new ApiError(400, "Invalid enquiry program");
  }

  const counter = await EnquiryCounter.findOneAndUpdate(
    {
      program,
      year,
    },
    {
      $inc: {
        sequence: 1,
      },
    },
    {
      returnDocument: "after",
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );

  if (counter.sequence > 9999) {
    throw new ApiError(
      400,
      `Enquiry limit reached for ${prefix}-${year}`
    );
  }

  const sequence = String(counter.sequence).padStart(4, "0");

  return `${prefix}-${year}-${sequence}`;
};

const createGeneralEnquiry = async (data) => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const ticketId = `#TK-${randomInt(10000, 100000)}`;
    try {
      return await premiumEnquiry.createNeedHelpRequest({
        ...data,
        ticketId,
      });
    } catch (error) {
      const isTicketIdCollision =
        error?.code === 11000 &&
        (error.keyPattern?.ticketId ||
          error.message?.includes("ticketId_1"));
      if (!isTicketIdCollision) throw error;
    }
  }

  throw new ApiError(503, "Unable to generate a unique ticket ID.");
};

const createNeedHelpRequest = async (needHelpData) => {
  const normalizedEmail = normalizeEmail(needHelpData.email);
  if (!isValidEmailSyntax(normalizedEmail)) {
    throw new ApiError(400, "Invalid email format");
  }

  const normalizedData = {
    ...needHelpData,
    email: normalizedEmail,
    whatsappNumber: needHelpData.whatsappNumber.trim(),
    program: needHelpData.program || "GENERAL",
  };

  const existingRequest =
    await premiumEnquiry.findExistingRequest(
      normalizedData.email,
      normalizedData.whatsappNumber,
      normalizedData.program
    );

  if (existingRequest) {
    throw new ApiError(
      409,
      "An active enquiry already exists for this program."
    );
  }

  const enquiryId = await generateEnquiryId(
    normalizedData.program
  );

  const enquiryData = {
    ...normalizedData,
    enquiryId,
  };
  const enquiry =
    normalizedData.program === "GENERAL"
      ? await createGeneralEnquiry(enquiryData)
      : await premiumEnquiry.createNeedHelpRequest(enquiryData);

  return enquiry;
};

export default {
  createNeedHelpRequest,
};
