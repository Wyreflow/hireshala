import PRIVACY_SECTIONS from "./privacyPolicySections.json";

const LINK_CLASS = "text-[#1769e0] no-underline hover:underline";

const HERO_META = [
  "Effective Date: 19 December 2026",
  "Last Updated: 24 December 2026",
];

const CONTACT_DETAILS = [
  { label: "Company", value: "INFOOWL SOFTWARE AND INNOVATIONS PRIVATE LIMITED" },
  { label: "Brand", value: "Hireshala" },
  {
    label: "Website",
    href: "https://www.hireshala.com",
    text: "www.hireshala.com",
    external: true,
  },
  {
    label: "Support Email",
    href: "mailto:support@hireshala.com",
    text: "support@hireshala.com",
  },
  { label: "Grievance Contact", value: "Grievance Officer, Hireshala" },
  {
    label: "Grievance Email",
    href: "mailto:support@hireshala.com",
    text: "support@hireshala.com",
  },
];

function PolicyLink({ href, children, external = false }) {
  return (
    <a
      href={href}
      className={LINK_CLASS}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

function ContactBox() {
  return (
    <div className="mt-[15px] rounded-[9px] border border-[#e5eaf1] bg-[#f5f8fd] p-5">
      {CONTACT_DETAILS.map((row) => (
        <p key={row.label} className="mb-[7px] text-[14px] text-[#536176] last:mb-0">
          <strong className="font-semibold text-[#29374c]">{row.label}:</strong>{" "}
          {row.href ? (
            <PolicyLink href={row.href} external={row.external}>
              {row.text}
            </PolicyLink>
          ) : (
            row.value
          )}
        </p>
      ))}
    </div>
  );
}

function SectionBlock({ block }) {
  if (typeof block === "string") {
    return <p className="mb-[11px] text-[14px] text-[#536176]">{block}</p>;
  }

  if (Array.isArray(block.list)) {
    return (
      <ul className="mt-[10px] mb-[13px] list-disc pl-[22px]">
        {block.list.map((item) => {
          if (Array.isArray(item)) {
            const [label, text] = item;
            return (
              <li key={label} className="my-[6px] pl-[3px] text-[14px] text-[#536176]">
                <strong className="font-semibold text-[#29374c]">{label}:</strong>{" "}
                {text}
              </li>
            );
          }

          return (
            <li key={item} className="my-[6px] pl-[3px] text-[14px] text-[#536176]">
              {item}
            </li>
          );
        })}
      </ul>
    );
  }

  if (Array.isArray(block.parts)) {
    return (
      <p className="mb-[11px] text-[14px] text-[#536176]">
        {block.parts.map((part, idx) =>
          typeof part === "string" ? (
            part
          ) : (
            <strong key={`${part.bold}-${idx}`} className="font-semibold text-[#29374c]">
              {part.bold}
            </strong>
          )
        )}
      </p>
    );
  }

  if (block.linkPrefix) {
    return (
      <p className="mb-[11px] text-[14px] text-[#536176]">
        {block.linkPrefix}{" "}
        <PolicyLink href={block.href} external>
          {block.text}
        </PolicyLink>
      </p>
    );
  }

  if (block.contactBox) {
    return <ContactBox />;
  }

  return (
    <p className="mt-[15px] mb-[11px] text-[14px] text-[#536176]">
      {block.note}
    </p>
  );
}

export default function PrivacyPolicy() {
  return (
    <div className="bg-[#f5f8fc] text-[#202b3c] leading-[1.7] [scroll-behavior:smooth]">
      <section
        className="px-[7%] pt-[58px] pb-[55px] text-white max-[800px]:py-[42px]"
        style={{ background: "linear-gradient(120deg, #1052b5, #2479ec)" }}
      >
        <div className="mx-auto max-w-[1200px]">
          <span className="mb-[17px] inline-block rounded-[20px] border border-white/25 bg-white/15 px-3 py-[5px] text-[12px] font-bold tracking-[0.5px]">
            LEGAL &amp; POLICIES
          </span>
          <h1 className="mb-[13px] text-[clamp(30px,5vw,43px)] font-bold leading-[1.2] tracking-[-1px]">
            Privacy Policy
          </h1>
          <p className="max-w-[680px] text-[15px] text-[#e7efff]">
            Your privacy matters to us. This policy explains how Hireshala
            collects, uses, stores and protects your personal information when
            you access or use our platform and services.
          </p>

          <div className="mt-6 flex flex-wrap gap-x-[22px] gap-y-2 text-[13px] text-[#e7efff] max-[480px]:gap-x-4 max-[480px]:gap-y-2">
            {HERO_META.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1200px] grid-cols-[260px_minmax(0,1fr)] items-start gap-[25px] px-[22px] pt-[35px] pb-[65px] max-[800px]:grid-cols-1 max-[800px]:pt-5">
        <aside className="sticky top-5 rounded-[12px] border border-[#e5eaf1] bg-white px-[18px] py-[22px] max-[800px]:static">
          <h3 className="mb-[14px] text-[13px] font-bold uppercase tracking-[0.7px] text-[#7b8798]">
            On this page
          </h3>
          <nav
            aria-label="Privacy policy sections"
            className="max-[800px]:grid max-[800px]:grid-cols-2 max-[800px]:gap-[2px] max-[480px]:grid-cols-1"
          >
            {PRIVACY_SECTIONS.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="my-[2px] block rounded-[6px] px-[10px] py-2 text-[13px] text-[#48566b] no-underline hover:bg-[#edf4ff] hover:text-[#1769e0]"
              >
                {section.navLabel}
              </a>
            ))}
          </nav>
        </aside>

        <article className="min-w-0 rounded-[12px] border border-[#e5eaf1] bg-white px-10 py-[35px] max-[800px]:px-[21px] max-[800px]:py-[25px] max-[480px]:px-[17px] max-[480px]:py-[22px]">
          <div className="mb-[30px] rounded-[9px] border border-[#dceaff] bg-[#f0f6ff] px-[19px] py-[17px] text-[14px] text-[#43536b]">
            <strong className="font-semibold text-[#29374c]">
              Please read this policy carefully.
            </strong>{" "}
            By accessing or using the Hireshala platform, you acknowledge that
            you have read and understood this Privacy Policy. Your use of the
            platform remains subject to applicable laws and our Terms and
            Conditions.
          </div>

          {PRIVACY_SECTIONS.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-5 border-b border-[#e5eaf1] py-6 first-of-type:pt-0 last:border-b-0"
            >
              <h2 className="mb-3 text-[19px] font-bold tracking-[-0.2px] text-[#1b2b45] max-[480px]:text-[17px]">
                {section.heading}
              </h2>
              {section.blocks.map((block, index) => (
                <SectionBlock
                  key={`${section.id}-block-${index}`}
                  block={block}
                />
              ))}
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
