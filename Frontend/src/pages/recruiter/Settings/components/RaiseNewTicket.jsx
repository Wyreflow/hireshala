import  { useState } from "react";
import { Send } from "lucide-react";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { createTicket } from "../../../../services/candidate/recruiter-support-tickets";
import Select from "../../../../components/Common_ui/Select/Select";

import SupportRequestSuccess from "./SupportRequestSuccess";

const ticketSchema = z.object({
  category: z.string().min(1, "Please select a category"),

  subject: z
    .string()
    .trim()
    .min(5, "Subject must be at least 5 characters")
    .max(150, "Subject must not exceed 150 characters"),

 description: z
  .string()
  .trim()
  .min(10, "Description must be at least 10 characters")
  .max(2000, "Description must not exceed 2000 characters"),
});

const CATEGORIES = [
  {
    label: "Job Posting Issue",
    value: "JOB_POSTING",
  },
  {
    label: "Candidate Screening Issue",
    value: "CANDIDATE_SCREENING",
  },
  {
    label: "Profile Verification Issue",
    value: "PROFILE_VERIFICATION",
  },
  {
    label: "Other",
    value: "OTHER",
  },
];

const RaiseNewTicket = ({ onTicketCreated }) => {
  const [openSuccess, setOpenSuccess] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(ticketSchema),
    mode: "onBlur",
    defaultValues: {
      category: "",
      subject: "",
      description: "",
    },
  });

  const onSubmit = async (data) => {
  try {
    const payload = {
      category: data.category,
      subject: data.subject,
      description: data.description,
    };

    const response = await createTicket(payload);

    if (!response.success) {
      throw new Error(
        response.message || "Failed to create support ticket"
      );
    }

    const ticket = response.data.data;

    const ticketData = {
      ticketId:
        ticket?.ticketNumber ||
        ticket?.ticketId ||
        "N/A",

      category: ticket?.category || data.category,

      subject: ticket?.subject || data.subject,

      submittedOn: ticket?.createdAt
        ? new Date(ticket.createdAt).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          })
        : new Date().toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          }),

      email: ticket?.email || "",
      
    };
   
setSubmittedTicket(ticketData);
reset();
setOpenSuccess(true);
onTicketCreated?.();
  } catch (error) {
    console.error(
      "Failed to create support ticket:",
      error
    );
  }
};

  return (
    <>
      <section className="w-full">
      <div className="w-full max-w-[600px] rounded-xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
        <h2 className="mb-5 text-sm sm:text-base font-semibold text-slate-800">
          Raise New Ticket
        </h2>

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="w-full space-y-4"
        >
          {/* Category */}
          <div className="w-full">
            <Controller
              name="category"
              control={control}
              render={({ field }) => (
                <Select
                  label="Category Issue"
                  value={field.value}
                  onChange={(val) => field.onChange(val)}
                  options={CATEGORIES}
                  placeholder="Select a category"
                  error={errors.category?.message}
                />
              )}
            />
          </div>

          {/* Subject */}
          <div className="w-full">
            <label
              htmlFor="subject"
              className="mb-1.5 block text-xs sm:text-sm font-medium text-slate-700"
            >
              Subject Summary
            </label>

            <input
              id="subject"
              type="text"
              placeholder="e.g. Screening filter bug on CGPA inputs"
              {...register("subject")}
              aria-invalid={Boolean(errors.subject)}
              aria-describedby={
                errors.subject ? "subject-error" : undefined
              }
              className={`h-10 w-full rounded-lg border bg-white px-3.5 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 ${
                errors.subject
                  ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-100"
                  : "border-slate-200/90 focus:border-blue-500 focus:ring-1 focus:ring-blue-100"
              }`}
            />

            {errors.subject && (
              <p
                id="subject-error"
                role="alert"
                className="mt-1 text-xs font-medium text-red-600"
              >
                {errors.subject.message}
              </p>
            )}
          </div>

          {/* Description */}
          <div className="w-full">
            <label
              htmlFor="description"
              className="mb-1.5 block text-xs sm:text-sm font-medium text-slate-700"
            >
              Detailed Issue Description
            </label>

            <textarea
  id="description"
  rows={4}
  placeholder={"Describe logs or candidate IDs affected..."}
  {...register("description")}
  aria-invalid={Boolean(errors.description)}
  aria-describedby={
    errors.description ? "description-error" : undefined
  }
  className={`min-h-[100px] w-full resize-y rounded-lg border bg-white px-3.5 py-2.5 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 ${
    errors.description
      ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-100"
      : "border-slate-200/90 focus:border-blue-500 focus:ring-1 focus:ring-blue-100"
  }`}
></textarea>

{errors.description && (
  <p
    id="description-error"
    role="alert"
    className="mt-1 text-xs font-medium text-red-600"
  >
    {errors.description.message}
  </p>
)}

          </div>

          {/* Submit */}
          <div className="pt-2 flex justify-start">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 h-9 text-xs sm:text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              <Send size={15} aria-hidden="true" />

              {isSubmitting
                ? "Submitting..."
                : "Submit Support Request"}
            </button>
          </div>
        </form>
      </div>
      
      </section>

      {/* Success Modal */}
      {openSuccess && (
        <SupportRequestSuccess
          ticket={submittedTicket}
          onClose={() => setOpenSuccess(false)}
        />
      )}
    </>
  );
};

export default RaiseNewTicket;