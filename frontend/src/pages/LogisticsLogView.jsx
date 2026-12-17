import React, { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";

const STATUS_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "CLAIMED", label: "Claimed" },
  { id: "IN_TRANSIT", label: "In Transit" },
  { id: "ALERTS", label: "Alerts" },
  { id: "DELIVERED", label: "Delivered" },
  { id: "CANCELLED", label: "Cancelled" },
];

export function LogisticsLogView({
  pickups,
  collectionPoints,
  shelters,
  onUpdateStatus,
  onReroutePickup,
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
          <h2 className="text-lg font-semibold text-stone-900">Live Logistics Log</h2>
          <p className="text-sm text-stone-500">
            Real-time pickup ledger across collection hubs and shelters.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-stone-200 bg-white p-1">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setStatusFilter(filter.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                statusFilter === filter.id
                  ? "bg-stone-900 text-white"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {visiblePickups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
          No pickups logged yet. Claim inventory from Volunteer View to create a run.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-sm">
              <thead className="bg-stone-50">
                <tr className="text-left text-xs font-medium uppercase tracking-wider text-stone-500">
                  <th className="px-4 py-3">Volunteer</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visiblePickups.map((pickup) => {
                  const isBusy = busyPickupId === pickup.pickupId;
                  const hasAlert = Boolean(pickup.alertMessage);

                  return (
                    <React.Fragment key={pickup.pickupId}>
                      <tr className={hasAlert ? "bg-amber-50/40" : ""}>
                        <td className="px-4 py-3.5 font-medium text-stone-900">
                          {pickup.volunteerName}
                        </td>
                        <td className="px-4 py-3.5 text-stone-700">
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            <span>{pointMap[pickup.pointId]?.name || pickup.pointId}</span>
                            <ArrowRight className="h-3.5 w-3.5 text-stone-400" />
                            <span>{shelterMap[pickup.shelterId]?.name || pickup.shelterId}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-stone-700">
                          {pickup.quantity} {pickup.itemType}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={pickup.status} />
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
                                className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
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
                                  className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  Mark Delivered
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onReroutePickup(pickup)}
                                  className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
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
                                className="rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {hasAlert && (
                        <tr className="bg-amber-50">
                          <td colSpan={5} className="px-4 py-2.5">
                            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-100/80 px-3 py-2 text-xs font-medium text-amber-950">
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                              <span>{pickup.alertMessage}</span>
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
