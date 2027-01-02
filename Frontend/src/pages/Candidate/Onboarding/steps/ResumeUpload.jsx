import { useState, useEffect, useRef } from "react";
import {
  Link2,
  Globe,
  Sparkles,
  Plus,
  X,
  Pencil,
  Check,
  CheckCircle2,
  Info,
  RotateCcw,
  Loader2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import Stepper from "../Components/Stepper";
import Header from "../Components/Header";
import SaveAndContinue from "../Components/SaveAndContinue";
import {
  uploadCandidateResume,
  updateCandidateSkills,
  getCandidateProfile,
} from "../../../../services/candidate/candidateServices";
import { isGoogleDriveUrl, sanitizeAndValidateUrl } from "../../../../utils/helper/resumeUrlValidator";
import { useProfilePercentage } from "../hooks/useProfilePercentage";
import { useSubmitHandler } from "../hooks/useSubmitHandler";

const MAX_SKILL_LENGTH = 50;

const RESUME_LINK_GUIDELINES = [
  "Link must be publicly accessible (set Google Drive / OneDrive sharing to 'Anyone with the link' as Viewer).",
  "Provide a direct file or document link (not a Google Drive folder or Drive homepage).",
  "Use a valid public http:// or https:// web URL (not a local file path, file name like resume.pdf, or localhost/IP).",
  "Ensure the link opens directly without requiring sign-in or access approval (max 10 MB).",
];

const normalizeSkillsList = (rawSkills) => {
  const arr = Array.isArray(rawSkills)
    ? rawSkills
    : typeof rawSkills === "string"
      ? rawSkills.split(",")
      : [];
  const seen = new Set();
  return arr
    .map((item) => String(item || "").trim())
    .filter((item) => {
      if (!item) return false;
      const key = item.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

const ResumeUpload = () => {
  const [resumeUrl, setResumeUrl] = useState("");
  const [error, setError] = useState("");
  const [skills, setSkills] = useState([]);
  const [skillInput, setSkillInput] = useState("");
  const [skillError, setSkillError] = useState("");
  const [editingIndex, setEditingIndex] = useState(null);
  const [editingValue, setEditingValue] = useState("");
  const [isSavingSkills, setIsSavingSkills] = useState(false);

  const { percentage, setPercentage } = useProfilePercentage();
  const { isLoading, handleSubmit } = useSubmitHandler();
  const isSubmittingRef = useRef(false);

  const navigate = useNavigate();

  // Load existing resume URL and skills from backend on mount
  useEffect(() => {
    let isMounted = true;

    const loadResumeAndSkills = async () => {
      try {
        const res = await getCandidateProfile();
        if (res?.success && isMounted) {
          const c = res.data?.data || res.data || {};
          const resume = c.resume;
          const rUrl =
            typeof resume === "string"
              ? resume
              : resume?.url || resume?.secureUrl || "";
          if (rUrl) {
            const v = sanitizeAndValidateUrl(rUrl);
            if (v.isValid) {
              setResumeUrl(v.formatted);
            }
          }

          if (c.preferences?.skills !== undefined) {
            setSkills(normalizeSkillsList(c.preferences.skills));
          } else {
            setSkills([]);
          }
        }
      } catch (err) {
        console.error("Failed to load resume URL and skills:", err);
      }
    };

    void loadResumeAndSkills();

    return () => {
      isMounted = false;
    };
  }, []);

  const addSkillsFromInput = (rawText, { ignoreDuplicates = false } = {}) => {
    const trimmed = String(rawText || "").trim();
    if (!trimmed) {
      setSkillError("Skill cannot be empty.");
      return { valid: false, nextSkills: skills };
    }

    const candidates = trimmed
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (candidates.length === 0) {
      setSkillError("Skill cannot be empty.");
      return { valid: false, nextSkills: skills };
    }

    const nextSkills = [...skills];
    const seen = new Set(nextSkills.map((s) => s.toLowerCase()));

    for (const candidateSkill of candidates) {
      if (candidateSkill.length > MAX_SKILL_LENGTH) {
        setSkillError(`Skill cannot exceed ${MAX_SKILL_LENGTH} characters.`);
        return { valid: false, nextSkills: skills };
      }

      const key = candidateSkill.toLowerCase();
      if (seen.has(key)) {
        if (candidates.length === 1 && !ignoreDuplicates) {
          setSkillError("This skill is already added.");
          return { valid: false, nextSkills: skills };
        }
        continue;
      }

      seen.add(key);
      nextSkills.push(candidateSkill);
    }

    setSkills(nextSkills);
    setSkillInput("");
    setSkillError("");
    return { valid: true, nextSkills };
  };

  const handleSkillKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addSkillsFromInput(skillInput);
    }
  };

  const removeSkill = (skillToRemove) => {
    setSkills((prev) => prev.filter((item) => item !== skillToRemove));
    setEditingIndex(null);
    setEditingValue("");
    setSkillError("");
  };

  const clearSkills = () => {
    setSkills([]);
    setSkillInput("");
    setEditingIndex(null);
    setEditingValue("");
    setSkillError("");
  };

  const startEditingSkill = (index) => {
    setEditingIndex(index);
    setEditingValue(skills[index] || "");
    setSkillError("");
  };

  const cancelEditingSkill = () => {
    setEditingIndex(null);
    setEditingValue("");
    setSkillError("");
  };

  const saveEditedSkill = () => {
    if (editingIndex === null) return { valid: true, nextSkills: skills };

    const trimmed = editingValue.trim();
    if (!trimmed) {
      setSkillError("Skill cannot be empty.");
      return { valid: false, nextSkills: skills };
    }
    if (trimmed.length > MAX_SKILL_LENGTH) {
      setSkillError(`Skill cannot exceed ${MAX_SKILL_LENGTH} characters.`);
      return { valid: false, nextSkills: skills };
    }

    const duplicateExists = skills.some(
      (s, idx) => idx !== editingIndex && s.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicateExists) {
      setSkillError("This skill is already added.");
      return { valid: false, nextSkills: skills };
    }

    const nextSkills = skills.map((s, idx) => (idx === editingIndex ? trimmed : s));
    setSkills(nextSkills);
    setEditingIndex(null);
    setEditingValue("");
    setSkillError("");
    return { valid: true, nextSkills };
  };

  const resolveLatestSkills = () => {
    let workingSkills = skills;

    if (editingIndex !== null) {
      const editResult = saveEditedSkill();
      if (!editResult.valid) return { valid: false, finalSkills: workingSkills };
      workingSkills = editResult.nextSkills;
    }

    if (skillInput.trim()) {
      const trimmed = skillInput.trim();
      const candidates = trimmed
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const nextSkills = [...workingSkills];
      const seen = new Set(nextSkills.map((s) => s.toLowerCase()));
      for (const candidateSkill of candidates) {
        if (candidateSkill.length > MAX_SKILL_LENGTH) {
          setSkillError(`Skill cannot exceed ${MAX_SKILL_LENGTH} characters.`);
          return { valid: false, finalSkills: workingSkills };
        }
        const key = candidateSkill.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          nextSkills.push(candidateSkill);
        }
      }
      workingSkills = nextSkills;
      setSkills(nextSkills);
      setSkillInput("");
      setSkillError("");
    }

    return { valid: true, finalSkills: workingSkills };
  };

  const handleSaveSkills = async () => {
    const { valid, finalSkills } = resolveLatestSkills();
    if (!valid) return;

    try {
      setIsSavingSkills(true);
      const response = await updateCandidateSkills(finalSkills);
      if (response?.success) {
        const payload = response.data?.data || response.data || {};
        if (Array.isArray(payload.preferences?.skills)) {
          setSkills(normalizeSkillsList(payload.preferences.skills));
        }
        const updatedPercentage = payload?.profileCompletionPercentage || percentage;
        if (updatedPercentage !== undefined) {
          setPercentage(updatedPercentage);
        }
        toast.success(response.message || "Skills updated successfully!");
      } else {
        toast.error(response?.message || "Failed to update skills");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to update skills");
    } finally {
      setIsSavingSkills(false);
    }
  };

  const trimmedResumeUrl = resumeUrl.trim();
  const urlValidation = trimmedResumeUrl
    ? sanitizeAndValidateUrl(resumeUrl)
    : { isValid: false, formatted: "", message: "" };
  const showLinkGuidelines = !urlValidation.isValid || Boolean(error);

  const validateUrl = (urlStr) => {
    const { isValid, formatted, message } = sanitizeAndValidateUrl(urlStr);
    if (!isValid) {
      setError(message || "Please enter a valid URL (e.g. https://drive.google.com/...)");
      return false;
    }
    setError("");
    return formatted;
  };

  const handleSubmitResume = async () => {
    if (isLoading || isSubmittingRef.current) return;

    const validUrl = validateUrl(resumeUrl);
    if (!validUrl) return;

    const { valid: skillsValid, finalSkills } = resolveLatestSkills();
    if (!skillsValid) return;

    isSubmittingRef.current = true;
    try {
      await handleSubmit(
        async () => {
          const resumeRes = await uploadCandidateResume(validUrl);
          if (!resumeRes?.success) return resumeRes;

          const skillsRes = await updateCandidateSkills(finalSkills);
          if (!skillsRes?.success) return skillsRes;

          return skillsRes;
        },
        {
          message: "Resume URL and skills saved successfully!",
          callback: (data) => {
            const payload = data?.data || data || {};
            const updatedPercentage =
              payload?.profileCompletionPercentage || percentage || 85;
            setPercentage(updatedPercentage);

            navigate("/student/dashboard");
          },
        },
        (err) => {
          const backendMsg =
            err?.response?.data?.message ||
            err?.message ||
            "Unable to verify resume URL. Please check the link and try again.";
          setError(backendMsg);
        },
      );
    } finally {
      isSubmittingRef.current = false;
    }
  };

  return (
    <main className="min-h-screen bg-[#F4F7FB]">
      <Header />

      <div className="mx-auto w-full max-w-[1120px] px-4 py-6 sm:px-6">
        <Stepper currentStep={4} />

        <section className="rounded-2xl border border-[#C9D1DF] bg-white px-5 py-6 shadow-sm sm:px-8">
          <div className="flex items-center gap-2 mb-2">
            <Link2 size={24} strokeWidth={2} className="text-[#0055FF]" />
            <h1 className="text-xl font-bold text-[#20242A]">
              Resume / CV Link
            </h1>
          </div>
          <p className="text-sm text-[#667085] mb-6">
            Provide a viewable link to your resume (e.g. Google Drive, OneDrive, Notion, Dropbox, or Portfolio URL) and manage your skills.
          </p>

          <div className="rounded-xl border border-[#DCE5FF] bg-[#F0F4FC] p-5 sm:p-6 mb-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#002B76] mb-3">
              <Globe size={18} className="text-[#0055FF]" />
              <span>Resume URL / Google Drive Link</span>
            </div>

            <div className="relative w-full">
              <input
                type="url"
                value={resumeUrl}
                onChange={(e) => {
                  setResumeUrl(e.target.value);
                  if (error) setError("");
                }}
                onBlur={() => {
                  if (trimmedResumeUrl && !urlValidation.isValid) {
                    setError(
                      urlValidation.message ||
                        "Please enter a valid URL (e.g. https://drive.google.com/...)"
                    );
                  }
                }}
                placeholder="https://drive.google.com/file/d/... or https://myportfolio.com/resume"
                aria-invalid = {Boolean(
                  error || (trimmedResumeUrl && !urlValidation.isValid)
                )}
                className={`w-full h-12 px-4 rounded-xl border bg-white text-sm text-[#20242A] placeholder-[#98A2B3] focus:outline-none focus:ring-2 transition ${
                  error
                    ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                    : "border-[#B8C1D1] focus:border-[#0055FF] focus:ring-[#0055FF]/20"
                }`}
              />
            </div>

            {error && (
              <p role="alert" className="mt-2 text-xs font-semibold text-red-500">{error}</p>
            )}

            {showLinkGuidelines ? (
              <div
                data-testid="resume-link-guidelines"
                className="mt-3 rounded-lg border border-[#CBDDF8] bg-white/90 p-3.5 text-xs text-[#475569]"
              >
                <div className="flex items-center gap-1.5 font-semibold text-[#002B76] mb-1.5">
                  <Info size={14} className="shrink-0 text-[#0055FF]" />
                  <span>
                    Before you continue, ensure your resume link meets these requirements:
                  </span>
                </div>
                {trimmedResumeUrl && !urlValidation.isValid && !error && urlValidation.message && (
                  <p className="mb-2 text-xs font-medium text-amber-700">
                    {urlValidation.message}
                  </p>
                )}
                <ul className="list-disc pl-4 space-y-1 text-[11px] sm:text-xs text-[#475569]">
                  {RESUME_LINK_GUIDELINES.map((guideline) => (
                    <li key={guideline}>{guideline}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 size={14} className="shrink-0" />
                <span>
                  Valid resume link format. Accessibility will be verified when you save.
                </span>
              </p>
            )}
          </div>

          {/* =================================================
              SKILLS MANAGEMENT SECTION
          ================================================= */}
          <div className="rounded-xl border border-[#D5DAE3] bg-white p-5 sm:p-6 mb-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles size={18} className="text-[#0055FF]" />
                <label
                  htmlFor="resume-skills-input"
                  className="text-sm sm:text-base font-bold text-[#20242A]"
                >
                  Skills
                </label>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#155EEF] border border-blue-200/60">
                  {skills.length} {skills.length === 1 ? "skill" : "skills"} added
                </span>

                {skills.length > 0 && (
                  <button
                    type="button"
                    onClick={clearSkills}
                    className="text-[11px] font-medium text-slate-500 hover:text-rose-600 transition-colors cursor-pointer flex items-center gap-1"
                    title="Clear all skills"
                  >
                    <RotateCcw size={11} />
                    <span>Clear all</span>
                  </button>
                )}
              </div>
            </div>

            <div
              className={`w-full bg-white border rounded-xl p-2 min-h-[48px] transition-all flex flex-wrap gap-1.5 items-center focus-within:border-[#0055FF] focus-within:ring-2 focus-within:ring-[#0055FF]/15 ${
                skillError ? "border-red-500" : "border-[#D5DAE3]"
              }`}
            >
              {skills.map((skill, idx) =>
                editingIndex === idx ? (
                  <div
                    key={`${skill}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 border border-[#1D61E7] rounded-lg"
                  >
                    <input
                      type="text"
                      aria-label={`Edit skill ${skill}`}
                      value={editingValue}
                      onChange={(e) => {
                        setEditingValue(e.target.value);
                        if (skillError) setSkillError("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          saveEditedSkill();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          cancelEditingSkill();
                        }
                      }}
                      className="w-28 sm:w-36 bg-white border border-blue-200 rounded px-1.5 py-0.5 text-xs text-[#20242A] outline-none focus:border-[#0055FF]"
                    />
                    <button
                      type="button"
                      onClick={saveEditedSkill}
                      aria-label={`Confirm edit ${skill}`}
                      title="Save skill edit"
                      className="size-5 rounded inline-flex items-center justify-center text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                    >
                      <Check size={12} className="stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditingSkill}
                      aria-label={`Cancel edit ${skill}`}
                      title="Cancel"
                      className="size-5 rounded inline-flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X size={12} className="stroke-[2.5]" />
                    </button>
                  </div>
                ) : (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-[#155EEF] rounded-lg text-xs font-medium border border-blue-200 transition-all"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => startEditingSkill(idx)}
                      aria-label={`Edit ${skill}`}
                      title={`Edit ${skill}`}
                      className="size-3.5 rounded-full inline-flex items-center justify-center text-blue-400 hover:text-[#0055FF] transition-all cursor-pointer"
                    >
                      <Pencil size={10} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSkill(skill)}
                      aria-label={`Remove ${skill}`}
                      title={`Remove ${skill}`}
                      className="size-3.5 rounded-full inline-flex items-center justify-center text-blue-400 hover:text-rose-600 transition-all cursor-pointer"
                    >
                      <X size={11} className="stroke-[2.5]" />
                    </button>
                  </span>
                ),
              )}

              <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                <input
                  id="resume-skills-input"
                  type="text"
                  value={skillInput}
                  onChange={(e) => {
                    setSkillInput(e.target.value);
                    if (skillError) setSkillError("");
                  }}
                  onKeyDown={handleSkillKeyDown}
                  placeholder={
                    skills.length === 0
                      ? "Type a skill (e.g. React, Node.js, Python) and press Enter..."
                      : "Type another skill..."
                  }
                  className="bg-transparent border-none outline-none text-sm text-[#20242A] placeholder-gray-400 flex-1 min-w-[120px] py-1 px-2"
                />

                <button
                  type="button"
                  onClick={() => addSkillsFromInput(skillInput)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1D61E7] hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors shrink-0 cursor-pointer"
                >
                  <Plus size={12} className="stroke-[2.5]" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {skillError ? (
              <p className="mt-1.5 text-xs font-medium text-red-600">
                {skillError}
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-[#98A2B3]">
                Press Enter or comma to add skills. Use the pencil icon to edit or &times; to remove a skill.
              </p>
            )}

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleSaveSkills}
                disabled={isSavingSkills || isLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0055FF] hover:bg-[#0044CC] text-white text-xs sm:text-sm font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSavingSkills ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Saving Skills...</span>
                  </>
                ) : (
                  <span>Save Skills</span>
                )}
              </button>
            </div>
          </div>

          <SaveAndContinue
            onClick={handleSubmitResume}
            onBack={() => navigate("/career-preferences")}
            isLoading={isLoading}
            loadingText={isGoogleDriveUrl(resumeUrl) ? "Verifying..." : "Saving..."}
          />
        </section>
      </div>
    </main>
  );
};

export default ResumeUpload;
