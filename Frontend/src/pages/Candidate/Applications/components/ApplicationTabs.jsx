import { useState } from "react";
import { Briefcase, ChevronDown, Filter, Search } from "lucide-react";
import { applicationTabs } from "../data/applicationData";
import ApplicationList from "./ApplicationList";
import { getApplicationStatus } from "../utils/applicationStatus";

const statusOptions = [
  { value: "Applied", label: "Applied" },
  { value: "Shortlisted", label: "Shortlisted" },
  { value: "Selected", label: "Selected" },
  { value: "Joining Pending", label: "Joining Pending" },
  { value: "Offer Accepted", label: "Offer Accepted" },
  { value: "Joined", label: "Joined" },
  { value: "Not Joined", label: "Not Joined" },
  { value: "Offer Declined", label: "Offer Declined" },
  { value: "Under Review", label: "Under Review" },
  { value: "Not Shortlisted", label: "Not Shortlisted" },
  { value: "Rejected", label: "Rejected" },
];

const FilterSelect = ({ label, value, options, onChange, icon: Icon, widthClassName }) => (
  <div className="relative min-w-0 flex-1 sm:flex-none">
    <Icon
      size={13}
      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
    />
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`h-9 w-full appearance-none rounded-md border border-slate-200/90 bg-slate-50/70 pl-8 pr-8 text-xs font-medium text-slate-700 transition-all hover:bg-slate-50 focus:border-blue-500 focus:outline-none ${widthClassName}`}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
    <ChevronDown
      size={13}
      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
    />
  </div>
);

const ApplicationTabs = ({
  applications = [],
  searchValue = "",
  onSearchChange,
  activeTab: controlledActiveTab,
  setActiveTab: controlledSetActiveTab,
  isLoading = false,
  error = null,
}) => {
  const [internalActiveTab, setInternalActiveTab] = useState("all");
  const [statusFilter, setStatusFilter] = useState("All");
  const activeTab = controlledActiveTab !== undefined ? controlledActiveTab : internalActiveTab;
  const setActiveTab = controlledSetActiveTab || setInternalActiveTab;

  const isManaged = (tabId) => {
    if (typeof tabId !== "string") return false;
    const normalized = tabId.trim().toLowerCase();
    return (
      normalized === "managed" ||
      normalized === "premium opportunities" ||
      normalized === "premium-opportunities" ||
      normalized === "managed-hiring"
    );
  };

  const isJob = (tabId) =>
    typeof tabId === "string" &&
    (tabId.toLowerCase() === "job" || tabId.toLowerCase() === "job-applications");

  const isInternship = (tabId) =>
    typeof tabId === "string" &&
    (tabId.toLowerCase() === "internship" || tabId.toLowerCase() === "internships");

  const filteredApplications = (() => {
    const query = searchValue.trim().toLowerCase();
    let filtered = applications;

    if (query) {
      filtered = filtered.filter((application) =>
        [
          application.jobTitle,
          application.companyName,
          application.location,
          application.employmentType,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query)
      );
    }

    if (isManaged(activeTab)) {
      filtered = filtered.filter(
        (app) =>
          app.type?.trim().toLowerCase() === "managed" ||
          app.isManaged === true ||
          app.applicationType === "MANAGED_HIRING"
      );
    } else if (isJob(activeTab)) {
      filtered = filtered.filter(
        (app) =>
          app.type?.trim().toLowerCase() === "job" &&
          !app.isManaged &&
          app.applicationType !== "MANAGED_HIRING"
      );
    } else if (isInternship(activeTab)) {
      filtered = filtered.filter(
        (app) =>
          app.type?.trim().toLowerCase() === "internship" &&
          !app.isManaged &&
          app.applicationType !== "MANAGED_HIRING"
      );
    }

    if (statusFilter !== "All") {
      filtered = filtered.filter(
        (app) => getApplicationStatus(app.status).label === statusFilter
      );
    }

    return [...filtered].sort((a, b) => {
      const aSelected =
        typeof a.status === "string" && a.status.trim().toLowerCase() === "selected";
      const bSelected =
        typeof b.status === "string" && b.status.trim().toLowerCase() === "selected";
      if (aSelected && !bSelected) return -1;
      if (!aSelected && bSelected) return 1;
      return 0;
    });
  })();

  const opportunityOptions = [
    { value: "all", label: "All Applications" },
    ...applicationTabs
      .filter((tab) => tab.id !== "all")
      .map((tab) => ({ value: tab.id, label: tab.label })),
  ];

  return (
    <div className="w-full min-w-0">
      <div className="mt-1 flex w-full min-w-0 flex-col gap-3 xl:flex-row xl:items-center">
        <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap tracking-wider">
          <h2 className="text-sm font-hanken font-bold text-[#1E293B] max-sm:text-[12px]">
            POSITIONS APPLIED
          </h2>
          <span className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 font-hanken max-sm:text-[11px]">
            {isLoading ? "LOADING..." : error ? "UNAVAILABLE" : `${filteredApplications.length} TOTAL`}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-lg border border-slate-200/80 bg-white p-2 shadow-2xs md:flex-row md:flex-wrap md:items-center xl:flex-nowrap">
          <div className="relative min-w-0 flex-1 md:min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchValue}
              onChange={onSearchChange}
              placeholder="Search by role, location, company..."
              aria-label="Search applications"
              className="h-9 w-full rounded-md border border-slate-200/90 bg-slate-50/70 pl-9 pr-3 text-xs font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400 hover:bg-slate-50 focus:border-blue-500 focus:bg-white focus:ring-1 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex w-full min-w-0 items-center gap-2 md:w-auto md:flex-1">
            <FilterSelect
              label="Application type"
              value={activeTab}
              options={opportunityOptions}
              onChange={setActiveTab}
              icon={Briefcase}
              widthClassName="sm:w-[200px]"
            />
            <FilterSelect
              label="Application status"
              value={statusFilter}
              options={[{ value: "All", label: "All Status" }, ...statusOptions]}
              onChange={setStatusFilter}
              icon={Filter}
              widthClassName="sm:w-[180px]"
            />
          </div>
        </div>
      </div>

      {/* Application List */}
      <div className="mt-3">
        <ApplicationList
          applications={filteredApplications}
          activeTab={activeTab}
          isLoading={isLoading}
          error={error}
        />
      </div>
    </div>
  );
};

export default ApplicationTabs;