import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import Loader from "./Loader/Loader";

export function FullscreenSuspenseOutlet() {
  return (
    <Suspense fallback={<Loader fullscreen />}>
      <Outlet />
    </Suspense>
  );
}

export default function SuspenseOutlet({
  context,
  className = "flex h-full min-h-[350px] w-full items-center justify-center",
}) {
  return (
    <Suspense
      fallback={
        <div className={className}>
          <Loader />
        </div>
      }
    >
      <Outlet context={context} />
    </Suspense>
  );
}
