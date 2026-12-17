import React from "react";

const STYLES = {
  HIGH: "bg-rose-50 text-rose-700 ring-rose-600/20",
  MEDIUM: "bg-amber-50 text-amber-700 ring-amber-600/20",
  LOW: "bg-stone-100 text-stone-700 ring-stone-500/20",
};

export function UrgencyBadge({ urgency }) {
  const level = (urgency || "MEDIUM").toUpperCase();
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${
        STYLES[level] || STYLES.MEDIUM
      }`}
    >
      {level}
    </span>
  );
}
