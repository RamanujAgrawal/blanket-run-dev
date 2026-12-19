import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Split } from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
import { useValueFlash } from "../hooks/useValueFlash";

const STATUS_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "CLAIMED", label: "Claimed" },
  { id: "IN_TRANSIT", label: "In Transit" },
  { id: "ALERTS", label: "Alerts" },
  { id: "DELIVERED", label: "Delivered" },
  { id: "CANCELLED", label: "Cancelled" },
];

const URGENCY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 };

function SplitRerouteBar({
  pickup,
  shelters,
  currentShelter,
  isBusy,
  onSplitReroute,
}) {
  const needField =
    pickup.itemType === "jackets" ? "jacketsNeeded" : "blanketsNeeded";
  const pickupQty = Number(pickup.quantity || 0);

  const candidateShelters = useMemo(() => {
    return shelters
      .filter((s) => s.shelterId !== pickup.shelterId)
      .sort((a, b) => {
        if (a.shelterId === pickup.suggestedTargetShelterId) return -1;
        if (b.shelterId === pickup.suggestedTargetShelterId) return 1;
        const aHasNeed = Number(a[needField] || 0) > 0 ? 0 : 1;
        const bHasNeed = Number(b[needField] || 0) > 0 ? 0 : 1;
        if (aHasNeed !== bHasNeed) return aHasNeed - bHasNeed;
        const urgDiff =
          (URGENCY_RANK[(a.urgency || "").toUpperCase()] ?? 99) -
          (URGENCY_RANK[(b.urgency || "").toUpperCase()] ?? 99);
        if (urgDiff !== 0) return urgDiff;
        return Number(b[needField] || 0) - Number(a[needField] || 0);
      });
  }, [shelters, pickup.shelterId, pickup.suggestedTargetShelterId, needField]);

  const defaultKeep = useMemo(() => {
    if (
      pickup.surplusQuantity !== undefined &&
      pickup.surplusQuantity !== null &&
      Number(pickup.surplusQuantity) > 0 &&
      Number(pickup.surplusQuantity) <= pickupQty
    ) {
      return pickupQty - Number(pickup.surplusQuantity);
    }
    const shelterNeed = Number(currentShelter?.[needField] ?? 0);
    return Math.max(0, Math.min(pickupQty - 1, shelterNeed));
  }, [pickup.surplusQuantity, pickupQty, currentShelter, needField]);

  const [targetShelterId, setTargetShelterId] = useState(
    () => candidateShelters[0]?.shelterId || ""
  );

  useEffect(() => {
    if (
      candidateShelters.length > 0 &&
      (!targetShelterId ||
        !candidateShelters.some((s) => s.shelterId === targetShelterId))
    ) {
      setTargetShelterId(candidateShelters[0].shelterId);
    }
  }, [candidateShelters, targetShelterId]);

  if (candidateShelters.length === 0 || pickupQty <= 0) {
    return null;
  }

  const surplus = pickupQty - defaultKeep;
  if (surplus <= 0) return null;

  const selectedShelter = candidateShelters.find(
    (s) => s.shelterId === targetShelterId
  );
  const targetName =
    selectedShelter?.name ||
    pickup.suggestedTargetShelterName ||
    "target shelter";

  return (
    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/80 pt-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
          <Split className="h-3.5 w-3.5 text-amber-600" />
          Split &amp; Reroute
        </span>
        <select
          aria-label="Choose target shelter for surplus"
          value={targetShelterId}
          disabled={isBusy}
          onChange={(e) => setTargetShelterId(e.target.value)}
          className="w-full max-w-full rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-blue-700 focus:outline-none sm:w-auto"
        >
          {candidateShelters.map((shelter) => (
            <option key={shelter.shelterId} value={shelter.shelterId}>
              {shelter.name} ({shelter.urgency} · needs {shelter[needField]}{" "}
              {pickup.itemType})
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        disabled={isBusy || !targetShelterId}
        onClick={() =>
          onSplitReroute(pickup.pickupId, {
            keepQuantity: defaultKeep,
            targetShelterId,
          })
        }
        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-slate-900 to-blue-800 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:from-slate-800 hover:to-blue-700 active:scale-[0.98] disabled:opacity-50"
      >
        {defaultKeep > 0
          ? `Send ${defaultKeep} here & reroute ${surplus} to ${targetName}`
          : `Reroute all ${surplus} to ${targetName}`}
      </button>
    </div>
  );
}

export function LogisticsLogView({
  pickups,
  collectionPoints,
  shelters,
  onUpdateStatus,
  onReroutePickup,
  onSplitReroute,
  busyPickupId,
}) {
  const [statusFilter, setStatusFilter] = useState("ALL");

  const pointMap = useMemo(
    () => Object.fromEntries(collectionPoints.map((p) => [p.pointId, p])),
    [collectionPoints]
  );
  const shelterMap = useMemo(
    () => Object.fromEntries(shelters.map((s) => [s.shelterId, s])),
    [shelters]
  );

  const alertMap = useMemo(() => {
    const map = {};
    for (const pickup of pickups) {
      map[pickup.pickupId] = pickup.alertMessage || "";
    }
    return map;
  }, [pickups]);

  const didGainAlert = useCallback(
    (prev, next) => Boolean(next) && next !== prev,
    []
  );
  const flashingAlerts = useValueFlash(alertMap, didGainAlert, 1000);

  const visiblePickups = useMemo(() => {
    if (statusFilter === "ALL") return pickups;
    if (statusFilter === "ALERTS") {
      return pickups.filter((p) => Boolean(p.alertMessage));
    }
    return pickups.filter((p) => p.status === statusFilter);
  }, [pickups, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Live Logistics Log</h2>
          <p className="text-sm text-slate-500">
            Real-time pickup ledger across collection hubs and shelters.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-full border border-slate-200 bg-slate-100/90 p-1">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setStatusFilter(filter.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-all ${
                statusFilter === filter.id
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {visiblePickups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No pickups logged yet. Claim inventory from Volunteer View to create a run.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-200 hover:shadow-md">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left text-xs font-medium uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Volunteer</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiblePickups.map((pickup) => {
                  const isBusy = busyPickupId === pickup.pickupId;
                  const hasAlert = Boolean(pickup.alertMessage);
                  const isFlashing = Boolean(flashingAlerts[pickup.pickupId]);
                  const isMuted =
                    pickup.status === "DELIVERED" || pickup.status === "CANCELLED";

                  const rowClasses = isFlashing
                    ? "animate-flash-alert border-l-4 border-l-amber-500 bg-amber-50/90"
                    : hasAlert
                      ? "border-l-4 border-l-amber-500 bg-amber-50/80"
                      : isMuted
                        ? "bg-slate-50/60 opacity-65"
                        : "";

                  return (
                    <React.Fragment key={pickup.pickupId}>
                      <tr className={`transition-colors ${rowClasses}`}>
                        <td
                          className={`px-4 py-3.5 font-medium ${
                            isMuted ? "text-slate-500" : "text-slate-900"
                          }`}
                        >
                          {pickup.volunteerName}
                        </td>
                        <td
                          className={`px-4 py-3.5 ${
                            isMuted ? "text-slate-500" : "text-slate-700"
                          }`}
                        >
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            <span>{pointMap[pickup.pointId]?.name || pickup.pointId}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                            <span>{shelterMap[pickup.shelterId]?.name || pickup.shelterId}</span>
                          </span>
                          {pickup.note && (
                            <p className="mt-0.5 text-xs font-medium text-blue-700">
                              {pickup.note}
                            </p>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3.5 tabular-nums ${
                            isMuted ? "text-slate-500" : "text-slate-700"
                          }`}
                        >
                          {pickup.quantity} {pickup.itemType}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={pickup.status} hasAlert={hasAlert} />
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {pickup.status === "CLAIMED" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  onUpdateStatus(pickup.pickupId, "IN_TRANSIT")
                                }
                                className="rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white shadow-[0_2px_0_0_#1e3a8a] transition-all hover:bg-blue-800 active:translate-y-[1px] active:shadow-none disabled:opacity-50"
                              >
                                Mark In Transit
                              </button>
                            )}
                            {pickup.status === "IN_TRANSIT" && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    onUpdateStatus(pickup.pickupId, "DELIVERED")
                                  }
                                  className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  Mark Delivered
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onReroutePickup(pickup)}
                                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                                >
                                  Reroute
                                </button>
                              </>
                            )}
                            {(pickup.status === "CLAIMED" ||
                              pickup.status === "IN_TRANSIT") && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  onUpdateStatus(pickup.pickupId, "CANCELLED")
                                }
                                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {hasAlert && (
                        <tr
                          className={
                            isFlashing
                              ? "animate-flash-alert border-l-4 border-l-amber-500 bg-amber-100/90"
                              : "border-l-4 border-l-amber-500 bg-amber-50/80"
                          }
                        >
                          <td colSpan={5} className="px-4 py-2.5">
                            <div
                              className={`rounded-lg border px-3.5 py-2.5 text-xs text-amber-950 ${
                                isFlashing
                                  ? "animate-flash-alert border-red-400 bg-amber-100"
                                  : "border-amber-300 bg-white/80 shadow-xs"
                              }`}
                            >
                              <div className="flex items-start gap-2 font-medium">
                                <span className="relative mt-1 flex h-2 w-2 shrink-0" aria-hidden="true">
                                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                                  <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
                                </span>
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                                <span>{pickup.alertMessage}</span>
                              </div>

                              {pickup.status === "IN_TRANSIT" && (
                                <SplitRerouteBar
                                  pickup={pickup}
                                  shelters={shelters}
                                  currentShelter={shelterMap[pickup.shelterId]}
                                  isBusy={isBusy}
                                  onSplitReroute={onSplitReroute}
                                />
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
