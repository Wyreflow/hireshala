import mongoose from "mongoose";

// Career Preferences

// Chosen in the registration form; shown in the admin enrollments table and profile view.
const launchpadSelectionFields = {
  selectedProfile: { type: String, trim: true, maxlength: 150, default: null },
  selectedCandidateType: { type: String, trim: true, maxlength: 50, default: null },
  selectedQualification: { type: String, trim: true, maxlength: 100, default: null },
  selectedCareerDomain: { type: String, trim: true, maxlength: 150, default: null },
  selectedJoiningAvailability: { type: String, trim: true, maxlength: 100, default: null },
};

const careerPreferencesSchema = new mongoose.Schema(
  {
    preferredCareerDomain: {
      type: String,
      
      enum: [
        "Web Development",
        "Mobile App Development",
        "Artificial Intelligence (AI)",
        "Machine Learning",
        "Data Analytics",
        "Cloud Computing",
        "Cyber Security",
        "Site Reliability Engineering (SRE)",
        "Full Stack Development",
        "Data Administration",
        "Product Management",
        "Finance",
        "Sales",
        "Human Resource",
        "Business Development",
        "Graphic Design",
        "ERP & SAP",
        "Oracle Technologies",
        "CRM Management",
        "Game Development",
        "Animation & VFX",
        "Media & Entertainment",
        "Automotive Engineering",
        "Intellectual Property (IP)",
        "Software Development",
        "Data Science",
        "UI/UX Design",
        "Digital Marketing",
        "Others"
        
      ],
      required: true,
    },

    preferredJobRole: {
      type: String,
      enum: [
  "Backend Engineer / SDE-1",
  "Frontend Engineer",
  "Full Stack Developer",
  "Software Engineer",
  "Web Development",
  "Data Analytics",
  "Internet Of Things (IoT)",
  "Cloud Computing",
  "Quantum Computing",
  "AR/VR",
  "Network Engineering",
  "Automotive Engineering",
  "Intellectual Property (IP)",
  "Video Editing",
  "Aerospace Engineering",
  "Data Administration",
  "Product Management",
  "Finance",
  "Sales",
  "Human Resource",
  "Business Development",
  "Graphic Design",
  "ERP & SAP",
  "Oracle Technologies",
  "CRM Management",
  "Game Development",
  "Animation & VFX",
  "Others"
],
      required: true,
    },

    preferredWorkLocation: {
      type: String,
      enum: [
        "ONSITE",
        "REMOTE",
        "HYBRID",
        "OPEN_TO_ALL",
      ],
      required: true,
    },

    availabilityToJoin: {
      type: String,
      enum: [
        "IMMEDIATELY",
        "WITHIN_A_WEEK",
        "WITHIN_A_MONTH",
        "TWO_TO_THREE_MONTHS",
      ],
      required: true,
    },
  },
  {
    _id: false,
  }
);

// Skills & Experience

const skillsExperienceSchema = new mongoose.Schema(
  {
    technicalSkills: {
      type: [String],
      default: [],
    },

    projects: {
      type: String,
      trim: true,
      maxlength: 2000,
    },

    internshipExperience: {
      type: String,
      trim: true,
      maxlength: 1000,
    },

    linkedin: {
      type: String,
      trim: true,
    },

    github: {
      type: String,
      trim: true,
    },
  },
  {
    _id: false,
  }
);

// Declaration

const declarationSchema = new mongoose.Schema(
  {
    informationAccurate: {
      type: Boolean,
      default: false,
    },

    agreeToTermsAndConditions: {
      type: Boolean,
      default: false,
    },

    consentToPrivacyPolicy: {
      type: Boolean,
      default: false,
    },

    acknowledgeProgramPolicy: {
      type: Boolean,
      default: false,
    },

    acceptedAt: Date,
  },
  {
    _id: false,
  }
);

// Corporate Launchpad Application

const corporateLaunchpadApplicationSchema = new mongoose.Schema(
  {
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
      unique: true,
      index: true,
    },

    applicationId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      default: null,
    },

    careerPreferences: {
      type: careerPreferencesSchema,
      default: null,
    },

    skillsExperience: {
      type: skillsExperienceSchema,
      default: null,
    },

    declaration: {
      type: declarationSchema,
      default: null,
    },

  applicationStatus: {
  type: String,
  enum: ["DRAFT", "SUBMITTED"],
  default: "DRAFT",
  index: true,
},

reviewStatus: {
  type: String,
  enum: ["UNDER_REVIEW", "ACCEPTED", "REJECTED"],
  default: "UNDER_REVIEW",
  index: true,
},

    submittedAt: {
      type: Date,
      default: null,
    },

    ...launchpadSelectionFields,
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const CorporateLaunchpadApplication = mongoose.model(
  "CorporateLaunchpadApplication",
  corporateLaunchpadApplicationSchema
);

export default CorporateLaunchpadApplication;