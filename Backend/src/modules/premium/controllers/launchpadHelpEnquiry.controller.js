import STATUS_CODES from "http-status-codes";

import { submitHelpEnquiry } from "../services/launchpadHelpEnquiry.service.js";
import asyncHandler from "../../../utils/asyncHandler.util.js";
import ApiResponse from "../../../utils/apiResponse.util.js";

export const createHelpEnquiryController = asyncHandler(async (req, res) => {
    const result = await submitHelpEnquiry(req.body, req.user?.id || null);

    if (result.alreadyExists) {
        return res.status(STATUS_CODES.CONFLICT).json({
            success: false,
            statusCode: STATUS_CODES.CONFLICT,
            code: "ACTIVE_ENQUIRY_EXISTS",
            message: "You already have an active Corporate Launchpad enquiry.",
            data: result.enquiry,
        });
    }

    return res.status(STATUS_CODES.CREATED).json(
        new ApiResponse(
            STATUS_CODES.CREATED,
            result.enquiry,
            "Help enquiry submitted successfully."
        )
    );
});
