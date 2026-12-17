import React from "react";

const STATUS_STYLES = {
  CLAIMED: "bg-sky-50 text-sky-700 ring-sky-600/20",
  IN_TRANSIT: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  DELIVERED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  CANCELLED: "bg-stone-100 text-stone-600 ring-stone-500/20",
};

const LABELS = {
  CLAIMED: "Claimed",
  IN_TRANSIT: "In Transit",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export function StatusBadge({ status }) {
  const code = (status || "CLAIMED").toUpperCase();
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        STATUS_STYLES[code] || STATUS_STYLES.CLAIMED
      }`}
    >
      {LABELS[code] || code}
    </span>
  );
}
