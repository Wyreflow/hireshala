

import User from "../models/user.model.js";
import OTP from "../models/otp.model.js";
import Session from "../../admin/settings/models/session.model.js";
import { deleteRefreshToken } from "../../../utils/refreshTokenRedis.util.js";
import { emitSessionRevoked } from "../../../utils/sessionEvents.util.js";


// ===============================
// User Repository
// ===============================


// Find user by email (supports both with and without session)
export const findUserByEmail = async(email , session=null) => {
        let query= User.findOne({
            email
        }).select("+password");

        if(session){
            query=query.session(session);
        }

     return await query;
};





// Create user

export const createUser = async(userData , session=null)=>{

    if (["student", "candidate"].includes(userData.role)) {
      return await User.createStudentAccount(
        userData,
        session ? { session } : undefined
      );
    }

    if (session) {
    const [user] = await User.create(
      [userData],
      { session }
    );

    return user;
  }

  return await User.create(userData);
};



 // Find user by id

export const findUserById = async(id)=>{

    return await User.findById(id)
        .select("-password");

};
// OTP Repository
// ===============================


// Find OTP

export const findOtp = async(email, purpose)=>{

    return await OTP.findOne({
        email,
        purpose
    });

};



// Save OTP

export const createOtp = async(otpData)=>{

    return await OTP.create(
        otpData
    );

};



// Delete existing OTP

export const deleteOtp = async(email, purpose)=>{

    return await OTP.deleteOne({
        email,
        purpose
    });

};

// Create or update OTP (upsert to avoid race conditions)
export const createOrUpdateOtp = async(otpData)=>{

    return await OTP.findOneAndUpdate(
        {
            email: otpData.email,
            purpose: otpData.purpose
        },
        otpData,
        {
            upsert: true,
            new: true
        }
    );

};



// Update OTP

export const updateOtp = async(id, data)=>{

    return await OTP.findByIdAndUpdate(
        id,
        data,
        {
            new:true
        }
    );

};


// for forgot password, delete all OTPs for the user
export const findUserForPasswordReset = async(email)=>{

    return await User.findOne({
        email
    }).select("+password");

};



// for verify reset otp, find otp by email and purpose

export const findOtpByEmailAndPurpose = async(
    email,
    purpose
)=>{

    return await OTP.findOne({
        email,
        purpose
    });

};

// ===============================
// Reset Password Repository
// ===============================


// Update password

export const updatePasswordAndClearToken = async (user, newPassword) => {
  user.password = newPassword;
  user.tokenVersion = Number(user.tokenVersion || 0) + 1;
  user.tokensRevokedAt = new Date();
  const savedUser = await user.save();

  const userId = savedUser?._id || user?._id;
  if (userId) {
    await Promise.all([
      deleteRefreshToken(userId.toString()),
      Session.updateMany(
        { userId, isActive: true },
        {
          $set: {
            isActive: false,
            loggedOutAt: new Date(),
          },
        }
      ),
    ]);
    emitSessionRevoked(userId.toString(), "PASSWORD_CHANGED");
  }

  return savedUser;
};

// Find user by email without password

export const findUserByEmailWithoutPassword = async(email)=>{

    return await User.findOne({
        email
    });

};

// Update user profile

export const updateUserById = async (id, data) => {

    return await User.findByIdAndUpdate(
        id,
        data,
        {
            new: true,
            runValidators: true
        }
    ).select("-password");

};


 // Find user by id with password
export const findUserByIdWithPassword = async(id)=>{

    return await User.findById(id)
        .select("+password");

};




 // Update password
export const updatePassword = async (userId, newPassword) => {
    const user = await User.findById(userId).select("+password");

    if (!user) {
        return null;
    }

    user.password = newPassword;

    return await user.save();
};


// Update email and propagate across student/user records

const syncUserEmailAcrossCollections = async ({ userId, oldEmail, newEmail }) => {
    const normalizedOld = String(oldEmail || "").toLowerCase().trim();
    const normalizedNew = String(newEmail || "").toLowerCase().trim();
    if (!normalizedNew) return;

    const [
        { default: Candidate },
        { default: CareerGuidance },
        { default: Payment },
        { default: Offer },
        { ReferralAccount, ReferralRecord },
        { default: Subscription },
        { default: InternshipProgramQuery },
        { default: LaunchpadHelpEnquiry },
        { default: PremiumEnquiry },
    ] = await Promise.all([
        import("../../candidate/models/candidate.model.js"),
        import("../../career-guidance/models/career-guidance.model.js"),
        import("../../payment/models/payment.model.js"),
        import("../../offer/models/offer.model.js"),
        import("../../admin/refer-earn/referEarn.model.js"),
        import("../../admin/subscription-management/models/subscription.model.js"),
        import("../../premium/models/internshipProgramQuery.model.js"),
        import("../../premium/models/launchpadHelpEnquiry.model.js"),
        import("../../premium/models/premiumEnquiry.model.js"),
    ]);

    const candidate = await Candidate.findOne({ userId }).select("_id").lean();
    const candidateId = candidate?._id || null;

    const byOld = (field) => (normalizedOld ? [{ [field]: normalizedOld }] : []);

    const updates = [
        Payment.updateMany(
            { $or: [{ userId }, ...byOld("payerEmail")] },
            { $set: { payerEmail: normalizedNew } }
        ),
        Subscription.updateMany(
            { $or: [{ userId }, ...byOld("userEmail")] },
            { $set: { userEmail: normalizedNew } }
        ),
        ReferralAccount.updateMany(
            {
                $or: [
                    { userId },
                    ...(candidateId ? [{ candidateId }] : []),
                    ...byOld("email"),
                ],
            },
            { $set: { email: normalizedNew } }
        ),
        ReferralRecord.updateMany(
            {
                $or: [
                    { referredUserId: userId },
                    ...(candidateId ? [{ referredCandidateId: candidateId }] : []),
                    ...byOld("referredEmail"),
                ],
            },
            { $set: { referredEmail: normalizedNew } }
        ),
        InternshipProgramQuery.updateMany(
            { $or: [{ userId }, ...byOld("email")] },
            { $set: { email: normalizedNew } }
        ),
        LaunchpadHelpEnquiry.updateMany(
            { $or: [{ userId }, ...byOld("email")] },
            { $set: { email: normalizedNew } }
        ),
        PremiumEnquiry.updateMany(
            { $or: [{ userId }, ...byOld("email")] },
            { $set: { email: normalizedNew } }
        ),
    ];

    if (candidateId || normalizedOld) {
        updates.push(
            CareerGuidance.updateMany(
                {
                    $or: [
                        ...(candidateId ? [{ candidateId }] : []),
                        ...byOld("emailAddress"),
                    ],
                },
                { $set: { emailAddress: normalizedNew } }
            ),
            Offer.updateMany(
                {
                    $or: [
                        ...(candidateId ? [{ candidateId }] : []),
                        ...byOld("candidateEmail"),
                    ],
                },
                { $set: { candidateEmail: normalizedNew } }
            )
        );
    }

    await Promise.all(updates);
};

export const updateEmail = async(
    userId,
    newEmail
)=>{
    const existing = await User.findById(userId).select("email").lean();
    const oldEmail = existing?.email || "";

    const updatedUser = await User.findByIdAndUpdate(

        userId,

        {
            email:newEmail,
            isEmailVerified:true
        },

        {
            new:true,
            runValidators:true
        }

    ).select(
        "-password -refreshToken"
    );

    if (updatedUser) {
        await syncUserEmailAcrossCollections({
            userId: updatedUser._id || userId,
            oldEmail,
            newEmail: updatedUser.email || newEmail,
        });
    }

    return updatedUser;
};

// Find user by google id
 
export const findUserByGoogleId = async(googleId)=>{

    return await User.findOne({
        googleId
    }).select("-password");

};
// Create Google user

export const createGoogleUser = async(userData)=>{

    if (["student", "candidate"].includes(userData.role)) {
        return await User.createStudentAccount(userData);
    }

    return await User.create(
        userData
    );

};