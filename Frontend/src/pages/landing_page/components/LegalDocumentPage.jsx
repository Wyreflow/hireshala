/**
 * Reusable mailto link styled consistently across public legal pages.
 */
export function LegalMailLink({ email }) {
  return (
    <a
      href={`mailto:${email}`}
      className="font-medium text-[#0046BD] underline decoration-[#0046BD]/30 underline-offset-2 transition hover:text-[#003399] hover:decoration-[#003399]"
    >
      {email}
    </a>
  );
}

/**
 * Shared layout shell for static public legal pages (Privacy Policy, Terms, Grievance Redressal).
 */
export default function LegalDocumentPage({
  title,
  lastUpdated,
  metaRows,
  intro,
  sections = [],
  footer,
}) {
  return (
    <main className="min-h-screen bg-[#F5F8FC] pb-16">
      {/* Top Document Hero */}
      <div className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12">
          <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50/80 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0046BD]">
            HireShala Legal
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {title}
          </h1>
          {lastUpdated && !metaRows && (
            <p className="mt-2 text-sm font-medium text-slate-500">
              Last updated: {lastUpdated}
            </p>
          )}

          {Array.isArray(metaRows) && metaRows.length > 0 && (
            <div className="mt-6 overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/50">
              <table className="w-full text-left text-sm">
                <tbody className="divide-y divide-slate-200/80">
                  {metaRows.map((row) => (
                    <tr key={row.label}>
                      <th className="w-36 bg-slate-100/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-600 sm:w-48">
                        {row.label}
                      </th>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{row.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {intro && (
            <div className="mt-6 rounded-xl border border-[#DCE7F5] bg-[#F8FAFF] px-4 py-3.5 text-sm leading-7 text-slate-700 sm:px-5 sm:text-[15px]">
              {intro}
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6 sm:pt-10">
        <article className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-9">
          <div className="divide-y divide-slate-100">
            {sections.map((section, idx) => {
              const ListTag = section.listType === "ol" ? "ol" : "ul";
              const listClass = section.listType === "ol" ? "list-decimal" : "list-disc";

              return (
                <section
                  key={section.heading}
                  className={`${idx === 0 ? "pb-7" : "py-7"} ${idx === sections.length - 1 ? "pb-0" : ""}`}
                >
                  <h2 className="mb-3 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                    {section.heading}
                  </h2>
                  {Array.isArray(section.paragraphs) ? (
                    <div className="space-y-3 text-[15px] leading-7 text-slate-600">
                      {section.paragraphs.map((paragraph, pIdx) => (
                        <p key={pIdx}>{paragraph}</p>
                      ))}
                    </div>
                  ) : section.items ? (
                    <ListTag className={`${listClass} space-y-2 pl-5 text-[15px] leading-7 text-slate-600`}>
                      {section.items.map((item, itemIdx) => (
                        <li key={itemIdx}>{item}</li>
                      ))}
                    </ListTag>
                  ) : (
                    <p className="text-[15px] leading-7 text-slate-600">{section.body}</p>
                  )}
                </section>
              );
            })}
          </div>

          {footer && (
            <div className="mt-10 rounded-xl border border-slate-200/80 bg-slate-50/70 px-5 py-6 text-center">
              {footer}
            </div>
          )}
        </article>
      </div>
    </main>
  );
}
