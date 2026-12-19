import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertTriangle, Inbox, KeyRound, LogOut, RefreshCw, Truck } from "lucide-react";

const TABS = [
  { id: "volunteer", label: "Volunteer View" },
  { id: "shelter", label: "Shelter View" },
  { id: "logistics", label: "Live Logistics Log" },
];

export function Navbar({
  activeTab,
  onTabChange,
  alertCount,
  loading,
  onRefresh,
  onOpenChangePassword,
  onLogout,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-3 text-left transition hover:opacity-90"
          title="Back to landing page"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/30 ring-1 ring-amber-600/20">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-slate-900">
              Blanket Run
            </h1>
            <p className="text-xs text-slate-500">Winter Relief Dispatch</p>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/90 p-1 sm:rounded-full">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`relative rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? "text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeTabPill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-slate-900 shadow-sm"
                  />
                )}
                <span className="relative z-10 inline-flex items-center">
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
                </span>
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
          <Link
            to="/intake"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Inbox className="h-4 w-4 text-slate-500" />
            <span className="hidden sm:inline">Intake</span>
          </Link>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={onOpenChangePassword}
            title="Change Password"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <KeyRound className="h-4 w-4 text-slate-500" />
            <span className="hidden md:inline">Change Password</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-xs transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
