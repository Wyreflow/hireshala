import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { academicsUpdateSchema } = await import(
  "../src/modules/candidate/validations/candidate.validation.js"
);
const { updateStudentBodySchema } = await import(
  "../src/modules/admin/candidate-management/validations/candidate-management.validation.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const candidateRepositoryModule = await import(
  "../src/modules/candidate/repositories/candidate.repository.js"
);
const candidateRepository = candidateRepositoryModule.default;

test("academics update validation accepts current academic year", () => {
  const parsed = academicsUpdateSchema.parse({
    higherEducation: {
      collegeName: "IIT Bombay",
      currentAcademicYear: "Final Year",
    },
  });
  assert.equal(parsed.higherEducation.currentAcademicYear, "Final Year");
});

test("admin update validation accepts current academic year", () => {
  const parsed = updateStudentBodySchema.parse({
    currentAcademicYear: "3rd Year",
  });
  assert.equal(parsed.currentAcademicYear, "3rd Year");
});

test("higher education schema includes current academic year", () => {
  const candidate = new Candidate({
    userId: "507f1f77bcf86cd799439011",
    academics: {
      higherEducation: {
        collegeName: "IIT Bombay",
        currentAcademicYear: "Final Year",
      },
    },
  });
  assert.equal(
    candidate.academics.higherEducation.currentAcademicYear,
    "Final Year",
  );
});

test("academics repository update persists nested current academic year", async () => {
  const CandidateModel = (await import(
    "../src/modules/candidate/models/candidate.model.js"
  )).default;
  const originalFindOne = CandidateModel.findOne;
  const fakeCandidate = {
    academics: {},
    save: async function () {
      return this;
    },
  };
  CandidateModel.findOne = async () => fakeCandidate;
  try {
    await candidateRepository.updateSection("user-1", "academics", {
      higherEducation: {
        collegeName: "IIT Bombay",
        currentAcademicYear: "Final Year",
        passingYear: 2032,
      },
    });
    assert.equal(
      fakeCandidate.academics.higherEducation.currentAcademicYear,
      "Final Year",
    );
  } finally {
    CandidateModel.findOne = originalFindOne;
  }
});
