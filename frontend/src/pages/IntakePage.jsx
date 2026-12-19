import React, { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  PackagePlus,
  Truck,
} from "lucide-react";
import { api } from "../api/client";

const URGENCY_OPTIONS = [
  { value: "HIGH", label: "HIGH", activeClass: "bg-red-600 text-white ring-red-700/30" },
  { value: "MEDIUM", label: "MEDIUM", activeClass: "bg-amber-500 text-white ring-amber-600/30" },
  { value: "LOW", label: "LOW", activeClass: "bg-slate-800 text-white ring-slate-900/20" },
];

export function IntakePage() {
  // Supply form state
  const [supplyForm, setSupplyForm] = useState({
    name: "",
    location: "",
    contactName: "",
    contactPhone: "",
    blanketsAvailable: "15",
    jacketsAvailable: "10",
    notes: "",
  });
  const [supplyBusy, setSupplyBusy] = useState(false);
  const [supplyError, setSupplyError] = useState(null);
  const [supplyConfirmation, setSupplyConfirmation] = useState(null);

  // Shelter form state
  const [shelterForm, setShelterForm] = useState({
    name: "",
    location: "",
    contactName: "",
    contactPhone: "",
    blanketsNeeded: "20",
    jacketsNeeded: "10",
    urgency: "HIGH",
    notes: "",
  });
  const [shelterBusy, setShelterBusy] = useState(false);
  const [shelterError, setShelterError] = useState(null);
  const [shelterConfirmation, setShelterConfirmation] = useState(null);

  async function handleSupplySubmit(e) {
    e.preventDefault();
    setSupplyError(null);
    setSupplyConfirmation(null);

    const blankets = Number.parseInt(supplyForm.blanketsAvailable, 10) || 0;
    const jackets = Number.parseInt(supplyForm.jacketsAvailable, 10) || 0;
    if (blankets < 0 || jackets < 0 || (blankets === 0 && jackets === 0)) {
      setSupplyError("Please enter at least 1 blanket or jacket available for pickup.");
      return;
    }

    setSupplyBusy(true);
    try {
      const res = await api.submitSupplyIntake({
        name: supplyForm.name.trim(),
        location: supplyForm.location.trim(),
        contactName: supplyForm.contactName.trim(),
        contactPhone: supplyForm.contactPhone.trim(),
        blanketsAvailable: blankets,
        jacketsAvailable: jackets,
        notes: supplyForm.notes.trim(),
      });
      setSupplyConfirmation(
        `Submitted ${blankets} blankets and ${jackets} jackets from ${res.collectionPoint?.name || supplyForm.name}. Dispatchers can now assign a pickup.`
      );
      setSupplyForm({
        name: "",
        location: "",
        contactName: "",
        contactPhone: "",
        blanketsAvailable: "15",
        jacketsAvailable: "10",
        notes: "",
      });
    } catch (err) {
      setSupplyError(err?.message || "Could not submit supply report.");
    } finally {
      setSupplyBusy(false);
    }
  }

  async function handleShelterSubmit(e) {
    e.preventDefault();
    setShelterError(null);
    setShelterConfirmation(null);

    const blankets = Number.parseInt(shelterForm.blanketsNeeded, 10) || 0;
    const jackets = Number.parseInt(shelterForm.jacketsNeeded, 10) || 0;
    if (blankets < 0 || jackets < 0 || (blankets === 0 && jackets === 0)) {
      setShelterError("Please request at least 1 blanket or jacket.");
      return;
    }

    setShelterBusy(true);
    try {
      const res = await api.submitShelterIntake({
        name: shelterForm.name.trim(),
        location: shelterForm.location.trim(),
        contactName: shelterForm.contactName.trim(),
        contactPhone: shelterForm.contactPhone.trim(),
        blanketsNeeded: blankets,
        jacketsNeeded: jackets,
        urgency: shelterForm.urgency,
        notes: shelterForm.notes.trim(),
      });
      setShelterConfirmation(
        `Logged ${shelterForm.urgency} request for ${res.shelter?.name || shelterForm.name} (${blankets} blankets, ${jackets} jackets). Visible immediately on the dispatch board.`
      );
      setShelterForm({
        name: "",
        location: "",
        contactName: "",
        contactPhone: "",
        blanketsNeeded: "20",
        jacketsNeeded: "10",
        urgency: "HIGH",
        notes: "",
      });
    } catch (err) {
      setShelterError(err?.message || "Could not submit shelter request.");
    } finally {
      setShelterBusy(false);
    }
  }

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
                Community Intake Portal
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
            >
              Overview
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] sm:text-sm"
            >
              Open Dispatch Dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-xs">
            Open Access · No Account Required
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
            Community Donation &amp; Shelter Intake
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
            Donation hubs can report ready stock for volunteer pickup, and shelters can
            submit urgent winter supply needs directly to the live dispatch queue.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Supply Home Card */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="rounded-xl border border-slate-200 border-t-4 border-t-blue-600 bg-white p-6 shadow-sm transition-all hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#0F172A]">
                  Supply Home: Report Donations
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Publish available blankets and jackets for volunteer dispatch.
                </p>
              </div>
              <span className="inline-flex rounded-lg bg-blue-50 p-2 text-blue-700 ring-1 ring-blue-200/70">
                <PackagePlus className="h-5 w-5" />
              </span>
            </div>

            {supplyError && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{supplyError}</span>
              </div>
            )}

            {supplyConfirmation && (
              <div className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{supplyConfirmation}</span>
                </div>
                <Link
                  to="/dashboard"
                  className="shrink-0 font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  View Board →
                </Link>
              </div>
            )}

            <form onSubmit={handleSupplySubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Organization / Hub Name
                  </label>
                  <input
                    type="text"
                    required
                    value={supplyForm.name}
                    onChange={(e) =>
                      setSupplyForm((s) => ({ ...s, name: e.target.value }))
                    }
                    placeholder="e.g. Oakwood Community Church"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Pickup Address
                  </label>
                  <input
                    type="text"
                    required
                    value={supplyForm.location}
                    onChange={(e) =>
                      setSupplyForm((s) => ({ ...s, location: e.target.value }))
                    }
                    placeholder="e.g. 120 Oakwood Ave"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Contact Name
                  </label>
                  <input
                    type="text"
                    required
                    value={supplyForm.contactName}
                    onChange={(e) =>
                      setSupplyForm((s) => ({ ...s, contactName: e.target.value }))
                    }
                    placeholder="e.g. Elena Rostova"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={supplyForm.contactPhone}
                    onChange={(e) =>
                      setSupplyForm((s) => ({ ...s, contactPhone: e.target.value }))
                    }
                    placeholder="e.g. (555) 234-5678"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3">
                  <label className="block text-xs font-medium text-slate-700">
                    Blankets Available
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={supplyForm.blanketsAvailable}
                    onChange={(e) =>
                      setSupplyForm((s) => ({
                        ...s,
                        blanketsAvailable: e.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div className="rounded-lg border border-teal-100 bg-teal-50/60 p-3">
                  <label className="block text-xs font-medium text-slate-700">
                    Jackets Available
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={supplyForm.jacketsAvailable}
                    onChange={(e) =>
                      setSupplyForm((s) => ({
                        ...s,
                        jacketsAvailable: e.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Drop-off / Pickup Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={supplyForm.notes}
                  onChange={(e) =>
                    setSupplyForm((s) => ({ ...s, notes: e.target.value }))
                  }
                  placeholder="Loading dock hours, gate code, boxed vs bagged..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={supplyBusy}
                className="w-full rounded-lg bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#0f172a] transition-all hover:from-slate-800 hover:to-blue-800 active:scale-[0.98] disabled:opacity-50"
              >
                {supplyBusy ? "Submitting Stock..." : "Submit Available Stock"}
              </button>
            </form>
          </motion.section>

          {/* Shelter Home Card */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="rounded-xl border border-slate-200 border-t-4 border-t-amber-500 bg-white p-6 shadow-sm transition-all hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#0F172A]">
                  Shelter Home: Request Needs
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Request blankets and jackets with live urgency priority.
                </p>
              </div>
              <span className="inline-flex rounded-lg bg-amber-50 p-2 text-[#D97706] ring-1 ring-amber-200/80">
                <Building2 className="h-5 w-5" />
              </span>
            </div>

            {shelterError && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{shelterError}</span>
              </div>
            )}

            {shelterConfirmation && (
              <div className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{shelterConfirmation}</span>
                </div>
                <Link
                  to="/dashboard"
                  className="shrink-0 font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  View Board →
                </Link>
              </div>
            )}

            <form onSubmit={handleShelterSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Shelter Name
                  </label>
                  <input
                    type="text"
                    required
                    value={shelterForm.name}
                    onChange={(e) =>
                      setShelterForm((s) => ({ ...s, name: e.target.value }))
                    }
                    placeholder="e.g. Riverfront Warming Center"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Shelter Address
                  </label>
                  <input
                    type="text"
                    required
                    value={shelterForm.location}
                    onChange={(e) =>
                      setShelterForm((s) => ({ ...s, location: e.target.value }))
                    }
                    placeholder="e.g. 19 River Rd"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    On-Site Contact
                  </label>
                  <input
                    type="text"
                    required
                    value={shelterForm.contactName}
                    onChange={(e) =>
                      setShelterForm((s) => ({
                        ...s,
                        contactName: e.target.value,
                      }))
                    }
                    placeholder="e.g. Marcus Vance"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={shelterForm.contactPhone}
                    onChange={(e) =>
                      setShelterForm((s) => ({
                        ...s,
                        contactPhone: e.target.value,
                      }))
                    }
                    placeholder="e.g. (555) 876-5432"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3">
                  <label className="block text-xs font-medium text-slate-700">
                    Blankets Needed
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={shelterForm.blanketsNeeded}
                    onChange={(e) =>
                      setShelterForm((s) => ({
                        ...s,
                        blanketsNeeded: e.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div className="rounded-lg border border-teal-100 bg-teal-50/60 p-3">
                  <label className="block text-xs font-medium text-slate-700">
                    Jackets Needed
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={shelterForm.jacketsNeeded}
                    onChange={(e) =>
                      setShelterForm((s) => ({
                        ...s,
                        jacketsNeeded: e.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-600">
                  Urgency Level
                </span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {URGENCY_OPTIONS.map((opt) => {
                    const isSelected = shelterForm.urgency === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setShelterForm((s) => ({ ...s, urgency: opt.value }))
                        }
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 ring-inset transition-all active:scale-[0.98] ${
                          isSelected
                            ? `${opt.activeClass} shadow-sm`
                            : "bg-slate-100 text-slate-600 ring-slate-200 hover:bg-slate-200/70"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Delivery Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={shelterForm.notes}
                  onChange={(e) =>
                    setShelterForm((s) => ({ ...s, notes: e.target.value }))
                  }
                  placeholder="Night intake entrance, parking instructions, sizing notes..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={shelterBusy}
                className="w-full rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_0_0_#b45309] transition-all hover:from-amber-700 hover:to-amber-600 active:scale-[0.98] disabled:opacity-50"
              >
                {shelterBusy ? "Submitting Request..." : "Submit Shelter Request"}
              </button>
            </form>
          </motion.section>
        </div>
      </main>
    </div>
  );
}
