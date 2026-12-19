import { useState, useMemo, useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import { isPremiumOpportunityRecord, resolveAdminRecruiterId, resolveRecruiterDisplay } from "../../../utils/helper/adminMapperUtils";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import { getAdminVacancies, getAdminVacanciesSummary } from "../../../services/admin/admin-vacancies";
import VacancyStatsCards from "./components/VacancyStatsCards";
import VacancyFilters from "./components/VacancyFilters";
import VacancyTable from "./components/VacancyTable";
import VacancyDetailsModal from "./components/VacancyDetailsModal";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";

export default function TotalVacancies() {
  const [vacancies, setVacancies] = useState([]);
  const [vacanciesStats, setVacanciesStats] = useState(null);
  const [vacanciesLoading, setVacanciesLoading] = useState(true);
  const [vacanciesError, setVacanciesError] = useState("");
  const [vacanciesReloadKey, setVacanciesReloadKey] = useState(0);
  const [vacancySummary, setVacancySummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [summaryReloadKey, setSummaryReloadKey] = useState(0);

  useEffect(() => {
    let isActive = true;

    const loadSummary = async () => {
      setSummaryLoading(true);
      setSummaryError("");

      try {
        const result = await getAdminVacanciesSummary();
        if (!isActive) return;

        if (!result?.success) {
          setVacancySummary(null);
          setSummaryError(result?.message || "Failed to load vacancy summary.");
          return;
        }

        const summary = result.data?.data ?? result.data;
        if (summary?.totalOpenings == null || summary?.totalVacancies == null) {
          setVacancySummary(null);
          setSummaryError("Vacancy summary response is missing totals.");
          return;
        }

        setVacancySummary({
          totalOpenings: summary.totalOpenings,
          totalVacancies: summary.totalVacancies,
        });
      } catch (error) {
        if (!isActive) return;
        setVacancySummary(null);
        setSummaryError(error?.message || "Failed to load vacancy summary.");
      } finally {
        if (isActive) setSummaryLoading(false);
      }
    };

    void loadSummary();

    return () => {
      isActive = false;
    };
  }, [summaryReloadKey]);

  useEffect(() => {
    let isActive = true;

    const loadVacancies = async () => {
      if (typeof getAdminVacancies !== "function") {
        setVacancies([]);
        setVacanciesStats(null);
        setVacanciesError("");
        setVacanciesLoading(false);
        return;
      }

      setVacanciesLoading(true);
      setVacanciesError("");

      try {
        const result = await getAdminVacancies();
        if (!isActive) return;

        if (!result?.success) {
          setVacancies([]);
          setVacanciesStats(null);
          setVacanciesError(result?.message || "Failed to load active vacancies.");
          return;
        }

        const payload = result.data?.data ?? result.data ?? {};
        setVacancies(Array.isArray(payload.vacancies) ? payload.vacancies : []);
        setVacanciesStats(payload.stats || null);
      } catch (error) {
        if (!isActive) return;
        setVacancies([]);
        setVacanciesStats(null);
        setVacanciesError(error?.message || "Failed to load active vacancies.");
      } finally {
        if (isActive) setVacanciesLoading(false);
      }
    };

    void loadVacancies();

    return () => {
      isActive = false;
    };
  }, [vacanciesReloadKey]);

  // Dynamically calculate stats by summing up numberOfOpenings across live vacancies
  const dynamicStats = useMemo(() => {
    if (vacanciesStats) {
      return vacanciesStats;
    }

    let totalOpenings = 0;
    let jobOpenings = 0;
    let internshipOpenings = 0;
    let premiumOpenings = 0;

    let activeJobs = 0;
    let activeInternships = 0;
    let activePremium = 0;

    vacancies.forEach((item) => {
      const openings = Number.parseInt(item.numberOfOpenings, 10) || 0;
      totalOpenings += openings;

      if (item.category === "Job") {
        jobOpenings += openings;
        activeJobs += 1;
      } else if (item.category === "Internship") {
        internshipOpenings += openings;
        activeInternships += 1;
      } else if (isPremiumOpportunityRecord(item)) {
        premiumOpenings += openings;
        activePremium += 1;
      }
    });

    return {
      totalOpenings,
      jobOpenings,
      internshipOpenings,
      premiumOpenings,
      totalVacancies: vacancies.length,
      totalActive: totalOpenings,
      activeJobs,
      activeInternships,
      activePremium,
    };
  }, [vacancies, vacanciesStats]);

  // Filters State for all table columns
  const [search, setSearch] = useState("");
  const [profileFilter, setProfileFilter] = useState("All");
  const [experienceYears, setExperienceYears] = useState("");
  const [minCtc, setMinCtc] = useState("");
  const [companyTypeFilter, setCompanyTypeFilter] = useState("All");
  const [companyFilter, setCompanyFilter] = useState("All");
  const [recruiterFilter, setRecruiterFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [eligibilityFilter, setEligibilityFilter] = useState("All");
  const [locationFilter, setLocationFilter] = useState("All");
  const [workModeFilter, setWorkModeFilter] = useState("All");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Pagination & Modal State
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [selectedVacancy, setSelectedVacancy] = useState(null);
  const { routeId, openRouteId, closeRouteId } = useRouteModalId("total-vacancies");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Dynamic & Optimized Filtering Logic
  const filteredVacancies = useMemo(() => {
    return vacancies.filter((item) => {
      // 1. Search (Job ID, company name, recruiter name, recruiter ID, profile)
      if (search.trim()) {
        const query = search.toLowerCase().trim();
        const formattedRecruiterId = resolveRecruiterDisplay(item).toLowerCase();
        const formattedAdminRecruiterId = resolveAdminRecruiterId(item, {
          managed: isPremiumOpportunityRecord(item),
          fallback: "",
        }).toLowerCase();
        const matchesJobId = item.jobId?.toLowerCase().includes(query);
        const matchesCompany = item.companyName?.toLowerCase().includes(query);
        const matchesRecruiter = item.recruiterName?.toLowerCase().includes(query);
        const matchesRecruiterId = item.recruiterId?.toLowerCase().includes(query);
        const matchesFormattedRecruiterId = formattedRecruiterId.includes(query);
        const matchesFormattedAdminRecruiterId = formattedAdminRecruiterId.includes(query);
        const matchesProfile = item.profile?.toLowerCase().includes(query);

        if (
          !matchesJobId &&
          !matchesCompany &&
          !matchesRecruiter &&
          !matchesRecruiterId &&
          !matchesFormattedRecruiterId &&
          !matchesFormattedAdminRecruiterId &&
          !matchesProfile
        ) {
          return false;
        }
      }

      // 2. Profile
      if (profileFilter !== "All" && item.profile !== profileFilter) {
        return false;
      }

      // 3. Experience (Years)
      // "Experience checks whether the entered value falls within the vacancy range."
      if (experienceYears.trim() !== "") {
        const expVal = Number.parseFloat(experienceYears);
        if (!Number.isNaN(expVal)) {
          const minExp = item.minExpNum ?? 0;
          const maxExp = item.maxExpNum ?? (minExp === 0 ? 0 : 30);
          if (expVal < minExp || expVal > maxExp) {
            return false;
          }
        }
      }

      // 4. Minimum CTC (LPA)
      // "Internships are excluded from CTC filtering."
      if (minCtc.trim() !== "") {
        const ctcNum = Number.parseFloat(minCtc);
        if (!Number.isNaN(ctcNum)) {
          if (item.category !== "Internship" && item.opportunityKind !== "INTERNSHIP") {
            if (item.ctcVal === null || item.ctcVal === undefined || item.ctcVal < ctcNum) {
              return false;
            }
          }
        }
      }

      // 5. Company Type
      if (companyTypeFilter !== "All" && item.companyType !== companyTypeFilter) {
        return false;
      }

      // 6. Company Name
      if (companyFilter !== "All" && item.companyName !== companyFilter) {
        return false;
      }

      // 7. Recruiter Name
      if (recruiterFilter !== "All" && item.recruiterName !== recruiterFilter) {
        return false;
      }

      // 8. Category
      if (
        categoryFilter &&
        categoryFilter !== "All" &&
        item.category?.trim().toLowerCase() !== categoryFilter.trim().toLowerCase()
      ) {
        return false;
      }

      // 9. Experience Eligibility
      if (eligibilityFilter !== "All" && item.freshersOrExperienced !== eligibilityFilter) {
        return false;
      }

      // 10. Location
      if (locationFilter !== "All" && item.location !== locationFilter) {
        return false;
      }

      // 11. Work Mode
      if (workModeFilter !== "All" && item.workMode !== workModeFilter) {
        return false;
      }

      // 12. Posted Date Range
      if (startDate && item.rawPostedDate && item.rawPostedDate < startDate) {
        return false;
      }
      if (endDate && item.rawPostedDate && item.rawPostedDate > endDate) {
        return false;
      }

      return true;
    });
  }, [
    vacancies,
    search,
    profileFilter,
    experienceYears,
    minCtc,
    companyTypeFilter,
    companyFilter,
    recruiterFilter,
    categoryFilter,
    eligibilityFilter,
    locationFilter,
    workModeFilter,
    startDate,
    endDate,
  ]);

  // Handler for clicking on stats cards to filter by category
  const handleSelectCategory = useCallback((catVal) => {
    setCategoryFilter(catVal);
    setCurrentPage(1);
  }, []);

  const totalPages = Math.max(1, Math.ceil(filteredVacancies.length / rowsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  // Paginated Slicing
  const paginatedVacancies = useMemo(() => {
    const start = (safeCurrentPage - 1) * rowsPerPage;
    return filteredVacancies.slice(start, start + rowsPerPage);
  }, [filteredVacancies, safeCurrentPage, rowsPerPage]);

  const handleClearFilters = useCallback(() => {
    setSearch("");
    setProfileFilter("All");
    setExperienceYears("");
    setMinCtc("");
    setCompanyTypeFilter("All");
    setCompanyFilter("All");
    setRecruiterFilter("All");
    setCategoryFilter("All");
    setEligibilityFilter("All");
    setLocationFilter("All");
    setWorkModeFilter("All");
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  }, []);

  const handleSelectVacancy = useCallback((vacancy) => {
    setSelectedVacancy(vacancy);
    setIsModalOpen(true);
    openRouteId(vacancy?.id || vacancy?.jobId);
  }, [openRouteId]);

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
    setSelectedVacancy(null);
    closeRouteId();
  }, [closeRouteId]);

  const routeMatchedVacancy = useMemo(
    () =>
      routeId
        ? vacancies.find(
            (v) => String(v.id) === String(routeId) || String(v.jobId) === String(routeId)
          ) || null
        : null,
    [routeId, vacancies]
  );
  const activeVacancy = selectedVacancy || routeMatchedVacancy;
  const effectiveModalOpen = isModalOpen || Boolean(routeMatchedVacancy);

  const handlePageChange = useCallback((page) => {
    setCurrentPage(page);
  }, []);

  const handleRowsPerPageChange = useCallback((rows) => {
    setRowsPerPage(rows);
    setCurrentPage(1);
  }, []);

  const handleExportReport = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    const headers = [
      "S. No.",
      "Job ID",
      "Company Name",
      "Company Type",
      "Recruiter Name",
      "Recruiter ID",
      "Employee ID",
      "Profile",
      "Freshers/Experienced",
      "Min Experience",
      "CTC",
      "Category",
      "Number of Openings",
      "Total Applications",
      "Posted Date",
      "Closing Date",
      "Location",
      "Work Mode",
    ];

    const rows = filteredVacancies.map((v, idx) => [
      idx + 1,
      v.jobId,
      v.companyName,
      v.companyType,
      v.recruiterName,
      isPremiumOpportunityRecord(v)
        ? resolveAdminRecruiterId(v, { managed: true, fallback: "" })
        : resolveRecruiterDisplay(v),
      v.employeeId || "-",
      v.profile,
      v.freshersOrExperienced,
      v.minExperience,
      v.ctc,
      v.category,
      v.numberOfOpenings,
      v.totalApplications,
      v.postedDate,
      v.closingDate,
      v.location,
      v.workMode,
    ]);

    exportToCsv("total_vacancies_report", headers, rows);
  }, [filteredVacancies]);

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto min-h-screen bg-[#F8FAFC] font-['Inter',sans-serif]">


      {/* 4 Stat Cards */}
      <VacancyStatsCards
        stats={dynamicStats}
        totalSummary={vacancySummary}
        summaryLoading={summaryLoading}
        summaryError={summaryError}
        onRetrySummary={() => setSummaryReloadKey((key) => key + 1)}
        activeCategory={categoryFilter}
        onSelectCategory={handleSelectCategory}
      />

      {/* Filter Vacancies Card */}
      <VacancyFilters
        search={search}
        setSearch={setSearch}
        profileFilter={profileFilter}
        setProfileFilter={setProfileFilter}
        experienceYears={experienceYears}
        setExperienceYears={setExperienceYears}
        minCtc={minCtc}
        setMinCtc={setMinCtc}
        companyTypeFilter={companyTypeFilter}
        setCompanyTypeFilter={setCompanyTypeFilter}
        companyFilter={companyFilter}
        setCompanyFilter={setCompanyFilter}
        recruiterFilter={recruiterFilter}
        setRecruiterFilter={setRecruiterFilter}
        categoryFilter={categoryFilter}
        setCategoryFilter={setCategoryFilter}
        eligibilityFilter={eligibilityFilter}
        setEligibilityFilter={setEligibilityFilter}
        locationFilter={locationFilter}
        setLocationFilter={setLocationFilter}
        workModeFilter={workModeFilter}
        setWorkModeFilter={setWorkModeFilter}
        startDate={startDate}
        setStartDate={setStartDate}
        endDate={endDate}
        setEndDate={setEndDate}
        onClearFilters={handleClearFilters}
        vacancies={vacancies}
      />

      {/* Total Vacancies List Table */}
      <VacancyTable
        vacancies={paginatedVacancies}
        totalItems={filteredVacancies.length}
        currentPage={safeCurrentPage}
        rowsPerPage={rowsPerPage}
        onPageChange={handlePageChange}
        onRowsPerPageChange={handleRowsPerPageChange}
        onSelectVacancy={handleSelectVacancy}
        onExportReport={handleExportReport}
        isLoading={vacanciesLoading}
        loadError={vacanciesError}
        onRetry={() => setVacanciesReloadKey((key) => key + 1)}
      />

      {/* Vacancy Details Modal */}
      <VacancyDetailsModal
        isOpen={effectiveModalOpen}
        onClose={handleCloseModal}
        vacancy={activeVacancy}
        hideDescription
      />
    </div>
  );
}
