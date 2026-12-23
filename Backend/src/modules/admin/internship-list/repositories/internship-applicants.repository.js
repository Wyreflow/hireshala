import Application from "../../../application/models/application.model.js";
import Internship from "../../../internship/models/internship.model.js";

export const findInternshipTitleById = async (internshipId) =>
  Internship.findById(internshipId).select("title").lean();

export const findApplicationsByInternshipId = async (internshipId) =>
  Application.find({ internshipId })
    .sort({ appliedAt: -1 })
    .populate("candidateId", "firstName lastName email studentId createdAt lastLogin")
    .lean();
