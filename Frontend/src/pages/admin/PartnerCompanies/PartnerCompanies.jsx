import { useState, useMemo, useEffect, useCallback, lazy, Suspense } from "react";
import toast from "react-hot-toast";
import { exportToCsv } from "../../../components/admin/common";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";
import { useRouteModalId } from "../../../components/admin/common/useRouteModalId";
import { canCurrentUserExportCsv } from "../../../utils/helper/roleUtils";
import {
  getDirectoryCompanies as fetchDirectoryCompaniesApi,
  getNotListedCompanies as fetchNotListedCompaniesApi,
  promoteCompany as promoteCompanyApi,
  createDirectoryCompany as createDirectoryCompanyApi,
  updateCompanyDirectoryVisibility as updateCompanyDirectoryVisibilityApi,
  getWebsiteLogos as fetchWebsiteLogosApi,
  createWebsiteLogo as createWebsiteLogoApi,
  updateWebsiteLogo as updateWebsiteLogoApi,
  deleteWebsiteLogo as deleteWebsiteLogoApi,
  updateWebsiteLogoVisibility as updateWebsiteLogoVisibilityApi,
} from "../../../services/admin/admin-company";
import CompanyLogoTabs from "./components/CompanyLogoTabs";
import CompanyLogoStatsCards from "./components/CompanyLogoStatsCards";
import CompanyLogoTable from "./components/CompanyLogoTable";

const AddEditCompanyModal = lazy(() => import("./components/AddEditCompanyModal"));
const DeleteConfirmModal = lazy(() => import("./components/DeleteConfirmModal"));
const CompanyDirectoryListTable = lazy(() => import("./components/CompanyDirectoryListTable"));
const NotListedCompaniesTable = lazy(() => import("./components/NotListedCompaniesTable"));
const CompanyDetailsViewModal = lazy(() => import("./components/CompanyDetailsViewModal"));
const AddDirectoryCompanyModal = lazy(() => import("./components/AddDirectoryCompanyModal"));

export default function CompanyLogoManagement() {
  // Navigation tab: "website-logo" | "company-list" | "not-list"
  const [activeTab, setActiveTab] = useState("website-logo");

  // Website Logo tab state (dynamic from backend API)
  const [companies, setCompanies] = useState([]);
  const [isLoadingWebsiteLogos, setIsLoadingWebsiteLogos] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recently");

  // Modals state for Website Logo
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingCompany, setDeletingCompany] = useState(null);

  // Live Company Directory List & Not Listed state
  const [directoryCompanies, setDirectoryCompanies] = useState([]);
  const [notListedCompanies, setNotListedCompanies] = useState([]);
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(false);
  const [isLoadingNotListed, setIsLoadingNotListed] = useState(false);

  // Directory Search, Filter & Add Modal state
  const [dirSearchTerm, setDirSearchTerm] = useState("");
  const [dirCompanyTypeFilter, setDirCompanyTypeFilter] = useState("all");
  const [isAddDirectoryModalOpen, setIsAddDirectoryModalOpen] = useState(false);

  // Common View Details modal state
  const [viewingCompany, setViewingCompany] = useState(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const { openRouteId, closeRouteId } = useRouteModalId("partner-companies");

  // Fetch Website Logo Companies from Backend
  const loadWebsiteLogos = useCallback(async () => {
    try {
      setIsLoadingWebsiteLogos(true);
      const response = await fetchWebsiteLogosApi();
      if (response.success && response.data) {
        const payload = response.data.data || response.data;
        const list = Array.isArray(payload) ? payload : (payload.companies || []);
        const mapped = list.map((c) => ({
          ...c,
          id: c._id || c.id,
          name: c.organizationName || c.name || "",
          website: c.website || "",
          logoUrl: c.logo || c.logoUrl || "",
          logoKey: c.logoKey || "",
          visible: c.showOnWebsite !== undefined ? Boolean(c.showOnWebsite) : Boolean(c.visible),
          addedAt: c.createdAt ? new Date(c.createdAt).toISOString().split("T")[0] : c.addedAt || "",
        }));
        setCompanies(mapped);
      } else {
        setCompanies([]);
      }
    } catch (err) {
      console.error("Failed to load website logos:", err);
      setCompanies([]);
    } finally {
      setIsLoadingWebsiteLogos(false);
    }
  }, []);

  // Fetch Directory Companies from Backend
  const loadDirectoryCompanies = useCallback(async () => {
    try {
      setIsLoadingDirectory(true);
      const params = { limit: 100 };
      if (dirSearchTerm.trim()) params.search = dirSearchTerm.trim();
      if (dirCompanyTypeFilter !== "all") params.companyType = dirCompanyTypeFilter;
      const response = await fetchDirectoryCompaniesApi(params);
      if (response.success && response.data) {
        const payload = response.data.data || response.data;
        const list = payload.companies || (Array.isArray(payload) ? payload : []);
        setDirectoryCompanies(list);
      } else {
        setDirectoryCompanies([]);
      }
    } catch (err) {
      console.error("Failed to load directory companies:", err);
      setDirectoryCompanies([]);
    } finally {
      setIsLoadingDirectory(false);
    }
  }, [dirSearchTerm, dirCompanyTypeFilter]);

  // Fetch Not Listed (Pending) Companies from Backend
  const loadNotListedCompanies = useCallback(async () => {
    try {
      setIsLoadingNotListed(true);
      const response = await fetchNotListedCompaniesApi({ limit: 100 });
      if (response.success && response.data) {
        const payload = response.data.data || response.data;
        const list = payload.companies || (Array.isArray(payload) ? payload : []);
        setNotListedCompanies(list);
      } else {
        setNotListedCompanies([]);
        if (
          response.error?.status === 403 ||
          response.error?.code === 403 ||
          String(response.error?.message).toLowerCase().includes("admin only")
        ) {
          toast.error("Admin credentials required to view pending company submissions.", {
            id: "not-listed-auth-error",
          });
        }
      }
    } catch (err) {
      console.error("Failed to load not listed companies:", err);
      setNotListedCompanies([]);
    } finally {
      setIsLoadingNotListed(false);
    }
  }, []);

  // Fetch data on initial mount and when switching active tabs
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadWebsiteLogos();
    loadDirectoryCompanies();
    loadNotListedCompanies();
  }, [loadWebsiteLogos, loadDirectoryCompanies, loadNotListedCompanies]);

  useEffect(() => {
    if (activeTab === "website-logo") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadWebsiteLogos();
    } else if (activeTab === "company-list") {
      loadDirectoryCompanies();
    } else if (activeTab === "not-list") {
      loadNotListedCompanies();
    }
  }, [activeTab, loadWebsiteLogos, loadDirectoryCompanies, loadNotListedCompanies]);

  // Stats calculation for Website Logo
  const totalCompanies = companies.length;
  const visibleCompanies = useMemo(
    () => companies.filter((c) => c.visible).length,
    [companies]
  );
  const hiddenCompanies = totalCompanies - visibleCompanies;

  // Filter & Sort for Website Logo
  const filteredCompanies = useMemo(() => {
    return companies
      .filter((company) => {
        // Search Filter
        const matchesSearch =
          company.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          company.website.toLowerCase().includes(searchTerm.toLowerCase());

        // Visibility Filter
        const matchesVisibility =
          visibilityFilter === "all"
            ? true
            : visibilityFilter === "visible"
              ? company.visible
              : !company.visible;

        return matchesSearch && matchesVisibility;
      })
      .sort((a, b) => {
        if (sortBy === "name-asc") {
          return a.name.localeCompare(b.name);
        }
        if (sortBy === "name-desc") {
          return b.name.localeCompare(a.name);
        }
        if (sortBy === "visible-first") {
          return b.visible === a.visible ? 0 : b.visible ? 1 : -1;
        }
        return (b.id || "").localeCompare(a.id || "");
      });
  }, [companies, searchTerm, visibilityFilter, sortBy]);

  const [pendingPartnerConfirm, setPendingPartnerConfirm] = useState(null);

  // Toggle Visibility (Website Logo) - connected to backend API
  const executeToggleVisibility = async (id) => {
    if (!id || String(id).startsWith("comp-")) {
      toast.error("Cannot update visibility: Company does not have a valid database ID.");
      return;
    }

    const target = companies.find((c) => c.id === id);
    if (!target) return;
    const newVisible = !target.visible;

    // Optimistically update local state
    setCompanies((prev) =>
      prev.map((c) => (c.id === id ? { ...c, visible: newVisible, showOnWebsite: newVisible } : c))
    );

    try {
      const res = await updateWebsiteLogoVisibilityApi(id, newVisible);
      if (res.success) {
        toast.success(`Logo visibility marked as ${newVisible ? "Visible" : "Hidden"}`);
      } else {
        // Revert on failure
        setCompanies((prev) =>
          prev.map((c) => (c.id === id ? { ...c, visible: !newVisible, showOnWebsite: !newVisible } : c))
        );
        toast.error(res.message || res.error?.message || "Failed to update visibility");
      }
    } catch (err) {
      // Revert on error
      setCompanies((prev) =>
        prev.map((c) => (c.id === id ? { ...c, visible: !newVisible, showOnWebsite: !newVisible } : c))
      );
      toast.error(err.message || "Failed to update visibility");
    }
  };

  const handleToggleVisibility = (id) => {
    const target = companies.find((c) => c.id === id);
    if (!target) return;
    setPendingPartnerConfirm({
      type: "toggle",
      id,
      company: target,
      nextVisible: !target.visible,
    });
  };

  // Add / Edit Save (Website Logo)
  const handleSaveCompany = async (companyData) => {
    const isVisible = companyData.visible !== undefined ? Boolean(companyData.visible) : true;
    const payload = {
      name: companyData.name,
      organizationName: companyData.name,
      website: companyData.website || "",
      logoUrl: companyData.logoUrl || "",
      logo: companyData.logoUrl || "",
      logoKey: companyData.logoKey || (companyData.name ? companyData.name.toLowerCase().trim() : ""),
      visible: isVisible,
      showOnWebsite: isVisible,
    };

    const mapSavedCompany = (saved, fallbackId) => ({
      ...saved,
      id: saved._id || saved.id || fallbackId,
      name: saved.organizationName || saved.name || companyData.name,
      website: saved.website || companyData.website || "",
      logoUrl: saved.logo || saved.logoUrl || companyData.logoUrl || "",
      logoKey: saved.logoKey || companyData.logoKey || "",
      visible: saved.showOnWebsite !== undefined ? Boolean(saved.showOnWebsite) : Boolean(companyData.visible),
    });

    if (editingCompany) {
      const editId = editingCompany.id || editingCompany._id;
      if (!editId || String(editId).startsWith("comp-")) {
        toast.error("Cannot update: Company does not have a valid database ID.");
        return;
      }

      try {
        const res = await updateWebsiteLogoApi(editId, payload);
        if (res.success && res.data) {
          const updated = res.data.data || res.data;
          const mapped = {
            ...editingCompany,
            ...mapSavedCompany(updated, editId),
          };

          setCompanies((prev) =>
            prev.map((c) => (c.id === editId ? mapped : c))
          );
          toast.success("Company updated successfully");
        } else {
          toast.error(res.message || res.error?.message || "Failed to update company");
        }
      } catch (err) {
        console.error("Failed to update company:", err);
        toast.error(err.message || "Failed to update company");
      }
    } else {
      try {
        const response = await createWebsiteLogoApi(payload);

        if (response.success && response.data) {
          const created = response.data.data || response.data;
          const mapped = {
            ...mapSavedCompany(created),
            addedAt: created.createdAt ? new Date(created.createdAt).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
          };
          setCompanies((prev) => [mapped, ...prev]);
          toast.success("Company added successfully");
        } else {
          toast.error(response.message || response.error?.message || "Failed to add company");
        }
      } catch (err) {
        console.error("Failed to add company:", err);
        toast.error(err.message || "Failed to add company");
      }
    }
    setEditingCompany(null);
  };

  const handleConfirmPartnerAction = async () => {
    if (!pendingPartnerConfirm) return;
    if (pendingPartnerConfirm.type === "toggle") {
      await executeToggleVisibility(pendingPartnerConfirm.id);
    } else if (pendingPartnerConfirm.type === "edit") {
      setEditingCompany(pendingPartnerConfirm.company);
      setIsAddEditModalOpen(true);
    } else if (pendingPartnerConfirm.type === "edit-directory") {
      setIsViewModalOpen(false);
      setViewingCompany(null);
      closeRouteId();
      setSelectedNotListedForAdd(null);
      setEditingDirectoryCompany(pendingPartnerConfirm.company);
      setIsAddDirectoryModalOpen(true);
    }
    setPendingPartnerConfirm(null);
  };

  // Open Edit (Website Logo)
  const handleOpenEdit = (company) => {
    setPendingPartnerConfirm({
      type: "edit",
      company,
    });
  };

  // Open Add (Website Logo)
  const handleOpenAdd = () => {
    setEditingCompany(null);
    setIsAddEditModalOpen(true);
  };

  // Open Delete (Website Logo)
  const handleOpenDelete = (company) => {
    setDeletingCompany(company);
    setIsDeleteModalOpen(true);
  };

  // Confirm Delete (Website Logo)
  const handleConfirmDelete = async (id) => {
    if (!id || String(id).startsWith("comp-")) {
      toast.error("Cannot delete: Company does not have a valid database ID.");
      setDeletingCompany(null);
      setIsDeleteModalOpen(false);
      return;
    }

    try {
      const res = await deleteWebsiteLogoApi(id);
      if (res.success) {
        setCompanies((prev) => prev.filter((c) => c.id !== id));
        toast.success("Company deleted successfully");
      } else {
        toast.error(res.message || res.error?.message || "Failed to delete company");
      }
    } catch (err) {
      console.error("Failed to delete company:", err);
      toast.error(err.message || "Failed to delete company");
    } finally {
      setDeletingCompany(null);
      setIsDeleteModalOpen(false);
    }
  };

  // Handlers for Not Listed Companies
  const [isModalFromNotListed, setIsModalFromNotListed] = useState(false);
  const [selectedNotListedForAdd, setSelectedNotListedForAdd] = useState(null);
  const [editingDirectoryCompany, setEditingDirectoryCompany] = useState(null);

  const removeCompanyFromList = async (company) => {
    const compId = company?._id || company?.id;
    if (!compId) return false;
    try {
      const res = await updateCompanyDirectoryVisibilityApi(compId, false);
      if (res.success) {
        toast.success("Company removed from list successfully");
        await Promise.all([loadNotListedCompanies(), loadDirectoryCompanies()]);
        return true;
      }
      toast.error(res.message || res.error?.message || "Failed to remove company from list");
      return false;
    } catch (err) {
      toast.error(err.message || "Failed to remove company from list");
      return false;
    }
  };

  // Remove a pending company from Not Listed without deleting linked company/job records
  const handleDeleteNotListed = async (company) => {
    await removeCompanyFromList(company);
  };

  // Open modal when "Add to List" is clicked in Not Listed table (opens Add Directory modal prefilled)
  const handleOpenAddToListModal = (company) => {
    setEditingDirectoryCompany(null);
    setSelectedNotListedForAdd(company);
    setIsAddDirectoryModalOpen(true);
  };

  // Open modal when "View" is clicked in Not Listed table
  const handleOpenViewNotListedModal = (company) => {
    setViewingCompany(company);
    setIsModalFromNotListed(true);
    setIsViewModalOpen(true);
    openRouteId(company?._id || company?.id);
  };

  // Open modal when "View" is clicked in Directory table
  const handleOpenViewDirectoryModal = (company) => {
    setViewingCompany(company);
    setIsModalFromNotListed(false);
    setIsViewModalOpen(true);
    openRouteId(company?._id || company?.id);
  };

  // Open Edit from View modal in Directory table (opens AddDirectoryCompanyModal prefilled to edit)
  const handleOpenEditDirectoryModal = (company) => {
    setPendingPartnerConfirm({
      type: "edit-directory",
      company,
    });
  };

  // Confirm adding to directory list with uploaded icon and updated details
  const handleConfirmAddToList = async (companyData) => {
    const compId = companyData._id || companyData.id;
    if (!compId) {
      toast.error("Company identifier missing");
      return;
    }

    const promotionPayload = {
      organizationName: companyData.companyName || companyData.organizationName,
      website: companyData.website || companyData.companyWebsite,
      companyIcon: companyData.companyIcon || companyData.logo,
      companyType: companyData.companyType,
      location: companyData.location,
      industry: companyData.industry,
      officialEmail: companyData.workEmail || companyData.contactEmail || companyData.officialEmail,
      contactEmail: companyData.workEmail || companyData.contactEmail || companyData.officialEmail,
      fullAddress: companyData.fullAddress,
      yearFounded: companyData.yearFounded || companyData.establishedYear,
    };

    Object.keys(promotionPayload).forEach((k) => {
      if (promotionPayload[k] === undefined || promotionPayload[k] === "") {
        delete promotionPayload[k];
      }
    });

    try {
      const res = await promoteCompanyApi(compId, promotionPayload);
      if (res.success) {
        toast.success("Company promoted to directory successfully!");
        await Promise.all([loadNotListedCompanies(), loadDirectoryCompanies()]);
        setIsViewModalOpen(false);
        setViewingCompany(null);
        setIsModalFromNotListed(false);
      } else {
        toast.error(res.message || res.error?.message || "Failed to promote company");
      }
    } catch (err) {
      toast.error(err.message || "Failed to promote company");
    }
  };

  // Remove company from list from inside the view modal
  const handleDeleteFromModal = async (companyData) => {
    const removed = await removeCompanyFromList(companyData);
    if (removed) {
      setIsViewModalOpen(false);
      setViewingCompany(null);
      setIsModalFromNotListed(false);
    }
  };

  // Save edits made to pending company
  const handleSaveNotListedCompany = (companyData) => {
    setNotListedCompanies((prev) =>
      prev.map((item) =>
        (item._id === companyData.id || item.id === companyData.id)
          ? { ...item, ...companyData }
          : item
      )
    );
    setViewingCompany(companyData);
  };

  // Filtered Company Directory List
  const filteredDirectoryCompanies = useMemo(() => {
    return directoryCompanies.filter((company) => {
      // Search Filter
      if (dirSearchTerm.trim()) {
        const q = dirSearchTerm.toLowerCase().trim();
        const matchName = (company.companyName || company.organizationName)?.toLowerCase().includes(q);
        const matchWebsite = (company.companyWebsite || company.website)?.toLowerCase().includes(q);
        const matchLocation = company.location?.toLowerCase().includes(q);
        const matchIndustry = company.industry?.toLowerCase().includes(q);
        if (!matchName && !matchWebsite && !matchLocation && !matchIndustry) {
          return false;
        }
      }

      // Company Type Filter
      if (
        dirCompanyTypeFilter !== "all" &&
        company.companyType?.toLowerCase() !== dirCompanyTypeFilter.toLowerCase()
      ) {
        return false;
      }

      return true;
    });
  }, [directoryCompanies, dirSearchTerm, dirCompanyTypeFilter]);

  const buildDirectoryPayload = (companyData) => {
    const payload = {
      organizationName: companyData.companyName || companyData.organizationName,
      website: companyData.companyWebsite || companyData.website,
      companyIcon: companyData.companyIcon || companyData.logo,
      companyType: companyData.companyType,
      location: companyData.location,
      industry: companyData.industry,
      officialEmail: companyData.contactEmail || companyData.workEmail || companyData.officialEmail,
    };

    Object.keys(payload).forEach((k) => {
      if (payload[k] === undefined || payload[k] === "") {
        delete payload[k];
      }
    });

    return payload;
  };

  // Handler to Add New Company to Directory, Edit existing, or Add from Not Listed
  const handleSaveDirectoryCompany = async (newCompany) => {
    const directoryPayload = buildDirectoryPayload(newCompany);

    // 1. If editing existing directory company
    if (editingDirectoryCompany) {
      const compId = editingDirectoryCompany._id || editingDirectoryCompany.id;
      if (!compId || String(compId).length !== 24) {
        toast.error("Cannot update: Company does not have a valid database ID.");
        return false;
      }

      try {
        const res = await promoteCompanyApi(compId, directoryPayload);
        if (res.success) {
          toast.success("Company updated successfully!");
          setEditingDirectoryCompany(null);
          setIsAddDirectoryModalOpen(false);
          await loadDirectoryCompanies();
          return true;
        }
        toast.error(res.message || res.error?.message || "Failed to update company");
        return false;
      } catch (err) {
        toast.error(err.message || "Failed to update company");
        return false;
      }
    }

    // 2. If adding a company from Not Listed, call backend promote endpoint
    const notListedId =
      selectedNotListedForAdd?._id ||
      selectedNotListedForAdd?.id ||
      newCompany.originalId ||
      newCompany._id ||
      newCompany.id;

    if (notListedId && String(notListedId).length === 24) {
      try {
        const res = await promoteCompanyApi(notListedId, directoryPayload);
        if (res.success) {
          toast.success("Company promoted to directory successfully!");
          setSelectedNotListedForAdd(null);
          setIsAddDirectoryModalOpen(false);
          await Promise.all([loadNotListedCompanies(), loadDirectoryCompanies()]);
          return true;
        }
        toast.error(res.message || res.error?.message || "Failed to promote company");
        return false;
      } catch (err) {
        toast.error(err.message || "Failed to promote company");
        return false;
      }
    }

    // 3. Otherwise create a new verified directory company directly
    try {
      const res = await createDirectoryCompanyApi({
        ...directoryPayload,
        verificationStatus: "VERIFIED",
        showInDirectory: true,
      });
      if (res.success) {
        toast.success("Company added to directory successfully!");
        setSelectedNotListedForAdd(null);
        setIsAddDirectoryModalOpen(false);
        await loadDirectoryCompanies();
        return true;
      }
      toast.error(res.message || res.error?.message || "Failed to add company to directory");
      return false;
    } catch (err) {
      toast.error(err.message || "Failed to add company to directory");
      return false;
    }
  };

  const handleExportWebsiteLogos = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!filteredCompanies.length) {
      toast.error("No website company logos to export");
      return;
    }
    const headers = ["S.No", "Company Name", "Website Link", "Visibility", "Added Date"];
    const rows = filteredCompanies.map((c, idx) => [
      idx + 1,
      c.companyName || c.name || "",
      c.websiteLink || c.website || "",
      c.isVisible ? "Visible" : "Hidden",
      c.createdAt || c.addedDate || "",
    ]);
    exportToCsv("website-partner-companies", headers, rows);
    toast.success("Website company logos exported successfully");
  }, [filteredCompanies]);

  const handleExportDirectory = useCallback(() => {
    if (!canCurrentUserExportCsv()) {
      toast.error("Export CSV is not permitted for your account");
      return;
    }
    if (!filteredDirectoryCompanies.length) {
      toast.error("No directory companies to export");
      return;
    }
    const headers = ["S.No", "Company Name", "Website", "Company Type", "Added Date"];
    const rows = filteredDirectoryCompanies.map((c, idx) => [
      idx + 1,
      c.name || c.companyName || "",
      c.website || "",
      c.companyType || "MNC",
      c.createdAt || "",
    ]);
    exportToCsv("company-directory-list", headers, rows);
    toast.success("Directory companies exported successfully");
  }, [filteredDirectoryCompanies]);

  return (
    <div className="w-full space-y-6 max-w-7xl mx-auto pb-10">



      {/* 3 TOP PILL TABS */}
      <CompanyLogoTabs
        activeTab={activeTab}
        onTabChange={(tabId) => setActiveTab(tabId)}
      />

      {/* TAB 1: WEBSITE LOGO (Original page content preserved) */}
      {activeTab === "website-logo" && (
        <div className="space-y-6">
          {/* 3 STATS CARDS */}
          <CompanyLogoStatsCards
            totalCompanies={totalCompanies}
            visibleCompanies={visibleCompanies}
            hiddenCompanies={hiddenCompanies}
          />

          {/* TABLE SECTION */}
          <CompanyLogoTable
            companies={filteredCompanies}
            totalCount={totalCompanies}
            isLoading={isLoadingWebsiteLogos}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            visibilityFilter={visibilityFilter}
            onVisibilityFilterChange={setVisibilityFilter}
            sortBy={sortBy}
            onSortByChange={setSortBy}
            onToggleVisibility={handleToggleVisibility}
            onEdit={handleOpenEdit}
            onDelete={handleOpenDelete}
            onAddCompany={handleOpenAdd}
            onExport={handleExportWebsiteLogos}
          />
        </div>
      )}

      {/* TAB 2: COMPANY LIST (Company Directory List Table) */}
      {activeTab === "company-list" && (
        <Suspense fallback={null}>
          <CompanyDirectoryListTable
            companies={filteredDirectoryCompanies}
            totalCount={filteredDirectoryCompanies.length}
            isLoading={isLoadingDirectory}
            searchTerm={dirSearchTerm}
            onSearchChange={setDirSearchTerm}
            companyTypeFilter={dirCompanyTypeFilter}
            onCompanyTypeFilterChange={setDirCompanyTypeFilter}
            onAddCompany={() => {
              setSelectedNotListedForAdd(null);
              setEditingDirectoryCompany(null);
              setIsAddDirectoryModalOpen(true);
            }}
            onViewCompany={handleOpenViewDirectoryModal}
            onExport={handleExportDirectory}
          />
        </Suspense>
      )}

      {/* TAB 3: NOT LIST (Not Listed Companies / Pending Approvals Table) */}
      {activeTab === "not-list" && (
        <Suspense fallback={null}>
          <NotListedCompaniesTable
            companies={notListedCompanies}
            isLoading={isLoadingNotListed}
            onDeleteCompany={handleDeleteNotListed}
            onAddToList={handleOpenAddToListModal}
            onViewCompany={handleOpenViewNotListedModal}
          />
        </Suspense>
      )}

      {/* ADD / EDIT MODAL FOR WEBSITE LOGO */}
      {isAddEditModalOpen && (
        <Suspense fallback={null}>
          <AddEditCompanyModal
            isOpen={isAddEditModalOpen}
            onClose={() => {
              setIsAddEditModalOpen(false);
              setEditingCompany(null);
            }}
            onSave={handleSaveCompany}
            company={editingCompany}
          />
        </Suspense>
      )}

      {/* DELETE CONFIRM MODAL FOR WEBSITE LOGO */}
      {isDeleteModalOpen && (
        <Suspense fallback={null}>
          <DeleteConfirmModal
            isOpen={isDeleteModalOpen}
            onClose={() => {
              setIsDeleteModalOpen(false);
              setDeletingCompany(null);
            }}
            onConfirm={handleConfirmDelete}
            company={deletingCompany}
          />
        </Suspense>
      )}

      {/* ADD / EDIT COMPANY IN DIRECTORY MODAL */}
      {isAddDirectoryModalOpen && (
        <Suspense fallback={null}>
          <AddDirectoryCompanyModal
            isOpen={isAddDirectoryModalOpen}
            onClose={() => {
              setIsAddDirectoryModalOpen(false);
              setSelectedNotListedForAdd(null);
              setEditingDirectoryCompany(null);
            }}
            onSave={handleSaveDirectoryCompany}
            company={editingDirectoryCompany || selectedNotListedForAdd}
            isEdit={Boolean(editingDirectoryCompany)}
          />
        </Suspense>
      )}

      {/* VIEW / EDIT / ADD TO LIST MODAL FOR DIRECTORY & NOT LISTED */}
      {isViewModalOpen && (
        <Suspense fallback={null}>
          <CompanyDetailsViewModal
            isOpen={isViewModalOpen}
            onClose={() => {
              setIsViewModalOpen(false);
              setViewingCompany(null);
              setIsModalFromNotListed(false);
              closeRouteId();
            }}
            company={viewingCompany}
            isNotListed={isModalFromNotListed}
            onAddToList={handleConfirmAddToList}
            onOpenAddDirectoryModal={(companyData) => {
              setIsViewModalOpen(false);
              setViewingCompany(null);
              setIsModalFromNotListed(false);
              setSelectedNotListedForAdd(companyData);
              setIsAddDirectoryModalOpen(true);
            }}
            onEdit={handleOpenEditDirectoryModal}
            onDelete={handleDeleteFromModal}
            onSave={handleSaveNotListedCompany}
          />
        </Suspense>
      )}
      <ConfirmModal
        isOpen={Boolean(pendingPartnerConfirm)}
        onClose={() => setPendingPartnerConfirm(null)}
        onConfirm={handleConfirmPartnerAction}
        variant={
          pendingPartnerConfirm?.type === "toggle" && !pendingPartnerConfirm?.nextVisible
            ? "warning"
            : "primary"
        }
        title={
          pendingPartnerConfirm?.type === "toggle"
            ? pendingPartnerConfirm?.nextVisible
              ? "Show Partner Logo"
              : "Hide Partner Logo"
            : "Edit Partner Company"
        }
        message={
          pendingPartnerConfirm?.type === "toggle"
            ? `Are you sure you want to mark ${pendingPartnerConfirm?.company?.name} as ${
                pendingPartnerConfirm?.nextVisible ? "Visible" : "Hidden"
              } on the website?`
            : `Are you sure you want to edit ${
                pendingPartnerConfirm?.company?.name ||
                pendingPartnerConfirm?.company?.companyName ||
                pendingPartnerConfirm?.company?.organizationName ||
                "this partner company"
              }?`
        }
        confirmLabel={
          pendingPartnerConfirm?.type === "toggle"
            ? pendingPartnerConfirm?.nextVisible
              ? "Show Logo"
              : "Hide Logo"
            : "Yes, Edit"
        }
      />
    </div>
  );
}
