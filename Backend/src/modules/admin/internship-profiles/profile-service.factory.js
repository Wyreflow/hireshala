import mongoose from "mongoose";
import PricingModel from "../content-management/models/pricing-model.model.js";
import ApiError from "../../../utils/apiError.util.js";
import { invalidatePricingCache } from "../../../utils/responseCache.util.js";

export const MAX_PROFILES = 30;
/**
 * Admin-managed profiles for one program (Internship Program or Corporate Launchpad).
 * They live on that program's pricing record, so students read them from the same
 * place as before.
 */
export const createProfileService = (KEY, label) => {
  const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

  const loadRecord = async () => PricingModel.findOne({ key: KEY }).select("profiles createdAt").lean();

  // Profiles saved before this page existed have no id, created date or active flag.
  // Fill those in once and save them, so every profile can be edited by id.
  const withIdentity = (profiles, fallbackDate) => {
    let changed = false;
    const result = (profiles || []).map((profile) => {
      const missing = !profile._id || !profile.createdAt || typeof profile.isActive !== "boolean" || !profile.candidateType;
      if (missing) changed = true;
      return {
        _id: profile._id || new mongoose.Types.ObjectId(),
        profileName: profile.profileName,
        locationAndWorkmode: profile.locationAndWorkmode || "",
        description: profile.description || "",
        candidateType: profile.candidateType || "BOTH",
        isActive: typeof profile.isActive === "boolean" ? profile.isActive : true,
        createdAt: profile.createdAt || fallbackDate || new Date(),
      };
    });
    return { result, changed };
  };

  const saveProfiles = async (profiles) => {
    await PricingModel.updateOne({ key: KEY }, { $set: { profiles } });
    await invalidatePricingCache();
  };

  const loadProfiles = async ({ required = false } = {}) => {
    const record = await loadRecord();
    if (!record) {
      if (required) throw new ApiError(404, `${label} pricing record not found.`);
      return [];
    }
    const { result, changed } = withIdentity(record.profiles, record.createdAt);
    if (changed) await saveProfiles(result);
    return result;
  };

  const present = (profile) => ({
    id: String(profile._id),
    profileName: profile.profileName,
    locationAndWorkmode: profile.locationAndWorkmode,
    description: profile.description,
    candidateType: profile.candidateType,
    isActive: profile.isActive,
    createdAt: profile.createdAt,
  });

  const listProfiles = async ({ search = "", status = "all" } = {}) => {
    const profiles = await loadProfiles();
    const term = String(search || "").trim().toLowerCase();

    return profiles
      .filter((profile) => {
        if (status === "active" && !profile.isActive) return false;
        if (status === "inactive" && profile.isActive) return false;
        if (!term) return true;
        return [profile.profileName, profile.locationAndWorkmode, profile.description]
          .join(" ")
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(present);
  };

  const createProfile = async (input) => {
    const profiles = await loadProfiles({ required: true });

    if (profiles.length >= MAX_PROFILES) {
      throw new ApiError(400, `You can have at most ${MAX_PROFILES} profiles.`);
    }
    if (profiles.some((profile) => sameName(profile.profileName, input.profileName))) {
      throw new ApiError(409, "A profile with this name already exists.");
    }

    const created = {
      _id: new mongoose.Types.ObjectId(),
      profileName: input.profileName,
      locationAndWorkmode: input.locationAndWorkmode || "",
      description: input.description || "",
      candidateType: input.candidateType || "BOTH",
      isActive: true,
      createdAt: new Date(),
    };
    await saveProfiles([...profiles, created]);
    return present(created);
  };

  const findIndex = (profiles, profileId) => {
    const index = profiles.findIndex((profile) => String(profile._id) === String(profileId));
    if (index === -1) throw new ApiError(404, "Profile not found.");
    return index;
  };

  const updateProfile = async (profileId, changes) => {
    const profiles = await loadProfiles({ required: true });
    const index = findIndex(profiles, profileId);

    if (
      changes.profileName !== undefined &&
      profiles.some((profile, i) => i !== index && sameName(profile.profileName, changes.profileName))
    ) {
      throw new ApiError(409, "A profile with this name already exists.");
    }

    const next = { ...profiles[index] };
    for (const field of ["profileName", "locationAndWorkmode", "description", "candidateType", "isActive"]) {
      if (changes[field] !== undefined) next[field] = changes[field];
    }
    const updated = profiles.map((profile, i) => (i === index ? next : profile));
    await saveProfiles(updated);
    return present(next);
  };

  const deleteProfile = async (profileId) => {
    const profiles = await loadProfiles({ required: true });
    const index = findIndex(profiles, profileId);
    await saveProfiles(profiles.filter((_, i) => i !== index));
  };

  return {
    listProfiles,
    createProfile,
    updateProfile,
    deleteProfile,
  };
};
