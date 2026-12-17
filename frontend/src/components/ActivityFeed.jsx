import React from "react";
import { Activity } from "lucide-react";

const TONE_DOTS = {
  success: "bg-emerald-500",
  conflict: "bg-red-500",
  alert: "bg-amber-500",
  info: "bg-blue-600",
  neutral: "bg-slate-400",
};

const TONE_TEXT = {
  conflict: "text-red-800",
  alert: "text-amber-900",
  success: "text-slate-800",
  info: "text-slate-800",
  neutral: "text-slate-600",
};

export function ActivityFeed({ events, onClear }) {
  return (
    <aside className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-200 hover:shadow-md">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex rounded-lg bg-slate-100 p-1.5 text-slate-600">
            <Activity className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            Activity Feed
          </h2>
        </div>
        {events.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-slate-400 transition hover:text-slate-700"
          >
            Clear
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8">
          <p className="text-center text-xs text-slate-400">
            Events appear here as claims, conflicts, and need updates happen.
          </p>
        </div>
      ) : (
        <ul className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1 xl:max-h-[620px]">
          {events.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-2.5 border-b border-slate-100 pb-2.5 text-xs last:border-b-0 last:pb-0"
            >
              <span
                className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                  TONE_DOTS[item.tone] || TONE_DOTS.neutral
                }`}
                aria-hidden="true"
              />
              <p className={`leading-relaxed ${TONE_TEXT[item.tone] || TONE_TEXT.neutral}`}>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {item.timestamp}
                </span>
                <span className="mx-1 text-slate-300">—</span>
                <span>{item.message}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
