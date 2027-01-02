import {
  LayoutGrid,
  Users,
  MessageCircleMore,
  BriefcaseBusiness,
  User,
  IdCard,
  Home,
  Settings,
  TicketPercent,
} from "lucide-react";

export const ADMIN_DASHBOARD_NAV = {
  id: "dashboard",
  name: "Dashboard",
  group: "General",
  path: "/admin/dashboard",
  matchPaths: ["/admin/dashboard"],
  icon: LayoutGrid,
};

export const ADMIN_SETTINGS_NAV = {
  id: "settings",
  name: "Settings",
  group: "General",
  path: "/admin/settings",
  matchPaths: ["/admin/settings"],
  icon: Settings,
};

export const ADMIN_MANAGEMENT_GROUPS = [
  {
    id: "student-management",
    name: "Student Management",
    icon: Users,
    items: [
      {
        id: "user_management",
        name: "Student Accounts",
        path: "/admin/student-accounts",
        matchPaths: [
          "/admin/student-accounts",
          "/admin/user-management",
          "/admin/account-status-student",
        ],
      },

      {
        id: "selected_students_tracker",
        name: "Selected Students",
        path: "/admin/selected-students",
        matchPaths: ["/admin/selected-students", "/admin/selection-tracker"],
      },

    ],
  },
  {
    id: "Career Support",
    name: "Career Support",
    icon: Users,
    items: [

      {
        id: "career_support",
        name: "Career Support Enrollments",
        path: "/admin/career-support-enrollments",
        matchPaths: ["/admin/career-support-enrollments", "/admin/career-support"],
      },

      {
        id: "Career Support Tickets",
        name: "Career Support Tickets",
        path: "/admin/career-support-tickets",
        matchPaths: ["/admin/career-support-tickets", "/admin/career-support-ticket"],
      },
    ],
  },
  {
    id: "enquiries",
    name: "Enquiries",
    icon: MessageCircleMore,
    items: [
      {
        id: "student_contact_us_enquiry",
        name: "Student Enquiries",
        path: "/admin/student-enquiries",
        matchPaths: ["/admin/student-enquiries", "/admin/contact-us-enquiries"],
      },
      {
        id: "tpo_college_list",
        name: "College & TPO Enquiries",
        path: "/admin/college-tpo-enquiries",
        matchPaths: [
          "/admin/college-tpo-enquiries",
          "/admin/tpo-college-list",
          "/admin/college-enquiries",
        ],
      },
      {
        id: "managed_hiring_enquiry",
        name: "Managed Hiring Enquiries (Companies Hiring)",
        path: "/admin/managed-hiring-enquiries",
        matchPaths: [
          "/admin/managed-hiring-enquiries",
          "/admin/company-enquiries",
        ],
      },
    ],
  },
  {
    id: "internship-program",
    name: "Internship Program",
    icon: BriefcaseBusiness,
    items: [
      {
        id: "internship_program_enquiry",
        name: "Internship Program Enquiries",
        path: "/admin/internship-program-enquiries",
        matchPaths: [
          "/admin/internship-program-enquiries",
          "/admin/premium-internship-program",
        ],
      },
      {
        id: "internship_program_enrolls",
        name: "Internship Program Enrollments",
        path: "/admin/internship-program-enrollments",
        matchPaths: [
          "/admin/internship-program-enrollments",
          "/admin/enroll-internship-program",
        ],
      },
      {
        id: "internship_profiles",
        name: "Internship Profiles",
        path: "/admin/internship-profiles",
        matchPaths: ["/admin/internship-profiles"],
      },
    ],
  },
  {
    id: "corporate-launchpad",
    name: "Corporate Launchpad",
    icon: BriefcaseBusiness,
    items: [
      {
        id: "corporate_launchpad_enquiry",
        name: "Corporate Launchpad Enquiries",
        path: "/admin/corporate-launchpad-enquiries",
        matchPaths: [
          "/admin/corporate-launchpad-enquiries",
          "/admin/corporate-launchpad-program",
        ],
      },
      {
        id: "corporate_launchpad_enrolls",
        name: "Corporate Launchpad Enrollments",
        path: "/admin/corporate-launchpad-enrollments",
        matchPaths: [
          "/admin/corporate-launchpad-enrollments",
          "/admin/enroll-launchpad-program",
        ],
      },
      {
        id: "corporate_launchpad_profiles",
        name: "Corporate Launchpad Profiles",
        path: "/admin/corporate-launchpad-profiles",
        matchPaths: ["/admin/corporate-launchpad-profiles"],
      },
    ],
  },
  {
    id: "managed-hiring",
    name: "Premium Jobs Controls",
    icon: User,
    items: [
      {
        id: "managed_hiring_control",
        name: "Premium Jobs HR Recruiter",
        path: "/admin/premium-jobs-hr-recruiter",
        matchPaths: [
          "/admin/premium-jobs-hr-recruiter",
          "/admin/managed-hiring",
        ],
      },
      {
        id: "manager_control",
        name: "Premium Job Manager Management",
        path: "/admin/premium-job-manager-management",
        matchPaths: [
          "/admin/premium-job-manager-management",
          "/admin/manager-control",
        ],
      },
      {
        id: "premium_opportunity",
        name: "Premium Opportunities",
        path: "/admin/premium-opportunity",
        matchPaths: [
          "/admin/premium-opportunity",
          "/admin/premium-opportunities",
        ],
      },
    ],
  },
  {
    id: "recruiter-management",
    name: "Recruiter Management",
    icon: IdCard,
    items: [
      {
        id: "recruiter_accounts_status",
        name: "Recruiter Accounts",
        path: "/admin/recruiter-accounts",
        matchPaths: [
          "/admin/recruiter-accounts",
          "/admin/recruiter-account-status",
          "/admin/recruiter-account-management",
        ],
      },
      {
        id: "admin_created_recruiters",
        name: "Admin Created Recruiters",
        path: "/admin/admin-created-recruiters",
        matchPaths: ["/admin/admin-created-recruiters"],
      },
      {
        id: "recruiter_plan_management",
        name: "Recruiter Plan Management",
        path: "/admin/recruiter-plan-management",
        matchPaths: ["/admin/recruiter-plan-management"],
      },

      {
        id: "recruiter_enquiry",
        name: "Recruiter Enquiry",
        path: "/admin/recruiter-enquiry",
        matchPaths: [
          "/admin/recruiter-enquiry",
          "/admin/recruiter-enquiries",
        ],
      },
    ],
  },
  {
    id: "job-management",
    name: "Job Management",
    icon: IdCard,
    items: [
      {
        id: "total_vacancies",
        name: "Total Vacancies",
        path: "/admin/total-vacancies",
        matchPaths: ["/admin/total-vacancies"],
      },
      {
        id: "jobs_posted_list",
        name: "Posted Jobs",
        path: "/admin/posted-jobs",
        matchPaths: ["/admin/posted-jobs", "/admin/job-posted-list"],
      },
      {
        id: "internships_posted_list",
        name: "Posted Internships",
        path: "/admin/posted-internships",
        matchPaths: [
          "/admin/posted-internships",
          "/admin/internship-posted-list",
        ],
      },
      {
        id: "under_review",
        name: "Under Review",
        path: "/admin/under-review",
        matchPaths: ["/admin/under-review"],
      },

    ],
  },
  {
    id: "platform-management",
    name: "Platform Management",
    icon: Home,
    items: [
      {
        id: "company_list",
        name: "Partner Companies",
        path: "/admin/partner-companies",
        matchPaths: ["/admin/partner-companies", "/admin/company-logo"],
      },
      {
        id: "payment_management",
        name: "Payment Management",
        path: "/admin/payment-management",
      },
      {
        id: "pricing_control",
        name: "Pricing Management",
        path: "/admin/pricing-management",
        matchPaths: [
          "/admin/pricing-management",
          "/admin/pricing-controls",
          "/admin/portal-settings/pricing-controls",
        ],
      },
      {
        id: "sub_admin_control",
        name: "Sub-admin Management",
        path: "/admin/sub-admin-management",
        matchPaths: [
          "/admin/sub-admin-management",
          "/admin/role-and-permission",
          "/admin/total-sub-admin",
        ],
      },
      {
        id: "security_logs",
        name: "Security Logs",
        path: "/admin/security-logs",
        matchPaths: ["/admin/security-logs", "/admin/security"],
      },
      {
        id: "security_logs_cleared",
        permissionId: "security_logs",
        name: "Cleared Logs Archive",
        path: "/admin/security-logs-cleared",
        matchPaths: [
          "/admin/security-logs-cleared",
          "/admin/security-logs/cleared",
          "/admin/security/cleared",
        ],
      },
      {
        id: "bulk_emails",
        name: "Bulk Emails",
        path: "/admin/bulk-emails",
        matchPaths: ["/admin/bulk-emails"],
      },
    ],
  },
  {
    id: "coupon-management",
    name: "Coupon Management",
    icon: TicketPercent,
    items: [
      {
        id: "coupon_and_voucher",
        name: "Discount Coupon",
        path: "/admin/discount-coupon",
        matchPaths: [
          "/admin/discount-coupon",
          "/admin/coupon-and-voucher",
          "/admin/coupons",
        ],
      },
      {
        id: "broker_voucher",
        name: "Broker Vouchers",
        path: "/admin/broker-vouchers",
        matchPaths: ["/admin/broker-vouchers", "/admin/broker-voucher"],
      },
      {
        id: "affiliate_marketing",
        name: "Affiliate Marketing",
        path: "/admin/affiliate-marketing",
        matchPaths: [
          "/admin/affiliate-marketing",
          "/admin/affiliate-vouchers",
          "/admin/affiliate-voucher",
        ],
      },
      {
        id: "refer_and_earn",
        permissionId: "coupon_and_voucher",
        name: "Refer & Earn",
        path: "/admin/refer-and-earn",
        matchPaths: ["/admin/refer-and-earn", "/admin/refer-earn"],
      },
      {
        id: "voucher_analytics",
        permissionId: "coupon_and_voucher",
        name: "Voucher Analytics",
        path: "/admin/voucher-analytics",
        matchPaths: ["/admin/voucher-analytics", "/admin/coupon-analytics"],
      },
    ],
  },
];

// Dynamically build top-header page titles from sidebar navigation items
export const ADMIN_SIDEBAR_PAGE_TITLES = [
  ADMIN_DASHBOARD_NAV,
  ADMIN_SETTINGS_NAV,
  ...ADMIN_MANAGEMENT_GROUPS.flatMap((group) => group.items),
].reduce((acc, item) => {
  const paths = item.matchPaths || [item.path];
  paths.forEach((p) => {
    acc[p] = item.name;
  });
  return acc;
}, {});
