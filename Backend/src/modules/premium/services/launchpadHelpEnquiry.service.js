import * as helpEnquiryRepository from "../repositories/launchpasHelpEnquiry.repository.js";

const formatTicketNumber = (id) =>
  `CLP-${String(id).slice(-6).toUpperCase()}`;

const formatHelpEnquirySummary = (enquiry) => ({
  id: enquiry._id,
  ticketNumber: formatTicketNumber(enquiry._id),
  fullName: enquiry.fullName,
  email: enquiry.email,
  mobileNumber: enquiry.mobileNumber,
  city: enquiry.city || "",
  college: enquiry.college || "",
  qualification: enquiry.qualification || "",
  academicStatus: enquiry.academicStatus || "",
  passingYear: enquiry.passingYear || "",
  careerDomain: enquiry.careerDomain || "",
  workMode: enquiry.workMode || "",
  preferredLocation: enquiry.preferredLocation || "",
  experienceLevel: enquiry.experienceLevel || "",
  skills: enquiry.skills || "",
  joiningAvailability: enquiry.joiningAvailability || "",
  programCommitment: enquiry.programCommitment || "",
  topic: enquiry.topic,
  question: enquiry.question || "",
  contactMethod: enquiry.contactMethod || "",
  callbackTime: enquiry.callbackTime || "",
  consentAccepted: Boolean(enquiry.consentAccepted),
  status: enquiry.status === "NEW" ? "PENDING" : enquiry.status,
  createdAt: enquiry.createdAt,
});

export const submitHelpEnquiry = async (enquiryData, userId = null) => {
  const existingActive = await helpEnquiryRepository.findActiveHelpEnquiry({
    userId,
    email: enquiryData.email,
    mobileNumber: enquiryData.mobileNumber,
  });

  if (existingActive) {
    return {
      alreadyExists: true,
      enquiry: formatHelpEnquirySummary(existingActive),
    };
  }

  const enquiry = await helpEnquiryRepository.createHelpEnquiry({
    userId: userId || null,
    fullName: enquiryData.fullName,
    mobileNumber: enquiryData.mobileNumber,
    email: enquiryData.email,
    city: enquiryData.city,
    college: enquiryData.college,
    qualification: enquiryData.qualification,
    academicStatus: enquiryData.academicStatus,
    passingYear: enquiryData.passingYear,
    careerDomain: enquiryData.careerDomain,
    workMode: enquiryData.workMode,
    preferredLocation: enquiryData.preferredLocation || "",
    experienceLevel: enquiryData.experienceLevel,
    skills: enquiryData.skills,
    joiningAvailability: enquiryData.joiningAvailability,
    programCommitment: enquiryData.programCommitment,
    topic: enquiryData.topic,
    question: enquiryData.question || "",
    contactMethod: enquiryData.contactMethod,
    callbackTime: enquiryData.callbackTime || "",
    consentAccepted: Boolean(enquiryData.consentAccepted),
  });

  return {
    alreadyExists: false,
    enquiry: formatHelpEnquirySummary(enquiry),
  };
};
