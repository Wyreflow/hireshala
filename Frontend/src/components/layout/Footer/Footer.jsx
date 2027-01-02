import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Phone, ChevronDown } from "lucide-react";

import Logo from "../../../assets/icons/main_logo.svg";
import igIcon from "../../../assets/icons/ig.svg";
import LinkedinIcon from "../../../assets/icons/linkedin.svg";
import WhatsappIcon from "../../../assets/icons/whatsapp.svg";
import XIcon from "../../../assets/icons/x.svg";
import YoutubeIcon from "../../../assets/icons/youtube.svg";

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const [openAccordion, setOpenAccordion] = useState(null);

  const toggleAccordion = (title) => {
    setOpenAccordion((prev) => (prev === title ? null : title));
  };

  const handleLinkClick = (e, to) => {
    if (to && to.includes("#")) {
      const [path, hashId] = to.split("#");
      const currentPath = window.location.pathname;
      const targetPath = path || "/";
      if (currentPath === targetPath && hashId) {
        e.preventDefault();
        const element = document.getElementById(hashId);
        if (element) {
          element.scrollIntoView({ behavior: "smooth" });
          window.history.pushState(null, "", `#${hashId}`);
        }
      }
    }
  };

  const navigationColumns = [
    {
      title: "For Students",
      links: [
        { label: "Jobs", to: "/jobs" },
        { label: "Internships", to: "/internships" },
        { label: "Premium Opportunities", to: "/premium-opportunities" },
        { label: "Premium Internship Program", to: "/candidate-login" },
        { label: "Premium Corporate Launchpad", to: "/candidate-login" },
        { label: "Career Guidance", to: "/candidate-login" },
      ],
    },
    {
      title: "For Companies",
      links: [
        { label: "Post a Job", to: "/recruiter-login" },
        { label: "Post an Internship", to: "/recruiter-login" },
      ],
    },
    {
      title: "Resources",
      links: [
        { label: "Grievance Redressal", to: "/grievance-redressal" },
        { label: "Privacy Policy", to: "/privacy-policy" },
        { label: "Terms of Services", to: "/terms&services" },
        { label: "Colleges & TPOs", to: "/colleges&tpos" },
      ],
    },
  ];

  const contactInfo = [
    {
      icon: Phone,
      label: "+91 9876543210",
      href: "tel:+919876543210",
    },
    {
      icon: Mail,
      label: "hello@Hireshala.com",
      href: "mailto:hello@Hireshala.com",
    },
  ];

  const socialLinks = [
    {
      label: "Instagram",
      href: "https://www.instagram.com/Hireshala.india/",
      icon: igIcon,
    },
    {
      label: "LinkedIn",
      href: "https://www.linkedin.com/company/Hireshala-india/about/",
      icon: LinkedinIcon,
    },
    {
      label: "WhatsApp",
      href: "https://whatsapp.com/channel/0029Vb7zrOT7IUYPl2N8Qc1a",
      icon: WhatsappIcon,
    },
    {
      label: "X",
      href: "https://x.com/Hireshala_india",
      icon: XIcon,
    },
    {
      label: "YouTube",
      href: "https://www.youtube.com/@Hireshala_India",
      icon: YoutubeIcon,
    },
  ];

  return (
    <footer className="w-full bg-gradient-to-b from-[#0047C0] to-[#012C78] text-white font-inter overflow-hidden">
      {/* =====================================================
          UPPER FOOTER
      ====================================================== */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pb-8 pt-10 md:pb-12 md:pt-14">
        {/* LOGO */}
        <div className="mb-8 md:mb-10 flex items-center justify-start">
          <Link
            to="/"
            className="inline-block transition-opacity hover:opacity-95 -ml-[32px] sm:-ml-[36px] md:-ml-[42px]"
          >
            <img
              src={Logo}
              alt="Hireshala - Recruit. Connect. Grow."
              className="h-10 w-auto object-contain md:h-12" loading="lazy" decoding="async" />
          </Link>
        </div>

        {/* MOBILE ACCORDION */}
        <div className="mb-8 block space-y-3 md:hidden">
          {navigationColumns.map((col, colIdx) => {
            const isOpen = openAccordion === col.title;

            return (
              <div key={colIdx} className="border-b border-white/15 pb-3">
                <button
                  type="button"
                  onClick={() => toggleAccordion(col.title)}
                  className="flex w-full items-center justify-between py-1 text-left text-base font-bold text-white focus:outline-none"
                >
                  <span>{col.title}</span>
                  <ChevronDown
                    size={20}
                    className={`transition-transform duration-200 ${isOpen ? "rotate-180 text-yellow-400" : "text-white/80"
                      }`}
                  />
                </button>

                {isOpen && (
                  <div className="mt-2 rounded-xl bg-[#012C95]/50 p-3.5">
                    <ul className="space-y-2.5 text-sm text-white/90">
                      {col.links.map((link, linkIdx) => {
                        const isInternal = link.to.startsWith("/");
                        return (
                          <li key={linkIdx}>
                            {isInternal ? (
                              <Link
                                to={link.to}
                                onClick={(e) => handleLinkClick(e, link.to)}
                                className={`inline-block transition-colors hover:text-yellow-400 ${
  col.title === "Resources" ? "underline underline-offset-4" : ""
}`}
                              >
                                {link.label}
                              </Link>
                            ) : (
                              <a
                                href={link.to}
                                onClick={(e) => handleLinkClick(e, link.to)}
                                className="inline-block transition-colors hover:text-yellow-400"
                              >
                                {link.label}
                              </a>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}

          {/* Contact Us (Mobile) */}
          <div className="border-b border-white/15 pb-3">
            <button
              type="button"
              onClick={() => toggleAccordion("Contact Us")}
              className="flex w-full items-center justify-between py-1 text-left text-base font-bold text-white focus:outline-none"
            >
              <span>Contact Us</span>
              <ChevronDown
                size={20}
                className={`transition-transform duration-200 ${openAccordion === "Contact Us" ? "rotate-180 text-yellow-400" : "text-white/80"
                  }`}
              />
            </button>

            {openAccordion === "Contact Us" && (
              <div className="mt-2 rounded-xl bg-[#012C95]/50 p-3.5">
                <ul className="space-y-3 text-sm text-white/90">
                  {contactInfo.map((info, infoIdx) => {
                    const IconComponent = info.icon;
                    return (
                      <li key={infoIdx} className="flex items-center gap-3">
                        <IconComponent size={18} className="shrink-0 text-white/90" />
                        <a href={info.href} className="transition-colors hover:text-yellow-400">
                          {info.label}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* Social Icons (Mobile) */}
          <div className="flex items-center justify-start gap-4 pt-4">
            {socialLinks.map((social, index) => (
              <a
                key={index}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={social.label}
                className="transition-transform duration-200 hover:scale-110"
              >
                <img
                  src={social.icon}
                  alt={social.label}
                  className="h-7 w-7 object-contain" loading="lazy" decoding="async" />
              </a>
            ))}
          </div>
        </div>

        {/* DESKTOP FOOTER GRID */}
        <div className="mb-10 hidden grid-cols-1 md:grid md:grid-cols-4 gap-8 lg:gap-12">
          {navigationColumns.map((col, colIdx) => (
            <div key={colIdx}>
              <h5 className="relative mb-4 inline-block pb-2 text-base font-bold tracking-wide text-white md:text-lg">
                {col.title}
                <span className="absolute bottom-0 left-0 h-[2px] w-8 bg-gradient-to-r from-white via-white/60 to-transparent" />
              </h5>

              <ul className="space-y-2.5 text-sm text-white/80">
                {col.links.map((link, linkIdx) => {
                  const isInternal = link.to.startsWith("/");
                  return (
                    <li key={linkIdx}>
                      {isInternal ? (
                        <Link
                          to={link.to}
                          onClick={(e) => handleLinkClick(e, link.to)}
                          className={`inline-block transition-colors hover:text-white ${
  col.title === "Resources" ? "underline underline-offset-4" : ""
}`}
                        >
                          {link.label}
                        </Link>
                      ) : (
                        <a
                          href={link.to}
                          onClick={(e) => handleLinkClick(e, link.to)}
                          className="inline-block transition-colors hover:text-white"
                        >
                          {link.label}
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          {/* Contact (Desktop) */}
          <div>
            <h5 className="relative mb-4 inline-block pb-2 text-base font-bold tracking-wide text-white md:text-lg">
              Contact us
              <span className="absolute bottom-0 left-0 h-[2px] w-8 bg-gradient-to-r from-white via-white/60 to-transparent" />
            </h5>

            <ul className="mb-6 space-y-3.5 text-sm text-white/80">
              {contactInfo.map((info, infoIdx) => {
                const IconComponent = info.icon;
                return (
                  <li key={infoIdx} className="flex items-center gap-3">
                    <IconComponent size={18} className="shrink-0 text-white/90" />
                    <a
                      href={info.href}
                      className="min-w-0 flex-1 break-all text-sm transition-colors hover:text-white"
                    >
                      {info.label}
                    </a>
                  </li>
                );
              })}
            </ul>

            {/* Social Icons (Desktop) */}
            <div className="flex items-center gap-4">
              {socialLinks.map((social, index) => (
                <a
                  key={index}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  className="transition-transform duration-200 hover:scale-110"
                >
                  <img
                    src={social.icon}
                    alt={social.label}
                    className="h-7 w-7 object-contain" loading="lazy" decoding="async" />
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* WHATSAPP CHANNEL BANNER */}
        <div className="mt-8 flex flex-col items-center justify-center  border-white/15 pt-8 px-4 text-center">
          <h4 className="text-sm font-semibold text-white md:text-lg">
            Stay Updated with Hireshala
          </h4>

          <p className="mt-1 max-w-2xl text-sm leading-6 text-white/80">
            Join our WhatsApp Channel for the latest job & internship opportunities.
          </p>

          <a
            href="https://whatsapp.com/channel/0029Vb7zrOT7IUYPl2N8Qc1a"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/80 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition-all duration-200 hover:bg-white hover:text-[#012C95] hover:shadow-lg focus:outline-none"
          >
            <img src={WhatsappIcon} alt="WhatsApp" className="w-5 h-5 shrink-0" loading="lazy" decoding="async" width="20" height="20" />
            <span>Join WhatsApp Channel</span>
          </a>
        </div>
      </div>

      {/* =====================================================
          BOTTOM FOOTER
      ====================================================== */}
      <div className="w-full border-t border-white/20 bg-[#012C95]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:px-6 py-4 sm:flex-row">
          {/* Verified Hiring Partners */}
          <div className="flex items-center gap-2 text-sm font-semibold text-white/95">
            <svg
              width="24"
              height="26"
              viewBox="0 0 28 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M14 1L26 5.5V14C26 21 21 26.5 14 30C7 26.5 2 21 2 14V5.5L14 1Z"
                fill="white"
              />
              <path
                d="M8 15.5L12 19.5L20 11.5"
                stroke="#012C95"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Verified Hiring Partners</span>
          </div>

          {/* Copyright */}
          <div className="text-sm font-light text-white/90">
            © {currentYear} Hireshala. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}