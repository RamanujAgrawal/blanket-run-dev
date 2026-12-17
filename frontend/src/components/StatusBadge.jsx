import React from "react";
import { AlertTriangle } from "lucide-react";

const STATUS_STYLES = {
  CLAIMED: "bg-blue-50 text-blue-700 ring-blue-600/20",
  IN_TRANSIT: "bg-indigo-50 text-indigo-700 ring-indigo-600/25",
  DELIVERED: "bg-emerald-50 text-emerald-700/80 ring-emerald-600/15",
  CANCELLED: "bg-slate-100 text-slate-500 ring-slate-400/20",
};

const LABELS = {
  CLAIMED: "Claimed",
  IN_TRANSIT: "In Transit",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export function StatusBadge({ status, hasAlert = false }) {
  const code = (status || "CLAIMED").toUpperCase();

  if (code === "IN_TRANSIT" && hasAlert) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-semibold text-white ring-1 ring-inset ring-red-600/40 shadow-sm">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        In Transit · Reroute Alert
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
        STATUS_STYLES[code] || STATUS_STYLES.CLAIMED
      }`}
    >
      {LABELS[code] || code}
    </span>
  );
}
