import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  MapPin,
  ShieldCheck,
  Split,
  Truck,
} from "lucide-react";
import { api } from "../api/client";
import { getToken } from "../lib/auth";

const FEATURES = [
  {
    title: "Atomic Claims (409 Protection)",
    description:
      "DynamoDB transactions with ConditionExpression lock hub stock atomically and return HTTP 409 on competing claims.",
    icon: Lock,
    iconStyle: "bg-blue-50 text-blue-700 ring-blue-200/70",
  },
  {
    title: "Mid-Route Alerts",
    description:
      "When a shelter lowers its requirement mid-delivery, active IN_TRANSIT runs are flagged immediately with reroute suggestions.",
    icon: AlertTriangle,
    iconStyle: "bg-amber-50 text-amber-600 ring-amber-200/80",
  },
  {
    title: "Split & Reroute Surplus",
    description:
      "Deliver what the original shelter still needs and atomically redirect surplus items to another high-urgency shelter.",
    icon: Split,
    iconStyle: "bg-teal-50 text-teal-700 ring-teal-200/70",
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const [hubTotals, setHubTotals] = useState({ blankets: 113, jackets: 77 });

  const dashboardTarget = getToken() ? "/dashboard" : "/login";

  useEffect(() => {
    if (!getToken()) return undefined;
    let active = true;
    api
      .getDashboard()
      .then((res) => {
        if (!active || !Array.isArray(res?.collectionPoints) || res.collectionPoints.length === 0) {
          return;
        }
        const blankets = res.collectionPoints.reduce(
          (sum, p) => sum + Number(p.blanketsAvailable || 0),
          0
        );
        const jackets = res.collectionPoints.reduce(
          (sum, p) => sum + Number(p.jacketsAvailable || 0),
          0
        );
        setHubTotals({ blankets, jackets });
      })
      .catch(() => {
        // Keep initial snapshot counts if network is temporarily unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/30 ring-1 ring-amber-600/20">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-semibold tracking-tight text-[#0F172A]">
                Blanket Run
              </span>
              <span className="block text-xs text-slate-500">
                Winter Relief Dispatch
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              to="/intake"
              className="hidden rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 sm:inline-flex sm:text-sm"
            >
              Submit Donations / Needs
            </Link>
            <button
              type="button"
              onClick={() => navigate(dashboardTarget)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] sm:text-sm"
            >
              Open Dispatch Dashboard
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 lg:pt-14">
        <section className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="space-y-6"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-[#D97706]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              Winter Relief Dispatch Platform
            </span>

            <h1 className="text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl sm:leading-[1.1]">
              Turn Donated Blankets &amp; Jackets into{" "}
              <span className="text-[#D97706]">Guaranteed Deliveries</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Coordinate collection points, volunteer drivers, and warming shelters in
              real time—preventing double-claims atomically and rerouting surplus
              loads when needs shift mid-route.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate(dashboardTarget)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-[0_3px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] active:translate-y-[1px] active:shadow-none"
              >
                Open Dispatch Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>

              <Link
                to="/intake"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
              >
                Submit Donations / Needs
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
            className="relative mx-auto flex min-h-[370px] w-full max-w-xl items-center justify-center sm:min-h-[420px]"
          >
            {/* Isometric 3D City Grid Visual */}
            <div
              className="relative flex h-[280px] w-[300px] items-center justify-center sm:h-[320px] sm:w-[360px]"
              style={{ perspective: "1100px" }}
            >
              <div
                className="relative h-64 w-64 rounded-3xl border border-slate-200/90 bg-white shadow-[0_24px_48px_-16px_rgba(15,23,42,0.18)] sm:h-72 sm:w-72"
                style={{
                  transform: "rotateX(56deg) rotateZ(-36deg)",
                  transformStyle: "preserve-3d",
                  backgroundImage:
                    "linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)",
                  backgroundSize: "32px 32px",
                }}
              >
                <svg
                  viewBox="0 0 288 288"
                  className="absolute inset-0 h-full w-full overflow-visible"
                  fill="none"
                >
                  <defs>
                    <filter id="routeGlow" x="-30%" y="-30%" width="160%" height="160%">
                      <feGaussianBlur stdDeviation="3.5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  <path
                    d="M 56 80 L 144 80 L 144 168 L 228 168"
                    stroke="#FDE68A"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M 76 216 L 160 216 L 160 124 L 228 124"
                    stroke="#BFDBFE"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  <motion.path
                    d="M 56 80 L 144 80 L 144 168 L 228 168"
                    stroke="#D97706"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="14 10"
                    filter="url(#routeGlow)"
                    animate={{ strokeDashoffset: [0, -48] }}
                    transition={{ repeat: Infinity, duration: 1.8, ease: "linear" }}
                  />
                  <motion.path
                    d="M 76 216 L 160 216 L 160 124 L 228 124"
                    stroke="#1D4ED8"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="12 10"
                    filter="url(#routeGlow)"
                    animate={{ strokeDashoffset: [0, -44] }}
                    transition={{ repeat: Infinity, duration: 2.1, ease: "linear" }}
                  />

                  <circle cx="56" cy="80" r="10" fill="#F59E0B" />
                  <circle cx="56" cy="80" r="4.5" fill="#FFFFFF" />

                  <circle cx="76" cy="216" r="10" fill="#F59E0B" />
                  <circle cx="76" cy="216" r="4.5" fill="#FFFFFF" />

                  <circle cx="228" cy="124" r="10" fill="#1D4ED8" />
                  <circle cx="228" cy="124" r="4.5" fill="#FFFFFF" />

                  <circle cx="228" cy="168" r="10" fill="#0F766E" />
                  <circle cx="228" cy="168" r="4.5" fill="#FFFFFF" />
                </svg>

                <div className="absolute left-9 top-14 flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow-md">
                  <MapPin className="h-2.5 w-2.5" />
                  Hub
                </div>
                <div className="absolute bottom-14 right-6 flex items-center gap-1 rounded-full bg-blue-700 px-2 py-0.5 text-[10px] font-semibold text-white shadow-md">
                  <MapPin className="h-2.5 w-2.5" />
                  Shelter
                </div>
              </div>
            </div>

            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 4.5, ease: "easeInOut" }}
              className="absolute left-0 top-3 w-56 rounded-xl border border-amber-200/90 bg-white/85 p-3 shadow-lg backdrop-blur-md sm:left-2 sm:top-4 sm:w-64"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D97706]">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
                  </span>
                  Mid-Route Reroute Active
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-800">
                15 kept at Harbor Light · 5 surplus redirected
              </p>
            </motion.div>

            <motion.div
              animate={{ y: [0, 5, 0] }}
              transition={{ repeat: Infinity, duration: 5.2, ease: "easeInOut" }}
              className="absolute right-0 top-8 hidden w-52 rounded-xl border border-slate-200/90 bg-white/85 p-3 shadow-lg backdrop-blur-md sm:block"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Hub Stock
              </p>
              <div className="mt-1.5 flex items-center justify-between text-xs font-semibold tabular-nums text-slate-800">
                <span>{hubTotals.blankets} blankets</span>
                <span>{hubTotals.jackets} jackets</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <div className="h-1.5 rounded-full bg-blue-100">
                  <div className="h-full w-4/5 rounded-full bg-blue-600" />
                </div>
                <div className="h-1.5 rounded-full bg-teal-100">
                  <div className="h-full w-3/4 rounded-full bg-teal-600" />
                </div>
              </div>
            </motion.div>

            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ repeat: Infinity, duration: 4.8, delay: 0.6, ease: "easeInOut" }}
              className="absolute bottom-2 left-2 rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 shadow-lg backdrop-blur-md sm:bottom-4 sm:left-6"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Stock Reserved — 0 Conflicts
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Transactional DynamoDB inventory lock
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </section>

        <section className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
          {FEATURES.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.15 + index * 0.08 }}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <span
                  className={`inline-flex rounded-lg p-2 ring-1 ${feature.iconStyle}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <h2 className="mt-3 text-base font-semibold text-[#0F172A]">
                  {feature.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {feature.description}
                </p>
              </motion.div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
