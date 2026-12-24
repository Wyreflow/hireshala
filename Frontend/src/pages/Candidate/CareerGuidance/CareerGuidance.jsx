import { useState, useEffect, useCallback, useRef } from "react";
import toast from "react-hot-toast";
import MentorshipSpotlight from "./Components/MentorshipSpotlight";
import CareerSupportPlanCards from "./Components/CareerSupportPlanCards";
import { buildDynamicPlans } from "./Components/careerSupportPlans";
import CareerSupportDetails from "./Components/CareerSupportDetails";
import CareerSupportEnrollBanner from "./Components/CareerSupportEnrollBanner";
import CareerSupportDashboard from "./CareerSupportDashboard";
import {
  getCareerGuidancePlans,
  getMyBooking,
  getCareerDashboardData,
} from "../../../services/candidate/careerGuidanceApi";
import { subscribeToPricingUpdates } from "../../../hooks/useProgramPricing";

const pickDefaultPlan = (plans) =>
  plans.find((plan) => plan.planId === "oneYear") || plans[0] || null;

const CareerGuidance = () => {
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [plans, setPlans] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let isMounted = true;
    const loadCareerSupport = async () => {
      setIsLoading(true);
      setLoadError("");

      try {
        const [plansResponse, bookingResponse, dashboardResponse] =
          await Promise.all([
            getCareerGuidancePlans(),
            getMyBooking(),
            getCareerDashboardData(),
          ]);

        if (!plansResponse.success) {
          throw new Error(
            plansResponse.message || "Could not load Career Support plans.",
          );
        }
        if (!bookingResponse.success) {
          throw new Error(
            bookingResponse.message || "Could not verify your enrollment.",
          );
        }
        if (!dashboardResponse.success) {
          throw new Error(
            dashboardResponse.message ||
              "Could not verify your Career Support plan.",
          );
        }

        const apiPlans = plansResponse.data?.data;
        if (!Array.isArray(apiPlans)) {
          throw new TypeError(
            "The server returned an invalid Career Support plan list.",
          );
        }

        const dynamicPlans = buildDynamicPlans(apiPlans);
        const booking = bookingResponse.data?.data;
        const dashboard = dashboardResponse.data?.data;
        const isPaid = booking?.paymentStatus === "SUCCESS";
        const isPlanActive = dashboard?.plan?.isActive === true;

        if (!isMounted) return;
        setPlans(dynamicPlans);
        setSelectedPlan(pickDefaultPlan(dynamicPlans));
        setIsEnrolled(isPaid && isPlanActive);
      } catch (error) {
        console.error("Failed to load Career Support:", error);
        if (isMounted) {
          setLoadError(
            error.message || "Could not load Career Support. Please try again.",
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void loadCareerSupport();

    return () => {
      isMounted = false;
    };
  }, [reloadCount]);

  // Re-reads the plans only. The candidate keeps their selected plan, which now shows
  // its latest price, and the list follows plans the admin switches on or off.
  const refreshPlans = useCallback(async () => {
    try {
      const response = await getCareerGuidancePlans();
      const apiPlans = response.data?.data;
      if (!response.success || !Array.isArray(apiPlans)) return; // keep what is on screen

      const nextPlans = buildDynamicPlans(apiPlans);
      setPlans(nextPlans);
      setSelectedPlan(
        (current) =>
          nextPlans.find((plan) => plan.planId === current?.planId) ||
          pickDefaultPlan(nextPlans),
      );
    } catch (error) {
      console.error("Could not refresh Career Support plans:", error);
    }
  }, []);

  // While the plans are on screen, keep their prices up to date.
  const showsPlans = !isEnrolled && !isLoading && !loadError;
  useEffect(() => {
    if (!showsPlans) return undefined;
    return subscribeToPricingUpdates(() => void refreshPlans());
  }, [showsPlans, refreshPlans]);

  // Tell the candidate when the plan they are looking at changes price.
  const quotedPlan = useRef(null);
  useEffect(() => {
    const previous = quotedPlan.current;
    if (
      previous &&
      selectedPlan &&
      previous.planId === selectedPlan.planId &&
      previous.amount !== selectedPlan.priceAmount
    ) {
      toast(`The price of ${selectedPlan.name} is now ${selectedPlan.price}.`);
    }
    quotedPlan.current = selectedPlan
      ? { planId: selectedPlan.planId, amount: selectedPlan.priceAmount }
      : null;
  }, [selectedPlan]);

  if (isEnrolled) {
    return <CareerSupportDashboard />;
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        Loading Career Support plans...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto my-12 max-w-xl rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700">{loadError}</p>
        <button
          type="button"
          onClick={() => setReloadCount((count) => count + 1)}
          className="mt-4 rounded-lg bg-[#012C95] px-4 py-2 text-sm font-semibold text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  if (plans.length === 0) {
    return (
      <div className="mx-auto my-12 max-w-xl rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
        Career Support plans are currently unavailable. Please check back later.
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-[#F8FAFD]">

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 space-y-5 overflow-x-hidden bg-[#F8FAFD] p-4 sm:p-6">

          <MentorshipSpotlight />


          <CareerSupportPlanCards
            plans={plans}
            selectedPlan={selectedPlan}
            onSelectPlan={setSelectedPlan}
          />


          <CareerSupportDetails selectedPlan={selectedPlan} />


          {selectedPlan && (
            <CareerSupportEnrollBanner
              plans={plans}
              selectedPlan={selectedPlan}
              onSelectPlan={setSelectedPlan}
              onEnrollSuccess={() => setReloadCount((count) => count + 1)}
              onPriceChanged={refreshPlans}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default CareerGuidance;