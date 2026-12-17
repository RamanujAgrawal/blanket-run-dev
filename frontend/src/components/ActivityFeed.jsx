import React from "react";
import { Activity } from "lucide-react";

const TONE_DOTS = {
  success: "bg-emerald-500",
  conflict: "bg-red-500",
  alert: "bg-amber-500",
  info: "bg-indigo-500",
  neutral: "bg-stone-400",
};

const TONE_TEXT = {
  conflict: "text-red-800",
  alert: "text-amber-900",
  success: "text-stone-800",
  info: "text-stone-800",
  neutral: "text-stone-600",
};

export function ActivityFeed({ events, onClear }) {
  return (
    <aside className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between border-b border-stone-100 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-stone-500" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-600">
            Activity Feed
          </h2>
        </div>
        {events.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs text-stone-400 hover:text-stone-700"
          >
            Clear
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <p className="py-6 text-center text-xs text-stone-400">
          Events appear here as claims, conflicts, and need updates happen.
        </p>
      ) : (
        <ul className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
          {events.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-2.5 border-b border-stone-100/80 pb-2.5 text-xs last:border-b-0 last:pb-0"
            >
              <span
                className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                  TONE_DOTS[item.tone] || TONE_DOTS.neutral
                }`}
                aria-hidden="true"
              />
              <p className={`leading-relaxed ${TONE_TEXT[item.tone] || TONE_TEXT.neutral}`}>
                <span className="font-mono text-[11px] tabular-nums text-stone-400">
                  {item.timestamp}
                </span>
                <span className="mx-1 text-stone-300">—</span>
                <span>{item.message}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
