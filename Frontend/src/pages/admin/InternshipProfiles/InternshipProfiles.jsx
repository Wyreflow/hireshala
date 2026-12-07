import { Briefcase } from "lucide-react";
import ProfilesManager from "./ProfilesManager";
import {
  getInternshipProfiles,
  createInternshipProfile,
  updateInternshipProfile,
  deleteInternshipProfile,
} from "../../../services/admin/internship-profiles";

const api = {
  list: getInternshipProfiles,
  create: createInternshipProfile,
  update: updateInternshipProfile,
  remove: deleteInternshipProfile,
};

const config = {
  icon: Briefcase,
  title: "Internship Profiles",
  totalLabel: "Total Internship Profiles",
  subtitle: "Create the profiles students choose from when they enroll in the Internship Program.",
  audience: "Students",
  keepNote: "Enrollments that already chose it keep their saved role.",
  namePlaceholder: "e.g. Full-Stack Web Development",
  locationPlaceholder: "e.g. Remote / Hybrid | Pan India",
};

export default function InternshipProfiles() {
  return <ProfilesManager api={api} config={config} />;
}
