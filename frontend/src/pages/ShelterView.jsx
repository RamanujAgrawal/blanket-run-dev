import React, { useCallback, useMemo, useState } from "react";
import { MapPin, Minus, Phone, Plus } from "lucide-react";
import { UrgencyBadge } from "../components/UrgencyBadge";
import { useValueFlash } from "../hooks/useValueFlash";

export function ShelterView({
  shelters,
  pickups,
  onAdjustNeed,
  onCreateShelter,
}) {
  const [updatingKey, setUpdatingKey] = useState(null);

  const needMap = useMemo(() => {
    const map = {};
    for (const shelter of shelters) {
      map[`${shelter.shelterId}:blanketsNeeded`] = Number(shelter.blanketsNeeded || 0);
      map[`${shelter.shelterId}:jacketsNeeded`] = Number(shelter.jacketsNeeded || 0);
    }
    return map;
  }, [shelters]);

  const didReduce = useCallback((prev, next) => next < prev, []);
  const flashingNeeds = useValueFlash(needMap, didReduce, 1000);

  function getInboundCounts(shelterId) {
    return pickups
      .filter((p) => p.shelterId === shelterId && p.status === "IN_TRANSIT")
      .reduce(
        (acc, p) => {
          if (p.itemType === "blankets") acc.blankets += Number(p.quantity || 0);
          if (p.itemType === "jackets") acc.jackets += Number(p.quantity || 0);
          return acc;
        },
        { blankets: 0, jackets: 0 }
      );
  }

  async function handleDelta(shelter, field, delta) {
    const current = Number(shelter[field] || 0);
    const nextValue = Math.max(0, current + delta);
    if (nextValue === current) return;

    const key = `${shelter.shelterId}:${field}`;
    setUpdatingKey(key);
    try {
      await onAdjustNeed(shelter.shelterId, { [field]: nextValue });
    } finally {
      setUpdatingKey(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Shelters — Live Requirements
          </h2>
          <p className="text-sm text-slate-500">
            Adjust shelter blanket and jacket needs immediately. Reducing need below inbound
            in-transit quantities flags affected pickups for rerouting.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateShelter}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" />
          Add Shelter
        </button>
      </div>

      {shelters.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No shelters registered yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {shelters.map((shelter) => {
            const inbound = getInboundCounts(shelter.shelterId);
            const blanketsBusy = updatingKey === `${shelter.shelterId}:blanketsNeeded`;
            const jacketsBusy = updatingKey === `${shelter.shelterId}:jacketsNeeded`;
            const flashBlankets = Boolean(
              flashingNeeds[`${shelter.shelterId}:blanketsNeeded`]
            );
            const flashJackets = Boolean(
              flashingNeeds[`${shelter.shelterId}:jacketsNeeded`]
            );
            const isHighUrgency = (shelter.urgency || "").toUpperCase() === "HIGH";

            return (
              <div
                key={shelter.shelterId}
                className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  flashBlankets || flashJackets
                    ? "animate-flash-alert border-amber-400"
                    : isHighUrgency
                      ? "border-red-300 ring-1 ring-red-200/70"
                      : "border-slate-200"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      {shelter.name}
                    </h3>
                    <UrgencyBadge urgency={shelter.urgency} />
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {shelter.location}
                  </p>
                  {(shelter.contactName || shelter.notes) && (
                    <div className="mt-2 space-y-0.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                      {shelter.contactName && (
                        <p className="flex items-center gap-1 font-medium text-slate-700">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {shelter.contactName}
                          {shelter.contactPhone ? ` · ${shelter.contactPhone}` : ""}
                        </p>
                      )}
                      {shelter.notes && <p className="text-slate-500">{shelter.notes}</p>}
                    </div>
                  )}

                  <div className="mt-4 space-y-3">
                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                        flashBlankets
                          ? "animate-flash-alert border-amber-400 bg-amber-50"
                          : "border-blue-100/70 bg-blue-50/45"
                      }`}
                    >
                      <div>
                        <span className="text-xs font-medium text-slate-600">
                          Blankets Needed
                        </span>
                        <p className="text-2xl font-semibold tabular-nums text-slate-900">
                          {shelter.blanketsNeeded}
                        </p>
                        <p className="text-xs tabular-nums text-blue-700">
                          {inbound.blankets} inbound in transit
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={blanketsBusy || Number(shelter.blanketsNeeded) <= 0}
                          onClick={() => handleDelta(shelter, "blanketsNeeded", -5)}
                          className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                          title="Decrease blankets needed by 5"
                        >
                          -5
                        </button>
                        <button
                          type="button"
                          disabled={blanketsBusy || Number(shelter.blanketsNeeded) <= 0}
                          onClick={() => handleDelta(shelter, "blanketsNeeded", -1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                          aria-label="Decrease blankets needed by 1"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={blanketsBusy}
                          onClick={() => handleDelta(shelter, "blanketsNeeded", 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                          aria-label="Increase blankets needed by 1"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={blanketsBusy}
                          onClick={() => handleDelta(shelter, "blanketsNeeded", 5)}
                          className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                          title="Increase blankets needed by 5"
                        >
                          +5
                        </button>
                      </div>
                    </div>

                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                        flashJackets
                          ? "animate-flash-alert border-amber-400 bg-amber-50"
                          : "border-teal-100/70 bg-teal-50/45"
                      }`}
                    >
                      <div>
                        <span className="text-xs font-medium text-slate-600">
                          Jackets Needed
                        </span>
                        <p className="text-2xl font-semibold tabular-nums text-slate-900">
                          {shelter.jacketsNeeded}
                        </p>
                        <p className="text-xs tabular-nums text-teal-700">
                          {inbound.jackets} inbound in transit
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={jacketsBusy || Number(shelter.jacketsNeeded) <= 0}
                          onClick={() => handleDelta(shelter, "jacketsNeeded", -5)}
                          className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                          title="Decrease jackets needed by 5"
                        >
                          -5
                        </button>
                        <button
                          type="button"
                          disabled={jacketsBusy || Number(shelter.jacketsNeeded) <= 0}
                          onClick={() => handleDelta(shelter, "jacketsNeeded", -1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                          aria-label="Decrease jackets needed by 1"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={jacketsBusy}
                          onClick={() => handleDelta(shelter, "jacketsNeeded", 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                          aria-label="Increase jackets needed by 1"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={jacketsBusy}
                          onClick={() => handleDelta(shelter, "jacketsNeeded", 5)}
                          className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                          title="Increase jackets needed by 5"
                        >
                          +5
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
