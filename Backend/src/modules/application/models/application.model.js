import mongoose from "mongoose";

export const Status = Object.freeze({
  UNDER_REVIEW: "UNDER_REVIEW",
  ONHOLD: "ONHOLD",
  ACCEPTED: "ACCEPTED",
  "REJECTED": "REJECTED",
  APPLIED: "APPLIED",
  SHORTLISTED: "SHORTLISTED",
  NOT_SHORTLISTED: "NOT_SHORTLISTED",
  INTERVIEW_SCHEDULED: "INTERVIEW_SCHEDULED",
  SELECTED: "SELECTED",
  WITHDRAWN: "WITHDRAWN",
  JOINING_PENDING: "JOINING_PENDING",
  OFFER_ACCEPTED: "OFFER_ACCEPTED",
  JOINED: "JOINED",
  NOT_JOINED: "NOT_JOINED",
  OFFER_DECLINED: "OFFER_DECLINED",
});

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(Status),
      required: true,
    },

    changedAt: {
      type: Date,
      default: Date.now,
    },

    note: {
      type: String,
      default: null,
    },
  },
  {
    _id: false,
  }
);


const applicationSchema = new mongoose.Schema(
  {
    applicationCode: {
      type: String,
      trim: true,
      match: /^APP-\d{2}-\d{2,}$/,
    },

    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    applicationType: {
      type: String,
      enum: ["JOB", "INTERNSHIP"],
      required: true,
    },

    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      default: null,
    },

    internshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Internship",
      default: null,
    },

    jobTitle: {
      type: String,
      trim: true,
      default: null,
    },

    companyName: {
      type: String,
      trim: true,
      default: null,
    },


    status: {
      type: String,
      enum: Object.values(Status),
      default: "APPLIED",
    },

    joiningDate: {
      type: Date,
      default: null,
    },

    joiningWorkMode: {
      type: String,
      default: null,
    },


    appliedAt: {
      type: Date,
      default: Date.now,
    },
resume: {
      url: String,
      publicId: String,
      fileName: String,
      fileType: String,
    },
    
       resumeId : {
        type: mongoose.Schema.Types.Mixed,
        default: null,
    },

    statusHistory: {
      type: [statusHistorySchema],
      default: [
        {
          status: "APPLIED",
          changedAt: new Date(),
        },
      ],
    },

  },
  {
    timestamps: true,
  }
);


// Prevent duplicate job applications
applicationSchema.index(
  {
    candidateId: 1,
    jobId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      jobId: {
        $type: "objectId",
      },
    },
  }
);


// Prevent duplicate internship applications
applicationSchema.index(
  {
    candidateId: 1,
    internshipId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      internshipId: {
        $type: "objectId",
      },
    },
  }
);


// Faster application listing
applicationSchema.index({
  candidateId: 1,
  createdAt: -1,
});

// Recruiter, admin & status-based application queries
applicationSchema.index({ jobId: 1, status: 1, createdAt: -1 });
applicationSchema.index({ internshipId: 1, status: 1, createdAt: -1 });
applicationSchema.index({ status: 1, createdAt: -1 });

applicationSchema.index(
  { applicationCode: 1 },
  {
    unique: true,
    partialFilterExpression: { applicationCode: { $type: "string" } },
  },
);


const Application = mongoose.model(
  "Application",
  applicationSchema
);


export default Application;
