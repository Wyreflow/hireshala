 import mongoose from "mongoose";
import bcrypt from "bcrypt";

import { ALL_ROLES, ROLES } from "../../../constants/roles.constant.js";
import { DEFAULT_EMAIL_PREFERENCES } from "../../email-preferences/email-preference.constants.js";
import {
    buildStudentId,
    generateStudentId,
    isStudentIdDuplicateError,
} from "../utils/student-id.util.js";


const userSchema = new mongoose.Schema(
{
    email: {
        type: String,
        required: [true, "Email is required"],
        unique: true,
        index: true,
        trim: true,
        lowercase: true,
    },

     password: {
    type: String,
    minlength: 8,
    select: false,
    required: function () {
        return this.provider === "LOCAL";
    },
},


    role: {
        type: String,
        enum: ALL_ROLES,
        default: ROLES.STUDENT,
        index: true,
    },
    studentId: {
        type: String,
        trim: true,
    },
    provider: {
    type: String,
    enum: ["LOCAL", "GOOGLE"],
    default: "LOCAL",
},

googleId: {
    type: String,
    default: null,
},


     isEmailVerified: {
    type: Boolean,
    default: function () {
        return this.provider === "GOOGLE";
    },
},


    isActive: {
        type: Boolean,
        default: true,
    },

    blockReason: {
        type: String,
        trim: true,
        default: "",
    },

    lastLogin: {
        type: Date,
        default: null,
    },

    passwordChangedAt: {
        type: Date,
        default: null,
    },

    tokenVersion: {
        type: Number,
        default: 0,
    },

    tokensRevokedAt: {
        type: Date,
        default: null,
    },

    // Optional product-email choices managed from Account Settings.
    // Security, authentication, and payment emails are not controlled here.
    emailPreferences: {
        jobsAndInternships: {
            type: Boolean,
            default: DEFAULT_EMAIL_PREFERENCES.jobsAndInternships,
        },
        applicationAndProfileUpdates: {
            type: Boolean,
            default: DEFAULT_EMAIL_PREFERENCES.applicationAndProfileUpdates,
        },
        professionalAndGuidanceContent: {
            type: Boolean,
            default: DEFAULT_EMAIL_PREFERENCES.professionalAndGuidanceContent,
        },
    },

},
{
    timestamps:true,
    versionKey:false,
});

userSchema.index({ studentId: 1 }, { unique: true, sparse: true });
userSchema.index({ isEmailVerified: 1, role: 1 });
userSchema.index({ isActive: 1, "emailPreferences.jobsAndInternships": 1 });
userSchema.index({ isActive: 1, lastLogin: -1 });

export const assignStudentIdBeforeSave = function(){
    if (
        this.isNew &&
        [ROLES.STUDENT, ROLES.CANDIDATE].includes(this.role) &&
        !this.studentId
    ) {
        this.studentId = buildStudentId(this._id);
    }
};

userSchema.pre("save", assignStudentIdBeforeSave);

userSchema.statics.createStudentAccount = async function(userData, options) {
    const maxAttempts = 5;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const accountData = {
            ...userData,
            ...(attempt > 0 ? { studentId: generateStudentId() } : {}),
        };

        try {
            return await this.create(accountData, options);
        } catch (error) {
            if (!isStudentIdDuplicateError(error) || attempt === maxAttempts - 1) {
                throw error;
            }
        }
    }
};

userSchema.statics.saveStudentAccount = async function(user) {
    if (![ROLES.STUDENT, ROLES.CANDIDATE].includes(user.role) || user.studentId) {
        return await user.save();
    }

    await user.save();

    let studentId = buildStudentId(user._id);
    const maxAttempts = 5;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
            const savedUser = await this.findOneAndUpdate(
                {
                    _id: user._id,
                    $or: [
                        { studentId: { $exists: false } },
                        { studentId: null },
                        { studentId: "" },
                    ],
                },
                { $set: { studentId } },
                { new: true, runValidators: true },
            );

            if (savedUser) {
                user.studentId = savedUser.studentId;
                return user;
            }

            const existingUser = await this.findById(user._id);
            if (!existingUser) {
                throw new Error("Student account not found while assigning studentId");
            }

            user.studentId = existingUser.studentId;
            return user;
        } catch (error) {
            if (!isStudentIdDuplicateError(error) || attempt === maxAttempts - 1) {
                throw error;
            }
            studentId = generateStudentId();
        }
    }
};

 userSchema.pre("save", async function(){

    if(!this.isModified("password")){
        return;
    }

    if (!this.isNew) {
        this.passwordChangedAt = new Date(Date.now() - 1000);
    }

    this.password = await bcrypt.hash(
        this.password,
        12
    );

});

userSchema.methods.comparePassword = async function(password){

    return await bcrypt.compare(
        password,
        this.password
    );

};



const User = mongoose.model(
    "User",
    userSchema
);


export default User;
