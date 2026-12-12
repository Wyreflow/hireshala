import { useState } from "react";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import TalkToHiringTeamModal from "./TalkToHiringTeamModal";

const FeatureList = ({ items, listClassName, iconClassName }) => {
  return (
    <ul className={listClassName}>
      {items.map((item) => (
        <li key={item} className="flex items-center">
          <CheckCircle2
            className={`mr-2.5 h-4 w-4 flex-shrink-0 ${iconClassName}`}
          />
          {item}
        </li>
      ))}
    </ul>
  );
};

const ForCompanies = () => {
  const navigate = useNavigate();
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <div className="mt-12 bg-slate-50 px-4 font-inter sm:px-6 lg:px-6">
      <section className="mx-auto max-w-7xl">
        {/* Section Header */}
        <div className="mb-8">
          <span className="text-sm sm:text-base font-bold uppercase tracking-wider text-blue-600 font-inter">
            For Companies
          </span>

          <h2 className="mt-1 text-xl md:text-3xl font-extrabold text-slate-900 font-inter">
            Choose how you want to hire.
          </h2>

          <p className="mt-1 text-slate-600 font-inter">
            Choose the hiring option that works best for your business.
          </p>
        </div>

        {/* Hiring Options */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Card 1 — Post Jobs Yourself */}
          <div className="relative flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-8 shadow-sm">
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600">
                  01
                </span>

                <span className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white">
                  FREE
                </span>
              </div>

              <h3 className="mt-4 text-2xl font-bold text-slate-900">
                Post jobs yourself
              </h3>

              <p className="mt-1 text-sm text-slate-600">
              Post jobs and internships for free on Hireshala and manage your hiring process directly.
              </p>

              <FeatureList
                items={[
                  "Post Jobs and Internships for Free",
                  "Receive Applications from Interested Candidates",
                  "Review Applications and Shortlist Candidates",
                  "Coordinate interviews and make hiring decisions yourself.",
                ]}
                listClassName="mt-6 space-y-3 text-sm text-slate-700"
                iconClassName="text-emerald-500"
              />
            </div>

            <div className="mt-8">
              <button
                type="button"
                onClick={() => navigate("/recruiter-login")}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 font-medium text-white transition duration-200 hover:bg-blue-700 sm:w-auto"
              >
                <span>Post a Job Free</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Card 2 — Managed Hiring */}
          <div className="relative flex flex-col justify-between rounded-2xl bg-[#00143D] p-8 text-white shadow-md">
            <div>
              <div className="flex items-start justify-between gap-4">
                <span className="rounded-md bg-blue-900/60 px-2.5 py-1 text-xs font-semibold text-blue-300">
                  02
                </span>

                <span className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white">
                  Managed Hiring
                </span>
              </div>

              <h3 className="mt-4 text-2xl font-bold text-white">
                Let Hireshala hire for you
              </h3>

              <p className="mt-1 text-sm text-slate-300">
                Get end-to-end hiring support from our team. We handle
                screening, shortlisting, interviews and joining.
              </p>

              <FeatureList
                items={[
                  "Candidate screening & shortlisting",
                  "Interview scheduling & coordination",
                  "Candidate selection support",
                  "Offer & joining assistance",
                ]}
                listClassName="mt-6 space-y-3 text-sm text-slate-200"
                iconClassName="text-emerald-400"
              />
            </div>

            <div className="mt-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="flex items-center cursor-pointer justify-center gap-2 rounded-xl bg-white px-6 py-3 font-medium text-slate-900 transition duration-200 hover:bg-slate-100"
                >
                  <span>Talk to Hiring Team</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <span className="text-xs leading-relaxed text-slate-400">
                  12% employer success fee*
                  <br />
                  *Subject to the service agreement and agreed terms.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Modal */}
      <TalkToHiringTeamModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
};

export default ForCompanies;