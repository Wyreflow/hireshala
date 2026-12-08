 import ApiError from "../../../utils/apiError.util.js";
import { OTP_PURPOSE } from "../../../constants/otp.constant.js";
import { logoutUser } from "./logout.service.js";

import {
    findUserById,
    findUserByEmailWithoutPassword,
    updateEmail
} from "../repositories/auth.repository.js";

import {
    consumeVerifiedOtps
} from "../../../utils/otpRedis.util.js";


export const changeEmailService = async (userId, newEmail) => {

    newEmail = newEmail.toLowerCase().trim();

    const user = await findUserById(userId);

    if (!user) {
        throw new ApiError(404, "User not found");
    }

    if (newEmail === user.email.toLowerCase().trim()) {
        throw new ApiError(400, "New email must be different from the current email");
    }

    // Check whether new email is already registered
    const emailExists = await findUserByEmailWithoutPassword(newEmail);

    if (emailExists && emailExists._id.toString() !== user._id.toString()) {
        throw new ApiError(409, "Email already registered");
    }

    const otpRecordsConsumed = await consumeVerifiedOtps([
        {
            email: user.email,
            purpose: OTP_PURPOSE.CHANGE_EMAIL_CURRENT,
        },
        {
            email: newEmail,
            purpose: OTP_PURPOSE.CHANGE_EMAIL,
        },
    ]);

    if (!otpRecordsConsumed) {
        throw new ApiError(
            400,
            "Please verify the OTPs sent to your current and new email addresses first"
        );
    }

    try {
        const updatedUser = await updateEmail(userId, newEmail);
        if (!updatedUser) {
            throw new ApiError(404, "User not found");
        }
    } catch (error) {
        if (error.code === 11000) {
            throw new ApiError(409, "Email already registered");
        }
        throw error;
    }
     await logoutUser(userId); 

    return true;
};