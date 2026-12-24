import { useEffect, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { getRecruiterBasePath } from "../../../utils/helper/recruiterBasePath";
import toast from "react-hot-toast";
import { Clock, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import blueLeftArrow from "../../../assets/icons/blue-left-arrow.svg";
import threeDotsIcon from "../../../assets/icons/three-dots.svg";
import deleteBinIcon from "../../../assets/icons/delete-bin.svg";
import { getRecruiterPostedJobs, deleteJob } from "../../../services/recruiter/recruiter-job";
import { getRecruiterPostedInternships, deleteInternship } from "../../../services/recruiter/recruiter-internship";
import Loader from "../../../components/Common_ui/Loader/Loader";
import { ConfirmationModal } from "../common";

// Table headers configuration
const TABLE_HEADERS = [
  { label: "S.NO.", width: "w-[91px]", align: "left" },
  { label: "TITLE", width: "w-[520px]", align: "left", extraPadding: "pl-6 pr-4" },
  { label: "STATUS", width: "w-[200px]", align: "center" },
  { label: "POSTED ON", width: "w-[180px]", align: "left", extraPadding: "pl-2 pr-4" },
  { label: "Actions", width: "w-[95.44px]", align: "center", srOnly: true },
];

const ActionMenuPopup = ({ isOpen, onClose, onEdit, onDelete, isEditable = false }) => {
  if (!isOpen) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Close action menu"
        className="fixed inset-0 z-40 bg-transparent border-0 cursor-default"
        onClick={onClose}
      />
      <div className="absolute right-[50px] top-[55px] w-[116px] h-[106px] bg-white rounded-[8px] border border-[#F1F5F9] shadow-[0px_2px_8px_-2px_rgba(0,0,0,0.05),0px_4px_20px_-2px_rgba(0,0,0,0.10)] py-[12px] px-[12px] z-50 flex flex-col justify-center gap-1 text-left">
        <button
          type="button"
          disabled={!isEditable}
          title={!isEditable ? "Only draft, under review, or rejected listings can be edited" : undefined}
          onClick={isEditable ? onEdit : undefined}
          className={`w-full h-[40px] px-2 flex items-center gap-3 rounded-[6px] ${
            isEditable ? "cursor-pointer hover:bg-slate-50" : "opacity-40 cursor-not-allowed"
          }`}
        >
          <div className="w-[20px] h-[20px] flex items-center justify-center shrink-0">
            <Pencil className={`w-[18px] h-[18px] ${isEditable ? "text-[#111ED4]" : "text-gray-400"}`} />
          </div>
          <span className={`w-[27px] h-[20px] font-inter font-semibold text-[14px] leading-[20px] tracking-normal inline-flex items-center ${isEditable ? "text-[#334155]" : "text-gray-400"}`}>
            Edit
          </span>
        </button>

        <button
          type="button"
          onClick={onDelete}
          className="w-full h-[40px] px-2 flex items-center gap-3 rounded-[6px] cursor-pointer hover:bg-red-50"
        >
          <div className="w-[22px] h-[22px] flex items-center justify-center shrink-0">
            <img src={deleteBinIcon} alt="Delete" className="w-[24px] h-[24px] object-contain scale-110" loading="lazy" decoding="async" width="24" height="24" />
          </div>
          <span className="w-[44px] h-[20px] font-inter font-semibold text-[14px] leading-[20px] tracking-normal text-[#334155] inline-flex items-center">
            Delete
          </span>
        </button>
      </div>
    </>
  );
};



const TableRow = ({ item, index, isActiveMenu, onToggleMenu, onCloseMenu, onDeleteRequest, onEditRequest, onClick }) => {
  return (
    <tr 
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick(e);
              }
            }
          : undefined
      }
      tabIndex={onClick ? 0 : undefined}
      className="h-[77.5px] border-b border-gray-100 hover:bg-[#F8FAFC]/60 hover:border-b-2 hover:border-b-[#BFDBFE] transition-all cursor-pointer"
    >
      <td className="w-[91px] px-4 align-middle">
        <span className="font-inter font-medium text-[12px] leading-[16px] tracking-normal text-[#64748B]">
          {index + 1}
        </span>
      </td>

      <td className="w-[520px] pl-6 pr-4 align-middle">
        <div className="font-inter font-medium text-[16px] leading-[24px] tracking-normal text-[#111827] truncate">
          {item.title}
        </div>
        <div className="font-inter font-normal text-[14px] leading-[20px] tracking-normal text-[#6B7280] truncate mt-0.5">
          {item.type || "Full Time"}
        </div>
      </td>

      <td className="w-[200px] px-4 align-middle text-center">
        <div className="inline-flex items-center gap-[6px] rounded-full py-[2px] px-[10px] bg-[#FEF9C3]">
          <Clock size={12} className="text-[#854D0E] shrink-0" />
          <span className="font-inter font-medium text-[12px] leading-[16px] tracking-normal text-[#854D0E] whitespace-nowrap">
            {item.status}
          </span>
        </div>
      </td>

      <td className="w-[180px] pl-2 pr-4 align-middle">
        <div className="w-full flex items-center justify-start">
          <span className="whitespace-nowrap font-inter font-normal text-[14px] leading-[20px] tracking-normal text-[#6B7280]">
            {item.date}
          </span>
        </div>
      </td>

      <td className="w-[95.44px] pt-[26px] pr-[110px] pb-[30.5px] pl-[12px] align-middle text-right relative">
        <div className="w-full flex items-center justify-end">
          <button 
            type="button" 
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            className="w-[36px] h-[36px] cursor-pointer flex items-center justify-center hover:bg-slate-100 rounded-full"
          >
            <img src={threeDotsIcon} alt="Options" className="w-[20px] h-[20px] object-contain shrink-0" loading="lazy" decoding="async" width="20" height="20" />
          </button>
        </div>

        <ActionMenuPopup
          isOpen={isActiveMenu}
          onClose={onCloseMenu}
          isEditable={["DRAFT", "REJECT", "REJECTED"].includes(String(item.status || item.rawStatus || item.rawJob?.status || "").toUpperCase().replace(/[-_]/g, " "))}
          onEdit={() => {
            onCloseMenu();
            onEditRequest(item);
          }}
          onDelete={(e) => {
            e.stopPropagation();
            onDeleteRequest(item);
          }}
        />
      </td>
    </tr>
  );
};

export default function UnderReviewListings({ listType = "jobs" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [deleteModalItem, setDeleteModalItem] = useState(null);

  const fetchUnderReviewListings = useCallback(async () => {
    setLoading(true);
    let res;
    if (listType === "internships") {
      res = await getRecruiterPostedInternships({
        page: currentPage,
        limit: 10,
        status: "UNDER_REVIEW",
      });
    } else {
      res = await getRecruiterPostedJobs({
        page: currentPage,
        limit: 10,
        status: "UNDER_REVIEW",
      });
    }

    if (res.success && res.data?.data) {
      const items = res.data.data.jobs || res.data.data.internships || [];
      const pag = res.data.data.pagination || {};

      const formatted = items.map((j) => ({
        id: j._id,
        _id: j._id,
        title: j.title,
        type: j.employmentType === "CONTRACT" ? "Contract" : "Full Time",
        status: "Under Review",
        date: j.createdAt ? new Date(j.createdAt).toISOString().split("T")[0] : "N/A",
        rawJob: j,
      }));

      setListings(formatted);
      setTotalPages(pag.totalPages || 1);
    } else {
      setListings([]);
    }
    setLoading(false);
  }, [currentPage, listType]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchUnderReviewListings());
  }, [fetchUnderReviewListings]);

  const handleModalClose = () => {
    setDeleteModalItem(null);
    setActiveMenuId(null);
  };

  const handleConfirmDelete = async () => {
    if (deleteModalItem) {
      const targetId = deleteModalItem._id || deleteModalItem.id;
      const isIntern = listType === "internships" || Boolean(deleteModalItem.rawJob?.stipend || deleteModalItem.rawJob?.internshipDuration);
      let res = isIntern ? await deleteInternship(targetId) : await deleteJob(targetId);

      if (!res?.success) {
        res = isIntern ? await deleteJob(targetId) : await deleteInternship(targetId);
      }

      if (res?.success) {
        toast.success("Listing deleted successfully!");
        handleModalClose();
        fetchUnderReviewListings();
      } else {
        toast.error(res?.message || "Failed to delete item.");
      }
    }
  };

  let tableBodyContent;
  if (loading) {
    tableBodyContent = (
      <tr>
        <td colSpan="5" className="text-center py-12">
          <Loader size="medium" text="Loading under review jobs..." />
        </td>
      </tr>
    );
  } else if (listings.length > 0) {
    tableBodyContent = listings.map((item, index) => (
      <TableRow
        key={item.id}
        item={item}
        index={index}
        isActiveMenu={activeMenuId === item.id}
        onToggleMenu={() => setActiveMenuId(activeMenuId === item.id ? null : item.id)}
        onCloseMenu={() => setActiveMenuId(null)}
        onEditRequest={(editItem) => void navigate(listType === "internships" ? `${basePath}/post-internship` : `${basePath}/post-job`, { state: { editItem: editItem.rawJob || editItem } })}
        onDeleteRequest={(targetItem) => setDeleteModalItem(targetItem)}
        onClick={() => void navigate(listType === "internships" ? `${basePath}/internships/details` : `${basePath}/jobs/details`, { state: { [listType === "internships" ? "internshipData" : "jobData"]: item.rawJob || item, [listType === "internships" ? "internshipId" : "jobId"]: item._id } })}
      />
    ));
  } else {
    tableBodyContent = (
      <tr>
        <td colSpan="5" className="text-center py-8 text-sm text-gray-500">
          No under review listings found.
        </td>
      </tr>
    );
  }

  return (
    <div className="min-h-full space-y-5 md:space-y-6 relative">
      <div className="hidden md:block">
        <button 
          type="button"
          onClick={() => void navigate(listType === "internships" ? `${basePath}/internships` : `${basePath}/jobs`)} 
          className="h-9 px-3 rounded-lg border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer text-xs font-medium transition-colors"
        >
          <img src={blueLeftArrow} alt="Back" className="w-3.5 h-3.5 object-contain" loading="lazy" decoding="async" />
          <span>Back</span>
        </button>
      </div>

      <div className="w-full flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
          Your Posted Listings
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 font-normal">
          Track and manage all your {listType === "internships" ? "internship postings" : "job postings"} that are currently under review.
        </p>
      </div>

      <div className="w-full bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col justify-between">
        <div className="w-full overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[1000px] text-left border-collapse">
            <thead>
              <tr className="h-[53px] bg-[#F8FAFC] border-b border-[#E5E7EB]">
                {TABLE_HEADERS.map((header) => (
                  <th key={header.label} className={`${header.width} ${header.extraPadding || "px-4"} py-[14px] ${header.align === "center" ? "text-center" : ""}`}>
                    {header.srOnly ? (
                      <span className="sr-only">{header.label}</span>
                    ) : (
                      <span className="inline-block whitespace-nowrap font-inter font-semibold text-[12px] leading-[16px] tracking-[0.6px] uppercase text-[#64748B]">
                        {header.label}
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {tableBodyContent}
            </tbody>
          </table>
        </div>

        <div className="w-full h-[61px] border-t border-[#E5E7EB] py-[12px] px-[24px] flex items-center justify-center">
          <div className="w-[107.92px] h-[36px] rounded-[6px] border border-[#E5E7EB] flex items-center overflow-hidden">
            <button 
              type="button" 
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              className="w-[36px] h-[36px] p-[8px] flex items-center justify-center text-[#64748B] hover:bg-gray-50 disabled:opacity-40 transition cursor-pointer border-r border-[#E5E7EB]"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="w-[37.92px] h-[36px] pt-[7.5px] pr-[16px] pb-[8.5px] pl-[16px] bg-[#EFF6FF] flex items-center justify-center">
              <span className="w-[5.92px] h-[20px] font-inter font-semibold text-[14px] leading-[20px] tracking-normal text-[#2563EB] inline-flex items-center justify-center">
                {currentPage}
              </span>
            </div>
            <button 
              type="button" 
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage >= totalPages}
              className="w-[36px] h-[36px] p-[8px] flex items-center justify-center text-[#64748B] hover:bg-gray-50 disabled:opacity-40 transition cursor-pointer border-l border-[#E5E7EB]"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <ConfirmationModal
        isOpen={Boolean(deleteModalItem)}
        type="delete"
        itemName={deleteModalItem?.title}
        onClose={handleModalClose}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
