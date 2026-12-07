import { Rocket } from "lucide-react";
import ProfilesManager from "../InternshipProfiles/ProfilesManager";
import {
  getLaunchpadProfiles,
  createLaunchpadProfile,
  updateLaunchpadProfile,
  deleteLaunchpadProfile,
} from "../../../services/admin/launchpad-profiles";

const api = {
  list: getLaunchpadProfiles,
  create: createLaunchpadProfile,
  update: updateLaunchpadProfile,
  remove: deleteLaunchpadProfile,
};

const config = {
  icon: Rocket,
  title: "Corporate Launchpad Profiles",
  totalLabel: "Total Corporate Profiles",
  subtitle: "Create the profiles candidates choose from when they register for the Corporate Launchpad.",
  audience: "Candidates",
  keepNote: "Registrations that already chose it keep their saved profile.",
  namePlaceholder: "e.g. Full-Stack Software Engineer",
  locationPlaceholder: "e.g. Hybrid, On-site | Bengaluru, Pune, Hyderabad",
};

export default function CorporateLaunchpadProfiles() {
  return <ProfilesManager api={api} config={config} />;
}
