import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

export function CollectionPointForm({ isOpen, initialPoint, onClose, onSubmit }) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [blanketsAvailable, setBlanketsAvailable] = useState("0");
  const [jacketsAvailable, setJacketsAvailable] = useState("0");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setName(initialPoint?.name || "");
      setLocation(initialPoint?.location || "");
      setBlanketsAvailable(String(initialPoint?.blanketsAvailable ?? 0));
      setJacketsAvailable(String(initialPoint?.jacketsAvailable ?? 0));
      setError(null);
    }
  }, [isOpen, initialPoint]);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    const blankets = Number(blanketsAvailable);
    const jackets = Number(jacketsAvailable);
    if (!Number.isInteger(blankets) || blankets < 0 || !Number.isInteger(jackets) || jackets < 0) {
      setError("Inventory counts must be non-negative whole numbers.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(
        {
          name: name.trim(),
          location: location.trim(),
          blanketsAvailable: blankets,
          jacketsAvailable: jackets,
        },
        initialPoint?.pointId || null
      );
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to save collection point.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {initialPoint ? "Update Collection Point" : "New Collection Point"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wide text-stone-600">
              Hub Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Downtown Civic Center"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wide text-stone-600">
              Address / Location
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. 210 Market St"
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium uppercase tracking-wide text-stone-600">
                Blankets Available
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={blanketsAvailable}
                onChange={(e) => setBlanketsAvailable(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 tabular-nums focus:border-stone-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium uppercase tracking-wide text-stone-600">
                Jackets Available
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={jacketsAvailable}
                onChange={(e) => setJacketsAvailable(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 tabular-nums focus:border-stone-900 focus:outline-none"
              />
            </div>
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
              disabled={submitting}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-[0_2px_0_0_#1e3a8a] transition-all hover:bg-blue-800 active:translate-y-[1px] active:shadow-none disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Hub"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
