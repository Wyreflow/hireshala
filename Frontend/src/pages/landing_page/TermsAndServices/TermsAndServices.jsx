import LegalDocumentPage, { LegalMailLink } from "../components/LegalDocumentPage";

const META_ROWS = [
  {
    label: "Website",
    value: (
      <a
        href="https://www.hireshala.com"
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#004AC6] underline hover:opacity-80"
      >
        https://www.hireshala.com
      </a>
    ),
  },
  {
    label: "Operated by",
    value: "INFOOWL SOFTWARE AND INNOVATIONS PRIVATE LIMITED",
  },
  {
    label: "Effective Date",
    value: "19 December 2026",
  },
  {
    label: "Last Updated",
    value: "19 December 2026",
  },
];

const SECTIONS = [
  {
    heading: "1. Introduction",
    paragraphs: [
      'HireShala is an online career, recruitment, internship, and professional opportunity platform operated by INFOOWL SOFTWARE AND INNOVATIONS PRIVATE LIMITED (the "Company", "we", "us", or "our"). These Terms govern access to and use of https://www.hireshala.com and all related services made available through the platform.',
      'These Terms apply to students, candidates, job seekers, recruiters, employers, colleges, institutions, partners, and other visitors or users ("you" or "User"). Certain services may also be governed by additional terms, service descriptions, order confirmations, or policies displayed at the time of enrolment or purchase. If additional terms conflict with these Terms, the service-specific terms will apply to the extent of the conflict.',
    ],
  },
  {
    heading: "2. Definitions",
    paragraphs: [
      '"Platform" means the HireShala website, portals, dashboards, applications, and related digital services.',
      '"Candidate" means a student, job seeker, applicant, intern, or other individual using HireShala to explore or apply for opportunities.',
      '"Recruiter" or "Employer" means a company, organisation, agency, or individual authorised to publish opportunities or use hiring services.',
      '"Services" means internship programmes, job postings, managed hiring, career guidance, Corporate Launchpad, and any other service offered through the Platform.',
      '"Service Details" means the description, scope, eligibility, duration, deliverables, timelines, fees, cancellation terms, and other conditions displayed or separately confirmed for a particular service.',
    ],
  },
  {
    heading: "3. Eligibility and Account Registration",
    paragraphs: [
      "You must be at least 18 years old to create an account or independently enter into a paid service agreement, unless applicable law permits otherwise with the required consent of a parent or legal guardian.",
      "You agree to provide accurate, complete, and current information during registration and to update it when it changes. You are responsible for maintaining the confidentiality of your login credentials and for activity conducted through your account.",
      "Do not create an account using another person's identity, provide misleading information, or allow unauthorised persons to use your account. Notify us promptly if you suspect unauthorised access.",
    ],
  },
  {
    heading: "4. Services Provided by HireShala",
    paragraphs: [
      "Depending on availability and the Service Details displayed at the relevant time, HireShala may provide internship programmes, job and internship listings, recruiter job-posting facilities, managed hiring support, career guidance, Corporate Launchpad programmes, and related career or recruitment services.",
      "The scope, eligibility criteria, duration, deliverables, support, placement assistance, service limits, and fees may differ between services and may be changed for future offerings. The specific Service Details shown or confirmed when you enrol or purchase will govern your selected service.",
      "HireShala may add, modify, suspend, or discontinue any feature or service, subject to applicable law and any confirmed commitments already accepted by us.",
    ],
  },
  {
    heading: "5. Internship Programme Terms",
    paragraphs: [
      "Internship programmes may include training, projects, mentorship, interview preparation, career support, employer connections, or placement assistance, depending on the selected programme.",
      "An internship programme does not automatically guarantee an internship, job, interview, offer letter, stipend, salary, or employment. Any specific placement or outcome commitment will apply only where it is expressly described in the relevant Service Details or confirmed in writing by HireShala.",
      "Programme duration, candidate eligibility, participation requirements, evaluation criteria, support period, placement window, and deliverables may vary by programme. Candidates must complete required tasks, attend scheduled sessions or interviews, submit requested information, and comply with programme instructions.",
      "Where a programme includes placement assistance or a placement commitment, the applicable timeline and conditions will be those stated in the Service Details or written confirmation for that programme. A candidate's failure to participate, provide accurate information, attend interviews, complete required work, or respond within reasonable timelines may affect the delivery of the service or the candidate's eligibility for a particular outcome.",
      "Any internship or employment decision is made by the relevant employer or organisation. HireShala does not control an employer's selection decision, work environment, compensation, or continued engagement.",
    ],
  },
  {
    heading: "6. Job Posting Terms for Recruiters",
    paragraphs: [
      "Recruiters may be permitted to publish job or internship opportunities through available free or paid posting options. Any posting limits, free allowances, subscription benefits, charges, validity periods, and feature restrictions will be displayed on the Platform or confirmed before the relevant service is activated.",
      "Recruiters must ensure that each listing is genuine, lawful, accurate, current, and sufficiently detailed. Listings must clearly describe the role, responsibilities, eligibility, location or work mode, compensation or stipend where applicable, and selection process.",
      "Recruiters must not charge candidates an application, interview, registration, security, or employment fee unless expressly permitted by applicable law and clearly disclosed. HireShala may reject, edit, pause, or remove listings that appear misleading, discriminatory, fraudulent, unlawful, or inconsistent with Platform policies.",
      "Recruiters are responsible for communicating with applicants, conducting fair selection processes, and honouring representations made in their listings.",
    ],
  },
  {
    heading: "7. Managed Hiring Services",
    paragraphs: [
      "Managed hiring services may include candidate sourcing, screening, shortlisting, interview coordination, recruitment process support, or other agreed hiring activities.",
      "The deliverables, hiring volume, timelines, replacement terms, payment milestones, and service conditions will be defined in the applicable proposal, order, or written confirmation. Hiring outcomes depend on candidate availability, employer requirements, market conditions, and the decisions of candidates and employers.",
      "Unless expressly agreed in writing, HireShala does not guarantee a specific number of hires, candidate acceptance rate, joining date, or retention period.",
    ],
  },
  {
    heading: "8. Career Guidance Programme",
    paragraphs: [
      "Career guidance may include resume support, interview preparation, counselling, profile review, career resources, or related assistance as described for the selected service.",
      "Guidance is informational and supportive in nature. It is not a guarantee of admission, selection, employment, salary, promotion, or any particular career outcome. Users remain responsible for their decisions and actions.",
    ],
  },
  {
    heading: "9. Corporate Launchpad Programme",
    paragraphs: [
      "Corporate Launchpad may provide access to employer connections, corporate exposure, projects, learning opportunities, or other benefits described in the applicable programme details.",
      "Any stated programme period, including an approximately one-year period, applies only where specified for the selected programme. The exact duration, benefits, eligibility, participation requirements, and service limits will be as displayed or confirmed at enrolment.",
      "Participation does not create an employment relationship with HireShala or any partner organisation and does not guarantee a job, internship, interview, stipend, salary, or placement.",
    ],
  },
  {
    heading: "10. Pricing, Payments and Service Charges",
    paragraphs: [
      "Fees and charges are not fixed by these Terms. The applicable amount may change from time to time and will be displayed on the Platform or communicated to you before you confirm a purchase or enrolment.",
      "The price, taxes, payment schedule, validity, included features, and any applicable charges shown or confirmed at the time of purchase will apply to that transaction. Different services, plans, campaigns, locations, or enrolment periods may have different pricing.",
      "Payments must be made using the payment methods made available by HireShala or its authorised payment partners. You must ensure that payment details are accurate and that you are authorised to use the selected payment method.",
      "Applicable taxes, payment gateway charges, or other statutory charges, if any, will be disclosed where required. A payment confirmation, invoice, or receipt may be issued electronically.",
    ],
  },
  {
    heading: "11. Refund and Cancellation Policy",
    paragraphs: [
      "Refund eligibility, cancellation rights, deductions, processing timelines, and any non-refundable components depend on the specific service selected and the Service Details displayed or confirmed at the time of purchase. No single refund timeline or placement-related refund commitment applies automatically to every HireShala service.",
      "If HireShala fails to provide a material service commitment that was expressly confirmed for your selected service, and you have fulfilled the applicable eligibility, participation, documentation, and cooperation requirements, you may request a review for an appropriate refund or other remedy in accordance with the service-specific terms and applicable law.",
      "Where a service includes placement assistance or a placement commitment, any refund linked to that commitment will be assessed only against the exact conditions, timeframe, exclusions, and eligibility requirements stated for that service at the time of purchase.",
      "Refund requests may be declined where the service has been delivered in accordance with its stated scope, where the user has materially breached the Terms or programme requirements, where inaccurate or incomplete information was provided, or where the requested outcome was not expressly guaranteed. This does not limit any mandatory rights available to consumers under applicable law.",
      "Duplicate payments, failed transactions, or payments made in error may be reviewed upon submission of valid transaction details. Approved refunds will generally be returned through the original payment method or another lawful method, subject to payment provider and banking timelines.",
      <>
        To request a cancellation or refund review, contact{" "}
        <LegalMailLink email="support@hireshala.com" /> with your registered details, service name,
        payment reference, and reason for the request. We may request reasonable supporting
        information before making a decision.
      </>,
    ],
  },
  {
    heading: "12. User Responsibilities",
    paragraphs: [
      "Users must provide truthful information, use the Platform lawfully, respect the rights of others, and comply with the instructions and eligibility requirements applicable to each service.",
      "Users must not misuse the Platform, interfere with its operation, attempt unauthorised access, upload malicious code, scrape or copy data without permission, impersonate another person, or use the Platform for spam, harassment, fraud, or unlawful activity.",
      "Candidates are responsible for reviewing opportunity details and verifying that an opportunity is suitable before applying, sharing documents, attending interviews, or accepting an offer.",
    ],
  },
  {
    heading: "13. Recruiter and Employer Responsibilities",
    paragraphs: [
      "Recruiters and employers must have the authority to publish opportunities and must comply with applicable employment, labour, privacy, anti-discrimination, and other laws.",
      "Recruiters must not publish fake vacancies, collect unauthorised fees, misrepresent salary or job conditions, misuse candidate information, or contact candidates for purposes unrelated to the opportunity for which they applied.",
      "Recruiters are responsible for safeguarding candidate data received through HireShala and for using it only for legitimate recruitment purposes in accordance with applicable law and their own privacy obligations.",
    ],
  },
  {
    heading: "14. Prohibited Activities and Fraud Prevention",
    paragraphs: [
      "Prohibited activities include publishing fraudulent opportunities; requesting unlawful payments from candidates; submitting forged certificates or identity documents; misrepresenting qualifications or work experience; manipulating reviews or applications; harassment or discrimination; and attempting to bypass Platform security.",
      "HireShala may investigate suspected misuse, request verification, restrict access, remove content, suspend accounts, or report suspected unlawful conduct to relevant authorities where appropriate.",
    ],
  },
  {
    heading: "15. Verification and Background Checks",
    paragraphs: [
      "HireShala may conduct or facilitate reasonable verification of user, recruiter, organisation, opportunity, or document information, directly or through authorised third parties. Verification may not identify every inaccuracy, omission, or fraudulent representation.",
      "Users and recruiters remain responsible for the accuracy of information they submit. Unless expressly stated in a service description, HireShala does not represent that every user, employer, vacancy, credential, or claim has been independently verified.",
    ],
  },
  {
    heading: "16. Intellectual Property Rights",
    paragraphs: [
      "The Platform and its original content, design, software, branding, graphics, text, logos, and other materials are owned by or licensed to the Company and are protected by applicable intellectual property laws.",
      "You may use the Platform for its intended personal or business purposes in accordance with these Terms. You must not copy, reproduce, modify, distribute, sell, reverse engineer, or commercially exploit Platform materials without prior written permission, except where permitted by law.",
      "Any feedback or suggestions you provide may be used by HireShala to improve its services without obligation to you, subject to applicable law.",
    ],
  },
  {
    heading: "17. User Content and Accuracy of Information",
    paragraphs: [
      'You retain responsibility for content, resumes, profiles, job descriptions, documents, messages, and other materials you submit ("User Content"). You confirm that you have the necessary rights and permissions to submit such content.',
      "You grant HireShala a limited, non-exclusive permission to host, process, display, and share User Content as reasonably necessary to operate the Platform and provide the services you request, subject to the Privacy Policy and applicable law.",
      "HireShala may remove content that is unlawful, misleading, infringing, harmful, or inconsistent with these Terms.",
    ],
  },
  {
    heading: "18. Privacy and Data Protection",
    paragraphs: [
      "HireShala collects and processes personal information to operate accounts, provide services, support recruitment activities, process payments, communicate with users, maintain security, and meet legal obligations.",
      "Personal information will be handled in accordance with the HireShala Privacy Policy and applicable data protection laws. By using the Platform, you acknowledge that relevant information may be processed and, where necessary for the service, shared with recruiters, employers, service providers, payment partners, or other authorised recipients.",
      "Users should avoid uploading unnecessary sensitive information and should ensure that information shared about another person has been lawfully obtained and may lawfully be provided.",
    ],
  },
  {
    heading: "19. Third-Party Services and External Links",
    paragraphs: [
      "The Platform may contain links to third-party websites, tools, payment services, or services operated by other organisations. These third parties are independent of HireShala and may have their own terms and privacy policies.",
      "HireShala is not responsible for third-party content, availability, security, actions, or policies. Your use of third-party services is at your own discretion and subject to the relevant third party's terms.",
    ],
  },
  {
    heading: "20. Platform Availability and Technical Limitations",
    paragraphs: [
      "We aim to keep the Platform available and functional but do not guarantee uninterrupted, error-free, or continuous access. Maintenance, updates, network issues, cyber incidents, third-party outages, or events beyond our reasonable control may affect availability.",
      "We may update, modify, or temporarily suspend features for maintenance, security, or operational reasons. We will take reasonable steps to minimise disruption where practicable.",
    ],
  },
  {
    heading: "21. Disclaimers and No Guarantee",
    paragraphs: [
      'Except for specific commitments expressly stated in the Service Details or confirmed in writing, the Platform and services are provided on an "as available" basis to the extent permitted by law.',
      "HireShala does not guarantee that a candidate will be selected, that a recruiter will hire a candidate, that an employer will fulfil every representation, or that any user will obtain a particular job, internship, salary, interview, admission, or business result.",
      "Information on the Platform is provided for general informational purposes and should be independently assessed before a user makes a decision. Nothing in these Terms excludes guarantees or rights that cannot lawfully be excluded.",
    ],
  },
  {
    heading: "22. Limitation of Liability",
    paragraphs: [
      "To the maximum extent permitted by applicable law, HireShala will not be liable for indirect, incidental, special, punitive, or consequential loss, including loss of profits, opportunities, data, goodwill, or business arising from use of the Platform or third-party conduct.",
      "To the extent liability may lawfully be limited, the Company's aggregate liability arising from a particular paid service will not exceed the amount paid by you to HireShala for that specific service. This limitation does not apply to liability that cannot be excluded or limited under applicable law, including any mandatory consumer rights.",
      "HireShala is not responsible for independent decisions, conduct, representations, workplace conditions, or payment obligations of recruiters, employers, candidates, or other third parties.",
    ],
  },
  {
    heading: "23. Account Suspension and Termination",
    paragraphs: [
      "We may suspend, restrict, or terminate access where we reasonably believe that a user has breached these Terms, provided false information, engaged in fraud or unlawful conduct, threatened Platform security, or created risk for other users or the Company.",
      "You may stop using the Platform and may request account closure through the available support channel. Account closure does not automatically cancel an active paid service or remove obligations already accrued. Any eligible refund will be assessed under the applicable service-specific terms and law.",
      "Certain provisions, including intellectual property, accrued payment obligations, disclaimers, liability limits, dispute resolution, and provisions intended by their nature to continue, will survive termination.",
    ],
  },
  {
    heading: "24. Amendments, Governing Law and Dispute Resolution",
    paragraphs: [
      'HireShala may update these Terms from time to time. The revised version will be published on the Platform with an updated "Last Updated" date. Changes will apply prospectively unless otherwise required by law. Your continued use after publication constitutes acceptance of the revised Terms, to the extent permitted by law.',
      "These Terms are governed by the laws of India. Subject to applicable law and the rights of consumers to approach competent consumer commissions or other statutory forums, courts and tribunals having jurisdiction in Bhopal, Madhya Pradesh, shall have jurisdiction over disputes arising from these Terms.",
      "Where a dispute is eligible for arbitration and the parties agree to arbitration, it will be conducted in accordance with the Arbitration and Conciliation Act, 1996, as amended. The seat and venue of arbitration will be Bhopal, Madhya Pradesh, India, and the proceedings will be in English, unless the parties agree otherwise. Nothing in this clause removes any non-waivable statutory remedy.",
    ],
  },
  {
    heading: "25. Contact Information and Grievance Redressal",
    paragraphs: [
      "For questions, support requests, cancellation requests, or refund enquiries, contact HireShala using the details below. We will review grievances in accordance with applicable law and the grievance process published on the Platform.",
      <>
        <strong>Platform:</strong> HireShala
        <br />
        <strong>Website:</strong>{" "}
        <a
          href="https://www.hireshala.com"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#004AC6] underline hover:opacity-80"
        >
          https://www.hireshala.com
        </a>
        <br />
        <strong>Operational Office:</strong> HireShala, Bhopal, Madhya Pradesh, India
        <br />
        <strong>Support Email:</strong> <LegalMailLink email="support@hireshala.com" />
        <br />
        <strong>Grievance Officer Email:</strong> <LegalMailLink email="grievance@hireshala.com" />
      </>,
    ],
  },
];

export default function TermsAndServices() {
  return (
    <LegalDocumentPage
      title="HireShala Terms and Conditions"
      lastUpdated="19 December 2026"
      metaRows={META_ROWS}
      intro="Please read these Terms and Conditions carefully before accessing or using the HireShala website, platform, products, or services. By creating an account, accessing the platform, purchasing a service, posting an opportunity, applying for an opportunity, or otherwise using HireShala, you agree to these Terms and Conditions. If you do not agree, please do not use the platform or its services."
      sections={SECTIONS}
      footer={
        <div className="space-y-1 text-sm text-gray-600">
          <p className="text-base font-bold tracking-wide text-[#004AC6]">HIRESHALA</p>
          <p className="italic text-gray-500">Recruit. Connect. Grow.</p>
          <p className="text-xs text-gray-500">
            Operated by INFOOWL SOFTWARE AND INNOVATIONS PRIVATE LIMITED.
          </p>
        </div>
      }
    />
  );
}
