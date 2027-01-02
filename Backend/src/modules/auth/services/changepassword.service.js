 import ApiError from "../../../utils/apiError.util.js";


import {
    findUserByIdWithPassword,
    updatePasswordAndClearToken,
} from "../repositories/auth.repository.js";
import { createNotification } from "../../notification/services/notification.service.js";
import { NOTIFICATION_TYPES } from "../../notification/models/notification.model.js";
import { ROLES } from "../../../constants/roles.constant.js";
import { sendRecruiterPasswordChangedEmail } from "../../../services/recruiter-email.service.js";
import { comparePassword } from "../../../utils/password.util.js";



export const changePasswordService = async(
    userId,
    data
)=>{


    const {
        currentPassword,
        newPassword,
        confirmPassword
    } = data;



    if(newPassword !== confirmPassword){

        throw new ApiError(
            400,
            "Passwords do not match"
        );

    }



    const user = await findUserByIdWithPassword(
        userId
    );


    if(!user){

        throw new ApiError(
            404,
            "User not found"
        );

    }

    // Block Google users
if(user.provider === "GOOGLE"){

    throw new ApiError(
        400,
        "Google account cannot change password. Please login using Google."
    );

}



    const isMatch =
        await user.comparePassword(
            currentPassword
        );


    if(!isMatch){

        throw new ApiError(
            401,
            "Current password is incorrect"
        );

    }

    const isSamePassword = await comparePassword(
        newPassword,
        user.password
    );

    if(isSamePassword){

        throw new ApiError(
            400,
            "New password must be different from current password."
        );

    }



    await updatePasswordAndClearToken(
        user,
        newPassword
    );

    if(user.role === ROLES.RECRUITER){
        void sendRecruiterPasswordChangedEmail({ userId: user._id });
    }

    await createNotification({
        recipient: user._id,
        title: "Password Updated",
        message: "Your account password was changed successfully.",
        type: NOTIFICATION_TYPES.PASSWORD_UPDATED,
        metadata: { action: "VIEW_SECURITY_SETTINGS" },
    });



    return true;

};
