import React from "react";

export default function PasswordRulesList({ password }) {
  if (!password) return null;

  const rules = [
    { label: "At least 8 characters", ok: password.length >= 8 },
    { label: "One uppercase letter", ok: /[A-Z]/.test(password) },
    { label: "One lowercase letter", ok: /[a-z]/.test(password) },
    { label: "One number", ok: /[0-9]/.test(password) },
    {
      label: "One special character",
      ok: /[!@#$%^&*(),.?":{}|<>_\-+=~`[\]\\/;']/.test(password),
    },
  ];

  return (
    <ul className="mt-2 space-y-1">
      {rules.map((rule, i) => (
        <li
          key={i}
          className="flex items-center gap-1.5 text-xs font-medium"
          style={{
            fontFamily: "Inter",
            fontWeight: 500,
            fontSize: "12px",
            lineHeight: "18px",
            color: rule.ok ? "#12B76A" : "#98A2B3",
          }}
        >
          <span>{rule.ok ? "✓" : "○"}</span>
          {rule.label}
        </li>
      ))}
    </ul>
  );
}
