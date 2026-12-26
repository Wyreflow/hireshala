import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Briefcase,
  Users,
  Clock,
  Award,
  FileCheck,
  Home,
  Zap,
  Sparkles,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import RecruiterNavbar from "../Navbar/RecruiterNavbar";
import CustomSelect from './components/CustomSelect';

const RichTextArea = lazy(() => import('./components/RichTextArea'));
import BackButton from './components/BackButton';
import PageHeader from './components/PageHeader';
import SkillsSection from './components/SkillsSection';
import FormFooter from './components/FormFooter';
import UnderReviewModal from './components/UnderReviewModal';
import PublishingPlanModal from './components/PublishingPlanModal';
import FreePostConfirmModal from './components/FreePostConfirmModal';
import OpeningsInput from './components/OpeningsInput';
import { loadRazorpay } from "../../../utils/helper/loadRazorpay";
import {
  createRecruiterPaymentOrder,
  verifyRecruiterPayment,
} from "../../../services/recruiter/recruiter-payment";
import {
  createInternship,
  getRecruiterPostedInternshipById,
  updateInternship,
} from '../../../services/recruiter/recruiter-internship';
import toast from 'react-hot-toast';
import usePostingQuota from '../../../hooks/usePostingQuota';
import useProgramPricing from '../../../hooks/useProgramPricing';
import {
  DURATION_OPTIONS,
  safeParse,
  parseLocationString,
  cleanSingleText,
  hasRichTextContent,
  skillsArrayToRichText,
  richTextToSkillsArray,
  formatDeadlineDate,
  INDIAN_CITIES,
  MAX_OPENINGS,
  MAX_OPENINGS_ERROR,
  getOpeningsError,
  normalizeOpeningsPayload,
  getOpportunityApiError,
} from './postingHelpers';

// Perks list specified for internships
const INTERNSHIP_PERKS = [
  { key: 'certificate', label: 'Internship Certificate', icon: Award },
  { key: 'letterOfRec', label: 'Letter of Recommendation', icon: FileCheck },
  { key: 'flexibleHours', label: 'Flexible Hours', icon: Clock },
  { key: 'mentorship', label: 'Mentorship', icon: Users },
  { key: 'ppo', label: 'Pre-placement Offer', icon: Briefcase },
  { key: 'wfh', label: 'Work-from-Home Option', icon: Home },
  { key: 'bonus', label: 'Performance Bonus', icon: Zap },
  { key: 'realWorldProjects', label: 'Real-world Projects', icon: Layers },
];

const WORK_MODE_OPTIONS = [
  { id: 'Remote', label: 'Remote', symbol: '⌘' },
  { id: 'On-site', label: 'On-site', symbol: '⌖' },
  { id: 'Hybrid', label: 'Hybrid', symbol: '⇄' },
];

const getStipendVal = (editItem, key) => {
  const parsedStipend = safeParse(editItem?.stipend);
  const parsedPackage = safeParse(editItem?.package);

  const altKey = key === 'min' ? 'minCTC' : 'maxCTC';
  const altKey2 = key === 'min' ? 'stipendMin' : 'stipendMax';

  if (parsedStipend && typeof parsedStipend === 'object') {
    if (parsedStipend[key] != null && parsedStipend[key] !== 0) return String(parsedStipend[key]);
    if (parsedStipend[altKey] != null && parsedStipend[altKey] !== 0) return String(parsedStipend[altKey]);
  }

  if (parsedPackage && typeof parsedPackage === 'object') {
    if (parsedPackage[key] != null && parsedPackage[key] !== 0) return String(parsedPackage[key]);
    if (parsedPackage[altKey] != null && parsedPackage[altKey] !== 0) return String(parsedPackage[altKey]);
  }

  if (editItem?.[altKey2] != null && editItem[altKey2] !== 0) return String(editItem[altKey2]);

  return '';
};

const getInitialFormData = (editItem) => {
  if (!editItem) return null;

  let wMode = 'On-site';
  const itemMode = (editItem.workMode || editItem.mode || '').toUpperCase();
  if (itemMode === 'REMOTE') wMode = 'Remote';
  else if (itemMode === 'HYBRID') wMode = 'Hybrid';

  const mappedPerks = {};
  INTERNSHIP_PERKS.forEach((p) => {
    mappedPerks[p.key] = false;
  });

  const perksArr = Array.isArray(editItem.perks)
    ? editItem.perks
    : Array.isArray(editItem.employeeBenefits)
      ? editItem.employeeBenefits
      : [];

  perksArr.forEach((p) => {
    if (typeof p === 'string') {
      const match = INTERNSHIP_PERKS.find(
        (item) => item.label.toLowerCase() === p.toLowerCase() || item.key.toLowerCase() === p.toLowerCase()
      );
      if (match) {
        mappedPerks[match.key] = true;
      }
    }
  });

  const deadlineVal = editItem.applicationDeadline || editItem.applicationEndDate || editItem.deadline;
  const formattedDeadline = formatDeadlineDate(deadlineVal);

  const rolesRespRaw = editItem.rolesAndResponsibilities ?? editItem.roleResponsibilities ?? '';
  const rolesRespVal = Array.isArray(rolesRespRaw) ? rolesRespRaw.join('\n') : String(rolesRespRaw || '');
  const eligRaw = editItem.eligibility ?? editItem.requirements ?? '';
  const eligVal = Array.isArray(eligRaw) ? eligRaw.join('\n') : String(eligRaw || '');

  const formData = {
    title: editItem.title || '',
    openings:
      editItem.numberOfOpenings != null && editItem.numberOfOpenings > 0
        ? String(editItem.numberOfOpenings)
        : editItem.openings != null
        ? String(editItem.openings)
        : '',
    duration: editItem.internshipDuration || editItem.duration || '',
    location: parseLocationString(editItem.location),
    deadline: formattedDeadline,
    aboutRole: editItem.aboutRole || editItem.aboutTheRole || editItem.description || '',
    rolesResp: rolesRespVal,
    requiredSkills: skillsArrayToRichText(
      Array.isArray(editItem.skills) ? editItem.skills : [],
    ),
    preferredQual: skillsArrayToRichText(
      Array.isArray(editItem.preferredQualifications)
        ? editItem.preferredQualifications
        : Array.isArray(editItem.preferredQualification)
        ? editItem.preferredQualification
        : editItem.preferredQualifications || editItem.preferredQualification
        ? [editItem.preferredQualifications || editItem.preferredQualification]
        : [],
    ),
    eligibility: eligVal,
    additionalBenefits: editItem.additionalPerks || editItem.additionalEmployeeBenefits || '',
    additionalInfo: editItem.additionalInfo || '',
    contactEmail: editItem.contactEmail || editItem.applicationContactEmail || '',
    applicationInstructions: editItem.applicationInstructions || '',
    internshipType: ['Paid', 'Unpaid'].includes(editItem.internshipType) ? editItem.internshipType : 'Paid',
    stipendMin: getStipendVal(editItem, 'min'),
    stipendMax: getStipendVal(editItem, 'max'),
  };

  return {
    editingInternshipId: editItem._id || editItem.id || null,
    formData,
    workMode: wMode,
    department: editItem.department || '',
    skills: Array.isArray(editItem.skills) ? editItem.skills : [],
    perks: mappedPerks,
  };
};

const buildPayload = (stateData, statusType = 'UNDER_REVIEW', postingPlan = 'free') => {
  const { formData, workMode, department, skills, perks } = stateData;
  const isDraft = statusType === 'DRAFT';
  let mode = 'REMOTE';
  if (workMode === 'On-site' || workMode === 'ONSITE') mode = 'ONSITE';
  else if (workMode === 'Hybrid' || workMode === 'HYBRID') mode = 'HYBRID';

  const selectedPerks = INTERNSHIP_PERKS.filter((p) => perks[p.key]).map((p) => p.label);

  const stipendMin = formData.internshipType === 'Unpaid' ? 0 : Number(formData.stipendMin) || 0;
  const stipendMax = formData.internshipType === 'Unpaid' ? 0 : Number(formData.stipendMax) || stipendMin || 0;

  const cleanedAboutRole = cleanSingleText(formData.aboutRole);
  const cleanedRolesResp = cleanSingleText(formData.rolesResp);
  const cleanedPreferredQual = cleanSingleText(formData.preferredQual);
  const trimmedElig = formData.eligibility.trim();

  return {
    title: formData.title.trim() || 'Internship Opportunity',
    workMode: mode,
    numberOfOpenings: normalizeOpeningsPayload(formData.openings),
    internshipDuration: formData.duration || (isDraft ? '' : '3 Months'),
    department: department || (isDraft ? '' : 'Engineering'),
    category: department || (isDraft ? '' : 'Engineering'),
    location: formData.location.trim() || (isDraft ? '' : 'India'),
    applicationDeadline: formData.deadline
      ? new Date(formData.deadline).toISOString()
      : isDraft
      ? null
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    aboutRole: isDraft ? cleanedAboutRole : (cleanedAboutRole || 'Join our team as an intern to build scalable products.'),
    rolesAndResponsibilities: isDraft ? cleanedRolesResp : (cleanedRolesResp || 'Design, develop, and maintain components.'),
    requirements: isDraft ? trimmedElig : (trimmedElig || 'Pursuing or completed a Bachelor degree in related field.'),
    eligibility: isDraft ? trimmedElig : (trimmedElig || 'Open to all eligible candidates.'),
    preferredQualifications: cleanedPreferredQual ? [cleanedPreferredQual] : [],
    preferredQualification: cleanedPreferredQual ? [cleanedPreferredQual] : [],
    additionalInfo: formData.additionalInfo.trim(),
    additionalPerks: (formData.additionalBenefits || '').trim(),
    applicationInstructions: formData.applicationInstructions.trim(),
    contactEmail: formData.contactEmail?.trim() || (() => {
      try {
        const u = JSON.parse(localStorage.getItem('user') || '{}');
        return u.email || '';
      } catch {
        return '';
      }
    })(),
    skills: isDraft ? skills : (skills.length > 0 ? skills : ['Communication', 'Teamwork']),
    internshipType: formData.internshipType || 'Paid',
    stipend: {
      min: stipendMin,
      max: stipendMax,
    },
    perks: selectedPerks,
    postingPlan,
    plan: postingPlan === 'premium' ? 'PREMIUM' : 'FREE',
    status: statusType,
  };
};

const saveInternshipOpportunity = async (targetInternshipId, payload) => {
  if (targetInternshipId) {
    return await updateInternship(targetInternshipId, payload);
  }
  return await createInternship(payload);
};

export default function PostInternship({ isManagedHiring: isManagedProp } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const isManagedHiring = isManagedProp ?? (location.pathname.startsWith('/recruiter-manage-hiring') || location.pathname.startsWith('/premium-hr-recruiter'));
  const basePath = isManagedHiring
    ? (location.pathname.startsWith('/premium-hr-recruiter') ? '/premium-hr-recruiter' : '/recruiter-manage-hiring')
    : '/recruiter';
  const editItem = location.state?.editItem || null;
  const editIdFromQuery = new URLSearchParams(location.search || '').get('edit');
  const [editingInternshipId, setEditingInternshipId] = useState(
    editItem?._id || editItem?.id || editIdFromQuery || null
  );
  const [isRecheckEdit, setIsRecheckEdit] = useState(false);
  const [recheckReason, setRecheckReason] = useState('');
  const hasUserEditedRef = useRef(false);
  const postingQuota = usePostingQuota();
  const { freeJobPost, paidJobPost } = useProgramPricing();

  const [activeTab, setActiveTab] = useState('internship');
  const [postingPlan, setPostingPlan] = useState('free');
  const [workMode, setWorkMode] = useState('Remote');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isFreeConfirmModalOpen, setIsFreeConfirmModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  // Form Fields State
  const [formData, setFormData] = useState({
    title: '',
    openings: '',
    duration: '',
    location: '',
    deadline: '',
    aboutRole: '',
    rolesResp: '',
    requiredSkills: '',
    preferredQual: '',
    eligibility: '',
    additionalBenefits: '',
    additionalInfo: '',
    contactEmail: '',
    applicationInstructions: '',
    internshipType: 'Paid',
    stipendMin: '',
    stipendMax: '',
  });

  const [department, setDepartment] = useState('');
  const [skills, setSkills] = useState([]);

  const initialPerksState = {};
  INTERNSHIP_PERKS.forEach((p) => {
    initialPerksState[p.key] = false;
  });
  const [perks, setPerks] = useState(initialPerksState);
  const [confirmAccuracy, setConfirmAccuracy] = useState(false);
  const [showRequiredTextErrors, setShowRequiredTextErrors] = useState(false);
  const [isOtherDuration, setIsOtherDuration] = useState(false);
  const [customDuration, setCustomDuration] = useState('');

  const isRecheckStatus = (item) => {
    const statusStr = String(item?.rawStatus || item?.status || '').toUpperCase().replace(/[-_]/g, ' ');
    return ['RECHECK', 'RECHECK REQUIRED', 'RECHECK / NEED IMPROVEMENT'].includes(statusStr);
  };

  const canEditListing = (item) => {
    const statusStr = String(item?.status || item?.rawStatus || "").toUpperCase().replace(/[-_]/g, " ");
    return (
      !statusStr ||
      [
        "DRAFT",
        "REJECT",
        "REJECTED",
        "PENDING PAYMENT",
        "RECHECK",
        "RECHECK REQUIRED",
        "RECHECK / NEED IMPROVEMENT",
      ].includes(statusStr)
    );
  };

  // Populate form if editing
  useEffect(() => {
    const applyInternshipData = (sourceItem) => {
      const planValue = sourceItem?.postingPlan || sourceItem?.plan;
      if (planValue) {
        const p = String(planValue).toLowerCase();
        setPostingPlan(p === 'premium' || p === 'starter' ? 'premium' : 'free');
      }
      const initialData = getInitialFormData(sourceItem);
      if (!initialData) return;

      const isRecheck = isRecheckStatus(sourceItem);
      setEditingInternshipId(initialData.editingInternshipId);
      setIsRecheckEdit(isRecheck);
      setRecheckReason(
        isRecheck
          ? sourceItem?.recheckReason || sourceItem?.rawJob?.recheckReason || sourceItem?.rejectionReason || ''
          : ''
      );
      setFormData(initialData.formData);
      setWorkMode(initialData.workMode);
      setDepartment(initialData.department);
      setSkills(initialData.skills);
      setPerks(initialData.perks);

      const dur = initialData.formData.duration;
      if (dur && !['1 Month', '2 Months', '3 Months', '6 Months'].includes(dur)) {
        setIsOtherDuration(true);
        setCustomDuration(dur);
      } else {
        setIsOtherDuration(false);
        setCustomDuration('');
      }
    };

    hasUserEditedRef.current = false;

    if (editItem && !canEditListing(editItem)) {
      toast.error("Only draft, rejected, or recheck listings can be edited.");
      void navigate(isManagedHiring ? `${basePath}/internships` : "/recruiter/internships", { replace: true });
      return;
    }

    let isActive = true;
    void Promise.resolve().then(() => {
      if (!isActive) return;
      if (editItem) {
        applyInternshipData(editItem);
      }

      if (location.state?.plan) {
        const p = String(location.state.plan).toLowerCase();
        if (p === 'starter' || p === 'premium' || p === 'paid') {
          setPostingPlan('premium');
        }
      }
    });

    const targetId = editItem?._id || editItem?.id || editIdFromQuery;
    if (targetId) {
      Promise.resolve(getRecruiterPostedInternshipById(targetId))
        .then((res) => {
          if (!isActive || hasUserEditedRef.current || !res?.success) return;
          const fetched = res.data?.data || res.data;
          if (!fetched || typeof fetched !== 'object') return;
          if (!canEditListing(fetched)) return;
          applyInternshipData(fetched);
        })
        .catch(() => {});
    }

    return () => {
      isActive = false;
    };
  }, [editItem, editIdFromQuery, location.state, navigate, isManagedHiring, basePath]);

  // Handlers
  const handleInputChange = (field, value) => {
    hasUserEditedRef.current = true;
    setFormData((prev) => {
      const nextData = { ...prev, [field]: value };
      if (field === 'stipendMin' || field === 'stipendMax') {
        validateStipend(nextData.stipendMin, nextData.stipendMax, nextData.internshipType);
      }
      return nextData;
    });
  };

  const isStipendInvalid =
    formData.internshipType === 'Paid' &&
    Boolean(formData.stipendMin) &&
    Boolean(formData.stipendMax) &&
    Number(formData.stipendMax) < Number(formData.stipendMin);
  const aboutRoleError =
    showRequiredTextErrors && !hasRichTextContent(formData.aboutRole)
      ? 'About the Internship is required.'
      : '';
  const rolesRespError =
    showRequiredTextErrors && !hasRichTextContent(formData.rolesResp)
      ? 'Roles & Responsibilities is required.'
      : '';
  const requiredSkillsError =
    showRequiredTextErrors && !hasRichTextContent(formData.requiredSkills)
      ? 'Required Skills is required.'
      : '';

  const validateStipend = (minStr, maxStr, type) => {
    if (type !== 'Paid') {
      return true;
    }
    const min = minStr ? Number(minStr) : 0;
    if (!minStr || min <= 0) {
      toast.error('Please enter the monthly stipend amount.');
      return false;
    }
    const max = maxStr ? Number(maxStr) : 0;
    if (max > 0 && max < min) {
      toast.error('Maximum stipend cannot be less than Minimum stipend.');
      return false;
    }
    return true;
  };

  const handleInternshipTypeChange = (value) => {
    handleInputChange('internshipType', value);
    if (value === 'Unpaid') {
      handleInputChange('stipendMin', '');
      handleInputChange('stipendMax', '');
    }
  };

  const handleNumericInputChange = (field, value, maxLength = 8) => {
    const sanitized = value.replace(/\D/g, '').slice(0, maxLength);
    handleInputChange(field, sanitized);
  };

  const togglePerk = (key) => {
    setPerks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleTabChange = (tab) => {
    if (tab === 'jobs' || tab === 'job') {
      navigate(isManagedHiring ? `${basePath}/job-post` : '/recruiter/post-job');
    } else {
      setActiveTab('internship');
    }
  };

  const formatPayload = (statusType = 'UNDER_REVIEW') => {
    return buildPayload({ formData, workMode, department, skills, perks }, statusType, postingPlan);
  };

  const handleSaveDraft = async () => {
    if (formData.title.trim().length < 3) {
      toast.error('Please enter an Internship Title (at least 3 characters) to save a draft.');
      return;
    }
    if (formData.title.trim().length > 120) {
      toast.error('Internship Title cannot exceed 120 characters.');
      return;
    }
    if (formData.openings && Number(formData.openings) > MAX_OPENINGS) {
      toast.error(MAX_OPENINGS_ERROR);
      return;
    }
    if (isSavingDraft || submitting) return;
    setIsSavingDraft(true);
    const payload = formatPayload('DRAFT');
    try {
      const res = await saveInternshipOpportunity(editingInternshipId, payload);
      if (res.success) {
        const createdId = res.data?.data?._id || res.data?._id;
        if (createdId && !editingInternshipId) {
          setEditingInternshipId(createdId);
        }
        toast.success('Internship draft saved successfully!');
        navigate(isManagedHiring ? `${basePath}/internships` : '/recruiter/internships');
      } else {
        toast.error(getOpportunityApiError(res, 'Failed to save draft.'));
      }
    } catch (err) {
      toast.error('An error occurred: ' + err.message);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const validateInternshipForm = () => {
    if (!formData.title.trim()) {
      toast.error('Please enter the Profile / Role.');
      return false;
    }
    if (!formData.duration?.trim() || (isOtherDuration && !customDuration.trim())) {
      toast.error('Please specify the Internship Duration.');
      return false;
    }
    if (!formData.location.trim()) {
      toast.error('Please enter the Location.');
      return false;
    }
    const openingsError = getOpeningsError(formData.openings);
    if (openingsError) {
      toast.error(openingsError);
      return false;
    }
    if (!hasRichTextContent(formData.aboutRole)) {
      toast.error('Please provide information in "About the Internship".');
      return false;
    }
    if (!hasRichTextContent(formData.rolesResp)) {
      toast.error('Please list "Roles & Responsibilities".');
      return false;
    }
    if (!hasRichTextContent(formData.requiredSkills) && skills.length === 0) {
      toast.error('Please add at least one Required Skill.');
      return false;
    }
    if (!formData.eligibility.trim()) {
      toast.error('Please specify "Who Can Apply?".');
      return false;
    }
    if (formData.internshipType === 'Paid') {
      const isValid = validateStipend(formData.stipendMin, formData.stipendMax, formData.internshipType);
      if (!isValid) return false;
    }
    if (!confirmAccuracy) {
      toast.error('Please confirm that the information is accurate before submitting.');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setShowRequiredTextErrors(true);
    if (!validateInternshipForm()) return;
    if (isRecheckEdit && editingInternshipId) {
      if (submitting || isSavingDraft) return;
      setSubmitting(true);
      try {
        const payload = formatPayload('UNDER_REVIEW');
        const res = await saveInternshipOpportunity(editingInternshipId, payload);
        if (res.success) {
          toast.success('Internship updated and resubmitted for review!');
          setIsModalOpen(true);
        } else {
          toast.error(getOpportunityApiError(res, 'Failed to resubmit internship.'));
        }
      } catch (err) {
        toast.error('An unexpected error occurred: ' + err.message);
      } finally {
        setSubmitting(false);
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

  const executePaidInternshipCheckout = async (targetInternshipId) => {
    const sdkLoaded = await loadRazorpay();
    if (!sdkLoaded) {
      toast.error('Could not load payment gateway. Please check your internet connection.');
      setSubmitting(false);
      return;
    }

    const orderRes = await createRecruiterPaymentOrder({
      opportunityType: 'internship',
      opportunityId: targetInternshipId,
    });

    if (!orderRes.success || !orderRes.data?.data?.id) {
      toast.error(orderRes.message || orderRes.error?.message || 'Failed to initiate payment.');
      setSubmitting(false);
      return;
    }

    const order = orderRes.data.data;
    const razorpayKey = order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;

    if (!razorpayKey) {
      toast.error('Payment configuration missing. Please contact support.');
      setSubmitting(false);
      return;
    }

    const razorpay = new window.Razorpay({
      key: razorpayKey,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'HireShala',
      description: `Starter Internship Post - ${formData.title}`,
      order_id: order.id,
      theme: { color: '#1D61E7' },
      modal: {
        ondismiss: () => {
          setSubmitting(false);
          toast('Payment cancelled. You can complete payment anytime to publish your internship.');
        },
      },
      handler: async (razorpayResponse) => {
        try {
          setSubmitting(true);
          const verifyRes = await verifyRecruiterPayment({
            opportunityType: 'internship',
            opportunityId: targetInternshipId,
            razorpay_order_id: razorpayResponse.razorpay_order_id,
            razorpay_payment_id: razorpayResponse.razorpay_payment_id,
            razorpay_signature: razorpayResponse.razorpay_signature,
          });

          if (verifyRes.success) {
            toast.success('Payment verified! Your internship has been submitted for review.');
            setIsPlanModalOpen(false);
            setIsModalOpen(true);
          } else {
            toast.error(verifyRes.message || 'Payment verification failed. Please contact support.');
          }
        } catch (err) {
          toast.error('Payment verification error: ' + err.message);
        } finally {
          setSubmitting(false);
        }
      },
    });

    razorpay.on('payment.failed', (failureResponse) => {
      setSubmitting(false);
      toast.error(
        failureResponse?.error?.description ||
          'Payment failed. Your internship has not been published. Please try again.'
      );
    });

    razorpay.open();
  };

  const publishFreeInternship = async () => {
    const isFreeServiceOff = postingQuota.planType !== "Custom" && freeJobPost?.isActive === false;
    const isFreeExhausted =
      postingQuota.isQuotaDisabled ||
      isFreeServiceOff ||
      (postingQuota.total > 0 && postingQuota.used >= postingQuota.total);
    if (isFreeExhausted) {
      toast.error(
        (isFreeServiceOff ? freeJobPost?.disabledDescription : null) ||
          postingQuota.disabledNote ||
          'Monthly free posting limit reached. Please choose the Starter plan.'
      );
      setSubmitting(false);
      return;
    }

    const payload = buildPayload(
      { formData, workMode, department, skills, perks },
      'UNDER_REVIEW',
      'free'
    );
    const res = await saveInternshipOpportunity(editingInternshipId, payload);
    if (res.success) {
      setIsPlanModalOpen(false);
      setIsModalOpen(true);
    } else {
      const errFallback = editingInternshipId ? 'Failed to update internship.' : 'Failed to post internship.';
      toast.error(res.message || errFallback);
    }
    setSubmitting(false);
  };

  const publishPremiumInternship = async () => {
    if (paidJobPost?.isActive === false) {
      toast.error(
        paidJobPost.disabledDescription ||
          'Starter job posting is currently unavailable.'
      );
      setSubmitting(false);
      return;
    }
    const payload = buildPayload(
      { formData, workMode, department, skills, perks },
      'PENDING_PAYMENT',
      'premium'
    );
    const res = await saveInternshipOpportunity(editingInternshipId, payload);

    if (!res.success) {
      const errFallback = editingInternshipId ? 'Failed to update internship.' : 'Failed to post internship.';
      toast.error(res.message || errFallback);
      setSubmitting(false);
      return;
    }

    const rawData = res.data?.data || res.data || {};
    const targetInternshipId = editingInternshipId || rawData._id || rawData.id || rawData.internshipId;

    if (!targetInternshipId) {
      toast.error('Could not obtain internship reference for payment.');
      setSubmitting(false);
      return;
    }

    if (!editingInternshipId) {
      setEditingInternshipId(targetInternshipId);
    }

    await executePaidInternshipCheckout(targetInternshipId);
  };

  const handlePublishWithPlan = async (chosenPlan) => {
    setPostingPlan(chosenPlan);
    if (chosenPlan !== 'premium' && !isManagedHiring) {
      setIsFreeConfirmModalOpen(true);
      return;
    }
    setSubmitting(true);

    try {
      if (chosenPlan === 'premium') {
        await publishPremiumInternship();
      } else {
        await publishFreeInternship();
      }
    } catch (err) {
      toast.error('An unexpected error occurred: ' + err.message);
      setSubmitting(false);
    }
  };

  const handleConfirmFreePost = async () => {
    setSubmitting(true);
    try {
      await publishFreeInternship();
    } catch (err) {
      toast.error('An unexpected error occurred: ' + err.message);
      setSubmitting(false);
    } finally {
      setIsFreeConfirmModalOpen(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center pb-20 text-slate-800 antialiased overflow-x-hidden bg-[#F8FAFC]">
      <RecruiterNavbar toggleSidebar={() => { }} />

      <div className="w-full">
        <BackButton to={isManagedHiring ? `${basePath}/internships` : '/recruiter/internships'} />

        <main className="w-full max-w-[430px] sm:max-w-[1142px] mx-auto px-3 sm:px-4 md:px-0 mt-0">
          <PageHeader
            activeTab={activeTab}
            subtitle="Share your internship and connect with the right talent"
            onTabChange={handleTabChange}
            showTabs={true}
          />

          {/* ---------------- RECHECK BANNER ---------------- */}
          {isRecheckEdit && (
            <div
              data-testid="post-internship-recheck-banner"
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
                <span className="font-semibold">Reason:</span>{' '}
                {recheckReason || 'Needs improvement before approval.'}
              </p>
            </div>
          )}

          {/* ---------------- MAIN FORM CARD ---------------- */}
          <form
            id="post-internship-form"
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
                  <h3 className="text-base font-bold text-slate-900">Internship Details</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Start with the core information candidates need to understand the role.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {/* Profile / Role * (Full Width) */}
                <div>
                  <label htmlFor="title" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                    Profile / Role <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="title"
                    type="text"
                    placeholder="e.g. Software Developer Intern"
                    value={formData.title}
                    maxLength={70}
                    onChange={(e) => handleInputChange('title', e.target.value)}
                    className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl px-3.5 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200"
                    required
                  />
                </div>

                {/* 2-Column Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 items-start">
                  {/* Internship Duration * */}
                  <div>
                    <CustomSelect
                      label="Internship Duration"
                      value={isOtherDuration ? 'Other' : formData.duration}
                      onChange={(val) => {
                        if (val === 'Other') {
                          setIsOtherDuration(true);
                          handleInputChange('duration', customDuration.trim() || 'Other');
                        } else {
                          setIsOtherDuration(false);
                          setCustomDuration('');
                          handleInputChange('duration', val);
                        }
                      }}
                      placeholder="Select duration"
                      options={DURATION_OPTIONS}
                      required={true}
                      size="sm"
                    />

                    {isOtherDuration && (
                      <div className="mt-2">
                        <label htmlFor="customDuration" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                          Specify Duration <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="customDuration"
                          type="text"
                          placeholder="e.g. 45 Days, 4 Months, 6 Weeks"
                          value={customDuration}
                          maxLength={50}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCustomDuration(val);
                            handleInputChange('duration', val);
                          }}
                          className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl px-3.5 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200"
                          required
                        />
                      </div>
                    )}
                  </div>

                  {/* Location * */}
                  <div>
                    <CustomSelect
                      label="Location"
                      value={formData.location}
                      onChange={(val) => handleInputChange('location', val)}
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
                        const isSelected = workMode === mode.id;
                        return (
                          <label
                            key={mode.id}
                            className={`flex-1 flex items-center justify-center gap-2 h-full px-3 rounded-xl border cursor-pointer text-xs font-medium transition-all ${
                              isSelected
                                ? 'border-[#2563EB] bg-blue-50/30 text-gray-900 shadow-2xs'
                                : 'border-[#D1D5DB] bg-white text-gray-700 hover:border-[#9CA3AF] hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name="internshipWorkMode"
                              value={mode.id}
                              checked={isSelected}
                              onChange={() => setWorkMode(mode.id)}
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
                    onChange={(val) => handleInputChange('openings', val)}
                  />

                  {/* Internship Type * */}
                  <div>
                    <CustomSelect
                      label="Internship Type"
                      value={formData.internshipType}
                      onChange={handleInternshipTypeChange}
                      placeholder="Select type"
                      options={[
                        { label: 'Paid', value: 'Paid' },
                        { label: 'Unpaid', value: 'Unpaid' },
                      ]}
                      required={true}
                      size="sm"
                    />
                  </div>

                  {/* Minimum & Maximum Stipend */}
                  {formData.internshipType === 'Paid' ? (
                    <>
                      <div>
                        <label htmlFor="stipendMin" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                          Minimum Stipend (₹ per month) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            id="stipendMin"
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 10000"
                            value={formData.stipendMin}
                            onChange={(e) => handleNumericInputChange('stipendMin', e.target.value, 8)}
                            className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl pl-3.5 pr-14 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200"
                            required
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400 pointer-events-none select-none">
                            ₹ / mo
                          </span>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="stipendMax" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                          Maximum Stipend (₹ per month)
                        </label>
                        <div className="relative">
                          <input
                            id="stipendMax"
                            type="text"
                            inputMode="numeric"
                            placeholder="e.g. 25000"
                            value={formData.stipendMax}
                            onChange={(e) => handleNumericInputChange('stipendMax', e.target.value, 8)}
                            className={`w-full h-10 bg-white border ${
                              isStipendInvalid ? 'border-red-500' : 'border-[#D1D5DB] hover:border-[#9CA3AF]'
                            } focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl pl-3.5 pr-14 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200`}
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400 pointer-events-none select-none">
                            ₹ / mo
                          </span>
                        </div>
                        {isStipendInvalid && (
                          <p className="text-red-500 text-[11px] font-semibold mt-1">
                            Maximum stipend cannot be less than Minimum stipend.
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="col-span-1 md:col-span-2 flex items-center gap-2 p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-blue-900 text-xs font-medium">
                      <Sparkles size={15} className="text-blue-600 shrink-0" />
                      <span>This is an unpaid internship opportunity.</span>
                    </div>
                  )}

                  {/* Application Closing Date */}
                  <div>
                    <label htmlFor="deadline" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                      Application Closing Date
                    </label>
                    <div className="relative">
                      <input
                        id="deadline"
                        type="date"
                        min={new Date().toISOString().split('T')[0]}
                        value={formData.deadline}
                        onChange={(e) => handleInputChange('deadline', e.target.value)}
                        onClick={(e) => e.currentTarget.showPicker?.()}
                        className="w-full h-10 bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl px-3.5 text-xs text-slate-800 outline-none transition-all duration-200 cursor-pointer [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-80 hover:[&::-webkit-calendar-picker-indicator]:opacity-100"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* ================= SECTION 02: INTERNSHIP DESCRIPTION ================= */}
            <section>
              <div className="flex items-start gap-3 pb-4 mb-6 border-b border-slate-100">
                <span className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#155EEF] font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                  02
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Internship Description</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Explain the opportunity and the work candidates will perform.
                  </p>
                </div>
              </div>

              <div className="space-y-6">
                {/* About the Internship * */}
                <div>
                  <Suspense
                    fallback={
                      <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
                    }
                  >
                    <RichTextArea
                      label="About the Internship"
                      value={formData.aboutRole}
                      onChange={(val) => handleInputChange('aboutRole', val)}
                      placeholder="Describe the internship, the team, what candidates will learn, and the projects they will work on..."
                      maxLength={2000}
                      required
                      error={aboutRoleError}
                    />
                  </Suspense>
                </div>

                {/* Roles & Responsibilities * */}
                <div>
                  <Suspense
                    fallback={
                      <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
                    }
                  >
                    <RichTextArea
                      label="Roles & Responsibilities"
                      value={formData.rolesResp}
                      onChange={(val) => handleInputChange('rolesResp', val)}
                      placeholder="List key responsibilities, daily tasks, project deliverables, and expectations..."
                      maxLength={2000}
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

                {/* Who Can Apply? * */}
                <div>
                  <label htmlFor="eligibility" className="block text-xs font-semibold text-slate-700 mb-1 select-none">
                    Who Can Apply? <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="eligibility"
                    rows={3}
                    value={formData.eligibility}
                    maxLength={1000}
                    onChange={(e) => handleInputChange('eligibility', e.target.value)}
                    placeholder="e.g. Final-year students, recent graduates, students pursuing B.Tech/BCA, eligible graduation years, or other requirements..."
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
                    Highlight benefits and perks offered with this internship.
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                {/* Perks & Benefits Checkboxes */}
                <div>
                  <p className="block text-xs font-semibold text-slate-700 mb-2.5 select-none">Perks & Benefits</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-y-3 gap-x-6">
                    {INTERNSHIP_PERKS.map((item) => {
                      const isChecked = Boolean(perks[item.key]);
                      return (
                        <label
                          key={item.key}
                          className="flex items-center gap-2 cursor-pointer select-none group"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => togglePerk(item.key)}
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
                    maxLength={1000}
                    onChange={(e) => handleInputChange('additionalBenefits', e.target.value)}
                    placeholder="Describe additional benefits, travel allowance, bonuses, or perks you can provide..."
                    className="w-full bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl p-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200 resize-none"
                  />
                  <div className="text-[11px] text-slate-400 mt-1">
                    <span>{formData.additionalBenefits.length}/1000 characters</span>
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
                  onChange={(e) => handleInputChange('additionalInfo', e.target.value)}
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
                    Confirm that your internship details are accurate.
                  </p>
                </div>
              </div>

              {/* Review Card */}
              <div className="bg-[#F8FAFC] rounded-xl border border-slate-200/90 p-4 sm:p-5 space-y-3.5">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck size={18} className="text-[#155EEF] shrink-0" />
                    <span>Ready to submit your opportunity?</span>
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Check the role, stipend, work mode, responsibilities, eligibility and closing date. Your listing may be reviewed by Hireshala before publication.
                  </p>
                </div>

                {/* Checkbox Card */}
                <label
                  htmlFor="confirmAccuracy"
                  className={`flex items-start sm:items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${confirmAccuracy
                    ? 'bg-blue-50/80 border-[#155EEF] text-[#155EEF] shadow-2xs ring-2 ring-blue-500/15'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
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
              opportunityType="Internship"
              postingPlan={postingPlan}
              onSaveDraft={handleSaveDraft}
              onCancel={() => navigate(isManagedHiring ? `${basePath}/internships` : '/recruiter/internships')}
              isSavingDraft={isSavingDraft}
              isSubmitting={submitting}
              showSummary={false}
              submitLabel={isRecheckEdit ? 'Update & Resubmit' : undefined}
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
            opportunityType="internship"
            isSubmitting={submitting}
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
            opportunityType="internship"
            opportunityTitle={formData.title}
            remainingCount={postingQuota.remaining}
            isSubmitting={submitting}
          />
        </>
      )}

      <UnderReviewModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          navigate(isManagedHiring ? `${basePath}/internships` : '/recruiter/internships');
        }}
        title={formData.title}
        type="Internship"
        dashboardPath={isManagedHiring ? `${basePath}/dashboard` : "/recruiter/dashboard"}
        viewPostingPath={isManagedHiring ? `${basePath}/internships` : "/recruiter/internships"}
      />
    </div>
  );
}