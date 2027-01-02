import API from "../../utils/api";
import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";

/**
 * Fetch verified companies directory for Admin Dashboard
 * Endpoint: GET /api/v1/companies/directory (Public endpoint, uses API instance)
 * @param {Object} params - Query params (page, limit, search, companyType, industry)
 */
export async function getDirectoryCompanies(params = {}) {
  try {
    const response = await API.get("/companies/directory", {
      params,
      suppressErrorToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to fetch directory companies:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch unlisted companies awaiting approval for Admin Dashboard
 * Endpoint: GET /api/v1/companies/not-listed
 * @param {Object} params - Query params (page, limit, search)
 */
export async function getNotListedCompanies(params = {}) {
  try {
    const response = await PrivateApi.get("/companies/not-listed", {
      params,
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to fetch not listed companies:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Promote / approve a pending company to verified directory
 * Endpoint: PATCH /api/v1/companies/:id/promote
 * @param {string} id - MongoDB ObjectId of the pending company
 * @param {Object} promotionData - Updated company details (organizationName, website, logo, companyType, etc.)
 */
export async function promoteCompany(id, promotionData = {}) {
  try {
    const response = await PrivateApi.patch(`/companies/${id}/promote`, promotionData, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to promote company ${id}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Create a new verified company directly in the Partner Companies directory
 * Endpoint: POST /api/v1/companies/admin
 * @param {Object} companyData - Company details (organizationName, website, companyIcon, companyType, etc.)
 */
export async function createDirectoryCompany(companyData = {}) {
  try {
    const response = await PrivateApi.post("/companies/admin", companyData, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to create directory company:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Delete a pending company record
 * Endpoint: DELETE /api/v1/companies/:id
 * @param {string} id - MongoDB ObjectId of the pending company
 */
export async function deleteCompany(id) {
  try {
    const response = await PrivateApi.delete(`/companies/${id}`, { skipToast: true });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to delete company ${id}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Show or hide a company from the Partner Companies / Recruiter Signup directory list
 * without deleting the company record or linked jobs, internships, or recruiters.
 * Endpoint: PATCH /api/v1/companies/:id/directory-visibility
 * @param {string} id - MongoDB ObjectId of the company
 * @param {boolean} [showInDirectory=false] - Whether company remains visible in directory/not-listed lists
 */
export async function updateCompanyDirectoryVisibility(id, showInDirectory = false) {
  try {
    const response = await PrivateApi.patch(
      `/companies/${id}/directory-visibility`,
      { showInDirectory },
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update directory visibility for company ${id}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch visible company logos for public homepage
 * Endpoint: GET /api/v1/companies/homepage-logos (Public endpoint)
 */
export async function getHomepageCompanyLogos() {
  try {
    const response = await API.get("/companies/homepage-logos", {
      suppressErrorToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to fetch homepage company logos:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Fetch all website logos for Admin "Website Logo" tab
 * Endpoint: GET /api/v1/companies/website-logos
 */
export async function getWebsiteLogos() {
  try {
    const response = await PrivateApi.get("/companies/website-logos", {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    // If auth error or PrivateApi fallback, try public API
    try {
      const fallbackResponse = await API.get("/companies/website-logos", {
        suppressErrorToast: true,
      });
      return ApiResponseMessage.success(fallbackResponse.data);
    } catch {
      console.error("Failed to fetch website logos:", error);
      return ApiResponseMessage.err(error);
    }
  }
}

/**
 * Create a new website logo record in Admin portal
 * Endpoint: POST /api/v1/companies/website-logos
 * @param {Object} data - Company data
 */
export async function createWebsiteLogo(data) {
  try {
    const payload = {
      name: data.name?.trim() || data.organizationName?.trim() || "",
      organizationName: data.name?.trim() || data.organizationName?.trim() || "",
      website: data.website?.trim() || "",
      logoUrl: data.logoUrl || data.logo || "",
      logo: data.logoUrl || data.logo || "",
      logoKey: data.logoKey || (data.name ? data.name.toLowerCase().trim() : ""),
      showOnWebsite: data.visible !== undefined ? Boolean(data.visible) : (data.showOnWebsite !== undefined ? Boolean(data.showOnWebsite) : true),
      visible: data.visible !== undefined ? Boolean(data.visible) : (data.showOnWebsite !== undefined ? Boolean(data.showOnWebsite) : true),
    };

    const response = await PrivateApi.post("/companies/website-logos", payload, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error("Failed to create website logo:", error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update an existing website logo record in Admin portal
 * Endpoint: PUT /api/v1/companies/website-logos/:id
 * @param {string} id - Company MongoDB ObjectId
 * @param {Object} data - Updated company data
 */
export async function updateWebsiteLogo(id, data) {
  try {
    const payload = {
      name: data.name?.trim() || data.organizationName?.trim() || "",
      organizationName: data.name?.trim() || data.organizationName?.trim() || "",
      website: data.website?.trim() || "",
      logoUrl: data.logoUrl !== undefined ? (data.logoUrl || "") : (data.logo !== undefined ? (data.logo || "") : ""),
      logo: data.logoUrl !== undefined ? (data.logoUrl || "") : (data.logo !== undefined ? (data.logo || "") : ""),
      logoKey: data.logoKey || (data.name ? data.name.toLowerCase().trim() : ""),
      showOnWebsite: data.visible !== undefined ? Boolean(data.visible) : (data.showOnWebsite !== undefined ? Boolean(data.showOnWebsite) : true),
      visible: data.visible !== undefined ? Boolean(data.visible) : (data.showOnWebsite !== undefined ? Boolean(data.showOnWebsite) : true),
    };

    const response = await PrivateApi.put(`/companies/website-logos/${id}`, payload, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update website logo ${id}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Delete a website logo record in Admin portal
 * Endpoint: DELETE /api/v1/companies/website-logos/:id
 * @param {string} id - Company MongoDB ObjectId
 */
export async function deleteWebsiteLogo(id) {
  try {
    const response = await PrivateApi.delete(`/companies/website-logos/${id}`, {
      skipToast: true,
    });
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to delete website logo ${id}:`, error);
    return ApiResponseMessage.err(error);
  }
}

/**
 * Update website logo visibility in Admin portal
 * Endpoint: PATCH /api/v1/companies/website-logos/:id/visibility
 * @param {string} id - Company MongoDB ObjectId
 * @param {boolean} showOnWebsite - New visibility state
 */
export async function updateWebsiteLogoVisibility(id, showOnWebsite) {
  try {
    const response = await PrivateApi.patch(
      `/companies/website-logos/${id}/visibility`,
      {
        showOnWebsite: Boolean(showOnWebsite),
        visible: Boolean(showOnWebsite),
      },
      { skipToast: true }
    );
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(`Failed to update website logo visibility for ${id}:`, error);
    return ApiResponseMessage.err(error);
  }
}


