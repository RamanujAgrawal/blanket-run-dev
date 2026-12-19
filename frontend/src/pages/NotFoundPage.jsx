import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Compass, Truck } from "lucide-react";

export function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-slate-50 text-[#0F172A]">
      {/* Subtle faint grid background accent */}
      <div
        className="pointer-events-none fixed inset-0 opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.14) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
        }}
        aria-hidden="true"
      />

      <header className="relative z-10 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-3 transition hover:opacity-90">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/30 ring-1 ring-amber-600/20">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-semibold tracking-tight text-slate-900">
                Blanket Run
              </span>
              <span className="block text-xs text-slate-500">
                Winter Relief Dispatch
              </span>
            </div>
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="w-full max-w-md rounded-2xl border border-slate-100 bg-white p-8 text-center shadow-lg"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30 ring-4 ring-amber-50">
            <Compass className="h-7 w-7" />
          </div>

          <p className="mt-5 text-6xl font-extrabold tracking-tight tabular-nums text-slate-900">
            404
          </p>
          <h1 className="mt-2 text-xl font-bold text-[#0F172A]">
            Page Not Found
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            This route doesn&apos;t exist or was moved. Head back to continue
            coordinating donations.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/"
              className="inline-flex flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-slate-900 to-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98]"
            >
              ← Go to Home Page
            </Link>
            <Link
              to="/intake"
              className="inline-flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98]"
            >
              Open Intake Portal
            </Link>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <Link
              to="/login"
              className="text-xs font-semibold text-slate-500 transition hover:text-blue-700"
            >
              Volunteer Admin Login →
            </Link>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
