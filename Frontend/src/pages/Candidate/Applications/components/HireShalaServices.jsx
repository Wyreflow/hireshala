import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { User, Briefcase, Building2, ArrowRight } from "lucide-react";
import useProgramPricing from "../../../../hooks/useProgramPricing";
import { resolveInternshipPriceDisplay } from "../../../../utils/internshipPricing";
import ProgramDisabledModal from "../../../../components/ProgramDisabledModal";
import { getCareerDashboardData } from "../../../../services/candidate/careerGuidanceApi";
import apiClient from "../../../../utils/api";

const getActiveCareerSupportPlan = async () => {
  const response = await getCareerDashboardData();
  if (!response.success) {
    throw new Error(
      response.message || "Could not verify Career Support enrollment.",
    );
  }

  const plan = response.data?.data?.plan;
  return plan?.isActive === true ? plan : null;
};

const getInternshipEnrollmentStatus = async () => {
  const response = await apiClient.get(
    "/premium/internship-program/payment/quote",
  );
  return response?.data?.data?.alreadyPaid;
};

const cacheInternshipEnrollment = (isEnrolled) => {
  try {
    if (isEnrolled) {
      localStorage.setItem("internshipProgramEnrolled", "true");
      return;
    }

    localStorage.removeItem("internshipProgramEnrolled");
    localStorage.removeItem("internshipEnrollment");
  } catch (error) {
    console.error("Could not update cached internship enrollment:", error);
  }
};

const isProgramAvailable = (program) => program?.isActive !== false;

const getDisabledDescription = (program, defaultDescription) =>
  program?.disabledDescription || defaultDescription;

const buildCareerSupportService = ({
  isEnrolled,
  plan,
  startingPrice,
  program,
}) => {
  let priceText = startingPrice;
  if (isEnrolled) {
    priceText = plan?.amount ? `${plan.amount} · Active Plan` : "Active Plan";
  }

  return {
    id: "career-support",
    key: "CAREER_SUPPORT",
    title: "Career Support",
    description:
      "Get personalized support to help you find the right job or internship and grow your career.",
    badge: isEnrolled ? "Enrolled" : "Not Enrolled",
    badgeColor: isEnrolled
      ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-semibold"
      : "bg-[#F1F5F9] text-[#64748B]",
    priceText,
    buttonText: isEnrolled ? "Dashboard" : "Enroll Now",
    link: "/student/career-support",
    Icon: User,
    isAvailable: isProgramAvailable(program),
    disabledDescription: getDisabledDescription(
      program,
      "Career Support plans are currently unavailable for new enrollments.",
    ),
  };
};

const buildInternshipService = ({ isEnrolled, program, price }) => ({
  id: "internship-program",
  key: "INTERNSHIP_PROGRAM",
  title: program?.name || "Internship Program",
  description:
    program?.description ||
    "Build practical experience with internship selection and support.",
  badge: isEnrolled ? "Enrolled" : "Not Enrolled",
  badgeColor: isEnrolled
    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-semibold"
    : "bg-[#F1F5F9] text-[#64748B]",
  priceText: isEnrolled ? "Active Enrollment" : price,
  buttonText: isEnrolled ? "Dashboard" : "Explore",
  link: isEnrolled
    ? "/student/go-premium/internship-program/enrolled"
    : "/student/go-premium/internship-program",
  Icon: Briefcase,
  isAvailable: isProgramAvailable(program),
  disabledDescription: getDisabledDescription(
    program,
    "Internship program applications are currently closed. New batches will open soon.",
  ),
});

const buildCorporateLaunchpadService = ({ program, price }) => ({
  id: "corporate-launchpad",
  key: "CAREER_LAUNCHPAD",
  title: program?.name || "Corporate Launchpad",
  description:
    program?.description ||
    "12-month program for practical skills, projects and corporate exposure.",
  badge: "Not Enrolled",
  priceText: price,
  buttonText: "Explore",
  link: "/student/go-premium/corporate-launchpad",
  Icon: Building2,
  isAvailable: isProgramAvailable(program),
  disabledDescription: getDisabledDescription(
    program,
    "Corporate Launchpad registrations are currently paused for this cohort.",
  ),
});

const handleServiceActionClick = (event, service, setDisabledModal) => {
  if (!service.isAvailable) {
    event.preventDefault();
    setDisabledModal({
      isOpen: true,
      programName: service.title,
      message: service.disabledDescription,
    });
  }
};

export default function HireshalaServices() {
  const { internshipProgram, corporateLaunchpad, careerSupport } =
    useProgramPricing();

  const [isCareerSupportEnrolled, setIsCareerSupportEnrolled] = useState(false);
  const [careerSupportPlan, setCareerSupportPlan] = useState(null);
  const [isInternshipEnrolled, setIsInternshipEnrolled] = useState(() => {
    try {
      return (
        localStorage.getItem("internshipProgramEnrolled") === "true" ||
        Boolean(localStorage.getItem("internshipEnrollment"))
      );
    } catch (error) {
      console.error("Could not read cached internship enrollment:", error);
      return false;
    }
  });

  useEffect(() => {
    let isMounted = true;
    getActiveCareerSupportPlan()
      .then((res) => {
        if (!isMounted) return;
        setCareerSupportPlan(res);
        setIsCareerSupportEnrolled(Boolean(res));
      })
      .catch((error) => {
        if (!isMounted) return;
        console.error("Could not verify Career Support enrollment:", error);
        setCareerSupportPlan(null);
        setIsCareerSupportEnrolled(false);
      });

    getInternshipEnrollmentStatus()
      .then((isEnrolled) => {
        if (!isMounted || typeof isEnrolled !== "boolean") return;
        setIsInternshipEnrolled(isEnrolled);
        cacheInternshipEnrollment(isEnrolled);
      })
      .catch((error) => {
        if (isMounted) {
          console.error("Could not verify internship enrollment:", error);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const [disabledModal, setDisabledModal] = useState({
    isOpen: false,
    programName: "",
    message: "",
  });

  const internshipPricingInfo = resolveInternshipPriceDisplay(internshipProgram);
  const internshipPrice =
    internshipPricingInfo.effectivePrice != null
      ? `₹${Number(internshipPricingInfo.effectivePrice).toLocaleString("en-IN")} Program Service Charge`
      : "₹10,000 Program Service Charge";

  const launchpadPrice =
    corporateLaunchpad?.price != null
      ? `₹${Number(corporateLaunchpad.price).toLocaleString("en-IN")} · ${corporateLaunchpad.programDuration || 12} Months`
      : "₹1,20,000 · 12 Months";

  const availableCareerSupportPrices = Object.values(
    careerSupport?.plans || {},
  )
    .filter((plan) => plan?.isAvailable !== false && Number.isFinite(Number(plan?.price)))
    .map((plan) => Number(plan.price));
  const careerSupportStartingPrice = availableCareerSupportPrices.length
    ? `Starting at ₹${Math.min(...availableCareerSupportPrices).toLocaleString("en-IN")}`
    : "Plans unavailable";

  const services = [
    buildCareerSupportService({
      isEnrolled: isCareerSupportEnrolled,
      plan: careerSupportPlan,
      startingPrice: careerSupportStartingPrice,
      program: careerSupport,
    }),
    buildInternshipService({
      isEnrolled: isInternshipEnrolled,
      program: internshipProgram,
      price: internshipPrice,
    }),
    buildCorporateLaunchpadService({
      program: corporateLaunchpad,
      price: launchpadPrice,
    }),
  ];

  return (
    <section className="w-full">
      {/* ======================================================
          SECTION HEADER
      ====================================================== */}
      <div className="mb-4 sm:mb-5">
        <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#0052CC]">
          Hireshala PROGRAMS
        </span>
        <h2 className="font-hanken text-xl font-bold leading-snug text-[#0F172A] sm:text-2xl">
          Hireshala Services
        </h2>
        <p className="font-hanken text-xs leading-relaxed text-[#64748B] sm:text-sm">
          Track your enrollment and service status
        </p>
      </div>

      {/* ======================================================
          SERVICES 3-CARD GRID
      ====================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
        {services.map((service) => {
          const { Icon } = service;

          return (
            <div
              key={service.id}
              className="h-full rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_4px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)] hover:border-slate-300 transition-all duration-200 flex flex-col justify-between"
            >
              {/* Card Top: Icon & Enrollment Badge */}
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#EEF4FF] text-[#0052CC] flex items-center justify-center shrink-0 border border-[#DCE8FE]">
                    <Icon className="w-4 h-4 stroke-[2]" />
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[9px] font-medium transition-colors ${
                      service.badgeColor || "bg-[#F1F5F9] text-[#64748B]"
                    }`}
                  >
                    {service.badge}
                  </span>
                </div>

                {/* Title & Description */}
                <h3 className="font-bold block truncate text-sm font-semibold tracking-wide text-slate-800 mt-4 tracking-tight">
                  {service.title}
                </h3>
                <p className="text-[11px] leading-tight text-slate-500 font-normal mt-1.5 leading-relaxed min-h-[42px]">
                  {service.description}
                </p>
              </div>

              {/* Card Bottom: Price Text & Solid Blue Action Button with Arrow Icon */}
              <div className="border-t border-[#F1F5F9] pt-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-[#64748B] truncate">
                    {service.priceText}
                  </span>
                </div>

                <Link
                  to={service.link}
                  onClick={(event) =>
                    handleServiceActionClick(event, service, setDisabledModal)
                  }
                  className="h-8 px-4 rounded-lg text-[10px] font-semibold bg-[#0052CC] hover:bg-[#0047B3] text-white shadow-2xs hover:shadow-xs active:scale-98 transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{service.isAvailable ? (service.buttonText || "Explore") : "Notice"}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      <ProgramDisabledModal
        isOpen={disabledModal.isOpen}
        onClose={() => setDisabledModal((prev) => ({ ...prev, isOpen: false }))}
        programName={disabledModal.programName}
        message={disabledModal.message}
      />
    </section>
  );
}
