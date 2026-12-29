import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "../components/layout/Navbar/Navbar";
import Footer from "../components/layout/Footer/Footer";
import SuspenseOutlet from "../components/Common_ui/SuspenseOutlet";
import { trackPreLoginPublicVisit } from "../services/publicVisitTracker";

export default function PublicLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    trackPreLoginPublicVisit(pathname);
  }, [pathname]);

  return (
    <div className="flex flex-col min-h-screen min-h-dvh overflow-x-clip overscroll-none">
      <Navbar />

      <main className="grow pt-0 bg-[#F5F9FD]">
        <SuspenseOutlet className="flex min-h-[60vh] w-full items-center justify-center" />
      </main>

      <Footer />
    </div>
  );
}
