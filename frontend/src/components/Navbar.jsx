import React from "react";
import { AlertTriangle, RefreshCw, Truck } from "lucide-react";

const TABS = [
  { id: "volunteer", label: "Volunteer View" },
  { id: "shelter", label: "Shelter View" },
  { id: "logistics", label: "Live Logistics Log" },
];

export function Navbar({ activeTab, onTabChange, alertCount, loading, onRefresh }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm ring-1 ring-amber-600/20">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-slate-900">
              Blanket Run
            </h1>
            <p className="text-xs text-slate-500">Winter Relief Dispatch</p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/90 p-1">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
                {tab.id === "logistics" && alertCount > 0 && (
                  <span
                    className={`ml-1.5 inline-flex items-center rounded-full px-1.5 py-0.5 text-xs font-semibold ${
                      isActive
                        ? "bg-amber-500 text-white"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {alertCount > 0 && (
            <button
              type="button"
              onClick={() => onTabChange("logistics")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              {alertCount} Reroute {alertCount === 1 ? "Alert" : "Alerts"}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>
    </header>
  );
}
