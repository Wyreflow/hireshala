
//only PUBLIC_ROLE 
import { ROLES, PUBLIC_ROLES, STUDENT_ROLES } from "../../../constants/roles.constant.js";
import Candidate from "../../candidate/models/candidate.model.js";
import Recruiter from "../../recruiter/models/recruiter.model.js";
 
 

import ApiError from "../../../utils/apiError.util.js";

import logger from "../../../config/logger.config.js";
import { createWelcomeNotification } from "../../notification/services/welcome-notification.service.js";


import {
    findUserByEmail,
    
    createUser
}
from "../repositories/auth.repository.js";



const registerService = async(userData)=>{


    const {
        firstName,
        lastName,
        email,
        password,
        role
    } = userData;



    // Role validation

    if(!PUBLIC_ROLES.includes(role)){


        throw new ApiError(
            400,
            "Invalid role. Only student, candidate, and recruiter can register."
        );

    }



    // Check existing email

    const existingEmail =
    await findUserByEmail(email);



    if(existingEmail){


        throw new ApiError(
            409,
            "Email already registered"
        );

    }





 




    // Create user

    const user = await createUser({

        firstName,
        lastName,
        email,
        
        password,
        role

    });

    if (user.role === ROLES.RECRUITER) {
        const existingRecruiter = await Recruiter.findOne({ userId: user._id }).lean();
        if (!existingRecruiter) {
            const safeFirst = String(firstName || "").trim().length >= 2 ? String(firstName).trim() : "Recruiter";
            const safeLast = String(lastName || "").trim().length >= 2 ? String(lastName).trim() : "Account";
            await Recruiter.createWithRecruiterUniqueId({
                userId: user._id,
                firstName: safeFirst,
                lastName: safeLast,
                companyName: "Pending Company",
                personalEmail: String(email || "").toLowerCase().trim(),
                accountStatus: "under_review",
                profileCompleted: false,
            });
        }
    } else if (STUDENT_ROLES.includes(user.role)) {
        const existingCandidate = await Candidate.findOne({ userId: user._id }).lean();
        if (!existingCandidate) {
            const safeFirst = String(firstName || "").trim().length >= 2 ? String(firstName).trim() : "Student";
            const safeLast = String(lastName || "").trim().length >= 2 ? String(lastName).trim() : "Account";
            await Candidate.create({
                userId: user._id,
                firstName: safeFirst,
                lastName: safeLast,
            });
        }
    }

    await createWelcomeNotification(user, { source: "signup" });



    logger.info(
        "User registered successfully",
        {
            userId:user._id,
            role:user.role
        }
    );



    return user;


};



export default registerService;
 
