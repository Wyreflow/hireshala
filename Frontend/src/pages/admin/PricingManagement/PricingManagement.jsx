
import { useState, useMemo, useCallback, useEffect } from "react";
import toast from "react-hot-toast";
import { initialPricingData, DEFAULT_PLAN_SESSIONS } from "./data/pricingControlsData";
import PricingCard from "./components/PricingCard";
import EditPricingModal from "./components/EditPricingModal";
import {
  getAdminPricingModels,
  updateAdminPricingModel,
} from "../../../services/programPricing.service";
import { announceProgramPricingChange } from "../../../hooks/useProgramPricing";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";

const PROGRAM_KEYS = {
  internshipProgram: "INTERNSHIP_PROGRAM",
  corporateLaunchpad: "CAREER_LAUNCHPAD",
  careerSupport: "CAREER_GUIDANCE",
  premiumOpportunities: "PREMIUM_OPPORTUNITY",
  freeJobPost: "FREE_JOB_POST",
  paidJobPost: "PAID_JOB_POST",
  adminNoticeBoard: "ADMIN_NOTICE_BOARD",
  topAnnouncementStrip: "TOP_ANNOUNCEMENT_STRIP",
};

const withSessions = (plans) =>
  Object.fromEntries(
    Object.entries(plans).map(([key, plan]) => [
      key,
      { ...plan, sessions: plan?.sessions ?? DEFAULT_PLAN_SESSIONS[key] ?? "" },
    ])
  );

const mapDiscountFields = (pricing) => {
  const expiryMs = pricing.discountExpiresAt
    ? new Date(pricing.discountExpiresAt).getTime()
    : null;
  const remainingMs =
    expiryMs && !Number.isNaN(expiryMs) ? expiryMs - Date.now() : null;
  const isDiscountExpired = Boolean(remainingMs !== null && remainingMs <= 0);
  const discountDaysLeft =
    remainingMs !== null && remainingMs > 0
      ? Math.max(1, Math.ceil(remainingMs / 86_400_000))
      : null;

  return {
    discountedAmount: pricing.discountedPrice ?? "",
    discountDurationDays: pricing.discountDurationDays ?? "",
    discountExpiresAt: pricing.discountExpiresAt ?? null,
    isDiscountExpired,
    discountDaysLeft,
  };
};

const applyDiscountPayload = (payload, section) => {
  const hasDiscount =
    section.discountedAmount !== "" &&
    section.discountedAmount !== null &&
    section.discountedAmount !== undefined;
  payload.discountedPrice = hasDiscount ? Number(section.discountedAmount) : null;
  const hasDiscountDuration =
    hasDiscount &&
    section.discountDurationDays !== "" &&
    section.discountDurationDays !== null &&
    section.discountDurationDays !== undefined;
  payload.discountDurationDays = hasDiscountDuration
    ? Number(section.discountDurationDays)
    : null;
};

const mapApiPricingToSection = (pricing, sectionId) => {
  if (sectionId === "internshipProgram") {
    return {
      title: pricing.name || "Internship Program",
      programName: pricing.name || "Internship Program",
      programAmount: pricing.price ?? "",
      ...mapDiscountFields(pricing),
      selectionTimeline: pricing.selectionTimeline ?? "",
      description: pricing.description ?? "",
      isAvailable: pricing.isActive !== false,
      couponCelebrationEnabled: pricing.couponCelebrationEnabled !== false,
      disabledDescription: pricing.disabledDescription ?? "",
    };
  }

  if (sectionId === "corporateLaunchpad") {
    return {
      title: pricing.name || "Corporate Launchpad",
      programName: pricing.name || "Corporate Launchpad",
      totalAmount: pricing.price ?? "",
      ...mapDiscountFields(pricing),
      programDuration: pricing.programDuration ?? "",
      registrationCharge: pricing.registrationCharge ?? 0,
      candidateWaitlist: pricing.candidateWaitlist ?? 500,
      deploymentCommitment: pricing.deploymentCommitment ?? 60,
      candidateType: pricing.candidateType ?? "",
      description: pricing.description ?? "",
      isAvailable: pricing.isActive !== false,
      couponCelebrationEnabled: pricing.couponCelebrationEnabled !== false,
      disabledDescription: pricing.disabledDescription ?? "",
    };
  }

  if (sectionId === "careerSupport") {
    return {
      title: pricing.name || "Career Support",
      description: pricing.description ?? "",
      isAvailable: pricing.isActive !== false,
      disabledDescription: pricing.disabledDescription ?? "",
      // A plan with no session count saved yet shows the number the server uses for it.
      plans: withSessions(
        pricing.plans && Object.keys(pricing.plans).length > 0
          ? pricing.plans
          : initialPricingData.careerSupport.plans
      ),
    };
  }

  if (sectionId === "premiumOpportunities") {
    const rawUnit = String(pricing.reapplyCooldownUnit || "DAYS").toUpperCase();
    const uiUnit =
      rawUnit === "MINUTES" ? "Minutes" : rawUnit === "HOURS" ? "Hours" : "Days";
    return {
      title: pricing.name || "Premium Opportunities",
      feePerApplication: pricing.price ?? 199,
      reapplyCooldownValue: pricing.reapplyCooldownValue ?? 15,
      reapplyCooldownUnit: uiUnit,
      description: pricing.description ?? "",
      isAvailable: pricing.isActive !== false,
      disabledDescription: pricing.disabledDescription ?? "",
    };
  }

  if (sectionId === "freeJobPost") {
    return {
      title: pricing.name || "Free Job Post",
      jobPostsPerMonth: pricing.jobPostsPerMonth ?? 5,
      applicationsPerJob: pricing.applicationsPerJob ?? 50,
      postLiveDuration: pricing.postLiveDuration ?? 30,
      isAvailable: pricing.isActive !== false,
      disabledDescription: pricing.disabledDescription ?? "",
    };
  }

  if (sectionId === "paidJobPost") {
    return {
      title: pricing.name || "Paid Job Post",
      pricePerJob: pricing.price ?? 2999,
      applicationCapacity: pricing.applicationCapacity || "Set a limit",
      applicationsPerJob: pricing.applicationsPerJob ?? 1000,
      visibilityDuration: pricing.visibilityDuration ?? 30,
      isAvailable: pricing.isActive !== false,
      disabledDescription: pricing.disabledDescription ?? "",
    };
  }

  if (sectionId === "adminNoticeBoard") {
    return {
      title: pricing.name || "Admin Notice Board",
      description: pricing.description ?? "",
      isAvailable: pricing.isActive !== false,
      disabledDescription: pricing.disabledDescription ?? "",
    };
  }

  if (sectionId === "topAnnouncementStrip") {
    const legacyPlaceholder =
      "Top testing/announcement notice strip displayed below the public navbar.";
    const rawDescription = pricing.description ?? "";
    return {
      title: pricing.name || "Homepage Notice Strip",
      stripHeading:
        pricing.candidateType || "Hireshala is Currently Under Testing",
      description:
        !rawDescription || rawDescription === legacyPlaceholder
          ? "This website is currently available for testing purposes only. Some features may not function as expected. Thank you for your understanding."
          : rawDescription,
      isAvailable: pricing.isActive !== false,
      disabledDescription: pricing.disabledDescription ?? "",
    };
  }

  return pricing;
};

const buildApiPayload = (sectionId, section) => {
  const payload = {
    name: section.programName?.trim() || section.title,
    description: section.description?.trim() || "",
    isActive: Boolean(section.isAvailable),
    disabledDescription: section.disabledDescription?.trim() || "",
  };

  if (sectionId === "internshipProgram") {
    payload.price = Number(section.programAmount);
    applyDiscountPayload(payload, section);
    payload.selectionTimeline = Number(section.selectionTimeline);
    payload.couponCelebrationEnabled = section.couponCelebrationEnabled !== false;
  }

  if (sectionId === "corporateLaunchpad") {
    payload.price = Number(section.totalAmount);
    applyDiscountPayload(payload, section);
    payload.programDuration = Number(section.programDuration);
    payload.registrationCharge = Number(section.registrationCharge);
    payload.candidateWaitlist = Number(section.candidateWaitlist);
    payload.deploymentCommitment = Number(section.deploymentCommitment);
    payload.candidateType = (section.candidateType || "").trim();
    payload.couponCelebrationEnabled = section.couponCelebrationEnabled !== false;
  }

  if (sectionId === "careerSupport") {
    payload.plans = Object.fromEntries(
      Object.entries(section.plans || {}).map(([key, plan]) => [
        key,
        { ...plan, sessions: Number(plan.sessions) },
      ])
    );
    payload.price = section.plans?.oneMonth?.price
      ? Number(section.plans.oneMonth.price)
      : 199;
  }

  if (sectionId === "premiumOpportunities") {
    payload.price = Number(section.feePerApplication);
    const rawCooldown = Number(section.reapplyCooldownValue);
    payload.reapplyCooldownValue =
      Number.isFinite(rawCooldown) && rawCooldown >= 0
        ? Math.floor(rawCooldown)
        : 15;
    const rawUnit = String(section.reapplyCooldownUnit || "Days")
      .trim()
      .toUpperCase();
    payload.reapplyCooldownUnit =
      rawUnit === "MINUTES"
        ? "MINUTES"
        : rawUnit === "HOURS"
          ? "HOURS"
          : "DAYS";
    payload.description = section.description?.trim() || "";
  }

  if (sectionId === "freeJobPost") {
    payload.price = 0;
    payload.jobPostsPerMonth = Number(section.jobPostsPerMonth);
    payload.applicationsPerJob = Number(section.applicationsPerJob);
    payload.postLiveDuration = Number(section.postLiveDuration);
  }

  if (sectionId === "paidJobPost") {
    payload.price = Number(section.pricePerJob);
    payload.applicationCapacity = section.applicationCapacity;
    payload.applicationsPerJob = Number(section.applicationsPerJob);
    payload.visibilityDuration = Number(section.visibilityDuration);
  }

  if (sectionId === "topAnnouncementStrip") {
    payload.candidateType = (section.stripHeading || "").trim();
  }

  return payload;
};

export default function PricingControls() {
  const [pricingData, setPricingData] = useState(() => {
    try {
      const saved = localStorage.getItem("hireshala_pricing_controls");
      return saved
        ? { ...initialPricingData, ...JSON.parse(saved) }
        : initialPricingData;
    } catch (error) {
      console.error("Failed to read pricing controls:", error);
      return initialPricingData;
    }
  });

  const [activeModalSection, setActiveModalSection] = useState(null);
  const [pendingPricingAction, setPendingPricingAction] = useState(null);
  const [isSavingConfirm, setIsSavingConfirm] = useState(false);
  const [pricingIds, setPricingIds] = useState({});
  const [loading, setLoading] = useState(true);

  const persistLocalPricing = (updated) => {
    try {
      localStorage.setItem(
        "hireshala_pricing_controls",
        JSON.stringify(updated)
      );
    } catch (error) {
      console.error("Failed to persist pricing controls:", error);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const loadPricing = async () => {
      try {
        const models = await getAdminPricingModels();

        if (!isMounted) return;

        const nextPricingData = { ...pricingData };
        const nextPricingIds = {};

        const paidJobPostingModel =
          models.find((model) => model.key === "JOB_POSTING") ||
          models.find((model) => model.key === "PAID_JOB_POST");

        models
          .filter(
            (model) =>
              model.key !== "JOB_POSTING" && model.key !== "PAID_JOB_POST"
          )
          .forEach((model) => {
            const sectionId = Object.keys(PROGRAM_KEYS).find(
              (id) => PROGRAM_KEYS[id] === model.key
            );

            if (!sectionId) return;

            nextPricingIds[sectionId] = model._id;

            nextPricingData[sectionId] = {
              ...nextPricingData[sectionId],
              ...mapApiPricingToSection(model, sectionId),
            };
          });

        if (paidJobPostingModel) {
          nextPricingIds.paidJobPost = paidJobPostingModel._id;
          nextPricingData.paidJobPost = {
            ...nextPricingData.paidJobPost,
            ...mapApiPricingToSection(paidJobPostingModel, "paidJobPost"),
          };
        }

        setPricingData(nextPricingData);
        setPricingIds(nextPricingIds);
      } catch (error) {
        console.error("Failed to load admin pricing models:", error);
        toast.error("Could not load pricing from the server.");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void loadPricing();

    return () => {
      isMounted = false;
    };
    // Load server pricing once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEdit = useCallback((sectionData) => {
    setPendingPricingAction({ type: "edit", section: sectionData });
  }, []);

  const handleCloseModal = useCallback(() => {
    setActiveModalSection(null);
  }, []);

  const handleSaveSection = useCallback(
    async (updatedSection) => {
      const sectionId = updatedSection.id;
      const pricingId = pricingIds[sectionId];

      try {
        if (PROGRAM_KEYS[sectionId] && pricingId) {
          const payload = buildApiPayload(sectionId, updatedSection);

          const savedModel = await updateAdminPricingModel(pricingId, payload);
          announceProgramPricingChange();

          const nextSection =
            savedModel && savedModel.key
              ? {
                ...updatedSection,
                ...mapApiPricingToSection(savedModel, sectionId),
              }
              : updatedSection;

          setPricingData((prev) => ({
            ...prev,
            [sectionId]: nextSection,
          }));

          toast.success(`${updatedSection.title} settings updated`);
        } else {
          setPricingData((prev) => {
            const updated = {
              ...prev,
              [sectionId]: updatedSection,
            };

            persistLocalPricing(updated);
            return updated;
          });

          toast.success(`${updatedSection.title} settings updated`);
        }

        setActiveModalSection(null);
      } catch (error) {
        console.error("Failed to update pricing:", error);
        toast.error(
          error.response?.data?.message || "Failed to update pricing settings."
        );
      }
    },
    [pricingIds]
  );

  const executeQuickToggle = useCallback(
    async (sectionId) => {
      const target = pricingData[sectionId];
      if (!target) return;

      const nextAvailability = !target.isAvailable;

      try {
        const pricingId = pricingIds[sectionId];
        if (PROGRAM_KEYS[sectionId] && pricingId) {
          await updateAdminPricingModel(pricingId, {
            isActive: nextAvailability,
          });
          announceProgramPricingChange();
        }

        setPricingData((prev) => {
          const updated = {
            ...prev,
            [sectionId]: {
              ...prev[sectionId],
              isAvailable: nextAvailability,
            },
          };

          if (!PROGRAM_KEYS[sectionId] || !pricingId) {
            persistLocalPricing(updated);
          }

          return updated;
        });

        toast.success(
          `${target.title} is now ${nextAvailability ? "Active" : "Disabled"}`
        );
      } catch (error) {
        console.error("Failed to update service availability:", error);
        toast.error(
          error.response?.data?.message ||
          "Could not update service availability."
        );
      }
    },
    [pricingData, pricingIds]
  );

  const handleQuickToggle = useCallback(
    (sectionId) => {
      const target = pricingData[sectionId];
      if (!target) return;
      setPendingPricingAction({ type: "toggle", section: target });
    },
    [pricingData]
  );

  const handleConfirmPricingAction = useCallback(async () => {
    if (!pendingPricingAction) return;
    setIsSavingConfirm(true);
    try {
      if (pendingPricingAction.type === "edit") {
        setActiveModalSection(pendingPricingAction.section);
      } else if (pendingPricingAction.type === "toggle") {
        await executeQuickToggle(pendingPricingAction.section.id);
      }
    } finally {
      setIsSavingConfirm(false);
      setPendingPricingAction(null);
    }
  }, [pendingPricingAction, executeQuickToggle]);

  const recruiterCards = useMemo(
    () =>
      Object.values(pricingData).filter(
        (item) => item.section === "recruiter"
      ),
    [pricingData]
  );

  const candidateCards = useMemo(
    () =>
      Object.values(pricingData).filter(
        (item) => item.section === "candidate"
      ),
    [pricingData]
  );

  const landingCards = useMemo(
    () =>
      Object.values(pricingData).filter(
        (item) => item.section === "landing"
      ),
    [pricingData]
  );

  if (loading) {
    return (
      <div className="py-10 text-center text-sm text-slate-500">
        Loading pricing settings...
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 font-['Inter',sans-serif] max-w-7xl mx-auto">
      {recruiterCards.length > 0 && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-800">
              Recruiter pricing
            </h2>
            <span className="text-xs font-light text-slate-400">
              {recruiterCards.length}{" "}
              {recruiterCards.length === 1 ? "section" : "sections"}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {recruiterCards.map((card) => (
              <PricingCard
                key={card.id}
                data={card}
                onEdit={handleEdit}
                onToggle={handleQuickToggle}
              />
            ))}
          </div>
        </div>
      )}

      {candidateCards.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-800">
              Candidate programs & services
            </h2>
            <span className="text-xs font-light text-slate-400">
              {candidateCards.length}{" "}
              {candidateCards.length === 1 ? "section" : "sections"}
            </span>
          </div>

          <div className="space-y-3.5">
            {candidateCards.map((card) => (
              <PricingCard
                key={card.id}
                data={card}
                onEdit={handleEdit}
                onToggle={handleQuickToggle}
              />
            ))}
          </div>
        </div>
      )}

      {landingCards.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-semibold text-slate-800">
              Homepage sections
            </h2>
            <span className="text-xs font-light text-slate-400">
              {landingCards.length}{" "}
              {landingCards.length === 1 ? "section" : "sections"}
            </span>
          </div>

          <div className="space-y-3.5">
            {landingCards.map((card) => (
              <PricingCard
                key={card.id}
                data={card}
                onEdit={handleEdit}
                onToggle={handleQuickToggle}
              />
            ))}
          </div>
        </div>
      )}

      {activeModalSection && (
        <EditPricingModal
          section={activeModalSection}
          isOpen={Boolean(activeModalSection)}
          onClose={handleCloseModal}
          onSave={handleSaveSection}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(pendingPricingAction)}
        onClose={() => setPendingPricingAction(null)}
        onConfirm={handleConfirmPricingAction}
        isLoading={isSavingConfirm}
        variant={
          pendingPricingAction?.type === "toggle" &&
            pendingPricingAction?.section?.isAvailable
            ? "warning"
            : "primary"
        }
        title={
          pendingPricingAction?.type === "toggle"
            ? pendingPricingAction?.section?.isAvailable
              ? `Disable ${pendingPricingAction?.section?.title || "Service"}`
              : `Enable ${pendingPricingAction?.section?.title || "Service"}`
            : `Edit ${pendingPricingAction?.section?.title || "Pricing"}`
        }
        message={
          pendingPricingAction?.type === "toggle"
            ? `Are you sure you want to mark ${pendingPricingAction?.section?.title} as ${pendingPricingAction?.section?.isAvailable ? "Disabled" : "Active"
            }?`
            : `Are you sure you want to edit ${pendingPricingAction?.section?.title || "these"} settings?`
        }
        confirmLabel={
          pendingPricingAction?.type === "toggle"
            ? pendingPricingAction?.section?.isAvailable
              ? "Disable"
              : "Enable"
            : "Yes, Edit"
        }
      />
    </div>
  );
}
