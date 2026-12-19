import React from "react";
import { Activity } from "lucide-react";

const TONE_DOTS = {
  claim: "bg-blue-600 ring-blue-100",
  conflict: "bg-red-500 ring-red-100",
  alert: "bg-amber-500 ring-amber-100",
  success: "bg-emerald-500 ring-emerald-100",
  info: "bg-indigo-600 ring-indigo-100",
  neutral: "bg-slate-400 ring-slate-100",
};

const TONE_TEXT = {
  claim: "text-slate-800",
  conflict: "text-red-800 font-medium",
  alert: "text-amber-900 font-medium",
  success: "text-slate-800",
  info: "text-slate-800",
  neutral: "text-slate-600",
};

export function ActivityFeed({ events, onClear }) {
  return (
    <aside className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:shadow-md">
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
        <ul className="ml-2 mt-4 flex-1 space-y-3.5 overflow-y-auto border-l-2 border-slate-200 pl-4 pr-1 xl:max-h-[620px]">
          {events.map((item) => (
            <li key={item.id} className="relative text-xs">
              <span
                className={`absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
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
