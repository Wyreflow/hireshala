import { useMemo, useState, useRef, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../utils/helper/recruiterBasePath";
import { formatDateStr } from "../../../utils/helper/detailsDataHelper";
import {
  formatWorkMode,
  isDeadlineExpired,
} from "../../../utils/helper/opportunityFormatter";
import Loader from "../../../components/Common_ui/Loader/Loader";
import CommonPagination from "../../../components/admin/common/CommonPagination";
import ConfirmationModal from "../Dashboard/component/ConfirmationModal";
import ReopenOpportunityModal from "../../../components/common/ReopenOpportunityModal";
import {
  Search,
  Filter,
  ChevronDown,
  Plus,
  Briefcase,
  MoreVertical,
  Edit3,
  Lock,
  RotateCcw,
  Trash2,
  Eye,
  AlertCircle,
} from "lucide-react";

const ListingFilterSelect = ({ ariaLabel, value, onChange, icon, options }) => (
  <div className="relative flex-1 sm:flex-initial">
    <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
      {icon}
    </div>
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full sm:w-auto sm:max-w-[190px] truncate h-8.5 appearance-none bg-slate-50/70 hover:bg-slate-50 border border-slate-200/90 text-slate-700 text-xs font-medium rounded-md pl-7.5 pr-7.5 transition-all cursor-pointer focus:outline-none focus:border-blue-500"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
  </div>
);

const ITEMS_PER_PAGE = 10;

// Shows a dash when the API does not return the number of openings.
const resolveListingPlan = (item) => {
  const raw = item?.rawJob || item || {};
  const planStr = String(
    item?.postingPlan || item?.plan || raw?.postingPlan || raw?.plan || raw?.planType || ""
  ).toLowerCase().trim();
  const paymentStatus = String(
    item?.paymentStatus || raw?.paymentStatus || ""
  ).toUpperCase().trim();
  const isPaid =
    Boolean(item?.isPaid ?? raw?.isPaid) ||
    Boolean(item?.isPremium ?? raw?.isPremium) ||
    ["premium", "starter", "paid", "pro", "featured"].includes(planStr) ||
    ["PAID", "COMPLETED", "SUCCESS", "PENDING_PAYMENT"].includes(paymentStatus) ||
    String(item?.rawStatus || raw?.status || "").toUpperCase() === "PENDING_PAYMENT";

  return isPaid ? "Paid" : "Free";
};

const getOpeningsLabel = (openings) => {
  if (openings == null) return "Openings: —";
  const noun = Number(openings) === 1 ? "Opening" : "Openings";
  return `${openings} ${noun}`;
};

const OPPORTUNITY_TYPE_OPTIONS = [
  { value: "All", label: "All Opportunities" },
  { value: "Jobs", label: "Jobs" },
  { value: "Internships", label: "Internships" },
];

const STATUS_FILTER_OPTIONS = [
  { value: "All", label: "All Status" },
  { value: "Active", label: "Active" },
  { value: "Closed", label: "Closed" },
  { value: "Draft", label: "Draft" },
  { value: "Deleted", label: "Deleted" },
  { value: "Deleted by Admin", label: "Deleted by Admin" },
  { value: "Rejected", label: "Rejected" },
  { value: "Recheck", label: "Recheck" },
];

const resolveOpportunityDisplayId = (item) => {
  if (!item) return "—";
  const candidate = item.isInternship
    ? item.internshipId ||
      item.rawJob?.internshipId ||
      item.jobId ||
      item.rawJob?.jobId
    : item.jobId ||
      item.rawJob?.jobId ||
      item.internshipId ||
      item.rawJob?.internshipId;
  return candidate || item.displayId || "—";
};

const matchesOpportunityType = (item, selectedType) => {
  if (selectedType === "Jobs") return !item.isInternship;
  if (selectedType === "Internships") return Boolean(item.isInternship);
  return true;
};

const STATUS_MATCHERS = {
  Active: (item, raw) =>
    item.status === "Active" ||
    raw === "PUBLISHED" ||
    raw === "ACTIVE" ||
    raw === "ACCEPTED",
  Closed: (item, raw) =>
    item.status === "Closed" || raw === "CLOSED" || raw === "EXPIRED",
  Draft: (item, raw) => item.status === "Draft" || raw === "DRAFT",
  Deleted: (item, raw) =>
    item.status === "Deleted" ||
    (raw === "DELETED" && !item.isDeletedByAdmin),
  "Deleted by Admin": (item, raw) =>
    item.status === "Deleted by Admin" ||
    (raw === "DELETED" && Boolean(item.isDeletedByAdmin)),
  Rejected: (item, raw) => item.status === "Rejected" || raw === "REJECTED",
  Recheck: (item, raw) =>
    item.status === "Recheck" || raw === "RECHECK",
};

const matchesListingStatus = (item, selectedStatus) => {
  if (!selectedStatus || selectedStatus === "All") return true;
  const matcher = STATUS_MATCHERS[selectedStatus];
  if (!matcher) return item.status === selectedStatus;
  const raw = String(item.rawStatus || "").toUpperCase();
  return matcher(item, raw);
};

const LISTING_BADGE_MAP = {
  recheck: { label: "RECHECK REQUIRED", pill: "bg-[#FEF3C7] text-[#92400E] border-amber-200", dot: "bg-amber-500" },
  underReview: { label: "Under Review", pill: "bg-amber-50 text-amber-700 border-amber-200/60", dot: "bg-amber-500" },
  pendingPayment: { label: "Pending Payment", pill: "bg-orange-50 text-orange-700 border-orange-200/60", dot: "bg-orange-500" },
  draft: { label: "Draft", pill: "bg-slate-100 text-slate-700 border-slate-200/60", dot: "bg-slate-400" },
  deletedByAdmin: { label: "Deleted by Admin", pill: "bg-rose-50 text-rose-700 border-rose-200/60", dot: "bg-rose-600" },
  deleted: { label: "Deleted", pill: "bg-slate-100 text-rose-700 border-rose-200/60", dot: "bg-rose-500" },
  rejected: { label: "Rejected", pill: "bg-rose-50 text-rose-700 border-rose-200/60", dot: "bg-rose-500" },
  active: { label: "Active", pill: "bg-emerald-50 text-emerald-700 border-emerald-200/60", dot: "bg-emerald-500" },
  closed: { label: "Closed", pill: "bg-slate-100 text-slate-700 border-slate-200/60", dot: "bg-slate-400" },
};

const resolveListingStatusBadge = ({
  isRecheck,
  isUnderReview,
  isPendingPayment,
  isDraft,
  isDeletedByAdmin,
  isDeleted,
  isRejected,
  isActiveStatus,
  recheckReason,
  rejectionReason,
  deletionReason,
}) => {
  if (isRecheck) {
    return {
      ...LISTING_BADGE_MAP.recheck,
      title: recheckReason ? `Reason: ${recheckReason}` : undefined,
    };
  }
  if (isUnderReview) return LISTING_BADGE_MAP.underReview;
  if (isPendingPayment) return LISTING_BADGE_MAP.pendingPayment;
  if (isDraft) return LISTING_BADGE_MAP.draft;
  if (isDeletedByAdmin) {
    return {
      ...LISTING_BADGE_MAP.deletedByAdmin,
      title: deletionReason || "Deleted by Admin",
    };
  }
  if (isDeleted) {
    return {
      ...LISTING_BADGE_MAP.deleted,
      title: deletionReason || "Deleted",
    };
  }
  if (isRejected) {
    return {
      ...LISTING_BADGE_MAP.rejected,
      title: rejectionReason ? `Reason: ${rejectionReason}` : undefined,
    };
  }
  if (isActiveStatus) return LISTING_BADGE_MAP.active;
  return LISTING_BADGE_MAP.closed;
};

const ListingsTable = ({
  listings = [],
  loading = false,
  selectedStatus: propSelectedStatus,
  onStatusChange,
  selectedOpportunityType: propOpportunityType,
  onOpportunityTypeChange,
  currentPage: propCurrentPage,
  totalPages: propTotalPages,
  onPageChange,
  onDeleteJob,
  onToggleCloseJob,
  newOpportunityPath = "/recruiter/post-job",
  position: propPosition,
  onPositionChange: propOnPositionChange,
  positionOptions: propPositionOptions,
  onViewApplications,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);
  const isManagedHiring = isManagedPortal || basePath !== "/recruiter";

  // Local states
  const [searchTerm, setSearchTerm] = useState("");
  const [localStatusFilter, setLocalStatusFilter] = useState("All");
  const [localOpportunityType, setLocalOpportunityType] = useState("All");
  const [localPosition, setLocalPosition] = useState("All");
  const [localPage, setLocalPage] = useState(1);

  const activeStatusFilter =
    propSelectedStatus !== undefined ? propSelectedStatus : localStatusFilter;
  const activeOpportunityType =
    propOpportunityType !== undefined ? propOpportunityType : localOpportunityType;

  const position = propPosition !== undefined ? propPosition : localPosition;

  const positionOptions = useMemo(() => {
    if (propPositionOptions && propPositionOptions.length > 0) {
      return propPositionOptions;
    }
    const unique = Array.from(
      new Set(listings.map((item) => item?.jobTitle || item?.title).filter(Boolean))
    );
    return unique.sort((a, b) => a.localeCompare(b));
  }, [propPositionOptions, listings]);

  const handlePositionChange = (val) => {
    if (propOnPositionChange) {
      propOnPositionChange(val);
    } else {
      setLocalPosition(val);
      setLocalPage(1);
    }
  };

  const handleOpportunityTypeChange = (val) => {
    setLocalPage(1);
    setLocalOpportunityType(val);
    if (onOpportunityTypeChange) {
      onOpportunityTypeChange(val);
    }
  };

  const handleStatusFilterChange = (val) => {
    setLocalPage(1);
    setLocalStatusFilter(val);
    if (onStatusChange) {
      onStatusChange(val);
    }
  };

  const handleStatCardTypeClick = (targetType) => {
    const isAlreadySolo =
      activeOpportunityType === targetType && activeStatusFilter === "All";
    handleOpportunityTypeChange(isAlreadySolo ? "All" : targetType);
    if (activeStatusFilter !== "All") {
      handleStatusFilterChange("All");
    }
  };

  const handleStatCardStatusClick = (targetStatus) => {
    const isAlreadySolo =
      activeStatusFilter === targetStatus && activeOpportunityType === "All";
    handleStatusFilterChange(isAlreadySolo ? "All" : targetStatus);
    if (activeOpportunityType !== "All") {
      handleOpportunityTypeChange("All");
    }
  };

  const postRef = useRef(null);
  const actionMenuRef = useRef(null);

  const [activeActionMenuId, setActiveActionMenuId] = useState(null);
  const [actionMenuStyle, setActionMenuStyle] = useState(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(e.target)) {
        setActiveActionMenuId(null);
      }
    };
    const handleViewportChange = () => {
      setActiveActionMenuId(null);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleViewportChange, { capture: true, passive: true });
    window.addEventListener("resize", handleViewportChange, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleViewportChange, { capture: true });
      window.removeEventListener("resize", handleViewportChange);
    };
  }, []);

  const [cachedTotals, setCachedTotals] = useState(null);

  const liveCounts = useMemo(() => {
    const jobs = listings.filter((item) => !item.isInternship).length;
    const internships = listings.filter((item) => item.isInternship).length;
    const active = listings.filter((item) => item.status === "Active").length;
    const closed = listings.filter((item) => item.status === "Closed").length;
    return { jobs, internships, active, closed };
  }, [listings]);

  if (
    activeOpportunityType === "All" &&
    activeStatusFilter === "All" &&
    cachedTotals !== liveCounts
  ) {
    setCachedTotals(liveCounts);
  }

  const statsCounts =
    activeOpportunityType === "All" && activeStatusFilter === "All"
      ? liveCounts
      : cachedTotals || liveCounts;

  // Filter listings by Search + Opportunity Type + Status + Position
  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      // 1. Search filter
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchesTitle = String(item.jobTitle || "").toLowerCase().includes(query);
        const matchesDept = String(item.department || "").toLowerCase().includes(query);
        const matchesLoc = String(item.location || "").toLowerCase().includes(query);
        const matchesMode = String(item.mode || "").toLowerCase().includes(query);

        if (!matchesTitle && !matchesDept && !matchesLoc && !matchesMode) {
          return false;
        }
      }

      // 2. Opportunity type & status filters
      if (!matchesOpportunityType(item, activeOpportunityType)) return false;
      if (!matchesListingStatus(item, activeStatusFilter)) return false;

      // 3. Position filter
      if (position && position !== "All") {
        const itemTitle = item.jobTitle || item.title || "";
        if (itemTitle !== position) return false;
      }

      return true;
    });
  }, [listings, searchTerm, activeOpportunityType, activeStatusFilter, position]);

  // Pagination logic
  const currentPage = propCurrentPage !== undefined ? propCurrentPage : localPage;
  const totalPages = propTotalPages !== undefined
    ? propTotalPages
    : Math.max(1, Math.ceil(filteredListings.length / ITEMS_PER_PAGE));

  const paginatedListings = useMemo(() => {
    if (propCurrentPage !== undefined) return filteredListings;
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredListings.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredListings, currentPage, propCurrentPage]);

  const handlePageChange = (newPage) => {
    if (onPageChange) {
      onPageChange(newPage);
    } else {
      setLocalPage(newPage);
    }
  };

  // The Applications page filters by jobId (it matches jobs and internships).
  const handleViewApplications = (item) => {
    if (typeof onViewApplications === "function") {
      onViewApplications(item);
      return;
    }
    void navigate(`${basePath}/applications?jobId=${item.id || item._id}`);
  };

  const [activeConfirmModal, setActiveConfirmModal] = useState(null);
  const [reopenTargetItem, setReopenTargetItem] = useState(null);

  const handleViewListing = (item) => {
    const targetPath = item.isInternship
      ? `${basePath}/internships/details`
      : `${basePath}/jobs/details`;

    navigate(targetPath, {
      state: {
        jobData: item.rawJob,
        jobId: item.id || item._id,
        internshipData: item.rawJob,
        internshipId: item.id || item._id,
      },
    });
  };

  const handleEditListing = (item) => {
    setActiveConfirmModal({ type: "edit", item });
  };

  const handleToggleClose = (item) => {
    setActiveConfirmModal({ type: "close", item });
  };

  const handleToggleReopen = (item) => {
    setActiveConfirmModal({ type: "reopen", item });
  };

  const handleDelete = (item) => {
    setActiveConfirmModal({ type: "delete", item });
  };

  const handleModalConfirm = () => {
    if (!activeConfirmModal) return;
    const { type, item } = activeConfirmModal;
    setActiveConfirmModal(null);

    const rowId = item.id ?? item._id;
    const isInternItem = Boolean(
      item.isInternship || item.rawJob?.stipend || item.rawJob?.internshipDuration
    );

    if (type === "edit") {
      const targetPath = isInternItem
        ? `${basePath}/post-internship`
        : `${basePath}/post-job`;

      navigate(targetPath, {
        state: {
          editItem: item.rawJob || item,
        },
      });
    } else if (type === "delete") {
      if (onDeleteJob) {
        onDeleteJob(rowId, isInternItem);
      }
    } else if (type === "close" || type === "reopen") {
      if (onToggleCloseJob) {
        onToggleCloseJob(rowId, isInternItem, item.status);
      }
    }
  };

  return (
    <div className="w-full flex flex-col gap-6">

      {/* =====================================================
          PAGE HEADER
          ===================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            My Jobs &amp; Internships
          </h1>
          <p className="text-slate-500 text-xs sm:text-sm mt-1">
            Create and manage your company's hiring opportunities.
          </p>
        </div>

        {/* Post Job/Internship Action Button */}
        <div className="relative" ref={postRef}>
          <button
            type="button"
            onClick={() => navigate(newOpportunityPath && newOpportunityPath !== "/recruiter/post-job" ? newOpportunityPath : `${basePath}/post-job`)}
            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-medium px-4 py-2 rounded-lg flex items-center justify-center gap-2 text-xs sm:text-sm shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={16} />
            <span>Post Job / Internship</span>
          </button>


        </div>
      </div>

      {/* =====================================================
          TOP STAT CARDS (Dashboard Style - h-[90px])
          ===================================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4 md:gap-5 w-full">
        {/* Jobs Card */}
        <button
          type="button"
          onClick={() => handleStatCardTypeClick("Jobs")}
          className={`bg-white rounded-xl border p-3.5 sm:p-4 shadow-2xs flex flex-col justify-between h-[90px] relative overflow-hidden group cursor-pointer transition-all text-left w-full ${activeOpportunityType === "Jobs" && activeStatusFilter === "All"
            ? "border-blue-500 bg-blue-50/20 shadow-xs"
            : "border-slate-200/90 hover:border-blue-200 hover:shadow-xs"
            }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-slate-500 text-xs font-medium tracking-wide truncate">
              Jobs
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-medium text-slate-900 tracking-tight leading-none">
              {statsCounts.jobs}
            </span>
          </div>
        </button>

        {/* Internships Card */}
        <button
          type="button"
          onClick={() => handleStatCardTypeClick("Internships")}
          className={`bg-white rounded-xl border p-3.5 sm:p-4 shadow-2xs flex flex-col justify-between h-[90px] relative overflow-hidden group cursor-pointer transition-all text-left w-full ${activeOpportunityType === "Internships" && activeStatusFilter === "All"
            ? "border-purple-500 bg-purple-50/20 shadow-xs"
            : "border-slate-200/90 hover:border-purple-200 hover:shadow-xs"
            }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-slate-500 text-xs font-medium tracking-wide truncate">
              Internships
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-medium text-slate-900 tracking-tight leading-none">
              {statsCounts.internships}
            </span>
          </div>
        </button>

        {/* Active Card */}
        <button
          type="button"
          onClick={() => handleStatCardStatusClick("Active")}
          className={`bg-white rounded-xl border p-3.5 sm:p-4 shadow-2xs flex flex-col justify-between h-[90px] relative overflow-hidden group cursor-pointer transition-all text-left w-full ${activeStatusFilter === "Active" && activeOpportunityType === "All"
            ? "border-emerald-500 bg-emerald-50/20 shadow-xs"
            : "border-slate-200/90 hover:border-emerald-200 hover:shadow-xs"
            }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-slate-500 text-xs font-medium tracking-wide truncate">
              Active
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-medium text-slate-900 tracking-tight leading-none">
              {statsCounts.active}
            </span>
          </div>
        </button>

        {/* Closed Card */}
        <button
          type="button"
          onClick={() => handleStatCardStatusClick("Closed")}
          className={`bg-white rounded-xl border p-3.5 sm:p-4 shadow-2xs flex flex-col justify-between h-[90px] relative overflow-hidden group cursor-pointer transition-all text-left w-full ${activeStatusFilter === "Closed" && activeOpportunityType === "All"
            ? "border-rose-500 bg-rose-50/20 shadow-xs"
            : "border-slate-200/90 hover:border-rose-200 hover:shadow-xs"
            }`}
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="text-slate-500 text-xs font-medium tracking-wide truncate">
              Closed
            </span>
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="text-2xl font-medium text-slate-900 tracking-tight leading-none">
              {statsCounts.closed}
            </span>
          </div>
        </button>
      </div>

      {/* =====================================================
          SEARCH & FILTER CONTROLS ROW
          ===================================================== */}
      <div className="w-full bg-white rounded-lg border border-slate-200/80 p-2.5 sm:p-3 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        {/* Search input */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setLocalPage(1);
            }}
            placeholder="Search job or internship..."
            className="w-full h-8.5 bg-slate-50/70 hover:bg-slate-50 focus:bg-white border border-slate-200/90 rounded-md pl-8.5 pr-8 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 font-medium"
          />
        </div>

        {/* Dropdown Filters Container */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
          <ListingFilterSelect
            ariaLabel="Filter by position"
            value={position}
            onChange={handlePositionChange}
            icon={<Filter size={13} />}
            options={[
              { value: "All", label: "All Positions" },
              ...positionOptions.map((pos) => ({
                value: pos,
                label: pos.length > 28 ? `${pos.slice(0, 28)}...` : pos,
              })),
            ]}
          />
          <ListingFilterSelect
            ariaLabel="Filter by opportunity type"
            value={activeOpportunityType}
            onChange={handleOpportunityTypeChange}
            icon={<Briefcase size={13} />}
            options={OPPORTUNITY_TYPE_OPTIONS}
          />
          <ListingFilterSelect
            ariaLabel="Filter by status"
            value={activeStatusFilter}
            onChange={handleStatusFilterChange}
            icon={<Filter size={13} />}
            options={STATUS_FILTER_OPTIONS}
          />
        </div>
      </div>

      {/* =====================================================
          POSTED OPPORTUNITIES CARD TABLE
          ===================================================== */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {/* Card Header */}
        <div className="px-4 py-3 sm:px-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-medium text-slate-900">
              Posted Opportunities
            </h2>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/70">
              {filteredListings.length} Opportunities
            </span>
          </div>
        </div>

        {/* Table Content */}
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1050px]">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 text-[11px] font-medium uppercase tracking-wider h-9">
                <th className="py-2 px-4 text-left whitespace-nowrap">S.NO.</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">JOB ID</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">POSITION</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">TYPE</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">PLAN</th>
                {/* <th className="py-2 px-4 text-left whitespace-nowrap">Mobile NO.</th> */}
                <th className="py-2 px-4 text-left whitespace-nowrap">LOCATION</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">MODE</th>
                <th className="py-2 px-4 text-center whitespace-nowrap">APPLICATIONS</th>
                <th className="py-2 px-4 text-center whitespace-nowrap">VIEWS</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">POSTED ON</th>
                <th className="py-2 px-4 text-left whitespace-nowrap">DEADLINE</th>
                {!isManagedHiring && (
                  <th className="py-2 px-4 text-left whitespace-nowrap">REMAINING DAYS</th>
                )}
                <th className="py-2 px-4 text-left whitespace-nowrap">STATUS</th>
                <th className="py-2 px-4 text-center whitespace-nowrap">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan="13" className="py-10 text-center text-slate-400">
                    <Loader size="medium" text="Loading opportunities..." />
                  </td>
                </tr>
              )}
              {!loading && paginatedListings.length === 0 && (
                <tr>
                  <td colSpan="13" className="py-10 text-center text-slate-400 text-xs font-medium">
                    No posted opportunities found.
                  </td>
                </tr>
              )}
              {!loading && paginatedListings.length > 0 &&
                paginatedListings.map((item, index) => {
                  const rowId = item.id ?? item._id ?? index;
                  const sno = (currentPage - 1) * ITEMS_PER_PAGE + index + 1;
                  const rawStatusNormalized = String(
                    item.rawStatus || item.status || item.rawJob?.status || ""
                  ).toUpperCase().replace(/[-_]/g, " ");
                  const isUnderReview = rawStatusNormalized.includes("REVIEW");
                  const isRecheck =
                    rawStatusNormalized === "RECHECK" ||
                    rawStatusNormalized === "RECHECK / NEED IMPROVEMENT";
                  const isDraft = rawStatusNormalized === "DRAFT";
                  const isPendingPayment = rawStatusNormalized === "PENDING PAYMENT";
                  const isRejected = ["REJECT", "REJECTED"].includes(rawStatusNormalized);
                  const isDeletedByAdmin =
                    item.status === "Deleted by Admin" ||
                    (rawStatusNormalized === "DELETED" && Boolean(item.isDeletedByAdmin));
                  const isDeleted =
                    item.status === "Deleted" ||
                    (rawStatusNormalized === "DELETED" && !isDeletedByAdmin);
                  const deletionReason = item.deletionReason || item.rawJob?.deletionReason || "";
                  const rejectionReason = item.rejectionReason || item.rawJob?.rejectionReason || "";
                  const recheckReason = item.recheckReason || item.rawJob?.recheckReason || rejectionReason;
                  let moderationReason = "";
                  if (isDeleted || isDeletedByAdmin) moderationReason = deletionReason;
                  else if (isRejected) moderationReason = rejectionReason;
                  else if (isRecheck) moderationReason = recheckReason;
                  const isActiveStatus =
                    !isDeleted &&
                    !isDeletedByAdmin &&
                    !isUnderReview &&
                    !isRecheck &&
                    !isDraft &&
                    !isPendingPayment &&
                    !isRejected &&
                    (rawStatusNormalized === "ACTIVE" || rawStatusNormalized === "PUBLISHED" || item.status === "Active");
                  const isClosedOrInactive =
                    !isDeleted &&
                    !isDeletedByAdmin &&
                    !isUnderReview &&
                    !isRecheck &&
                    !isDraft &&
                    !isPendingPayment &&
                    !isRejected &&
                    !isActiveStatus &&
                    (["CLOSED", "EXPIRED", "ON HOLD", "INACTIVE"].includes(rawStatusNormalized) ||
                      ["Closed", "Inactive", "On Hold"].includes(item.status));
                  const isExpiredItem =
                    rawStatusNormalized === "EXPIRED" ||
                    isDeadlineExpired(
                      item.applicationDeadline ||
                        item.rawJob?.applicationEndDate ||
                        item.rawJob?.applicationDeadline
                    );
                  const canReopenInManaged =
                    isManagedPortal && isClosedOrInactive && !isExpiredItem;
                  const canToggleManagedStatus =
                    isManagedPortal && (isActiveStatus || canReopenInManaged);
                  const isEditable =
                    !isDeleted &&
                    !isDeletedByAdmin &&
                    ["DRAFT", "REJECT", "REJECTED", "PENDING PAYMENT", "RECHECK", "RECHECK / NEED IMPROVEMENT"].includes(rawStatusNormalized);
                  const canDelete = !isDeleted && !isDeletedByAdmin;
                  const hasMoreActions =
                    isEditable || isActiveStatus || canReopenInManaged || canDelete;
                  const statusBadge = resolveListingStatusBadge({
                    isRecheck,
                    isUnderReview,
                    isPendingPayment,
                    isDraft,
                    isDeletedByAdmin,
                    isDeleted,
                    isRejected,
                    isActiveStatus,
                    recheckReason,
                    rejectionReason,
                    deletionReason,
                  });

                  return (
                    <tr
                      key={rowId}
                      className="hover:bg-slate-50/60 transition-colors"
                    >
                      {/* S.NO */}
                      <td className="py-2.5 px-4 text-xs text-slate-400 font-medium whitespace-nowrap text-left">
                        {String(sno).padStart(2, "0")}
                      </td>

                      {/* JOB ID */}
                      <td className="py-2.5 px-4 text-xs text-blue-600 font-medium whitespace-nowrap text-left">
                        {resolveOpportunityDisplayId(item)}
                      </td>

                      {/* POSITION */}
                      <td className="py-2.5 px-4 whitespace-nowrap text-left">
                        <div>
                          <button
                            type="button"
                            onClick={() => handleViewApplications(item)}
                            title={item.jobTitle}
                            className="block max-w-[220px] truncate text-left font-medium text-slate-900 text-xs hover:text-blue-600 transition-colors cursor-pointer capitalize"
                          >
                            {item.jobTitle}
                          </button>
                          <div className="text-[11px] text-slate-400 font-normal mt-0.5">
                            {getOpeningsLabel(item.openings)}
                          </div>
                          {moderationReason && (
                            <button
                              type="button"
                              onClick={() => handleViewListing(item)}
                              title={`Reason: ${moderationReason}`}
                              className={`mt-1 inline-flex items-center gap-1 max-w-[210px] rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer text-left ${
                                isRecheck
                                  ? "bg-amber-50/90 hover:bg-amber-100/80 border-amber-200 text-[#92400E]"
                                  : "bg-rose-50/90 hover:bg-rose-100/80 border-rose-200/80 text-rose-700"
                              }`}
                            >
                              <AlertCircle size={11} className={`shrink-0 ${isRecheck ? "text-amber-600" : "text-rose-600"}`} />
                              <span className="truncate">
                                <span className="font-semibold">Reason:</span> {moderationReason}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>

                      {/* TYPE */}
                      <td className="py-2.5 px-4 whitespace-nowrap text-left">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${item.isInternship
                            ? "bg-purple-50 text-purple-700 border-purple-200/60"
                            : "bg-blue-50 text-blue-700 border-blue-200/60"
                            }`}
                        >
                          {item.isInternship ? "Internship" : "Full Time"}
                        </span>
                      </td>

                      {/* PLAN (Paid / Free) */}
                      <td className="py-2.5 px-4 whitespace-nowrap text-left">
                        {(() => {
                          const planLabel = resolveListingPlan(item);
                          const isPaidPlan = planLabel === "Paid";
                          return (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                isPaidPlan
                                  ? "bg-amber-50 text-amber-700 border-amber-200/70"
                                  : "bg-slate-100 text-slate-700 border-slate-200/80"
                              }`}
                            >
                              {planLabel}
                            </span>
                          );
                        })()}
                      </td>

                     

                      {/* LOCATION */}
                      <td className="py-2.5 px-4 text-xs text-slate-600 font-normal whitespace-nowrap text-left capitalize">
                        {item.location || "Bengaluru"}
                      </td>

                      {/* MODE */}
                      <td className="py-2.5 px-4 whitespace-nowrap text-left">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200/60 uppercase">
                          {formatWorkMode(item.mode, item.rawJob?.workModes) || "Hybrid"}
                        </span>
                      </td>

                      {/* APPLICATIONS */}
                      <td className="py-2.5 px-4 whitespace-nowrap text-center">
                        <button
                          type="button"
                          onClick={() => handleViewApplications(item)}
                          className="h-6 px-2 bg-blue-50 hover:bg-blue-100/80 text-blue-700 font-medium text-xs rounded-md inline-flex items-center border border-blue-200/60 transition-colors cursor-pointer"
                          title="View applications"
                        >
                          <span>{item.applicationsCount || 0}</span>
                        </button>
                      </td>

                      {/* VIEWS */}
                      <td className="py-2.5 px-4 whitespace-nowrap text-center">
                        <span
                          className="h-6 px-2.5 bg-slate-50 text-slate-700 font-semibold text-xs rounded-md inline-flex items-center gap-1.5 border border-slate-200/70 tabular-nums"
                          title="Total Views"
                        >
                          <Eye className="size-3.5 text-[#2563EB]/80 shrink-0" />
                          <span>{item.views || 0}</span>
                        </span>
                      </td>

                      {/* POSTED ON */}
                      <td className="py-2.5 px-4 text-xs text-slate-600 font-normal whitespace-nowrap text-left">
                        {formatDateStr(
                          item.datePosted && item.datePosted !== "N/A"
                            ? item.datePosted
                            : item.rawJob?.createdAt || item.rawJob?.publishedAt || item.rawJob?.datePosted
                        ) || "—"}
                      </td>

                      {/* DEADLINE */}
                      <td className="py-2.5 px-4 text-xs text-slate-600 font-normal whitespace-nowrap text-left">
                        <div>
                          {formatDateStr(
                            item.applicationDeadline ||
                            item.rawJob?.applicationDeadline ||
                            item.rawJob?.applicationEndDate ||
                            item.rawJob?.deadline
                          ) || "—"}
                        </div>
                        {!isManagedHiring && (item.closedAt || item.reopenedAt) && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {item.reopenedAt
                              ? `Reopened ${formatDateStr(item.reopenedAt)}`
                              : `Closed ${formatDateStr(item.closedAt)}`}
                          </div>
                        )}
                      </td>

                      {/* REMAINING DAYS (Normal HR Paid Only) */}
                      {!isManagedHiring && (
                        <td className="py-2.5 px-4 text-xs whitespace-nowrap text-left">
                          {(item.isPaid || item.rawJob?.isPaid) &&
                          (item.remainingPaidDays ?? item.rawJob?.remainingPaidDays) !== null ? (
                            <span
                              className={`font-semibold ${
                                (item.remainingPaidDays ?? item.rawJob?.remainingPaidDays) > 0
                                  ? "text-emerald-700"
                                  : "text-rose-600"
                              }`}
                            >
                              {item.remainingPaidDays ?? item.rawJob?.remainingPaidDays}{" "}
                              {(item.remainingPaidDays ?? item.rawJob?.remainingPaidDays) === 1
                                ? "day"
                                : "days"}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      )}

                      {/* STATUS */}
                      <td className="py-2.5 px-4 whitespace-nowrap text-left">
                        {canToggleManagedStatus ? (
                          <select
                            aria-label={`Change status for ${item.jobTitle || "opportunity"}`}
                            value={isActiveStatus ? "Active" : "Inactive"}
                            onChange={(e) => {
                              const next = e.target.value;
                              if (next === "Inactive" && isActiveStatus) {
                                handleToggleClose(item);
                              } else if (next === "Active" && !isActiveStatus) {
                                handleToggleReopen(item);
                              }
                            }}
                            className={`border px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer outline-none transition-colors ${
                              isActiveStatus
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/70"
                                : "bg-rose-50 text-rose-700 border-rose-200/80 hover:bg-rose-100/70"
                            }`}
                          >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                          </select>
                        ) : (
                          <span
                            title={statusBadge.title}
                            className={`border px-2 py-0.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 ${statusBadge.pill}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                            {statusBadge.label}
                          </span>
                        )}
                      </td>

                      {/* ACTIONS */}
                      <td className="py-2.5 px-4 whitespace-nowrap text-center">
                        <div className="inline-flex items-center gap-1">
                          {isRecheck && (
                            <button
                              type="button"
                              onClick={() => handleEditListing(item)}
                              className="h-7 px-2.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[#92400E] text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="Update details & resubmit for review"
                            >
                              <Edit3 className="size-3" />
                              <span>Update &amp; Resubmit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleViewApplications(item)}
                            className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-blue-600 text-xs font-medium inline-flex items-center transition-colors cursor-pointer"
                            title="View applications"
                          >
                            <span>Applications</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleViewListing(item)}
                            className="h-7 px-2 text-xs font-medium text-slate-700 hover:text-blue-600 bg-white hover:bg-slate-50 rounded-md border border-slate-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                            title="View details"
                          >
                            <Eye className="size-3" />
                            <span>View</span>
                          </button>
                          {hasMoreActions && (
                          <div className="relative inline-block">
                            <button
                              type="button"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (activeActionMenuId === rowId) {
                                  setActiveActionMenuId(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const estimatedHeight = isEditable || isActiveStatus ? 92 : 48;
                                const spaceBelow = window.innerHeight - rect.bottom;
                                const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
                                setActionMenuStyle({
                                  right: `${Math.max(8, window.innerWidth - rect.right)}px`,
                                  ...(openUpward
                                    ? { bottom: `${Math.max(8, window.innerHeight - rect.top + 6)}px` }
                                    : { top: `${rect.bottom + 6}px` }),
                                });
                                setActiveActionMenuId(rowId);
                              }}
                              className="size-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition cursor-pointer border border-slate-200"
                              aria-label="More options"
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                            </button>

                            {/* Dropdown Menu (fixed positioning avoids clipping inside overflow-x-auto / overflow-hidden) */}
                            {activeActionMenuId === rowId && (
                              <div
                                ref={actionMenuRef}
                                role="menu"
                                style={actionMenuStyle || undefined}
                                className="fixed w-36 bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1 overflow-hidden text-left"
                              >
                                {isEditable && (
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveActionMenuId(null);
                                      handleEditListing(item);
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                                    <span>{isRecheck ? "Update & Resubmit" : "Edit"}</span>
                                  </button>
                                )}

                                {isActiveStatus && (
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveActionMenuId(null);
                                      handleToggleClose(item);
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                                  >
                                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Close</span>
                                  </button>
                                )}

                                {canReopenInManaged && (
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveActionMenuId(null);
                                      handleToggleReopen(item);
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 transition-colors text-left cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Set Active</span>
                                  </button>
                                )}

                                {!isManagedHiring &&
                                  (item.isPaid || item.rawJob?.isPaid) &&
                                  (item.status === "Closed" ||
                                    ["CLOSED", "EXPIRED"].includes(
                                      String(item.rawJob?.status || item.status || "").toUpperCase()
                                    )) && (
                                    <button
                                      type="button"
                                      onMouseDown={(e) => e.stopPropagation()}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveActionMenuId(null);
                                        setReopenTargetItem(item);
                                      }}
                                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors text-left cursor-pointer"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5 text-blue-600" />
                                      <span>Reopen</span>
                                    </button>
                                  )}

                                {canDelete && (
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveActionMenuId(null);
                                    handleDelete(item);
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors text-left border-t border-slate-100 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                  <span>Delete</span>
                                </button>
                                )}
                              </div>
                            )}
                          </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {/* Footer / Common Pagination */}
        <CommonPagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredListings.length}
          rowsPerPage={ITEMS_PER_PAGE}
          onPageChange={handlePageChange}
        />

      </div>

      {/* Dynamic Confirmation Modal for Edit, Delete, Close, Reopen */}
      <ConfirmationModal
        isOpen={Boolean(activeConfirmModal)}
        type={activeConfirmModal?.type}
        itemName={activeConfirmModal?.item?.jobTitle || activeConfirmModal?.item?.title || "Opportunity"}
        onClose={() => setActiveConfirmModal(null)}
        onConfirm={handleModalConfirm}
      />

      {reopenTargetItem && (
        <ReopenOpportunityModal
          isOpen
          onClose={() => setReopenTargetItem(null)}
          title={reopenTargetItem.jobTitle || reopenTargetItem.title || "Opportunity"}
          isPaid={Boolean(reopenTargetItem.isPaid || reopenTargetItem.rawJob?.isPaid)}
          isManaged={Boolean(reopenTargetItem.isManaged || reopenTargetItem.rawJob?.isManaged)}
          remainingPaidDays={reopenTargetItem.remainingPaidDays ?? reopenTargetItem.rawJob?.remainingPaidDays ?? null}
          paidExpiresAt={reopenTargetItem.paidExpiresAt || reopenTargetItem.rawJob?.paidExpiresAt || null}
          onConfirm={async (newDeadline) => {
            const rowId = reopenTargetItem._id || reopenTargetItem.id || reopenTargetItem.jobId || reopenTargetItem.internshipId;
            const isInternItem = Boolean(reopenTargetItem.isInternship || reopenTargetItem.opportunityType === "internship");
            if (onToggleCloseJob) {
              await onToggleCloseJob(rowId, isInternItem, reopenTargetItem.status, newDeadline);
            }
            setReopenTargetItem(null);
          }}
        />
      )}
    </div>
  );
};

export default ListingsTable;
