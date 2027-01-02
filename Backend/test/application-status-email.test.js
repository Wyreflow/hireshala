import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: applicationService } = await import(
  "../src/modules/application/services/application.service.js"
);
const { default: applicationRepository } = await import(
  "../src/modules/application/repositories/application.repository.js"
);
const { default: Candidate } = await import(
  "../src/modules/candidate/models/candidate.model.js"
);
const { default: User } = await import(
  "../src/modules/auth/models/user.model.js"
);
const emailService = (await import("../src/services/email.service.js")).default;
const { default: statusUpdatedTemplate } = await import(
  "../src/templates/emails/application-status-updated.template.js"
);

test("application status updates email the student once with old and new statuses", async () => {
  const originals = {
    verifyRecruiterOwnership: applicationRepository.verifyRecruiterOwnership,
    getApplicationById: applicationRepository.getApplicationById,
    updateApplicationStatus: applicationRepository.updateApplicationStatus,
    findOne: Candidate.findOne,
    findById: User.findById,
    sendStatusEmail: emailService.sendApplicationStatusUpdatedEmail,
  };

  const application = {
    _id: "application-1",
    candidateId: "student-1",
    applicationType: "JOB",
    applicationCode: "APP-26-11",
    status: "INTERVIEW_SCHEDULED",
    statusHistory: [{ status: "INTERVIEW_SCHEDULED", changedAt: new Date("2026-12-18T10:00:00Z") }],
  };
  const previousApplication = {
    ...application,
    jobId: {
      title: "Software Engineer",
      companyName: "HireShala",
      companyId: { organizationName: "HireShala" },
    },
  };
  const sentEmails = [];

  try {
    applicationRepository.verifyRecruiterOwnership = async () => true;
    applicationRepository.getApplicationById = async () => ({
      ...previousApplication,
      status: application.status,
    });
    applicationRepository.updateApplicationStatus = async (_id, status) => {
      application.status = status;
      application.statusHistory.push({ status, changedAt: new Date("2026-12-18T11:00:00Z") });
      return application;
    };
    Candidate.findOne = async () => ({
      firstName: "Aditi",
      lastName: "Sharma",
    });
    User.findById = () => ({
      select: async () => ({ email: "aditi@example.com" }),
    });
    emailService.sendApplicationStatusUpdatedEmail = async (data) => {
      sentEmails.push(data);
    };

    await applicationService.updateApplicationStatus(
      "application-1",
      "recruiter-1",
      "REJECTED",
    );
    await applicationService.updateApplicationStatus(
      "application-1",
      "recruiter-1",
      "REJECTED",
    );

    assert.equal(sentEmails.length, 1);
    assert.deepEqual(sentEmails[0], {
      to: "aditi@example.com",
      studentName: "Aditi Sharma",
      opportunityTitle: "Software Engineer",
      companyName: "HireShala",
      applicationId: "APP-26-11",
      previousStatus: "Interview Scheduled",
      newStatus: "Rejected",
      updatedOn: application.statusHistory[1].changedAt,
    });

    const rendered = statusUpdatedTemplate(sentEmails[0]);
    assert.match(rendered.subject, /status has been updated/i);
    assert.match(rendered.text, /Previous Status: Interview Scheduled/);
    assert.match(rendered.text, /Updated Status: Rejected/);
    assert.match(rendered.html, /View My Application/);

    const selectedEmail = statusUpdatedTemplate({
      studentName: "Aditi Sharma",
      opportunityTitle: "Software Engineer",
      companyName: "HireShala",
      applicationId: "APP-26-11",
      newStatus: "Selected",
      updatedOn: new Date("2026-12-18T11:00:00Z"),
    });
    assert.match(selectedEmail.subject, /application has been selected/i);
    assert.match(selectedEmail.text, /Congratulations!/);
    assert.match(selectedEmail.text, /marked as Selected/);
    assert.match(selectedEmail.text, /Status: Selected/);
    assert.doesNotMatch(selectedEmail.text, /Previous Status:/);
    assert.match(selectedEmail.html, /Keep up the great work/);
  } finally {
    applicationRepository.verifyRecruiterOwnership =
      originals.verifyRecruiterOwnership;
    applicationRepository.getApplicationById = originals.getApplicationById;
    applicationRepository.updateApplicationStatus =
      originals.updateApplicationStatus;
    Candidate.findOne = originals.findOne;
    User.findById = originals.findById;
    emailService.sendApplicationStatusUpdatedEmail =
      originals.sendStatusEmail;
  }
});
