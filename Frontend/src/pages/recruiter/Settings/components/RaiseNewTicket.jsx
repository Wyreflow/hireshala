import { useState } from "react";
import { Send, MessageSquarePlus } from "lucide-react";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { createTicket } from "../../../../services/candidate/recruiter-support-tickets";
import Select from "../../../../components/Common_ui/Select/Select";

import SupportRequestSuccess from "./SupportRequestSuccess";

const ticketSchema = z
  .object({
    category: z.string().min(1, "Please select a category"),

    customCategory: z
      .string()
      .trim()
      .max(100, "Custom category must not exceed 100 characters")
      .optional(),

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
  })
  .superRefine((data, ctx) => {
    if (
      data.category === "OTHER" &&
      (!data.customCategory || data.customCategory.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please specify your issue category (at least 2 characters)",
        path: ["customCategory"],
      });
    }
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

const RaiseNewTicket = ({
  onTicketCreated,
  showSuccessModal = true,
  embedded = false,
  onCancel,
}) => {
  const [openSuccess, setOpenSuccess] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [descriptionLength, setDescriptionLength] = useState(0);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    clearErrors,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(ticketSchema),
    mode: "onBlur",
    defaultValues: {
      category: "",
      customCategory: "",
      subject: "",
      description: "",
    },
  });

  const onSubmit = async (data) => {
  try {
    const trimmedCustomCategory =
      data.category === "OTHER" ? (data.customCategory || "").trim() : "";

    const payload = {
      category: data.category,
      ...(trimmedCustomCategory ? { customCategory: trimmedCustomCategory } : {}),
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

      category:
        ticket?.customCategory ||
        trimmedCustomCategory ||
        ticket?.category ||
        data.category,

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

      email: ticket?.email || ticket?.recruiterEmail || "",
      
    };
   
reset();
setSelectedCategory("");
setDescriptionLength(0);
if (showSuccessModal) {
  setSubmittedTicket(ticketData);
  setOpenSuccess(true);
}
onTicketCreated?.(ticket, data, ticketData);
  } catch (error) {
    console.error(
      "Failed to create support ticket:",
      error
    );
  }
};

  const formContent = (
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
              onChange={(val) => {
                field.onChange(val);
                setSelectedCategory(val);
                if (val !== "OTHER") {
                  setValue("customCategory", "");
                  clearErrors("customCategory");
                }
              }}
              options={CATEGORIES}
              placeholder="Select a category"
              error={errors.category?.message}
            />
          )}
        />
      </div>

      {/* Custom Category when Other is selected */}
      {selectedCategory === "OTHER" && (
        <div className="w-full">
          <label
            htmlFor="customCategory"
            className="mb-1.5 block text-xs sm:text-sm font-semibold text-slate-700"
          >
            Specify Category
          </label>

          <input
            id="customCategory"
            type="text"
            placeholder="e.g. Billing & Invoice, Account Access, API Issue"
            {...register("customCategory")}
            aria-invalid={Boolean(errors.customCategory)}
            aria-describedby={
              errors.customCategory ? "custom-category-error" : undefined
            }
            className={`h-10 w-full rounded-lg border bg-white px-3.5 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 ${
              errors.customCategory
                ? "border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100"
                : "border-slate-200/90 focus:border-[#1D61E7] focus:ring-2 focus:ring-blue-500/15"
            }`}
          />

          {errors.customCategory && (
            <p
              id="custom-category-error"
              role="alert"
              className="mt-1 text-xs font-medium text-red-600"
            >
              {errors.customCategory.message}
            </p>
          )}
        </div>
      )}

      {/* Subject */}
      <div className="w-full">
        <label
          htmlFor="subject"
          className="mb-1.5 block text-xs sm:text-sm font-semibold text-slate-700"
        >
          Subject Summary
        </label>

        <input
          id="subject"
          type="text"
          placeholder="e.g. Screening filter bug on CGPA inputs"
          {...register("subject")}
          aria-invalid={Boolean(errors.subject)}
          aria-describedby={errors.subject ? "subject-error" : undefined}
          className={`h-10 w-full rounded-lg border bg-white px-3.5 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 ${
            errors.subject
              ? "border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100"
              : "border-slate-200/90 focus:border-[#1D61E7] focus:ring-2 focus:ring-blue-500/15"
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
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor="description"
            className="block text-xs sm:text-sm font-semibold text-slate-700"
          >
            Detailed Issue Description
          </label>
          <span className="text-[11px] font-medium text-slate-400 tabular-nums">
            {descriptionLength} / 2000
          </span>
        </div>

        <textarea
          id="description"
          rows={4}
          placeholder="Describe logs or candidate IDs affected..."
          {...register("description", {
            onChange: (e) => setDescriptionLength(e.target.value.length),
          })}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={
            errors.description ? "description-error" : undefined
          }
          className={`min-h-[110px] w-full resize-y rounded-lg border bg-white px-3.5 py-2.5 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 ${
            errors.description
              ? "border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100"
              : "border-slate-200/90 focus:border-[#1D61E7] focus:ring-2 focus:ring-blue-500/15"
          }`}
        />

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

      {/* Footer Actions */}
      <div
        className={`pt-3 flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 ${
          embedded
            ? "border-t border-slate-200/80 justify-end"
            : "justify-start"
        }`}
      >
        {embedded && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            Cancel
          </button>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#003996] hover:bg-[#002D78] px-5 h-9 text-xs sm:text-sm font-semibold text-white transition-colors shadow-xs disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          <Send size={14} aria-hidden="true" />
          {isSubmitting ? "Submitting..." : "Submit Support Request"}
        </button>
      </div>
    </form>
  );

  return (
    <>
      {embedded ? (
        formContent
      ) : (
        <section className="w-full">
          <div className="w-full max-w-[600px] rounded-xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
            <div className="mb-5 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#003996] to-[#1D61E7] text-white shadow-xs flex items-center justify-center shrink-0">
                <MessageSquarePlus size={16} />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Raise New Ticket
                </h2>
                <p className="text-xs text-slate-500">
                  Share issue details for faster assistance.
                </p>
              </div>
            </div>
            {formContent}
          </div>
        </section>
      )}

      {/* Success Modal */}
      {showSuccessModal && openSuccess && (
        <SupportRequestSuccess
          ticket={submittedTicket}
          onClose={() => setOpenSuccess(false)}
        />
      )}
    </>
  );
};

export default RaiseNewTicket;