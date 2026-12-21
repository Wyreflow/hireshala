import mongoose from "mongoose";

const { Schema } = mongoose;



const addressSchema = new mongoose.Schema(
  {
    addressLine1: {
      type: String,
      trim: true,
    },

    addressLine2: {
      type: String,
      trim: true,
    },

    city: {
      type: String,
      trim: true,
    },

    state: {
      type: String,
      trim: true,
    },

    country: {
      type: String,
      trim: true,
      default: "India",
    },

    pincode: {
      type: String,
      trim: true,
    },
  },
  {
    _id: false,
  }
);


/* Personal  */
 const personalSchema = new mongoose.Schema(
  {

    gender: String,

    dateOfBirth: Date,

    contactNumber: String,

    whatsappNumber: String,


    currentAddress: {
      type: addressSchema,
      default: {},
    },

    permanentAddress: {
      sameAsCurrent: {
        type: Boolean,
        default: false,
      },

      address: {
        type: addressSchema,
        default: {},
      },
    },
  },
  {
    _id: false,
  }
);


/*  Academics  */

const schoolEducationSchema = new Schema(
  {
    tenth: {
      percentageRange: {
        type: String,
        enum: [

          "Below 60%",

          "Above 60%",

        ],
      },
    },

    twelfthOrDiploma: {
      type: {
        type: String,
        enum: ["12th Standard", "Diploma"],
      },

      
      percentageRange: {
        type: String,
        enum: [

          "Below 60%",

          "Above 60%",

        ],
      },
    },
  },
  {
    _id: false,
  }
);

const higherEducationSchema = new Schema(
  {
    collegeName: {
      type: String,
      trim: true,
      maxlength: 200,
    },

    collegeLocation: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    collegeState: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    degree: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    branch: {
      type: String,
      trim: true,
      maxlength: 150,
    },


    passingYear: {
      type: Number,
      min: 1950,
    },
  },
  {
    _id: false,
  }
);

const languageSchema = new Schema(
  {
    language: {
      type: String,
      trim: true,
    },

    proficiency: {
      type: String,
      trim: true,
    },
  },
  {
    _id: false,
  }
);

const academicsSchema = new Schema(
  {
    schoolEducation: {
      type: schoolEducationSchema,
    },

    higherEducation: {
      type: higherEducationSchema,
    },

    languages: {
      type: [languageSchema],
      default: [],
    },
  },
  {
    _id: false,
  }
);

/*  Experience */

const experienceItemSchema = new Schema(
  {
    companyName: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    jobTitle: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    employmentType: {
      type: String,
      trim: true,
      maxlength: 50,
    },

    startDate: {
      type: Date,
    },

    endDate: {
      type: Date,
    },

    currentlyWorking: {
      type: Boolean,
      default: false,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
  }
);

const experienceSchema = new Schema(
  {
    candidateType: {
      type: String,
      enum: ["student", "fresher", "experienced"],
      trim: true,
    },

    workingExperience: {
      type: String,
      trim: true,
      default: "",
    },

    totalExperience: {
      type: String,
      trim: true,
      default: "",
    },

    hasInternshipExperience: {
      type: Boolean,
      default: false,
    },

    internshipExperiences: {
      type: [experienceItemSchema],
      default: [],
    },

    studentExperiences: {
      type: [experienceItemSchema],
      default: [],
    },

    fresherExperiences: {
      type: [experienceItemSchema],
      default: [],
    },

    hasFullTimeExperience: {
      type: Boolean,
      default: false,
    },

    fullTimeExperiences: {
      type: [experienceItemSchema],
      default: [],
    },
  },
  {
    _id: false,
  }
);

/* Preferences */
 const preferencesSchema = new mongoose.Schema(
  {
    preferredJobTypes: {
      type: [String],
      required: true,
      default: [],
    },

    preferredLocations: {
      type: [String],
      required: true,
      default: [],
    },

    preferredRoles: {
      type: [String],
      required: false,
      default: [],
    },

    preferredDomains: {
      type: [String],
      required: false,
      default: [],
    },

    skills: {
      type: [String],
      required: false,
      default: [],
    },

    workMode: {
      type: String,
      default: null,
    },

    availabilityToJoin: {
      type: String,
    },

    willingToRelocate: {
      type: Boolean,
    },

    openToWork: {
      type: Boolean,
    },
  },
  {
    _id: false,
  }
);

/* Resume */
const resumeSchema = new Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    _id: false,
  }
);

export {
  personalSchema,
  addressSchema,
  schoolEducationSchema,
  higherEducationSchema,
  languageSchema,
  academicsSchema,
  experienceItemSchema,
  experienceSchema,
  preferencesSchema,
  resumeSchema,
};
