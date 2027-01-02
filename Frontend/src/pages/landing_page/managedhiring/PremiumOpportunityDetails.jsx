import { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useLocation } from "react-router-dom";
import OpportunityDetailsLayout from "../../../components/layout/OpportunityDetailsLayout/OpportunityDetailsLayout";
import { getPublicJobById } from "../../../services/jobs/publicJobService";
import { getPublicInternshipById } from "../../../services/internship/publicInternshipService";
import { buildOpportunityObject, isDeadlineExpired } from "../../../utils/helper/opportunityFormatter";

export default function PremiumOpportunityDetails() {
  const params = useParams();
  const location = useLocation();

  const slug = params.slug || params.id;
  const pathLower = location.pathname.toLowerCase();
  const paramType = params.type;

  const initialType = useMemo(() => {
    if (paramType) return paramType.toLowerCase();
    if (pathLower.includes("/job")) return "job";
    if (pathLower.includes("/internship")) return "internship";
    if (location.state?.opportunity?.stipend) return "internship";
    if (location.state?.opportunity?.package) return "job";
    return "job";
  }, [paramType, pathLower, location.state]);

  const [resolvedType, setResolvedType] = useState(initialType);
  const [opportunityData, setOpportunityData] = useState(() => {
    const stateOpp = location.state?.opportunity || location.state?.jobData;
    if (stateOpp && !isDeadlineExpired(stateOpp)) {
      return buildOpportunityObject(stateOpp, slug, initialType);
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState(!opportunityData);
  const hasOpportunityRef = useRef(Boolean(opportunityData));

  useEffect(() => {
    hasOpportunityRef.current = Boolean(opportunityData);
  }, [opportunityData]);

  useEffect(() => {
    let isMounted = true;

    if (!slug) {
      void Promise.resolve().then(() => {
        if (isMounted) setIsLoading(false);
      });
      return () => {
        isMounted = false;
      };
    }

    const fetchDetails = async () => {
      try {
        const isIntern =
          paramType === "internship" ||
          pathLower.includes("/internship") ||
          resolvedType === "internship";

        if (isIntern) {
          const res = await getPublicInternshipById(slug);
          const item = res.data?.data?.data || res.data?.data?.internship || res.data?.data || res.data;
          if (isMounted && res.success && item && (item.title || item._id) && !isDeadlineExpired(item)) {
            setOpportunityData(buildOpportunityObject(item, slug, "internship"));
            setResolvedType("internship");
            return;
          }
        } else {
          const res = await getPublicJobById(slug);
          const item = res.data?.data?.data || res.data?.data?.job || res.data?.data || res.data;
          if (isMounted && res.success && item && (item.title || item._id) && !isDeadlineExpired(item)) {
            setOpportunityData(buildOpportunityObject(item, slug, "job"));
            setResolvedType("job");
            return;
          }
        }

        // Fallback: If not found by primary type, try the other type
        if (!isIntern) {
          const intRes = await getPublicInternshipById(slug);
          const item = intRes.data?.data?.data || intRes.data?.data?.internship || intRes.data?.data || intRes.data;
          if (isMounted && intRes.success && item && (item.title || item._id) && !isDeadlineExpired(item)) {
            setOpportunityData(buildOpportunityObject(item, slug, "internship"));
            setResolvedType("internship");
            return;
          }
        } else {
          const jobRes = await getPublicJobById(slug);
          const item = jobRes.data?.data?.data || jobRes.data?.data?.job || jobRes.data?.data || jobRes.data;
          if (isMounted && jobRes.success && item && (item.title || item._id) && !isDeadlineExpired(item)) {
            setOpportunityData(buildOpportunityObject(item, slug, "job"));
            setResolvedType("job");
            return;
          }
        }
      } catch (err) {
        if (isMounted && !hasOpportunityRef.current) {
          console.error("Error fetching premium opportunity details:", err);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void fetchDetails();

    return () => {
      isMounted = false;
    };
  }, [slug, paramType, pathLower, resolvedType]);

  const activeOpp = opportunityData && !isDeadlineExpired(opportunityData) ? opportunityData : null;

  return (
    <OpportunityDetailsLayout
      opportunity={activeOpp}
      type={resolvedType}
      isLoading={isLoading && !activeOpp}
    />
  );
}
