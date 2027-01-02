import { AdminPageHeader } from "../../../components/admin/common";
import PersonalInfoCard from "./components/PersonalInfoCard";
import PlatformOverviewCard from "./components/PlatformOverviewCard";
import ProfessionalSummaryCard from "./components/ProfessionalSummaryCard";
import AccessLevelCard from "./components/AccessLevelCard";
import AccountSecurityCard from "./components/AccountSecurityCard";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { getCurrentUser, updateOwnProfile } from "../../../services/candidate/candidate-auth/candidate-change";
import { safeSetItem, safeSetStoredUser } from "../../../utils/helper/storageHelper";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

const syncStoredUser = (profile) => {
  const existing = tokenStorage.getVerifiedUser();
  const merged =
    existing && typeof existing === "object"
      ? { ...existing, ...profile }
      : profile;
  if (merged && typeof merged === "object") {
    tokenStorage.setVerifiedUser(merged);
  }
  try {
    safeSetStoredUser(merged);
    const role = typeof merged?.role === "object" ? merged?.role?.name : merged?.role;
    if (role) safeSetItem("userRole", String(role));
  } catch {
    safeSetStoredUser(profile);
  }
  return merged;
};

const applyApiResult = (result, setProfile, setError) => {
  if (result.success) {
    const data = result.data?.data ?? result.data ?? {};
    setProfile(syncStoredUser(data));
    setError("");
    return data;
  }
  const message = result?.message || "Unable to load profile.";
  setError(message);
  setProfile(null);
  return null;
};

const MyProfile = () => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    const res = await getCurrentUser();
    applyApiResult(res, setProfile, setError);
    setLoading(false);
  };

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      const res = await getCurrentUser();
      if (!mounted) return;
      applyApiResult(res, setProfile, setError);
      setLoading(false);
    };
    void run();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSaveName = async (fullName) => {
    setSaving(true);
    const res = await updateOwnProfile({ fullName });
    setSaving(false);
    if (!res.success) {
      const message = res?.message || "Unable to update profile.";
      toast.error(message);
      return { ok: false, message };
    }
    const data = res.data?.data ?? res.data ?? {};
    setProfile(syncStoredUser(data));
    toast.success(res.data?.message || "Profile updated successfully.");
    return { ok: true };
  };

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto pb-10">
      <AdminPageHeader
        variant="plain"
        title="My Profile"
        subtitle="Manage your account details."
      />

      <PersonalInfoCard
        profile={profile}
        loading={loading}
        error={error}
        saving={saving}
        onRetry={() => loadProfile()}
        onSaveName={handleSaveName}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          <PlatformOverviewCard />
          <ProfessionalSummaryCard />
        </div>

        <div className="lg:col-span-5 xl:col-span-4 space-y-6">
          <AccessLevelCard profile={profile} loading={loading} />
          <AccountSecurityCard profile={profile} />
        </div>
      </div>
    </div>
  );
};

export default MyProfile;
