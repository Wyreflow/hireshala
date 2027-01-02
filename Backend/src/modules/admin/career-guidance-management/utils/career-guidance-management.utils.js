import { Parser } from "json2csv";
import { buildSafeRegex } from "../../../../utils/regex.util.js";

export const buildGuidanceQuery = (query) => {
  const { status, search, startDate, endDate } = query;
  const queryObject = {};

  // Default filter: only paid consultations are shown on admin dashboard
  queryObject.paymentStatus = "SUCCESS";

  if (status) {
    queryObject.bookingStatus = status.trim().toUpperCase();
  }

  const pattern = buildSafeRegex(search);
  if (pattern) {
    queryObject.$or = [
      { fullName: pattern },
      { emailAddress: pattern },
      { mobileNumber: pattern },
    ];
  }

  if (startDate || endDate) {
    queryObject.bookingDate = {};
    if (startDate) {
      queryObject.bookingDate.$gte = startDate.trim();
    }
    if (endDate) {
      queryObject.bookingDate.$lte = endDate.trim();
    }
  }

  return queryObject;
};

export const GUIDANCE_CSV_FIELDS = [
  "S.No.",
  "Name",
  "Email",
  "Mobile No.",
  "Candidate Type",
  "Qualification",
  "Preferred Domain",
  "Career Status",
  "Support Needed",
  "Preferred Contact",
  "Booking Date",
  "Scheduled Time",
  "Status",
  "Calling Date",
  "Goals & Challenges",
];

export const formatGuidanceCsvRow = (req, index) => {
  let callingDateFormatted = "-";
  if (req?.callingDate) {
    const d = new Date(req.callingDate);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours() % 12 || 12).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    const ampm = d.getHours() >= 12 ? "PM" : "AM";
    callingDateFormatted = `${yyyy}-${mm}-${dd} ${hh}:${min} ${ampm}`;
  }

  return {
    "S.No.": String(index + 1).padStart(2, "0"),
    Name: req?.fullName,
    Email: req?.emailAddress,
    "Mobile No.": req?.mobileNumber,
    "Candidate Type": req?.candidateType || "-",
    Qualification: req?.qualification || "-",
    "Preferred Domain": req?.preferredDomain || "-",
    "Career Status": req?.careerStatus || "-",
    "Support Needed": req?.supportNeeded || "-",
    "Preferred Contact": req?.preferredContactMethod || "-",
    "Booking Date": req?.bookingDate || "-",
    "Scheduled Time": req?.scheduledTime || "-",
    Status: req?.bookingStatus,
    "Calling Date": callingDateFormatted,
    "Goals & Challenges": req?.goalsAndChallenges || "-",
  };
};

export const formatGuidanceCsvChunk = (requests, startIndex = 0, includeHeader = false) => {
  const data = requests.map((req, idx) => formatGuidanceCsvRow(req, startIndex + idx));
  const parser = new Parser({ fields: GUIDANCE_CSV_FIELDS, header: includeHeader });
  return parser.parse(data);
};

export const convertToCSV = (requests) => {
  const data = requests.map((req, index) => formatGuidanceCsvRow(req, index));
  const parser = new Parser({ fields: GUIDANCE_CSV_FIELDS });
  return parser.parse(data);
};
