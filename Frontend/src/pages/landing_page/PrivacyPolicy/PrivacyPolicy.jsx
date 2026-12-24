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

const PRIVACY_SECTIONS = [
  {
    id: "introduction",
    navLabel: "1. Introduction",
    heading: "1. Introduction",
    blocks: [
      <>
        This Privacy Policy explains how{" "}
        <strong className="font-semibold text-[#29374c]">
          INFOOWL SOFTWARE AND INNOVATIONS PRIVATE LIMITED
        </strong>
        , operating under the brand name{" "}
        <strong className="font-semibold text-[#29374c]">Hireshala</strong>{" "}
        (&quot;Company&quot;, &quot;we&quot;, &quot;our&quot; or &quot;us&quot;),
        collects, processes, uses, stores and protects information relating to
        users of our website and platform.
      </>,
      "Hireshala is a career and recruitment platform that connects candidates, recruiters, employers, colleges and other professional partners through employment opportunities, internships, career support and related services.",
      "This policy applies to all individuals who visit, register, access or use our website, platform, products or services.",
      <>
        Website:{" "}
        <PolicyLink href="https://www.hireshala.com" external>
          www.hireshala.com
        </PolicyLink>
      </>,
    ],
  },
  {
    id: "information",
    navLabel: "2. Information We Collect",
    heading: "2. Information We Collect",
    blocks: [
      "Depending on how you interact with Hireshala, we may collect the following categories of information:",
      {
        list: [
          ["Personal Information", "Name, email address, mobile number and other contact details."],
          ["Account Information", "Login credentials, account identifiers, profile details and account preferences."],
          ["Educational Information", "Institution name, qualification, course, academic year and other education-related details provided by you."],
          ["Professional Information", "Resume, skills, work experience, employment preferences, portfolio and career-related information."],
          ["Recruiter Information", "Company name, designation, professional contact details and information submitted during recruiter registration."],
          ["Transaction Information", "Payment status, transaction reference, purchased service and payment history."],
          ["Technical Information", "IP address, browser type, device information, access logs and usage information, where collected and permitted by applicable law."],
        ],
      },
      "We collect only information that is reasonably necessary for the purposes described in this policy or otherwise permitted by applicable law.",
    ],
  },
  {
    id: "candidates",
    navLabel: "3. Candidate Information",
    heading: "3. Candidate Information",
    blocks: [
      "When candidates register or use Hireshala, we may collect information such as:",
      {
        list: [
          "Name, email address and mobile number.",
          "Educational qualifications and academic details.",
          "Resume, skills, experience and career interests.",
          "Preferred job roles, internship roles and work preferences.",
          "Applications, interview status and recruitment-related updates.",
          "Enrollment and service history for paid programmes.",
          "Information submitted through enquiry and support forms.",
        ],
      },
      "Candidate information may be shared with relevant recruiters, employers or programme partners when necessary to process applications, provide requested services or facilitate recruitment-related activities.",
      "Candidates are responsible for ensuring that the information they submit is accurate, complete and up to date.",
    ],
  },
  {
    id: "recruiters",
    navLabel: "4. Recruiter Information",
    heading: "4. Recruiter Information",
    blocks: [
      "Recruiters and employers may be required to provide information during registration and while using our recruitment services.",
      "This may include:",
      {
        list: [
          "Recruiter name and professional contact details.",
          "Company or organisation name.",
          "Designation and employment-related information.",
          "Company profile and business information.",
          "Job and internship descriptions.",
          "Recruitment activity and account usage information.",
        ],
      },
      "This information may be used for account management, recruiter verification where applicable, job posting, candidate communication and platform administration.",
    ],
  },
  {
    id: "collection",
    navLabel: "5. How We Collect Information",
    heading: "5. How We Collect Information",
    blocks: [
      "We may collect information through:",
      {
        list: [
          "Account registration and login forms.",
          "Candidate and recruiter profile forms.",
          "Job and internship application forms.",
          "Programme enrolment and enquiry forms.",
          "Customer support requests and communications.",
          "Payments and service transactions.",
          "Cookies, server logs and similar technologies, where enabled.",
          "Information provided by authorised partners where relevant to the services requested.",
        ],
      },
    ],
  },
  {
    id: "usage",
    navLabel: "6. How We Use Information",
    heading: "6. How We Use Information",
    blocks: [
      "We may use collected information to:",
      {
        list: [
          "Create, maintain and manage user accounts.",
          "Provide job and internship opportunities.",
          "Process applications and recruitment activities.",
          "Connect candidates with relevant recruiters and employers.",
          "Provide Career Support and other enrolled programmes.",
          "Process payments and maintain transaction records.",
          "Send account, application and service-related updates.",
          "Respond to enquiries, complaints and support requests.",
          "Improve platform performance and user experience.",
          "Prevent fraud, misuse, unauthorised access and security threats.",
          "Comply with applicable legal and regulatory obligations.",
        ],
      },
      "We will not use personal information for purposes incompatible with the purposes for which it was collected, except where permitted or required by applicable law.",
    ],
  },
  {
    id: "sharing",
    navLabel: "7. Sharing of Information",
    heading: "7. Sharing of Information",
    blocks: [
      "We do not sell personal information to third parties. However, we may share relevant information in the following circumstances:",
      {
        list: [
          ["Recruiters and Employers", "Candidate profiles, resumes and application details may be shared when candidates apply or otherwise request recruitment assistance."],
          ["Programme Partners", "Relevant information may be shared with internship, training or programme partners to deliver services requested by candidates."],
          ["Service Providers", "Information may be shared with hosting, technology, communication and operational service providers who support our platform."],
          ["Payment Providers", "Transaction-related information may be processed by payment gateways and financial service providers."],
          ["Legal Authorities", "Information may be disclosed where required by law, court order or a lawful government request."],
          ["Business Transactions", "Information may be transferred as part of a merger, restructuring, acquisition or similar business transaction, subject to applicable law."],
        ],
      },
      "We aim to share only information reasonably necessary for the relevant purpose.",
    ],
  },
  {
    id: "payments",
    navLabel: "8. Payments",
    heading: "8. Payments and Transaction Information",
    blocks: [
      "Hireshala may offer paid services, subscriptions, programmes and other professional services.",
      "Payments may be processed through third-party payment gateways or authorised payment service providers.",
      "We may receive and maintain transaction-related information such as payment status, transaction ID, amount, service purchased and payment date.",
      "Your card, banking, UPI or other payment credentials are generally handled by the relevant payment provider according to its own privacy and security practices. We do not intend to store complete payment credentials unless expressly disclosed and lawfully permitted.",
      "Users should review the privacy policy of the payment provider used for their transaction.",
    ],
  },
  {
    id: "cookies",
    navLabel: "9. Cookies",
    heading: "9. Cookies and Similar Technologies",
    blocks: [
      "Hireshala may use cookies and similar technologies to support website functionality and improve user experience, where enabled.",
      "These technologies may be used to:",
      {
        list: [
          "Maintain login sessions and account preferences.",
          "Support essential website functionality.",
          "Understand website usage and performance.",
          "Improve navigation and user experience.",
        ],
      },
      "You may be able to manage cookies through your browser settings. Disabling certain cookies may affect some website features.",
    ],
  },
  {
    id: "retention",
    navLabel: "10. Data Retention",
    heading: "10. Data Retention",
    blocks: [
      "We retain personal information only for as long as reasonably necessary to fulfil the purposes described in this policy, provide requested services, maintain business records and comply with applicable legal obligations.",
      "Retention periods may depend on the type of information, the nature of the service, account status, legal requirements and the resolution of disputes or complaints.",
      "When information is no longer required, we may delete, anonymise or securely dispose of it, subject to applicable law.",
    ],
  },
  {
    id: "security",
    navLabel: "11. Data Security",
    heading: "11. Data Security",
    blocks: [
      "We take reasonable technical, organisational and administrative measures designed to protect personal information against unauthorised access, loss, misuse, alteration or disclosure.",
      "Depending on the nature of the information and our systems, these measures may include access controls, authentication, monitoring and security practices.",
      "However, no website, internet transmission or electronic storage system can be guaranteed to be completely secure. Users should protect their login credentials and notify us if they suspect unauthorised access to their accounts.",
    ],
  },
  {
    id: "rights",
    navLabel: "12. Your Privacy Rights",
    heading: "12. Your Privacy Rights",
    blocks: [
      "Subject to applicable laws, you may have rights relating to your personal information, including:",
      {
        list: [
          "Requesting information about personal data processed by us.",
          "Requesting correction or updating of inaccurate information.",
          "Requesting deletion of personal information where legally permissible.",
          "Withdrawing consent where processing is based on consent.",
          "Raising concerns or grievances regarding data processing.",
          "Exercising any additional rights available under applicable law.",
        ],
      },
      "To exercise these rights, please contact us using the contact details provided in this policy. We may need to verify your identity before processing a request.",
      "Certain information may need to be retained where required by law or for legitimate legal and operational purposes.",
    ],
  },
  {
    id: "children",
    navLabel: "13. Children's Privacy",
    heading: "13. Children's Privacy",
    blocks: [
      "Hireshala's services are generally intended for individuals who are at least 18 years old, unless a particular service is legally available to a minor with the required parent or guardian consent.",
      "We do not knowingly collect personal information from children in violation of applicable laws.",
      "If you believe that a child has provided personal information to us without the required authorisation, please contact us so that we can review the matter and take appropriate action.",
    ],
  },
  {
    id: "transfers",
    navLabel: "14. Data Transfers",
    heading: "14. Data Transfers",
    blocks: [
      "Your information may be processed or stored using technology infrastructure and service providers located in India or other jurisdictions, subject to applicable data protection and transfer requirements.",
      "Where information is transferred across jurisdictions, we will take steps required by applicable law to ensure appropriate protection.",
    ],
  },
  {
    id: "third-party",
    navLabel: "15. Third-Party Services",
    heading: "15. Third-Party Services and External Links",
    blocks: [
      "Our platform may contain links to third-party websites, services, payment gateways or external platforms.",
      "These third parties may have their own privacy policies, terms and data practices. Hireshala does not control the privacy practices of independent third parties.",
      "We encourage users to review the relevant privacy policies before providing personal information to external services.",
    ],
  },
  {
    id: "communications",
    navLabel: "16. Communications",
    heading: "16. Communications and Notifications",
    blocks: [
      "We may contact users through email, SMS, phone calls, platform notifications or other communication channels using the contact details provided by them.",
      "Communications may include:",
      {
        list: [
          "Account registration and verification messages.",
          "Password reset and security notifications.",
          "Application and interview updates.",
          "Programme enrolment and payment confirmations.",
          "Customer support responses.",
          "Important platform, policy or service updates.",
        ],
      },
      "Promotional communications may be subject to your preferences and applicable consent requirements. Essential account, security and service communications may still be sent when necessary.",
    ],
  },
  {
    id: "changes",
    navLabel: "17. Policy Changes",
    heading: "17. Changes to This Privacy Policy",
    blocks: [
      "We may update this Privacy Policy from time to time to reflect changes in our services, technology, business practices or applicable legal requirements.",
      'Updated versions will be published on this page with a revised "Last Updated" date.',
      "We encourage users to review this page periodically to remain informed about how their information is handled.",
    ],
  },
  {
    id: "contact",
    navLabel: "18. Contact & Grievance",
    heading: "18. Contact Information and Grievance Redressal",
    blocks: [
      "If you have questions, concerns, requests or complaints regarding this Privacy Policy or the handling of your personal information, you may contact us through the details below.",
      { contactBox: true },
      {
        note: "We will review privacy-related requests and grievances and respond within the time period required under applicable law.",
      },
    ],
  },
];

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
  if (block && typeof block === "object" && Array.isArray(block.list)) {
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

  if (block && typeof block === "object" && block.contactBox) {
    return <ContactBox />;
  }

  if (block && typeof block === "object" && block.note) {
    return (
      <p className="mt-[15px] mb-[11px] text-[14px] text-[#536176]">
        {block.note}
      </p>
    );
  }

  return <p className="mb-[11px] text-[14px] text-[#536176]">{block}</p>;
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
