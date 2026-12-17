import React, { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

const URGENCY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export function RerouteModal({ pickup, shelters, onClose, onSubmit }) {
  const needField =
    pickup?.itemType === "jackets" ? "jacketsNeeded" : "blanketsNeeded";
  const candidateShelters = shelters
    .filter((s) => s.shelterId !== pickup?.shelterId)
    .sort((a, b) => {
      const aHasNeed = Number(a[needField] || 0) > 0 ? 0 : 1;
      const bHasNeed = Number(b[needField] || 0) > 0 ? 0 : 1;
      if (aHasNeed !== bHasNeed) return aHasNeed - bHasNeed;
      const urgDiff =
        (URGENCY_RANK[(a.urgency || "").toUpperCase()] ?? 99) -
        (URGENCY_RANK[(b.urgency || "").toUpperCase()] ?? 99);
      if (urgDiff !== 0) return urgDiff;
      return Number(b[needField] || 0) - Number(a[needField] || 0);
    });
  const [targetShelterId, setTargetShelterId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (pickup && candidateShelters.length > 0) {
      setTargetShelterId(candidateShelters[0].shelterId);
      setError(null);
    }
  }, [pickup]);

  if (!pickup) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!targetShelterId) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(pickup.pickupId, targetShelterId);
      onClose();
    } catch (err) {
      setError(err?.message || "Could not reroute pickup.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Reroute Active Pickup</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Reassign {pickup.volunteerName}&apos;s in-transit load ({pickup.quantity}{" "}
              {pickup.itemType}).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {pickup.alertMessage && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{pickup.alertMessage}</span>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wide text-stone-600">
              New Destination Shelter
            </label>
            <select
              value={targetShelterId}
              onChange={(e) => setTargetShelterId(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
            >
              {candidateShelters.map((shelter) => {
                const need =
                  pickup.itemType === "blankets"
                    ? shelter.blanketsNeeded
                    : shelter.jacketsNeeded;
                return (
                  <option key={shelter.shelterId} value={shelter.shelterId}>
                    {shelter.name} — {shelter.urgency} (needs {need} {pickup.itemType})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || candidateShelters.length === 0}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-[0_2px_0_0_#1e3a8a] transition-all hover:bg-blue-800 active:translate-y-[1px] active:shadow-none disabled:opacity-50"
            >
              {submitting ? "Rerouting..." : "Confirm Reroute"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
