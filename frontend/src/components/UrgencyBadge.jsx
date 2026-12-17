import React from "react";

const STYLES = {
  HIGH: "bg-red-600 text-white ring-red-700/30 shadow-sm",
  MEDIUM: "bg-amber-100 text-amber-900 ring-amber-600/30",
  LOW: "bg-slate-100 text-slate-600 ring-slate-500/20",
};

export function UrgencyBadge({ urgency }) {
  const level = (urgency || "MEDIUM").toUpperCase();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide ring-1 ring-inset ${
        STYLES[level] || STYLES.MEDIUM
      }`}
    >
      {level === "HIGH" && (
        <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
      )}
      {level}
    </span>
  );
}
