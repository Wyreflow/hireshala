import { Suspense } from "react";
import Loader from "./Loader/Loader";

export function withFullscreenSuspense(element) {
  return <Suspense fallback={<Loader fullscreen />}>{element}</Suspense>;
}
