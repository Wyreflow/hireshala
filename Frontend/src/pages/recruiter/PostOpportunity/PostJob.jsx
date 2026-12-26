import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import toast from "react-hot-toast";

import RecruiterNavbar from "../Navbar/RecruiterNavbar";
import CustomSelect from "./components/CustomSelect";

const RichTextArea = lazy(() => import("./components/RichTextArea"));
import BackButton from "./components/BackButton";
import PageHeader from "./components/PageHeader";
import SkillsSection from "./components/SkillsSection";
import FormFooter from "./components/FormFooter";
import UnderReviewModal from "./components/UnderReviewModal";
import PublishingPlanModal from "./components/PublishingPlanModal";
import FreePostConfirmModal from "./components/FreePostConfirmModal";
import OpeningsInput from "./components/OpeningsInput";
import { loadRazorpay } from "../../../utils/helper/loadRazorpay";
import {
  createRecruiterPaymentOrder,
  verifyRecruiterPayment,
} from "../../../services/recruiter/recruiter-payment";

import {
  createJob,
  getRecruiterPostedJobById,
  updateJob,
} from "../../../services/recruiter/recruiter-job";
import usePostingQuota from "../../../hooks/usePostingQuota";
import useProgramPricing from "../../../hooks/useProgramPricing";
import {
  BENEFITS_LIST,
  INITIAL_JOB_BENEFITS,
  safeParse,
  parseLocationString,
  parseLocationObject,
  mapWorkModeToBackend,
  mapWorkModeToFrontend,
  cleanSingleText,
  hasRichTextContent,
  cleanArrayText,
  skillsArrayToRichText,
  richTextToSkillsArray,
  formatDeadlineDate,
  INDIAN_CITIES,
  resolveJobObjectId,
  MAX_OPENINGS,
  MAX_OPENINGS_ERROR,
  getOpeningsError,
  normalizeOpeningsPayload,
  getOpportunityApiError,
} from "./postingHelpers";

const WORK_MODE_OPTIONS = [
  { id: "Remote", label: "Remote", symbol: "⌘" },
  { id: "On-site", label: "On-site", symbol: "⌖" },
  { id: "Hybrid", label: "Hybrid", symbol: "⇄" },
];

const INITIAL_JOB_FORM_DATA = {
  jobTitle: "",
  employmentType: "",
  openings: "",
  experienceLevel: "",
  jobCategory: "",
  department: "",
  workMode: "On-site",
  location: "",
  deadline: "",
  aboutRole: "",
  rolesResp: "",
  requiredSkills: "",
  requirements: "",
  preferredQual: "",
  eligibility: "",
  additionalInfo: "",
  contactEmail: "",
  ctcOffered: "offered",
  ctcMin: "",
  ctcMax: "",
  additionalComp: "",
  additionalBenefits: "",
};

const getInitialJobData = (editItem) => {
  if (!editItem) return null;

  const empType =
    editItem.employmentType === "CONTRACT" || editItem.employmentType === "Contract"
      ? "Contract"
      : editItem.employmentType === "PART_TIME" || editItem.employmentType === "Part-time"
      ? "Part-time"
      : editItem.employmentType === "INTERNSHIP" || editItem.employmentType === "Internship"
      ? "Internship"
      : editItem.employmentType || "Full-time";
  const wm = mapWorkModeToFrontend(editItem.workMode || editItem.mode);
  const rawLocStr = parseLocationString(editItem.location);
  const locStr =
    rawLocStr === "Default City, Default State" || rawLocStr === "Default City"
      ? ""
      : rawLocStr;

  const deadlineVal =
    editItem.applicationEndDate || editItem.applicationDeadline || editItem.deadline;
  const formattedDeadline = formatDeadlineDate(deadlineVal);

  const parsedPkg = safeParse(editItem.package);
  const parsedStipend = safeParse(editItem.stipend);
  const pkgObj =
    parsedPkg && typeof parsedPkg === "object"
      ? parsedPkg
      : parsedStipend && typeof parsedStipend === "object"
      ? parsedStipend
      : {};
  const minVal = pkgObj.minCTC ?? pkgObj.min ?? editItem.ctcMin ?? editItem.minCTC;
  const maxVal = pkgObj.maxCTC ?? pkgObj.max ?? editItem.ctcMax ?? editItem.maxCTC;
  const isUndisclosed = Boolean(pkgObj.isNotDisclosed || editItem.ctcOffered === "undisclosed");

  const rolesRespVal = Array.isArray(editItem.rolesAndResponsibilities)
    ? editItem.rolesAndResponsibilities.join("\n")
    : Array.isArray(editItem.roleResponsibilities)
    ? editItem.roleResponsibilities.join("\n")
    : editItem.rolesAndResponsibilities || editItem.roleResponsibilities || "";

  const reqVal = Array.isArray(editItem.requirements)
    ? editItem.requirements.join("\n")
    : editItem.requirements || "";

  const prefVal = Array.isArray(editItem.preferredQualifications)
    ? editItem.preferredQualifications.join("\n")
    : Array.isArray(editItem.preferredQualification)
    ? editItem.preferredQualification.join("\n")
    : editItem.preferredQualifications || editItem.preferredQualification || "";

  const eligVal = Array.isArray(editItem.eligibility)
    ? editItem.eligibility.join("\n")
    : editItem.eligibility || "";

  const planVal = String(editItem.postingPlan || editItem.plan || "").toLowerCase();

  return {
    editingJobId: editItem._id || editItem.jobObjectId || editItem.id,
    postingPlan: planVal === "premium" || planVal === "starter" ? "premium" : "free",
    formData: {
      jobTitle: editItem.title || "",
      employmentType: empType,
      openings:
        editItem.numberOfOpenings != null && editItem.numberOfOpenings > 0
          ? String(editItem.numberOfOpenings)
          : editItem.openings != null
          ? String(editItem.openings)
          : "",
      experienceLevel: editItem.experience || "",
      jobCategory: editItem.department || editItem.category || "",
      department: editItem.department || editItem.category || "",
      workMode: wm || "On-site",
      location: locStr,
      deadline: formattedDeadline,
      aboutRole: editItem.aboutTheRole || editItem.aboutRole || editItem.description || "",
      rolesResp: rolesRespVal,
      requiredSkills: skillsArrayToRichText(
        Array.isArray(editItem.skills) ? editItem.skills : [],
      ),
      requirements: reqVal,
      preferredQual: skillsArrayToRichText(
        Array.isArray(editItem.preferredQualifications)
          ? editItem.preferredQualifications
          : Array.isArray(editItem.preferredQualification)
          ? editItem.preferredQualification
          : prefVal
          ? [prefVal]
          : [],
      ),
      eligibility: eligVal,
      additionalInfo: editItem.additionalInfo || "",
      contactEmail: editItem.contactEmail || editItem.applicationContactEmail || "",
      ctcOffered: isUndisclosed ? "undisclosed" : "offered",
      ctcMin: minVal != null ? minVal.toString() : "",
      ctcMax: maxVal != null ? maxVal.toString() : "",
      additionalComp: editItem.additionalCompensation || "",
      additionalBenefits: editItem.additionalEmployeeBenefits || editItem.additionalPerks || "",
    },
    ctcToggle: isUndisclosed ? "undisclosed" : "offered",
    skills: Array.isArray(editItem.skills) && editItem.skills.length > 0 ? editItem.skills : [],
    hiringHighlights:
      Array.isArray(editItem.hiringHighlights) && editItem.hiringHighlights.length > 0
        ? editItem.hiringHighlights
        : [],
    benefitsList: Array.isArray(editItem.employeeBenefits)
      ? editItem.employeeBenefits
      : Array.isArray(editItem.perks)
      ? editItem.perks
      : [],
  };
};

export default function PostJob({ isManagedHiring: isManagedProp } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const isManagedHiring = isManagedProp ?? (location.pathname.startsWith('/recruiter-manage-hiring') || location.pathname.startsWith('/premium-hr-recruiter'));
  const basePath = isManagedHiring
    ? (location.pathname.startsWith('/premium-hr-recruiter') ? '/premium-hr-recruiter' : '/recruiter-manage-hiring')
    : '/recruiter';

  // Page & API States
  const postingQuota = usePostingQuota();
  const { freeJobPost, paidJobPost } = useProgramPricing();
  const [editingJobId, setEditingJobId] = useState(
    () => resolveJobObjectId(null, location.state?.editItem) || null
  );
  const [isRecheckEdit, setIsRecheckEdit] = useState(false);
  const [recheckReason, setRecheckReason] = useState("");
  const hasUserEditedRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [postingPlan, setPostingPlan] = useState("free");
  const [ctcToggle, setCtcToggle] = useState("offered");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isFreeConfirmModalOpen, setIsFreeConfirmModalOpen] = useState(false);
  const [confirmAccuracy, setConfirmAccuracy] = useState(false);
  const [showRequiredTextErrors, setShowRequiredTextErrors] = useState(false);

  // Form State
  const [formData, setFormData] = useState(
    () => getInitialJobData(location.state?.editItem)?.formData || INITIAL_JOB_FORM_DATA
  );

  // Benefits Toggles
  const [selectedBenefits, setSelectedBenefits] = useState(INITIAL_JOB_BENEFITS);

  // Skill state synchronized with the rich-text Required Skills field
  const [skills, setSkills] = useState([]);

  // Dynamic Highlights Pill State
  const [hiringHighlights, setHiringHighlights] = useState([]);

  // Pre-fill form if editing an existing job
  useEffect(() => {
    const applyJobData = (sourceItem) => {
      const initial = getInitialJobData(sourceItem);
      if (!initial) return;

      const rawStatus = String(sourceItem?.rawStatus || sourceItem?.status || "")
        .toUpperCase()
        .replace(/[-_]/g, " ");
      const isRecheck =
        rawStatus === "RECHECK" ||
        rawStatus === "RECHECK REQUIRED" ||
        rawStatus === "RECHECK / NEED IMPROVEMENT";

      setEditingJobId(initial.editingJobId);
      setIsRecheckEdit(isRecheck);
      setRecheckReason(
        isRecheck
          ? sourceItem?.recheckReason || sourceItem?.rawJob?.recheckReason || sourceItem?.rejectionReason || ""
          : ""
      );
      setFormData(initial.formData);
      setCtcToggle(initial.ctcToggle);
      setPostingPlan(initial.postingPlan);
      setSkills(initial.skills);
      setHiringHighlights(initial.hiringHighlights);

      const benMap = { ...INITIAL_JOB_BENEFITS };
      initial.benefitsList.forEach((b) => {
        if (benMap[b] !== undefined) {
          benMap[b] = true;
          return;
        }
        const matched = BENEFITS_LIST.find(
          (item) => item.label.toLowerCase() === String(b).toLowerCase()
        );
        if (matched) benMap[matched.key] = true;
      });
      setSelectedBenefits(benMap);
    };

    hasUserEditedRef.current = false;
    const editItem = location.state?.editItem;
    const editIdFromQuery = new URLSearchParams(location.search || "").get("edit");
    const targetEditId = editItem?._id || editItem?.id || editIdFromQuery;

    if (editItem) {
      const statusStr = String(editItem.status || editItem.rawStatus || "").toUpperCase().replace(/[-_]/g, " ");
      const isAllowedToEdit = [
        "DRAFT",
        "REJECT",
        "REJECTED",
        "PENDING PAYMENT",
        "RECHECK",
        "RECHECK REQUIRED",
        "RECHECK / NEED IMPROVEMENT",
      ].includes(statusStr);
      if (statusStr && !isAllowedToEdit) {
        toast.error("Only draft, rejected, or recheck listings can be edited.");
        void navigate(isManagedHiring ? `${basePath}/jobs` : "/recruiter/jobs", { replace: true });
        return;
      }
    }
    let isActive = true;
    void Promise.resolve().then(() => {
      if (!isActive) return;
      if (editItem) {
        applyJobData(editItem);
      }

      if (location.state?.plan) {
        const p = String(location.state.plan).toLowerCase();
        if (p === "starter" || p === "premium" || p === "paid") {
          setPostingPlan("premium");
        }
      }
    });

    if (targetEditId) {
      Promise.resolve(getRecruiterPostedJobById(targetEditId))
        .then((res) => {
          if (!isActive || hasUserEditedRef.current || !res?.success) return;
          const fetchedJob = res.data?.data || res.data;
          if (!fetchedJob || typeof fetchedJob !== "object") return;
          const statusStr = String(fetchedJob.status || "").toUpperCase().replace(/[-_]/g, " ");
          if (
            statusStr &&
            ![
              "DRAFT",
              "REJECT",
              "REJECTED",
              "PENDING PAYMENT",
              "RECHECK",
              "RECHECK REQUIRED",
              "RECHECK / NEED IMPROVEMENT",
            ].includes(statusStr)
          ) {
            return;
          }
          applyJobData(fetchedJob);
        })
        .catch(() => {});
    }

    return () => {
      isActive = false;
    };
  }, [location.state, location.search, navigate, isManagedHiring, basePath]);

  // Synchronized Validation State for Minimum & Maximum CTC
  const isCtcInvalid =
    ctcToggle === "offered" &&
    Boolean(formData.ctcMin) &&
    Boolean(formData.ctcMax) &&
    Number(formData.ctcMax) <= Number(formData.ctcMin);
  const aboutRoleError =
    showRequiredTextErrors && !hasRichTextContent(formData.aboutRole)
      ? "About the Role is required."
      : "";
  const rolesRespError =
    showRequiredTextErrors && !hasRichTextContent(formData.rolesResp)
      ? "Roles and Responsibility is required."
      : "";
  const requiredSkillsError =
    showRequiredTextErrors && !hasRichTextContent(formData.requiredSkills)
      ? "Required Skills is required."
      : "";

  // Input Handlers
  const handleInputChange = (field, value) => {
    hasUserEditedRef.current = true;
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleNumericInputChange = (field, value, maxLength = 8) => {
    const sanitizedValue = value.replace(/\D/g, "").slice(0, maxLength);
    handleInputChange(field, sanitizedValue);
  };

  const handleBenefitToggle = (key) => {
    hasUserEditedRef.current = true;
    setSelectedBenefits((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Tab Switching
  const handleTabChange = (tab) => {
    if (tab === "internship" || tab === "internships") {
      void navigate(isManagedHiring ? `${basePath}/post-internship` : "/recruiter/post-internship");
    }
  };

  const saveJobOpportunity = async (jobId, payload) => {
    if (jobId) {
      return await updateJob(jobId, payload);
    }
    return await createJob(payload);
  };

  const buildJobPayload = (status = "UNDER_REVIEW", planOverride = postingPlan) => {
    const isDraft = status === "DRAFT";
    const empType =
      formData.employmentType === "Contract"
        ? "CONTRACT"
        : formData.employmentType === "Part-time"
        ? "PART_TIME"
        : formData.employmentType === "Internship"
        ? "INTERNSHIP"
        : "FULL_TIME";
    const wm = mapWorkModeToBackend(formData.workMode);
    const locationObj =
      isDraft && !formData.location.trim()
        ? undefined
        : parseLocationObject(formData.location);

    const activeBenefits = Object.keys(selectedBenefits).filter(
      (key) => selectedBenefits[key]
    );

    const packageData = {
      isNotDisclosed: ctcToggle === "undisclosed",
      minCTC: ctcToggle === "offered" && formData.ctcMin ? Number(formData.ctcMin) : null,
      maxCTC: ctcToggle === "offered" && formData.ctcMax ? Number(formData.ctcMax) : null,
    };

    const cleanedAboutRole = cleanSingleText(formData.aboutRole);
    const cleanedRolesResp = cleanSingleText(formData.rolesResp);
    const cleanedReq = cleanSingleText(formData.requirements || formData.eligibility);
    const cleanedPref = cleanSingleText(formData.preferredQual);
    const cleanedElig = cleanSingleText(formData.eligibility);

    const payload = {
      title: formData.jobTitle.trim(),
      employmentType: empType,
      numberOfOpenings: normalizeOpeningsPayload(formData.openings),
      experience: formData.experienceLevel || "Fresher",
      category: formData.department || formData.jobCategory || "Engineering",
      department: formData.department || formData.jobCategory || "Engineering",
      workMode: wm,
      ...(locationObj ? { location: locationObj } : {}),
      package: packageData,
      aboutTheRole: isDraft ? cleanedAboutRole : (cleanedAboutRole || "Job description"),
      roleResponsibilities: isDraft
        ? (cleanedRolesResp ? [cleanedRolesResp] : [])
        : cleanArrayText(formData.rolesResp, "Role responsibilities"),
      requirements: isDraft
        ? (cleanedReq ? [cleanedReq] : [])
        : cleanArrayText(formData.requirements || formData.eligibility, "Role requirements"),
      preferredQualifications: cleanedPref ? [cleanedPref] : [],
      preferredQualification: cleanedPref ? [cleanedPref] : [],
      eligibility: isDraft
        ? (cleanedElig ? [cleanedElig] : [])
        : cleanArrayText(formData.eligibility, "Eligibility criteria"),
      skills: isDraft ? skills : (skills.length ? skills : ["React.js", "Node.js"]),
      employeeBenefits: activeBenefits,
      additionalEmployeeBenefits: cleanSingleText(formData.additionalBenefits),
      hiringHighlights: hiringHighlights,
      additionalCompensation: cleanSingleText(formData.additionalComp),
      additionalInfo: cleanSingleText(formData.additionalInfo),
      contactEmail: cleanSingleText(formData.contactEmail) || (() => {
        try {
          const u = JSON.parse(localStorage.getItem("user") || "{}");
          return u.email || "";
        } catch {
          return "";
        }
      })(),
      postingPlan: planOverride,
      plan: planOverride === "premium" ? "PREMIUM" : "FREE",
      status,
    };

    payload.applicationEndDate = formData.deadline
      ? new Date(
          /^\d{4}-\d{2}-\d{2}$/.test(formData.deadline)
            ? `${formData.deadline}T23:59:59`
            : formData.deadline
        ).toISOString()
      : isDraft
      ? null
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    return payload;
  };

  const handleSaveDraft = async () => {
    if (!formData.jobTitle.trim()) {
      toast.error("Please enter at least a Job Title to save a draft.");
      return;
    }
    if (formData.openings && Number(formData.openings) > MAX_OPENINGS) {
      toast.error(MAX_OPENINGS_ERROR);
      return;
    }
    if (isSavingDraft || isSubmitting) return;

    setIsSavingDraft(true);
    const payload = buildJobPayload("DRAFT");

    try {
      const res = await saveJobOpportunity(editingJobId, payload);
      if (res.success) {
        toast.success("Job draft saved successfully!");
        navigate(isManagedHiring ? `${basePath}/jobs` : "/recruiter/jobs");
      } else {
        toast.error(getOpportunityApiError(res, "Failed to save draft."));
      }
    } catch (err) {
      toast.error("An error occurred: " + err.message);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const validateJobForm = () => {
    if (!formData.jobTitle.trim()) {
      toast.error("Please enter a Job Title / Profile.");
      return false;
    }
    if (!formData.location.trim()) {
      toast.error("Please enter the Office Location.");
      return false;
    }
    if (!formData.workMode) {
      toast.error("Please select a Work Mode.");
      return false;
    }
    const openingsError = getOpeningsError(formData.openings);
    if (openingsError) {
      toast.error(openingsError);
      return false;
    }
    if (ctcToggle === "offered" && (!formData.ctcMin || Number(formData.ctcMin) <= 0)) {
      toast.error("Please enter a valid Minimum CTC.");
      return false;
    }
    if (isCtcInvalid) {
      toast.error("Maximum CTC must be greater than Minimum CTC.");
      return false;
    }
    if (!hasRichTextContent(formData.aboutRole)) {
      toast.error("Please provide information in 'About the Role'.");
      return false;
    }
    if (!hasRichTextContent(formData.rolesResp)) {
      toast.error("Please list 'Roles & Responsibilities'.");
      return false;
    }
    if (!hasRichTextContent(formData.requiredSkills) && skills.length === 0) {
      toast.error("Please add at least one Required Skill.");
      return false;
    }
    if (!formData.eligibility.trim()) {
      toast.error("Please specify 'Who Can Apply / Eligibility'.");
      return false;
    }
    if (!confirmAccuracy) {
      toast.error("Please confirm that the information is accurate before submitting.");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setShowRequiredTextErrors(true);
    if (!validateJobForm()) return;
    if (isRecheckEdit && editingJobId) {
      if (isSubmitting || isSavingDraft) return;
      setIsSubmitting(true);
      try {
        const payload = buildJobPayload("UNDER_REVIEW", postingPlan);
        const res = await saveJobOpportunity(editingJobId, payload);
        if (res.success) {
          toast.success("Job updated and resubmitted for review!");
          setIsModalOpen(true);
        } else {
          const firstErr = Array.isArray(res.errors) && res.errors[0] ? res.errors[0] : null;
          toast.error(firstErr || res.message || res.error?.message || "Failed to resubmit job.");
        }
      } catch (err) {
        toast.error("An unexpected error occurred: " + err.message);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    if (isManagedHiring) {
      await handlePublishWithPlan(postingPlan);
      return;
    }
    // Open Publishing Plan Modal
    setIsPlanModalOpen(true);
  };

  const executePaidJobCheckout = async (targetJobId) => {
    const sdkLoaded = await loadRazorpay();
    if (!sdkLoaded) {
      toast.error("Could not load payment gateway. Please check your internet connection.");
      setIsSubmitting(false);
      return;
    }

    const orderRes = await createRecruiterPaymentOrder({
      opportunityType: "job",
      opportunityId: targetJobId,
    });

    if (!orderRes.success || !orderRes.data?.data?.id) {
      toast.error(orderRes.message || orderRes.error?.message || "Failed to initiate payment.");
      setIsSubmitting(false);
      return;
    }

    const order = orderRes.data.data;
    const razorpayKey = order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;

    if (!razorpayKey) {
      toast.error("Payment configuration missing. Please contact support.");
      setIsSubmitting(false);
      return;
    }

    const razorpay = new window.Razorpay({
      key: razorpayKey,
      amount: order.amount,
      currency: order.currency || "INR",
      name: "HireShala",
      description: `Starter Job Post - ${formData.jobTitle}`,
      order_id: order.id,
      theme: { color: "#1D61E7" },
      modal: {
        ondismiss: () => {
          setIsSubmitting(false);
          toast("Payment cancelled. You can complete payment anytime to publish your job.");
        },
      },
      handler: async (razorpayResponse) => {
        try {
          setIsSubmitting(true);
          const verifyRes = await verifyRecruiterPayment({
            opportunityType: "job",
            opportunityId: targetJobId,
            razorpay_order_id: razorpayResponse.razorpay_order_id,
            razorpay_payment_id: razorpayResponse.razorpay_payment_id,
            razorpay_signature: razorpayResponse.razorpay_signature,
          });

          if (verifyRes.success) {
            toast.success("Payment verified! Your job is now under review.");
            setIsPlanModalOpen(false);
            setIsModalOpen(true);
          } else {
            toast.error(verifyRes.message || "Payment verification failed. Please contact support.");
          }
        } catch (err) {
          toast.error("Payment verification error: " + err.message);
        } finally {
          setIsSubmitting(false);
        }
      },
    });

    razorpay.on("payment.failed", (failureResponse) => {
      setIsSubmitting(false);
      toast.error(
        failureResponse?.error?.description ||
          "Payment failed. Your job has not been published. Please try again."
      );
    });

    razorpay.open();
  };

  const publishFreeJob = async () => {
    const isFreeServiceOff = postingQuota.planType !== "Custom" && freeJobPost?.isActive === false;
    const isFreeExhausted =
      postingQuota.isQuotaDisabled ||
      isFreeServiceOff ||
      (postingQuota.total > 0 && postingQuota.used >= postingQuota.total);
    if (isFreeExhausted) {
      toast.error(
        (isFreeServiceOff ? freeJobPost?.disabledDescription : null) ||
          postingQuota.disabledNote ||
          "Monthly free posting limit reached. Please choose the Starter plan."
      );
      setIsSubmitting(false);
      return;
    }

    const payload = buildJobPayload("UNDER_REVIEW", "free");
    const res = await saveJobOpportunity(editingJobId, payload);
    if (res.success) {
      setIsPlanModalOpen(false);
      setIsModalOpen(true);
    } else {
      const firstErr = Array.isArray(res.errors) && res.errors[0] ? res.errors[0] : null;
      toast.error(firstErr || res.message || res.error?.message || "Failed to submit job opportunity.");
    }
    setIsSubmitting(false);
  };

  const publishPremiumJob = async () => {
    if (paidJobPost?.isActive === false) {
      toast.error(
        paidJobPost.disabledDescription ||
          "Starter job posting is currently unavailable."
      );
      setIsSubmitting(false);
      return;
    }
    const payload = buildJobPayload("PENDING_PAYMENT", "premium");
    const res = await saveJobOpportunity(editingJobId, payload);

    if (!res.success) {
      toast.error(res.message || res.error?.message || "Failed to save job opportunity.");
      setIsSubmitting(false);
      return;
    }

    const rawData = res.data?.data || res.data || {};
    const targetJobId = resolveJobObjectId(editingJobId, rawData);

    if (!targetJobId) {
      toast.error("Could not obtain job reference for payment.");
      setIsSubmitting(false);
      return;
    }

    if (targetJobId !== editingJobId) {
      setEditingJobId(targetJobId);
    }

    await executePaidJobCheckout(targetJobId);
  };

  const handlePublishWithPlan = async (chosenPlan) => {
    setPostingPlan(chosenPlan);
    if (chosenPlan !== "premium" && !isManagedHiring) {
      setIsFreeConfirmModalOpen(true);
      return;
    }
    setIsSubmitting(true);

    try {
      if (chosenPlan === "premium") {
        await publishPremiumJob();
      } else {
        await publishFreeJob();
      }
    } catch (err) {
      toast.error("An unexpected error occurred: " + err.message);
      setIsSubmitting(false);
    }
  };

  const handleConfirmFreePost = async () => {
    setIsSubmitting(true);
    try {
      await publishFreeJob();
    } catch (err) {
      toast.error("An unexpected error occurred: " + err.message);
      setIsSubmitting(false);
    } finally {
      setIsFreeConfirmModalOpen(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center pb-20 text-slate-800 antialiased overflow-x-hidden bg-[#F8FAFC]">
      <RecruiterNavbar toggleSidebar={() => {}} />

      <div className="w-full">
        <BackButton to={isManagedHiring ? `${basePath}/jobs` : "/recruiter/jobs"} />

        <main className="w-full max-w-[430px] sm:max-w-[1142px] mx-auto px-3 sm:px-4 md:px-0 mt-0">
          <PageHeader
            activeTab="jobs"
            subtitle="Fill in the details to start finding the best talent"
            onTabChange={handleTabChange}
            showTabs={true}
          />

          {/* ---------------- MAIN FORM CARD ---------------- */}
          {isRecheckEdit && (
            <div
              data-testid="post-job-recheck-banner"
              className="mb-5 rounded-xl border border-amber-300 bg-amber-50/90 px-5 py-4 text-sm text-[#92400E] shadow-2xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                  RECHECK REQUIRED
                </span>
                <p className="font-semibold">
                  Admin requested improvements before approval
                </p>
              </div>
              <p className="mt-1.5 text-xs sm:text-sm text-amber-900">
                <span className="font-semibold">Reason:</span>{" "}
                {recheckReason || "Needs improvement before approval."}
              </p>
            </div>
          )}

          <form
            id="post-job-form"
            onSubmit={handleSubmit}
            onInvalidCapture={() => setShowRequiredTextErrors(true)}
            className="w-full bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 md:p-8 shadow-sm space-y-10"
          >
            {/* ================= SECTION 01: BASIC DETAILS ================= */}
            <section>
              <div className="flex items-start gap-3 pb-4 mb-6 border-b border-slate-100">
                <span className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#155EEF] font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                  01
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Job Details</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Start with the core information candidates need to understand the role.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {/* Profile / Role * (Full Width) */}
                <div>
                  <label htmlFor="jobTitle" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                    Profile / Role <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="jobTitle"
                    type="text"
                    placeholder="e.g. Software Developer"
                    value={formData.jobTitle}
                    maxLength={70}
                    onChange={(e) => handleInputChange("jobTitle", e.target.value)}
                    className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl px-3.5 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200"
                    required
                  />
                </div>

                {/* 2-Column Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 items-start">
                  {/* Location * */}
                  <div className="col-span-1 md:col-span-2">
                    <CustomSelect
                      label="Location"
                      value={formData.location}
                      onChange={(val) => handleInputChange("location", val)}
                      placeholder="Select or type your city"
                      searchPlaceholder="Search or type your city name..."
                      options={INDIAN_CITIES}
                      required={true}
                      searchable={true}
                      creatable={true}
                      creatableText="Use"
                      size="sm"
                    />
                  </div>

                  {/* Work Mode * */}
                  <fieldset className="border-none p-0 m-0">
                    <legend className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                      Work Mode <span className="text-red-500">*</span>
                    </legend>
                    <div className="flex items-center gap-2.5 h-10">
                      {WORK_MODE_OPTIONS.map((mode) => {
                        const isSelected = formData.workMode === mode.id;
                        return (
                          <label
                            key={mode.id}
                            className={`flex-1 flex items-center justify-center gap-2 h-full px-3 rounded-xl border cursor-pointer text-xs font-medium transition-all ${
                              isSelected
                                ? "border-[#2563EB] bg-blue-50/30 text-gray-900 shadow-2xs"
                                : "border-[#D1D5DB] bg-white text-gray-700 hover:border-[#9CA3AF] hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="radio"
                              name="workMode"
                              value={mode.id}
                              checked={isSelected}
                              onChange={() => handleInputChange("workMode", mode.id)}
                              className="w-3.5 h-3.5 text-blue-600 border-[#D1D5DB] focus:ring-blue-500 cursor-pointer accent-[#2563EB]"
                            />
                            <span className="select-none">{mode.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* Number of Openings * */}
                  <OpeningsInput
                    value={formData.openings}
                    onChange={(val) => handleInputChange("openings", val)}
                  />

                  {/* Experience Level */}
                  <div>
                    <label htmlFor="experienceLevel" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                      Experience Level
                    </label>
                    <input
                      id="experienceLevel"
                      type="text"
                      placeholder="e.g. 1-2 Years, Fresher, 3+ Years"
                      value={formData.experienceLevel}
                      maxLength={50}
                      onChange={(e) => handleInputChange("experienceLevel", e.target.value)}
                      className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl px-3.5 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200"
                    />
                  </div>

                  {/* Application Deadline */}
                  <div>
                    <label htmlFor="deadline" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                      Application Deadline
                    </label>
                    <div className="relative">
                      <input
                        id="deadline"
                        type="date"
                        min={new Date().toISOString().split("T")[0]}
                        value={formData.deadline}
                        onChange={(e) => handleInputChange("deadline", e.target.value)}
                        onClick={(e) => e.currentTarget.showPicker?.()}
                        className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl px-3.5 text-xs text-slate-800 outline-none transition-all duration-200 cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-80 hover:[&::-webkit-calendar-picker-indicator]:opacity-100"
                      />
                    </div>
                  </div>

                  {/* CTC Offered * */}
                  <fieldset className="col-span-1 md:col-span-2 border-none p-0 m-0">
                    <legend className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                      CTC Offered <span className="text-red-500">*</span>
                    </legend>
                    <div className="flex items-center gap-2.5 h-10">
                      {[
                        { id: "offered", label: "CTC Disclosed" },
                        { id: "undisclosed", label: "Not Disclosed" },
                      ].map((item) => {
                        const isSelected = ctcToggle === item.id;
                        return (
                          <label
                            key={item.id}
                            className={`flex-1 flex items-center justify-center gap-2 h-full px-3 rounded-xl border cursor-pointer text-xs font-medium transition-all ${
                              isSelected
                                ? "border-[#2563EB] bg-blue-50/30 text-gray-900 shadow-2xs font-semibold"
                                : "border-[#D1D5DB] bg-white text-gray-700 hover:border-[#9CA3AF] hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="radio"
                              name="ctcOfferedRadio"
                              value={item.id}
                              checked={isSelected}
                              onChange={() => {
                                setCtcToggle(item.id);
                                handleInputChange("ctcOffered", item.id);
                              }}
                              className="w-3.5 h-3.5 text-blue-600 border-[#D1D5DB] focus:ring-blue-500 cursor-pointer accent-[#2563EB]"
                            />
                            <span className="select-none">{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* Minimum & Maximum CTC */}
                  {ctcToggle === "offered" ? (
                    <>
                      <div>
                        <label htmlFor="ctcMin" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                          Minimum CTC (₹ per year) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            id="ctcMin"
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 400000"
                            value={formData.ctcMin}
                            onChange={(e) => handleNumericInputChange("ctcMin", e.target.value, 8)}
                            className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl pl-3.5 pr-14 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200"
                            required
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400 pointer-events-none select-none">
                            ₹ / yr
                          </span>
                        </div>
                        {formData.ctcMin && !Number.isNaN(Number(formData.ctcMin)) && Number(formData.ctcMin) > 0 && (
                          <span className="text-[11px] text-blue-600 font-medium mt-1 block">
                            ₹ {Number(formData.ctcMin).toLocaleString("en-IN")} / year
                          </span>
                        )}
                      </div>

                      <div>
                        <label htmlFor="ctcMax" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                          Maximum CTC (₹ per year)
                        </label>
                        <div className="relative">
                          <input
                            id="ctcMax"
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 700000"
                            value={formData.ctcMax}
                            onChange={(e) => handleNumericInputChange("ctcMax", e.target.value, 8)}
                            className={`w-full h-10 bg-white border ${
                              isCtcInvalid ? "border-red-500" : "border-[#D1D5DB] hover:border-[#9CA3AF]"
                            } focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl pl-3.5 pr-14 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200`}
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400 pointer-events-none select-none">
                            ₹ / yr
                          </span>
                        </div>
                        {isCtcInvalid ? (
                          <p className="text-red-500 text-[11px] font-semibold mt-1">
                            Maximum CTC must be greater than Minimum CTC.
                          </p>
                        ) : formData.ctcMax && !Number.isNaN(Number(formData.ctcMax)) && Number(formData.ctcMax) > 0 ? (
                          <span className="text-[11px] text-blue-600 font-medium mt-1 block">
                            ₹ {Number(formData.ctcMax).toLocaleString("en-IN")} / year
                          </span>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <div className="col-span-1 md:col-span-2 flex items-center gap-2 p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-blue-900 text-xs font-medium">
                      <Sparkles size={15} className="text-blue-600 shrink-0" />
                      <span>Compensation will not be disclosed to candidates.</span>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* ================= SECTION 02: JOB DESCRIPTION ================= */}
            <section>
              <div className="flex items-start gap-3 pb-4 mb-6 border-b border-slate-100">
                <span className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#155EEF] font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                  02
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Job Description</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Explain the opportunity and the work candidates will perform.
                  </p>
                </div>
              </div>

              <div className="space-y-6">
                {/* About the Role * */}
                <div>
                  <Suspense
                    fallback={
                      <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
                    }
                  >
                    <RichTextArea
                      label="About the Role"
                      value={formData.aboutRole}
                      onChange={(val) => handleInputChange("aboutRole", val)}
                      placeholder="Describe the job role, the team, project scope, and company vision..."
                      maxLength={4000}
                      required
                      error={aboutRoleError}
                    />
                  </Suspense>
                </div>

                {/* Roles and Responsibility * */}
                <div>
                  <Suspense
                    fallback={
                      <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
                    }
                  >
                    <RichTextArea
                      label="Roles and Responsibility"
                      value={formData.rolesResp}
                      onChange={(val) => handleInputChange("rolesResp", val)}
                      placeholder="List key responsibilities, daily tasks, core deliverables, and expectations..."
                      maxLength={4000}
                      required
                      error={rolesRespError}
                    />
                  </Suspense>
                </div>
              </div>
            </section>

            {/* ================= SECTION 03: SKILLS & ELIGIBILITY ================= */}
            <section>
              <div className="flex items-start gap-3 pb-4 mb-6 border-b border-slate-100">
                <span className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#155EEF] font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                  03
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Skills & Who Can Apply</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Specify the skills and requirements for applicants.
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                {/* Required Skills * */}
                <div>
                  <SkillsSection
                    value={formData.requiredSkills}
                    onChange={(value) => {
                      hasUserEditedRef.current = true;
                      setFormData((prev) => ({ ...prev, requiredSkills: value }));
                      setSkills(richTextToSkillsArray(value));
                    }}
                    error={requiredSkillsError}
                  />
                </div>

                {/* Preferred Qualifications */}
                <div>
                  <Suspense
                    fallback={
                      <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
                    }
                  >
                    <RichTextArea
                      label="Preferred Qualifications"
                      value={formData.preferredQual}
                      onChange={(value) =>
                        handleInputChange("preferredQual", value)
                      }
                      placeholder="List preferred degrees, certifications, experience, or additional qualifications..."
                      maxLength={4000}
                    />
                  </Suspense>
                </div>

                {/* Who Can Apply / Eligibility * */}
                <div>
                  <label htmlFor="eligibility" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                    Who Can Apply? <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="eligibility"
                    rows={3}
                    value={formData.eligibility}
                    maxLength={1000}
                    onChange={(e) => handleInputChange("eligibility", e.target.value)}
                    placeholder="Describe eligible experience, degrees, qualifications, minimum years, or other criteria..."
                    className="w-full bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl p-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200 resize-none"
                    required
                  />
                  <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
                    <span>Clearly explain who is eligible to apply.</span>
                    <span>{formData.eligibility.length}/1000 characters</span>
                  </div>
                </div>
              </div>
            </section>

            {/* ================= SECTION 04: PERKS & BENEFITS ================= */}
            <section>
              <div className="flex items-start gap-3 pb-4 mb-6 border-b border-slate-100">
                <span className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#155EEF] font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                  04
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Perks & Benefits</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Highlight benefits and perks offered with this job.
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                {/* Employee Benefits */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <p className="block text-xs font-semibold text-slate-700 select-none">Employee Benefits</p>
                    <span className="text-xs text-slate-500 font-medium">
                      {Object.values(selectedBenefits).filter(Boolean).length} selected
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-y-3 gap-x-6">
                    {BENEFITS_LIST.map((item) => {
                      const isSelected = selectedBenefits[item.key];
                      return (
                        <label
                          key={item.key}
                          className="flex items-center gap-2 cursor-pointer select-none group"
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleBenefitToggle(item.key)}
                            className="w-4 h-4 rounded border-[#D1D5DB] text-blue-600 focus:ring-blue-500 cursor-pointer transition-all shrink-0 accent-[#2563EB]"
                          />
                          <span className="text-xs text-slate-700 group-hover:text-slate-900 transition-colors">
                            {item.label}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Additional Employee Benefits */}
                <div>
                  <label htmlFor="additionalBenefits" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                    Additional Employee Benefits
                  </label>
                  <textarea
                    id="additionalBenefits"
                    rows={3}
                    value={formData.additionalBenefits}
                    maxLength={1500}
                    onChange={(e) => handleInputChange("additionalBenefits", e.target.value)}
                    placeholder="Describe additional benefits, health coverage, bonuses, or perks you can provide..."
                    className="w-full bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl p-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200 resize-none"
                  />
                  <div className="text-[11px] text-slate-400 mt-1">
                    <span>{formData.additionalBenefits.length}/1500 characters</span>
                  </div>
                </div>
              </div>
            </section>

            {/* ================= SECTION 05: ADDITIONAL INFORMATION ================= */}
            <section>
              <div className="flex items-start gap-3 pb-4 mb-6 border-b border-slate-100">
                <span className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#155EEF] font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                  05
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Additional Information</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Highlight any other guidance or instructions for applicants.
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="additionalInfo" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                  Additional Information
                </label>
                <textarea
                  id="additionalInfo"
                  rows={3}
                  value={formData.additionalInfo}
                  maxLength={1500}
                  onChange={(e) => handleInputChange("additionalInfo", e.target.value)}
                  placeholder="Any extra guidance for candidates..."
                  className="w-full bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl p-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200 resize-none"
                />
                <div className="text-[11px] text-slate-400 mt-1">
                  <span>{formData.additionalInfo.length}/1500 characters</span>
                </div>
              </div>
            </section>

            {/* ================= SECTION 06: FINAL REVIEW ================= */}
            <section className="space-y-4">
              <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
                <span className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#155EEF] font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                  06
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Final Review</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Confirm your details before selecting a publishing plan.
                  </p>
                </div>
              </div>

              {/* Review Card */}
              <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/90 p-4 sm:p-5 space-y-3.5">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck size={18} className="text-[#155EEF] shrink-0" />
                    <span>Ready to publish your opportunity?</span>
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Review the role, compensation, work mode, responsibilities, eligibility and closing date. Your listing may be reviewed by Hireshala before publication.
                  </p>
                </div>

                {/* Checkbox Card */}
                <label
                  htmlFor="confirmAccuracy"
                  className={`flex items-start sm:items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                    confirmAccuracy
                      ? "bg-blue-50/80 border-[#155EEF] text-[#155EEF] shadow-2xs ring-2 ring-blue-500/15"
                      : "bg-white border-slate-200 hover:border-slate-300 text-slate-800"
                  }`}
                >
                  <input
                    id="confirmAccuracy"
                    type="checkbox"
                    checked={confirmAccuracy}
                    onChange={(e) => setConfirmAccuracy(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#155EEF] focus:ring-blue-500 cursor-pointer shrink-0 mt-0.5 sm:mt-0 accent-[#155EEF]"
                    required
                  />
                  <span className="text-xs font-semibold leading-snug">
                    I confirm that the information is accurate and the opportunity is genuine.
                  </span>
                </label>
              </div>
            </section>

            {/* ---------------- FOOTER ACTIONS ---------------- */}
            <FormFooter
              opportunityType="Job"
              postingPlan={postingPlan}
              onSaveDraft={handleSaveDraft}
              onCancel={() => navigate(isManagedHiring ? `${basePath}/jobs` : "/recruiter/jobs")}
              isSavingDraft={isSavingDraft}
              isSubmitting={isSubmitting}
              showSummary={false}
              submitLabel={isRecheckEdit ? "Update & Resubmit" : undefined}
            />
          </form>
        </main>
      </div>

      {!isManagedHiring && (
        <>
          <PublishingPlanModal
            isOpen={isPlanModalOpen}
            onClose={() => setIsPlanModalOpen(false)}
            onSelectPlan={handlePublishWithPlan}
            opportunityType="job"
            isSubmitting={isSubmitting}
            usedCount={postingQuota.used}
            remainingCount={postingQuota.remaining}
            freeLimit={postingQuota.total}
            isQuotaDisabled={postingQuota.isQuotaDisabled}
            disabledNote={postingQuota.disabledNote}
            appsPerPost={postingQuota.appsPerPost}
            selectedPlan={postingPlan}
          />
          <FreePostConfirmModal
            isOpen={isFreeConfirmModalOpen}
            onClose={() => setIsFreeConfirmModalOpen(false)}
            onConfirm={handleConfirmFreePost}
            opportunityType="job"
            opportunityTitle={formData.jobTitle}
            remainingCount={postingQuota.remaining}
            isSubmitting={isSubmitting}
          />
        </>
      )}

      <UnderReviewModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          navigate(isManagedHiring ? `${basePath}/jobs` : "/recruiter/jobs");
        }}
        title={formData.jobTitle}
        type="Job"
        dashboardPath={isManagedHiring ? `${basePath}/dashboard` : "/recruiter/dashboard"}
        viewPostingPath={isManagedHiring ? `${basePath}/jobs` : "/recruiter/jobs"}
      />
    </div>
  );
}
