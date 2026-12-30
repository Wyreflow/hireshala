import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { getSectionStatus, calculateProfileCompletion } = await import(
  "../src/modules/candidate/helper/profileCompletion.helper.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { personalUpdateSchema } = await import(
  "../src/modules/candidate/validations/candidate.validation.js"
);
const { default: candidateRepository } = await import(
  "../src/modules/candidate/repositories/candidate.repository.js"
);
const { default: candidateService } = await import(
  "../src/modules/candidate/services/candidate.service.js"
);
const { default: User } = await import("../src/modules/auth/models/user.model.js");
test("personal address validation accepts 150 characters and rejects 151 for current and permanent payload shapes", () => {
  const atLimit = "A".repeat(150);
  const overLimit = "A".repeat(151);

  assert.equal(
    personalUpdateSchema.safeParse({
      currentAddress: { addressLine1: atLimit },
    }).success,
    true,
  );
  assert.equal(
    personalUpdateSchema.safeParse({
      currentAddress: { addressLine1: overLimit },
    }).success,
    false,
  );

  for (const permanentAddress of [
    { sameAsCurrent: false, address: { addressLine1: atLimit } },
    { sameAsCurrent: false, addressLine1: atLimit },
  ]) {
    assert.equal(personalUpdateSchema.safeParse({ permanentAddress }).success, true);
  }
  for (const permanentAddress of [
    { sameAsCurrent: false, address: { addressLine1: overLimit } },
    { sameAsCurrent: false, addressLine1: overLimit },
    { sameAsCurrent: true, address: { addressLine1: overLimit } },
  ]) {
    assert.equal(personalUpdateSchema.safeParse({ permanentAddress }).success, false);
  }
});

test("personal address validation keeps addressLine1 trimmed and optional", () => {
  assert.equal(personalUpdateSchema.safeParse({}).success, true);

  const parsed = personalUpdateSchema.safeParse({
    currentAddress: { addressLine1: "  12 MG Road  " },
    permanentAddress: { address: {} },
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.currentAddress.addressLine1, "12 MG Road");
  assert.equal(parsed.data.permanentAddress.address.addressLine1, undefined);

  const blank = personalUpdateSchema.safeParse({
    currentAddress: { addressLine1: "   " },
  });
  assert.equal(blank.success, true);
  assert.equal(blank.data.currentAddress.addressLine1, "");
});

test("Mongoose addressLine1 max length applies to current and permanent addresses", async () => {
  const createCandidate = (currentAddressLine1, permanentAddressLine1) =>
    new Candidate({
      userId: "507f1f77bcf86cd799439088",
      firstName: "Asha",
      lastName: "Rao",
      personal: {
        currentAddress: { addressLine1: currentAddressLine1 },
        permanentAddress: {
          sameAsCurrent: false,
          address: { addressLine1: permanentAddressLine1 },
        },
      },
    });

  await assert.doesNotReject(
    createCandidate("C".repeat(150), "P".repeat(150)).validate(),
  );

  const currentOverLimit = createCandidate("C".repeat(151), "P".repeat(150));
  await assert.rejects(currentOverLimit.validate(), (error) => {
    assert.equal(error.errors["personal.currentAddress.addressLine1"].kind, "maxlength");
    return true;
  });

  const permanentOverLimit = createCandidate("C".repeat(150), "P".repeat(151));
  await assert.rejects(permanentOverLimit.validate(), (error) => {
    assert.equal(error.errors["personal.permanentAddress.address.addressLine1"].kind, "maxlength");
    return true;
  });
});

test("completed education credentials do not require language entries", () => {
  assert.equal(
    getSectionStatus({
      academics: {
        schoolEducation: {
          tenth: { percentageRange: "Above 60%" },
          twelfthOrDiploma: {
            type: "12th Standard",
            percentageRange: "Above 60%",
          },
        },
        higherEducation: {
          collegeName: "Example College",
          collegeLocation: "Example City",
          degree: "Bachelor of Technology",
          branch: "Computer Science",
          passingYear: 2025,
        },
        languages: [],
      },
    }).academics,
    true,
  );
});

test("education remains incomplete when required education credentials are missing", () => {
  assert.equal(
    getSectionStatus({
      academics: {
        schoolEducation: {
          tenth: { percentageRange: "Above 60%" },
        },
        higherEducation: {
          collegeName: "Example College",
          collegeLocation: "Example City",
          degree: "Bachelor of Technology",
          branch: "Computer Science",
          passingYear: 2025,
        },
      },
    }).academics,
    false,
  );
});

test("candidate with both experience flags false and saved fresher summary has a complete experience section", () => {
  assert.equal(
    getSectionStatus({
      experience: {
        workingExperience: "Fresher",
        hasInternshipExperience: false,
        internshipExperiences: [],
        hasFullTimeExperience: false,
        fullTimeExperiences: [],
      },
    }).experience,
    true,
  );
});

test("candidate with completed experience entries has a complete experience section", () => {
  assert.equal(
    getSectionStatus({
      experience: {
        hasInternshipExperience: true,
        internshipExperiences: [{ companyName: "Example", jobTitle: "Intern" }],
        hasFullTimeExperience: false,
        fullTimeExperiences: [],
      },
    }).experience,
    true,
  );
});

test("candidate with a true experience flag and no entries remains incomplete", () => {
  assert.equal(
    getSectionStatus({
      experience: {
        hasInternshipExperience: true,
        internshipExperiences: [],
        hasFullTimeExperience: false,
        fullTimeExperiences: [],
      },
    }).experience,
    false,
  );
});

test("candidate profile returns the persisted student ID from the populated user", async () => {
  const originalGetProfile = candidateRepository.getProfile;
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  let persistedStudentId;
  User.findOneAndUpdate = async (_filter, update) => {
    persistedStudentId = update.$set.studentId;
    return { studentId: persistedStudentId };
  };
  candidateRepository.getProfile = async (userId) => ({
    _id: "candidate-id",
    userId: {
      _id: userId,
      email: "student@example.com",
      role: "student",
      async save() {
        return this;
      },
    },
    firstName: "Student",
    lastName: "Example",
  });

  try {
    const profile = await candidateService.getCandidateProfile("507f1f77bcf86cd7994390ab");

    assert.equal(persistedStudentId, "HS4390AB");
    assert.equal(profile.studentId, persistedStudentId);
    assert.equal(profile.userId.studentId, persistedStudentId);
    assert.notEqual(profile.studentId, profile.userId._id);
  } finally {
    candidateRepository.getProfile = originalGetProfile;
    User.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("candidate profile does not change an existing student ID", async () => {
  const originalGetProfile = candidateRepository.getProfile;
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  User.findOneAndUpdate = async () => {
    assert.fail("existing student ID should not be reassigned");
  };
  candidateRepository.getProfile = async (userId) => ({
    _id: "candidate-id",
    userId: {
      _id: userId,
      email: "student@example.com",
      role: "candidate",
      studentId: "HS000123",
      async save() {
        return this;
      },
    },
    firstName: "Student",
    lastName: "Example",
  });

  try {
    const profile = await candidateService.getCandidateProfile("507f1f77bcf86cd7994390ab");

    assert.equal(profile.studentId, "HS000123");
    assert.equal(profile.userId.studentId, "HS000123");
    assert.notEqual(profile.studentId, profile.userId._id);
  } finally {
    candidateRepository.getProfile = originalGetProfile;
    User.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("concurrent candidate profile requests return the one atomically assigned ID", async () => {
  const originalGetProfile = candidateRepository.getProfile;
  const originalFindOneAndUpdate = User.findOneAndUpdate;
  const originalFindById = User.findById;
  let persistedStudentId;
  User.findOneAndUpdate = async (_filter, update) => {
    if (persistedStudentId) return null;
    persistedStudentId = update.$set.studentId;
    return { studentId: persistedStudentId };
  };
  User.findById = async () => ({ studentId: persistedStudentId });
  candidateRepository.getProfile = async (userId) => ({
    _id: `candidate-${userId}`,
    userId: {
      _id: userId,
      role: "student",
      async save() {
        return this;
      },
    },
  });

  try {
    const [first, second] = await Promise.all([
      candidateService.getCandidateProfile("507f1f77bcf86cd7994390ab"),
      candidateService.getCandidateProfile("507f1f77bcf86cd7994390ab"),
    ]);

    assert.match(persistedStudentId, /^HS[A-F0-9]{6}$/);
    assert.equal(first.studentId, persistedStudentId);
    assert.equal(second.studentId, persistedStudentId);
    assert.equal(first.userId.studentId, second.userId.studentId);
  } finally {
    candidateRepository.getProfile = originalGetProfile;
    User.findOneAndUpdate = originalFindOneAndUpdate;
    User.findById = originalFindById;
  }
});

test("candidate profile query selects student ID from the populated user", async () => {
  const originalFindOne = Candidate.findOne;
  let populateArguments;
  Candidate.findOne = (filter) => ({
    populate: (...args) => {
      populateArguments = { filter, args };
      return "profile-query";
    },
  });

  try {
    const result = candidateRepository.getProfile("mongo-user-id");

    assert.equal(result, "profile-query");
    assert.deepEqual(populateArguments, {
      filter: { userId: "mongo-user-id" },
      args: ["userId", "email isActive role isEmailVerified studentId"],
    });
  } finally {
    Candidate.findOne = originalFindOne;
  }
});

test("resume repository removes only the authenticated user's resume", async () => {
  const originalFindOneAndUpdate = Candidate.findOneAndUpdate;
  let args;
  Candidate.findOneAndUpdate = (...values) => {
    args = values;
    return {
      lean: async () => ({ _id: "candidate-id", userId: "user-1" }),
    };
  };

  try {
    const result = await candidateRepository.removeResume("user-1");

    assert.deepEqual(args, [
      { userId: "user-1" },
      { $unset: { resume: 1 } },
      { new: true, runValidators: true },
    ]);
    assert.equal(result.userId, "user-1");
  } finally {
    Candidate.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("resume deletion recalculates completion for the same candidate", async () => {
  const originals = {
    getProfile: candidateRepository.getProfile,
    removeResume: candidateRepository.removeResume,
    updateProfileStatus: candidateRepository.updateProfileStatus,
  };
  const calls = [];
  candidateRepository.getProfile = async (userId) => {
    calls.push(["getProfile", userId]);
    return { resume: { url: "https://example.com/resume.pdf" } };
  };
  candidateRepository.removeResume = async (userId) => {
    calls.push(["removeResume", userId]);
    return {
      userId,
      firstName: "Candidate",
      lastName: "Example",
      personal: {},
      academics: {},
      experience: {
        hasInternshipExperience: false,
        internshipExperiences: [],
        hasFullTimeExperience: false,
        fullTimeExperiences: [],
      },
      preferences: {},
      resume: undefined,
    };
  };
  candidateRepository.updateProfileStatus = async (...args) => {
    calls.push(["updateProfileStatus", ...args]);
    return { userId: args[0], profileCompletionPercentage: args[1], profileCompleted: args[2] };
  };

  try {
    const result = await candidateService.deleteCandidateResume("user-1");

    assert.deepEqual(calls, [
      ["getProfile", "user-1"],
      ["removeResume", "user-1"],
      ["updateProfileStatus", "user-1", 0, false],
    ]);
    assert.deepEqual(result, {
      userId: "user-1",
      profileCompletionPercentage: 0,
      profileCompleted: false,
    });
  } finally {
    Object.assign(candidateRepository, originals);
  }
});

test("resume deletion keeps the existing not-found behavior when no resume exists", async () => {
  const originalGetProfile = candidateRepository.getProfile;
  const originalRemoveResume = candidateRepository.removeResume;
  let removeResumeCalled = false;
  candidateRepository.getProfile = async () => ({ resume: null });
  candidateRepository.removeResume = async () => {
    removeResumeCalled = true;
  };

  try {
    await assert.rejects(
      () => candidateService.deleteCandidateResume("user-1"),
      (error) => error.statusCode === 404 && error.message === "No resume found",
    );
    assert.equal(removeResumeCalled, false);
  } finally {
    candidateRepository.getProfile = originalGetProfile;
    candidateRepository.removeResume = originalRemoveResume;
  }
});

const { preferencesUpdateSchema, skillsUpdateSchema } = await import(
  "../src/modules/candidate/validations/candidate.validation.js"
);

test("preferencesUpdateSchema validates skills, availabilityToJoin (including Within 15 Days), and willingToRelocate including false", () => {
  const parsedFalse = preferencesUpdateSchema.parse({
    preferredJobTypes: ["Internship"],
    preferredLocations: ["Pune"],
    workMode: "Remote",
    skills: [" React ", "Node.js", ""],
    availabilityToJoin: "Within a Month",
    willingToRelocate: false,
    openToWork: true,
  });

  assert.deepEqual(parsedFalse.skills, ["React", "Node.js"]);
  assert.equal(parsedFalse.availabilityToJoin, "Within a Month");
  assert.equal(parsedFalse.willingToRelocate, false);
  assert.equal(parsedFalse.openToWork, true);

  const parsedFifteenDays = preferencesUpdateSchema.parse({
    preferredJobTypes: ["Full-Time Job"],
    preferredLocations: ["Bengaluru"],
    workMode: "Hybrid",
    availabilityToJoin: "Within 15 Days",
    willingToRelocate: true,
  });

  assert.equal(parsedFifteenDays.availabilityToJoin, "Within 15 Days");
  assert.equal(parsedFifteenDays.willingToRelocate, true);
  assert.equal("skills" in parsedFifteenDays, false);
});

test("updateCandidateSection preserves Within 15 Days and legacy availability values", async () => {
  const originals = {
    getProfile: candidateRepository.getProfile,
    updateSection: candidateRepository.updateSection,
    updateProfileStatus: candidateRepository.updateProfileStatus,
  };

  const existingProfile = {
    userId: "user-avail-1",
    firstName: "Asha",
    lastName: "Rao",
    personal: {},
    academics: {},
    experience: {},
    preferences: {
      preferredJobTypes: ["Internship"],
      preferredLocations: ["Pune"],
      workMode: "Remote",
      skills: ["React"],
      availabilityToJoin: "Immediate",
      willingToRelocate: false,
    },
    resume: null,
  };

  let savedSectionPayload;
  candidateRepository.getProfile = async () => existingProfile;
  candidateRepository.updateSection = async (_userId, _section, data) => {
    savedSectionPayload = data;
    Object.assign(existingProfile.preferences, data);
    return existingProfile;
  };
  candidateRepository.updateProfileStatus = async (_userId, percentage, completed) => ({
    ...existingProfile,
    profileCompletionPercentage: percentage,
    profileCompleted: completed,
  });

  try {
    const updated = await candidateService.updateCandidateSection(
      "user-avail-1",
      "preferences",
      {
        preferredJobTypes: ["Internship"],
        preferredLocations: ["Pune"],
        workMode: "Remote",
        availabilityToJoin: "Within 15 Days",
        willingToRelocate: true,
      },
    );

    assert.equal(savedSectionPayload.availabilityToJoin, "Within 15 Days");
    assert.equal(updated.preferences.availabilityToJoin, "Within 15 Days");
    assert.deepEqual(updated.preferences.skills, ["React"]);
  } finally {
    Object.assign(candidateRepository, originals);
  }
});

test("skillsUpdateSchema and updateCandidateSkills persist skills canonically at preferences.skills without overwriting other fields", async () => {
  const parsed = skillsUpdateSchema.parse({
    skills: [" React ", "TypeScript", ""],
  });
  assert.deepEqual(parsed.skills, ["React", "TypeScript"]);

  const originals = {
    updateSection: candidateRepository.updateSection,
    updateProfileStatus: candidateRepository.updateProfileStatus,
  };

  const existingProfile = {
    userId: "user-skills-1",
    firstName: "Asha",
    lastName: "Rao",
    personal: {},
    academics: {},
    experience: {},
    preferences: {
      preferredJobTypes: ["Internship"],
      preferredLocations: ["Pune"],
      workMode: "Remote",
      availabilityToJoin: "Within 15 Days",
      willingToRelocate: true,
      skills: ["OldSkill"],
    },
    resume: { url: "https://drive.google.com/file/d/abc/view" },
  };

  candidateRepository.updateSection = async (_userId, section, data) => {
    assert.equal(section, "preferences");
    Object.assign(existingProfile.preferences, data);
    return existingProfile;
  };
  candidateRepository.updateProfileStatus = async (_userId, percentage, completed) => ({
    ...existingProfile,
    profileCompletionPercentage: percentage,
    profileCompleted: completed,
  });

  try {
    const updated = await candidateService.updateCandidateSkills("user-skills-1", [
      "React",
      "react",
      "Node.js",
    ]);

    assert.deepEqual(updated.preferences.skills, ["React", "Node.js"]);
    assert.equal(updated.preferences.availabilityToJoin, "Within 15 Days");
    assert.equal(updated.preferences.willingToRelocate, true);
    assert.equal(updated.resume.url, "https://drive.google.com/file/d/abc/view");
  } finally {
    Object.assign(candidateRepository, originals);
  }
});

test("preferencesUpdateSchema does not overwrite omitted optional fields with defaults", () => {
  const parsedPartial = preferencesUpdateSchema.parse({
    preferredJobTypes: ["Internship"],
    preferredLocations: ["Mumbai"],
    workMode: "On-site",
  });

  assert.equal("skills" in parsedPartial, false);
  assert.equal("availabilityToJoin" in parsedPartial, false);
  assert.equal("willingToRelocate" in parsedPartial, false);
  assert.equal("preferredRoles" in parsedPartial, false);
  assert.equal("preferredDomains" in parsedPartial, false);
});

test("updateCandidateSection for preferences persists skills, availabilityToJoin, and willingToRelocate without erasing omitted fields", async () => {
  const originals = {
    getProfile: candidateRepository.getProfile,
    updateSection: candidateRepository.updateSection,
    updateProfileStatus: candidateRepository.updateProfileStatus,
  };

  const existingProfile = {
    userId: "user-pref-1",
    firstName: "Asha",
    lastName: "Rao",
    personal: {},
    academics: {},
    experience: {},
    preferences: {
      preferredJobTypes: ["Internship"],
      preferredLocations: ["Pune"],
      preferredRoles: ["Frontend Developer"],
      preferredDomains: ["Frontend Developer"],
      workMode: "Remote",
      skills: ["React", "CSS"],
      availabilityToJoin: "Within a Month",
      willingToRelocate: true,
      openToWork: true,
    },
    resume: null,
  };

  let savedSectionPayload;
  candidateRepository.getProfile = async () => existingProfile;
  candidateRepository.updateSection = async (_userId, section, data) => {
    assert.equal(section, "preferences");
    savedSectionPayload = data;
    Object.assign(existingProfile.preferences, data);
    return existingProfile;
  };
  candidateRepository.updateProfileStatus = async (_userId, percentage, completed) => ({
    ...existingProfile,
    profileCompletionPercentage: percentage,
    profileCompleted: completed,
  });

  try {
    const updated = await candidateService.updateCandidateSection(
      "user-pref-1",
      "preferences",
      {
        preferredJobTypes: ["Internship"],
        preferredLocations: ["Pune"],
        workMode: "Remote",
        skills: ["React", "react", " TypeScript "],
        availabilityToJoin: "2-months",
        willingToRelocate: false,
      },
    );

    assert.deepEqual(savedSectionPayload.skills, ["React", "TypeScript"]);
    assert.equal(savedSectionPayload.availabilityToJoin, "2-3 Months");
    assert.equal(savedSectionPayload.willingToRelocate, false);
    assert.deepEqual(updated.preferences.skills, ["React", "TypeScript"]);
    assert.equal(updated.preferences.availabilityToJoin, "2-3 Months");
    assert.equal(updated.preferences.willingToRelocate, false);
    assert.equal(updated.preferences.openToWork, true);
  } finally {
    Object.assign(candidateRepository, originals);
  }
});

test("candidateRepository.updateSection initializes missing section and ignores undefined keys", async () => {
  const originalFindOne = Candidate.findOne;
  let savedDoc;
  Candidate.findOne = async () => ({
    preferences: undefined,
    async save() {
      savedDoc = this;
      return this;
    },
  });

  try {
    const result = await candidateRepository.updateSection("user-pref-2", "preferences", {
      workMode: "Hybrid",
      skills: undefined,
      willingToRelocate: false,
    });

    assert.equal(result.preferences.workMode, "Hybrid");
    assert.equal("skills" in result.preferences, false);
    assert.equal(result.preferences.willingToRelocate, false);
    assert.ok(savedDoc);
  } finally {
    Candidate.findOne = originalFindOne;
  }
});

const { experienceUpdateSchema } = await import(
  "../src/modules/candidate/validations/candidate.validation.js"
);

test("Candidate schema defines experience.workingExperience and experience.totalExperience as String paths", () => {
  const expSchema = Candidate.schema.path("experience").schema;
  assert.equal(expSchema.path("workingExperience")?.instance, "String");
  assert.equal(expSchema.path("totalExperience")?.instance, "String");

  const doc = new Candidate({
    userId: "507f1f77bcf86cd799439011",
    firstName: "Asha",
    lastName: "Rao",
    experience: {
      workingExperience: "1-2 yrs",
      totalExperience: "1-2 yrs",
      hasFullTimeExperience: true,
    },
  });

  assert.equal(doc.experience.workingExperience, "1-2 yrs");
  assert.equal(doc.experience.totalExperience, "1-2 yrs");
});

test("experienceUpdateSchema accepts workingExperience and totalExperience", () => {
  const parsed = experienceUpdateSchema.parse({
    workingExperience: " 2-3 yrs ",
    totalExperience: "2-3 yrs",
    hasFullTimeExperience: true,
    fullTimeExperiences: [{ companyName: "Acme", jobTitle: "Engineer" }],
  });

  assert.equal(parsed.workingExperience, "2-3 yrs");
  assert.equal(parsed.totalExperience, "2-3 yrs");

  const parsedNullable = experienceUpdateSchema.parse({
    workingExperience: null,
    totalExperience: "",
    hasInternshipExperience: false,
    internshipExperiences: [{ companyName: "", jobTitle: "" }],
    hasFullTimeExperience: true,
    fullTimeExperiences: [
      {
        companyName: "Acme",
        jobTitle: "Engineer",
        startDate: "2024-01-01",
        endDate: null,
        currentlyWorking: true,
      },
      {
        companyName: "Beta",
        jobTitle: "Intern",
        startDate: "2023-01-01",
        currentlyWorking: true,
      },
    ],
  });
  assert.equal(parsedNullable.workingExperience, null);
  assert.equal(parsedNullable.totalExperience, "");
  assert.deepEqual(parsedNullable.internshipExperiences, []);
  assert.equal(parsedNullable.fullTimeExperiences[0].endDate, null);
  assert.equal(parsedNullable.fullTimeExperiences[1].endDate, undefined);
});

test("updateCandidateSection for experience persists synced workingExperience/totalExperience, clears legacy top-level fields, handles currentlyWorking endDate, and returns recalculated completion", async () => {
  const originalFindOne = Candidate.findOne;
  const originalFindOneAndUpdate = Candidate.findOneAndUpdate;

  const unsetCalls = [];
  const doc = {
    userId: "507f1f77bcf86cd799439055",
    firstName: "Asha",
    lastName: "Rao",
    personal: {},
    academics: {},
    experience: {
      hasInternshipExperience: false,
      internshipExperiences: [],
      hasFullTimeExperience: false,
      fullTimeExperiences: [],
    },
    preferences: {},
    resume: null,
    set(key, val, opts) {
      unsetCalls.push({ key, val, opts });
    },
    markModified() {},
    async save() {
      return this;
    },
  };

  Candidate.findOne = (filter) => {
    const queryResult = {
      ...doc,
      populate: async () => ({
        ...doc,
        userId: { _id: filter.userId, email: "asha@example.com", role: "student", studentId: "HS123456" },
      }),
      then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
    };
    return queryResult;
  };

  Candidate.findOneAndUpdate = async (_filter, update) => ({
    ...doc,
    profileCompletionPercentage: update.$set.profileCompletionPercentage,
    profileCompleted: update.$set.profileCompleted,
  });

  try {
    const updated = await candidateService.updateCandidateSection(
      "507f1f77bcf86cd799439055",
      "experience",
      {
        workingExperience: "2-3 yrs",
        hasFullTimeExperience: true,
        fullTimeExperiences: [
          {
            companyName: "Acme",
            jobTitle: "Developer",
            startDate: "2024-02-01",
            endDate: "2025-01-01",
            currentlyWorking: true,
          },
        ],
      },
    );

    assert.equal(updated.experience.workingExperience, "2-3 yrs");
    assert.equal(updated.experience.totalExperience, "2-3 yrs");
    assert.equal(updated.experience.fullTimeExperiences[0].currentlyWorking, true);
    assert.equal(updated.experience.fullTimeExperiences[0].endDate, null);
    assert.equal(updated.profileCompletionPercentage, 20);
    assert.deepEqual(unsetCalls, [
      { key: "totalExp", val: undefined, opts: { strict: false } },
      { key: "workingExperience", val: undefined, opts: { strict: false } },
      { key: "totalExperience", val: undefined, opts: { strict: false } },
    ]);

    const fetched = await candidateService.getCandidateProfile("507f1f77bcf86cd799439055");
    assert.equal(fetched.experience.workingExperience, "2-3 yrs");
    assert.equal(fetched.experience.totalExperience, "2-3 yrs");
    assert.equal(fetched.experience.hasInternshipExperience, false);
    assert.deepEqual(fetched.experience.internshipExperiences, []);
    assert.equal(fetched.experience.hasFullTimeExperience, true);
    assert.equal(fetched.experience.fullTimeExperiences.length, 1);
  } finally {
    Candidate.findOne = originalFindOne;
    Candidate.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

const { default: candidateController } = await import(
  "../src/modules/candidate/controllers/candidate.controller.js"
);

test("candidateController.getProfile sets Cache-Control: no-store and returns full experience subdocument", async () => {
  const originalGetCandidateProfile = candidateService.getCandidateProfile;
  candidateService.getCandidateProfile = async () => ({
    _id: "cand-1",
    experience: {
      workingExperience: "1-2 yrs",
      totalExperience: "1-2 yrs",
      hasInternshipExperience: false,
      internshipExperiences: [],
      hasFullTimeExperience: true,
      fullTimeExperiences: [{ companyName: "Acme", jobTitle: "Dev", currentlyWorking: true, endDate: null }],
    },
  });

  const headers = {};
  let statusCode = null;
  let body = null;
  const res = {
    setHeader(name, value) {
      headers[name] = value;
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  try {
    await candidateController.getProfile({ user: { id: "user-1" } }, res, () => {});
    assert.equal(statusCode, 200);
    assert.match(headers["Cache-Control"], /no-store/);
    assert.equal(headers.Pragma, "no-cache");
    assert.equal(body.data.experience.workingExperience, "1-2 yrs");
    assert.equal(body.data.experience.totalExperience, "1-2 yrs");
  } finally {
    candidateService.getCandidateProfile = originalGetCandidateProfile;
  }
});

test("unfilled default experience stays incomplete until fresher or role details are saved", () => {
  const unfilled = calculateProfileCompletion({
    personal: {},
    academics: {},
    experience: {
      workingExperience: "",
      totalExperience: "",
      hasInternshipExperience: false,
      internshipExperiences: [],
      hasFullTimeExperience: false,
      fullTimeExperiences: [],
    },
    preferences: {},
    resume: null,
  });
  assert.equal(unfilled.status.experience, false);
  assert.equal(unfilled.percentage, 0);

  const fresherSaved = calculateProfileCompletion({
    personal: {},
    academics: {},
    experience: {
      workingExperience: "Fresher",
      totalExperience: "Fresher",
      hasInternshipExperience: false,
      internshipExperiences: [],
      hasFullTimeExperience: false,
      fullTimeExperiences: [],
    },
    preferences: {},
    resume: null,
  });
  assert.equal(fresherSaved.status.experience, true);
  assert.equal(fresherSaved.percentage, 20);
});

test("Student and College student experience summaries mark experience complete and reach 100% completion across profile, dashboard, and PATCH", async () => {
  const baseCompleteSections = {
    firstName: "Riya",
    lastName: "Verma",
    personal: {
      gender: "Female",
      contactNumber: "9876543210",
      whatsappNumber: "9876543210",
      currentAddress: {
        addressLine1: "MG Road",
        city: "Pune",
        state: "Maharashtra",
        pincode: "411001",
      },
      permanentAddress: { sameAsCurrent: true },
    },
    academics: {
      schoolEducation: {
        tenth: { percentageRange: "Above 60%" },
        twelfthOrDiploma: { type: "12th Standard", percentageRange: "Above 60%" },
      },
      higherEducation: {
        collegeName: "COEP",
        collegeLocation: "Pune",
        degree: "B.Tech",
        branch: "CSE",
        passingYear: 2026,
      },
    },
    preferences: {
      preferredJobTypes: ["Internship"],
      preferredLocations: ["Pune"],
      preferredRoles: ["Backend Developer"],
      workMode: "Remote",
    },
    resume: { url: "https://res.cloudinary.com/demo/raw/upload/v1/resume.pdf" },
  };

  for (const [workingExperience, totalExperience] of [
    ["Student", "Student"],
    ["College student", "College student"],
    ["college student", ""],
    ["", "STUDENT"],
  ]) {
    const completion = calculateProfileCompletion({
      ...baseCompleteSections,
      experience: {
        workingExperience,
        totalExperience,
        hasInternshipExperience: false,
        internshipExperiences: [],
        hasFullTimeExperience: false,
        fullTimeExperiences: [],
      },
    });
    assert.equal(completion.status.experience, true);
    assert.ok(completion.completed.includes("experience"));
    assert.ok(!completion.incomplete.includes("experience"));
    assert.equal(completion.percentage, 100);
    assert.deepEqual(completion.incomplete, []);

    const omittedFlagsCompletion = calculateProfileCompletion({
      ...baseCompleteSections,
      experience: { workingExperience, totalExperience },
    });
    assert.equal(omittedFlagsCompletion.status.experience, true);
    assert.equal(omittedFlagsCompletion.percentage, 100);
  }

  const parsedStudent = experienceUpdateSchema.parse({
    workingExperience: "College student",
    totalExperience: "College student",
    hasInternshipExperience: false,
    hasFullTimeExperience: false,
  });
  assert.equal(parsedStudent.workingExperience, "College student");
  assert.equal(parsedStudent.totalExperience, "College student");

  const originalGetProfile = candidateRepository.getProfile;
  const originalGetDashboardData = candidateRepository.getDashboardData;
  const originalFindOne = Candidate.findOne;
  const originalFindOneAndUpdate = Candidate.findOneAndUpdate;
  const originalUserUpdateOne = User.updateOne;

  const doc = {
    _id: "cand-student-1",
    userId: {
      _id: "507f1f77bcf86cd799439088",
      email: "riya@example.com",
      role: "student",
      studentId: "HS439088",
    },
    ...baseCompleteSections,
    experience: {
      workingExperience: "",
      totalExperience: "",
      hasInternshipExperience: false,
      internshipExperiences: [],
      hasFullTimeExperience: false,
      fullTimeExperiences: [],
    },
    profileCompletionPercentage: 80,
    profileCompleted: false,
    set() {},
    markModified() {},
    async save() {
      return this;
    },
  };

  try {
    Candidate.findOne = async () => doc;
    Candidate.findOneAndUpdate = async (_filter, update) => ({
      ...doc,
      profileCompletionPercentage: update.$set.profileCompletionPercentage,
      profileCompleted: update.$set.profileCompleted,
    });
    candidateRepository.getProfile = async () => doc;
    candidateRepository.getDashboardData = async () => doc;
    User.updateOne = async () => ({ modifiedCount: 1 });

    const patched = await candidateService.updateCandidateSection(
      "507f1f77bcf86cd799439088",
      "experience",
      {
        workingExperience: "College student",
        totalExperience: "College student",
        hasInternshipExperience: false,
        hasFullTimeExperience: false,
      },
    );
    assert.equal(patched.profileCompletionPercentage, 100);
    assert.equal(patched.profileCompleted, true);
    assert.equal(patched.experience.workingExperience, "College student");

    // Verify stale DB percentage/completed are recomputed on GET /candidate/profile and GET /candidate/dashboard
    doc.profileCompletionPercentage = 80;
    doc.profileCompleted = false;

    const fetchedProfile = await candidateService.getCandidateProfile("507f1f77bcf86cd799439088");
    assert.equal(fetchedProfile.profileCompletionPercentage, 100);
    assert.equal(fetchedProfile.profileCompleted, true);
    assert.ok(fetchedProfile.sections.completed.includes("experience"));
    assert.deepEqual(fetchedProfile.sections.incomplete, []);

    const dashboard = await candidateService.getCandidateDashboard("507f1f77bcf86cd799439088");
    assert.equal(dashboard.profileCompletionPercentage, 100);
    assert.equal(dashboard.profileCompleted, true);
    assert.ok(dashboard.sections.completed.includes("experience"));
    assert.deepEqual(dashboard.sections.incomplete, []);
  } finally {
    candidateRepository.getProfile = originalGetProfile;
    candidateRepository.getDashboardData = originalGetDashboardData;
    Candidate.findOne = originalFindOne;
    Candidate.findOneAndUpdate = originalFindOneAndUpdate;
    User.updateOne = originalUserUpdateOne;
  }
});