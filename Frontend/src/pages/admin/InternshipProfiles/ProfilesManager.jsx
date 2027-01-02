import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { CheckCircle2, Layers, Pencil, Plus, Power, PowerOff, Trash2 } from "lucide-react";
import AdminPageHeader from "../../../components/admin/common/AdminPageHeader";
import AdminStatsGrid from "../../../components/admin/common/AdminStatsGrid";
import AdminSearchBar from "../../../components/admin/common/AdminSearchBar";
import AdminModal from "../../../components/admin/common/AdminModal";
import EmptyTableRow from "../../../components/admin/common/EmptyTableRow";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const CANDIDATE_TYPES = [
  { value: "BOTH", label: "Both (Fresher & Experienced)" },
  { value: "FRESHER", label: "Fresher" },
  { value: "EXPERIENCED", label: "Experienced" },
];

const CANDIDATE_TYPE_LABELS = { BOTH: "Both", FRESHER: "Fresher", EXPERIENCED: "Experienced" };

const EMPTY_FORM = { profileName: "", locationAndWorkmode: "", description: "", candidateType: "BOTH" };
const DESCRIPTION_MAX_LENGTH = 1500;

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const errorText = (result, fallback) => {
  const first = Array.isArray(result?.fieldErrors) ? result.fieldErrors[0] : null;
  return first || result?.error?.message || fallback;
};

const baseInputClass =
  "w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:ring-2";
const normalFieldTone = "border-slate-200 focus:border-blue-500 focus:ring-blue-100";
const errorFieldTone = "border-rose-500 focus:border-rose-500 focus:ring-rose-100";
const inputClass = `${baseInputClass} ${normalFieldTone}`;

function ProfileFormModal({ profile, onClose, onSaved, api, config }) {
  const isEdit = Boolean(profile);
  const [form, setForm] = useState(
    profile
      ? {
          profileName: profile.profileName,
          locationAndWorkmode: profile.locationAndWorkmode,
          description: profile.description,
          candidateType: profile.candidateType || "BOTH",
        }
      : EMPTY_FORM
  );
  const [saving, setSaving] = useState(false);

  const set = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));
  const descriptionLength = form.description.length;
  const isDescriptionOverLimit = descriptionLength > DESCRIPTION_MAX_LENGTH;
  const canSave = form.profileName.trim().length > 0 && !isDescriptionOverLimit && !saving;

  const submit = async (event) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    const body = {
      profileName: form.profileName.trim(),
      locationAndWorkmode: form.locationAndWorkmode.trim(),
      description: form.description.trim(),
      candidateType: form.candidateType,
    };
    const result = isEdit
      ? await api.update(profile.id, body)
      : await api.create(body);
    setSaving(false);

    if (result?.success) {
      toast.success(isEdit ? "Profile updated" : "Profile added");
      onSaved();
    } else {
      toast.error(errorText(result, "Could not save the profile"));
    }
  };

  return (
    <AdminModal
      isOpen
      onClose={onClose}
      title={isEdit ? "Edit profile" : "Add profile"}
      subtitle={`${config.audience} see exactly this text when they choose the profile.`}
      icon={config.icon}
      maxWidth="max-w-xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="internship-profile-form"
            disabled={!canSave}
            className="cursor-pointer rounded-lg bg-[#005DF6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : isEdit ? "Save changes" : "Add profile"}
          </button>
        </>
      }
    >
      <form id="internship-profile-form" onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="ip-name" className="mb-1 block text-xs font-medium text-slate-600">
            Profile name
          </label>
          <input
            id="ip-name"
            className={inputClass}
            value={form.profileName}
            onChange={set("profileName")}
            maxLength={150}
            placeholder={config.namePlaceholder}
          />
        </div>
        <div>
          <label htmlFor="ip-location" className="mb-1 block text-xs font-medium text-slate-600">
            Location / Work mode
          </label>
          <input
            id="ip-location"
            className={inputClass}
            value={form.locationAndWorkmode}
            onChange={set("locationAndWorkmode")}
            maxLength={400}
            placeholder={config.locationPlaceholder}
          />
        </div>
        <div>
          <label htmlFor="ip-for" className="mb-1 block text-xs font-medium text-slate-600">
            This profile is for
          </label>
          <select id="ip-for" className={inputClass} value={form.candidateType} onChange={set("candidateType")}>
            {CANDIDATE_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="ip-description" className="mb-1 block text-xs font-medium text-slate-600">
            Description
          </label>
          <textarea
            id="ip-description"
            className={`${baseInputClass} min-h-28 resize-y ${
              isDescriptionOverLimit ? errorFieldTone : normalFieldTone
            }`}
            value={form.description}
            onChange={set("description")}
            aria-invalid={isDescriptionOverLimit}
            aria-describedby="ip-description-counter"
            placeholder="What this profile involves."
          />
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
            {isDescriptionOverLimit ? (
              <span role="alert" className="font-medium text-rose-600">
                Description cannot exceed {DESCRIPTION_MAX_LENGTH} characters
              </span>
            ) : (
              <span />
            )}
            <p
              id="ip-description-counter"
              className={`shrink-0 text-right ${
                isDescriptionOverLimit ? "font-semibold text-rose-600" : "text-slate-400"
              }`}
            >
              {descriptionLength}/{DESCRIPTION_MAX_LENGTH}
            </p>
          </div>
        </div>
      </form>
    </AdminModal>
  );
}

function DeleteModal({ profile, onClose, onDeleted, api, config }) {
  const [deleting, setDeleting] = useState(false);

  const confirm = async () => {
    setDeleting(true);
    const result = await api.remove(profile.id);
    setDeleting(false);
    if (result?.success) {
      toast.success("Profile deleted");
      onDeleted();
    } else {
      toast.error(errorText(result, "Could not delete the profile"));
    }
  };

  return (
    <AdminModal
      isOpen
      onClose={onClose}
      title="Delete profile?"
      subtitle="This cannot be undone."
      maxWidth="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={deleting}
            className="cursor-pointer rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        <span className="font-semibold text-slate-800">{profile.profileName}</span> will no longer be
        offered to {config.audience.toLowerCase()}. {config.keepNote} To hide it
        without deleting, use Set inactive instead.
      </p>
    </AdminModal>
  );
}

export default function ProfilesManager({ api, config }) {
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState(null); // null | "new" | profile
  const [deleting, setDeleting] = useState(null);
  const [pendingEditProfile, setPendingEditProfile] = useState(null);
  const [pendingToggleProfile, setPendingToggleProfile] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await api.list();
    if (result?.success) {
      const list = result.data?.data ?? result.data;
      setProfiles(Array.isArray(list) ? list : []);
      setLoadFailed(false);
    } else {
      setProfiles([]);
      setLoadFailed(true);
    }
    setLoading(false);
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return profiles.filter((profile) => {
      if (status === "active" && !profile.isActive) return false;
      if (status === "inactive" && profile.isActive) return false;
      if (!term) return true;
      return [profile.profileName, profile.locationAndWorkmode, profile.description]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [profiles, search, status]);

  const stats = useMemo(() => {
    const active = profiles.filter((profile) => profile.isActive).length;
    return [
      { id: "all", title: config.totalLabel, value: profiles.length, icon: Layers, tone: "blue", subtext: "Click to show all" },
      { id: "active", title: "Active Profiles", value: active, icon: CheckCircle2, tone: "emerald", subtext: `Shown to ${config.audience.toLowerCase()}` },
      { id: "inactive", title: "Inactive Profiles", value: profiles.length - active, icon: PowerOff, tone: "amber", subtext: `Hidden from ${config.audience.toLowerCase()}` },
    ];
  }, [profiles, config.totalLabel, config.audience]);

  const executeToggleActive = async (profile) => {
    const result = await api.update(profile.id, { isActive: !profile.isActive });
    if (result?.success) {
      toast.success(profile.isActive ? "Profile set inactive" : "Profile set active");
      load();
    } else {
      toast.error(errorText(result, "Could not change the status"));
    }
  };

  const toggleActive = (profile) => {
    setPendingToggleProfile(profile);
  };

  const handleConfirmToggleActive = async () => {
    if (!pendingToggleProfile) return;
    await executeToggleActive(pendingToggleProfile);
    setPendingToggleProfile(null);
  };

  return (
    <div className="space-y-4 font-['Inter',sans-serif]">
      <AdminPageHeader
        icon={config.icon}
        title={config.title}
        subtitle={config.subtitle}
        badge={`${profiles.length} total`}
        badgeTone="blue"
        actions={
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#005DF6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus size={14} />
            Add Profile
          </button>
        }
      />

      <AdminStatsGrid
        stats={stats}
        columns="grid-cols-1 sm:grid-cols-3"
        activeCardId={status}
        onCardClick={(card) => setStatus(card.id)}
      />

      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <AdminSearchBar
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClear={() => setSearch("")}
            placeholder="Search by name, location or description"
            className="sm:w-80"
          />
          <div role="group" aria-label="Filter by status" className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {STATUS_FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={status === option.value}
                onClick={() => setStatus(option.value)}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  status === option.value ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {loadFailed && (
          <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            Could not load the profiles.{" "}
            <button type="button" onClick={load} className="cursor-pointer font-semibold underline">
              Try again
            </button>
          </p>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full min-w-[1080px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200/70 bg-[#FAFBFD] text-[11px] font-medium text-slate-400">
                <th className="px-4 py-3.5">S.No.</th>
                <th className="px-4 py-3.5">Profile Name</th>
                <th className="px-4 py-3.5">Location / Work mode</th>
                <th className="px-4 py-3.5">For</th>
                <th className="px-4 py-3.5">Description</th>
                <th className="px-4 py-3.5">Created On</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading || visible.length === 0 ? (
                <EmptyTableRow
                  colSpan={8}
                  isLoading={loading}
                  loadingText="Loading profiles..."
                  emptyText={
                    profiles.length === 0
                      ? "No profiles yet. Use Add Profile to create the first one."
                      : "No profiles match your search."
                  }
                />
              ) : (
                visible.map((profile, index) => (
                  <tr key={profile.id} className="text-[12px] transition-colors hover:bg-blue-50/30">
                    <td className="px-4 py-3 text-slate-400">{index + 1}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{profile.profileName}</td>
                    <td className="px-4 py-3 text-slate-600">{profile.locationAndWorkmode || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="inline-flex rounded-full border border-blue-200/70 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-[#005DF6]">
                        {CANDIDATE_TYPE_LABELS[profile.candidateType] || "Both"}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-slate-500">
                      <p className="line-clamp-2" title={profile.description}>
                        {profile.description || "—"}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatDate(profile.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                          profile.isActive
                            ? "border-emerald-200/60 bg-emerald-50 text-emerald-600"
                            : "border-slate-200 bg-slate-100 text-slate-500"
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${profile.isActive ? "bg-emerald-500" : "bg-slate-400"}`} />
                        {profile.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPendingEditProfile(profile)}
                          aria-label={`Edit ${profile.profileName}`}
                          title="Edit"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(profile)}
                          aria-label={`${profile.isActive ? "Set inactive" : "Set active"}: ${profile.profileName}`}
                          title={profile.isActive ? "Set inactive" : "Set active"}
                          className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition ${
                            profile.isActive
                              ? "border-amber-200 text-amber-700 hover:bg-amber-50"
                              : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                          }`}
                        >
                          <Power size={12} />
                          {profile.isActive ? "Set inactive" : "Set active"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(profile)}
                          aria-label={`Delete ${profile.profileName}`}
                          title="Delete"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <ProfileFormModal
          api={api}
          config={config}
          profile={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {deleting && (
        <DeleteModal
          api={api}
          config={config}
          profile={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            load();
          }}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(pendingEditProfile)}
        onClose={() => setPendingEditProfile(null)}
        onConfirm={() => {
          if (!pendingEditProfile) return;
          setEditing(pendingEditProfile);
          setPendingEditProfile(null);
        }}
        variant="primary"
        title="Edit Profile"
        message={
          pendingEditProfile
            ? `Are you sure you want to edit "${pendingEditProfile.profileName}"?`
            : ""
        }
        confirmLabel="Yes, Edit"
      />

      <ConfirmModal
        isOpen={Boolean(pendingToggleProfile)}
        onClose={() => setPendingToggleProfile(null)}
        onConfirm={handleConfirmToggleActive}
        variant={pendingToggleProfile?.isActive ? "warning" : "primary"}
        title={pendingToggleProfile?.isActive ? "Set Profile Inactive" : "Set Profile Active"}
        message={
          pendingToggleProfile
            ? `Are you sure you want to mark "${pendingToggleProfile.profileName}" as ${
                pendingToggleProfile.isActive ? "Inactive" : "Active"
              }?`
            : ""
        }
        confirmLabel={pendingToggleProfile?.isActive ? "Set Inactive" : "Set Active"}
      />
    </div>
  );
}
