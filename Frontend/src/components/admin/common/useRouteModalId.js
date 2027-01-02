import { createContext, useCallback, useContext, useState } from "react";
import { useParams } from "react-router-dom";

export const AdminNavigationContext = createContext(null);

const resolveAdminBasePath = (explicitBasePath) => {
  if (explicitBasePath) {
    return String(explicitBasePath).replace(/^\/+|\/+$/g, "");
  }
  if (typeof window !== "undefined") {
    const match = window.location.pathname.match(/^\/admin\/([^/]+)/);
    if (match?.[1]) return match[1];
  }
  return "";
};

/**
 * Syncs an Admin modal/detail view with the current URL (`/:id`).
 * Uses React Router navigation when inside AdminLayout and safely falls back
 * to local state in isolated unit tests rendered without a Router.
 */
export function useRouteModalId(basePath) {
  const navigate = useContext(AdminNavigationContext);
  const params = useParams();
  const [localId, setLocalId] = useState(null);

  const routeId = navigate ? (params?.id ?? null) : localId;

  const openRouteId = useCallback(
    (id) => {
      if (id == null || id === "") return;
      const resolvedBase = resolveAdminBasePath(basePath);
      const encoded = encodeURIComponent(String(id));
      if (navigate && resolvedBase) {
        navigate(`/admin/${resolvedBase}/${encoded}`);
      } else {
        setLocalId(String(id));
      }
    },
    [navigate, basePath]
  );

  const closeRouteId = useCallback(() => {
    const resolvedBase = resolveAdminBasePath(basePath);
    if (navigate && resolvedBase) {
      navigate(`/admin/${resolvedBase}`);
    } else {
      setLocalId(null);
    }
  }, [navigate, basePath]);

  return { routeId, openRouteId, closeRouteId };
}
