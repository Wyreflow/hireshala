import { Interview } from "../models/interview.model.js";
import Candidate from "../../candidate/models/candidate.model.js";

export const create = ({
  applicationId,
  jobId,
  internshipId,
  recruiterId,
  scheduledAt,
  interviewType,
  durationMinutes,
  meetingLink,
  location,
  notes,
  timezone,
}) => {
  return Interview.create({
    applicationId,
    jobId,
    internshipId,
    recruiterId,
    scheduledAt,
    interviewType,
    durationMinutes,
    meetingLink,
    location,
    notes,
    timezone,
  });
};

export const findById = (id) => {
  return Interview.findById(id);
  // .populate("jobId")
  // .populate("applicationId");
};

export const update = (interviewId, payload) => {
  return Interview.findByIdAndUpdate(interviewId, payload, {
    new: true,
    runValidators: true,
  });
};

export const findRecruiterInterviews = async (
  recruiterId,
  status = null,
  page = 1,
  limit = 10,
) => {
  const filter = { recruiterId };

  if (status) {
    filter.status = status;
  }

  const pageNumber = Math.max(Number(page) || 1, 1);
  const limitNumber = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const [interviews, total] = await Promise.all([
    Interview.find(filter)
      .populate("jobId", "title")
      .populate("internshipId", "title")
      .populate({
        path: "applicationId",
        select: "candidateId",
        populate: {
          path: "candidateId",
          select: "_id email",
        },
      })
      .sort({ scheduledAt: 1 })
      .skip((pageNumber - 1) * limitNumber)
      .limit(limitNumber)
      .lean(),
    Interview.countDocuments(filter),
  ]);

  const userIds = [
    ...new Set(
      interviews
        .map((item) => item?.applicationId?.candidateId?._id || item?.applicationId?.candidateId)
        .filter(Boolean)
        .map(String)
    ),
  ];

  if (userIds.length > 0) {
    const candidates = await Candidate.find({ userId: { $in: userIds } })
      .select("userId firstName lastName")
      .lean();
    const nameByUserId = new Map(
      candidates.map((c) => [
        String(c.userId),
        { firstName: c.firstName || "", lastName: c.lastName || "" },
      ])
    );

    for (const item of interviews) {
      const candidateRef = item?.applicationId?.candidateId;
      const uid = candidateRef?._id || candidateRef;
      if (!uid) continue;
      const profile = nameByUserId.get(String(uid));
      if (profile && candidateRef && typeof candidateRef === "object") {
        candidateRef.firstName = profile.firstName;
        candidateRef.lastName = profile.lastName;
      }
    }
  }

  return {
    interviews,
    total,
    page: pageNumber,
    limit: limitNumber,
    totalPages: Math.ceil(total / limitNumber),
  };
};

export const findByApplicationId = (applicationId) => {
  return Interview.findOne({
    applicationId,
    status: { $in: ["UPCOMING", "RESCHEDULED"] },
  });
};
