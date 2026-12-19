import React, { useCallback, useMemo } from "react";
import { AlertTriangle, Layers, Shirt, Truck } from "lucide-react";
import { useValueFlash } from "../hooks/useValueFlash";

export function StatsBar({ collectionPoints, shelters, pickups }) {
  const blanketsAvailable = collectionPoints.reduce(
    (sum, p) => sum + Number(p.blanketsAvailable || 0),
    0
  );
  const jacketsAvailable = collectionPoints.reduce(
    (sum, p) => sum + Number(p.jacketsAvailable || 0),
    0
  );
  const blanketsNeeded = shelters.reduce(
    (sum, s) => sum + Number(s.blanketsNeeded || 0),
    0
  );
  const jacketsNeeded = shelters.reduce(
    (sum, s) => sum + Number(s.jacketsNeeded || 0),
    0
  );

  const claimedCount = pickups.filter((p) => p.status === "CLAIMED").length;
  const inTransitCount = pickups.filter((p) => p.status === "IN_TRANSIT").length;
  const activeCount = claimedCount + inTransitCount;
  const openAlerts = pickups.filter(
    (p) => p.status === "IN_TRANSIT" && Boolean(p.alertMessage)
  ).length;

  const kpiValues = useMemo(
    () => ({
      blankets: blanketsAvailable,
      jackets: jacketsAvailable,
      active: activeCount,
      alerts: openAlerts,
    }),
    [blanketsAvailable, jacketsAvailable, activeCount, openAlerts]
  );

  const shouldFlash = useCallback((prev, next, key) => {
    if (key === "blankets" || key === "jackets") return next < prev;
    if (key === "alerts") return next > prev;
    return next !== prev;
  }, []);

  const flashing = useValueFlash(kpiValues, shouldFlash, 1000);

  const cards = [
    {
      key: "blankets",
      label: "Total Blankets Available",
      value: blanketsAvailable,
      detail: `${blanketsNeeded} needed across ${shelters.length} shelters`,
      icon: Layers,
      tone: "text-slate-900",
      topAccent: "border-t-4 border-t-blue-600",
      iconWrap: "bg-blue-50 text-blue-700 ring-1 ring-blue-200/70",
      flashClass: "animate-flash-drop",
    },
    {
      key: "jackets",
      label: "Total Jackets Available",
      value: jacketsAvailable,
      detail: `${jacketsNeeded} needed across ${shelters.length} shelters`,
      icon: Shirt,
      tone: "text-slate-900",
      topAccent: "border-t-4 border-t-teal-600",
      iconWrap: "bg-teal-50 text-teal-700 ring-1 ring-teal-200/70",
      flashClass: "animate-flash-drop",
    },
    {
      key: "active",
      label: "Active Pickups",
      value: activeCount,
      detail: `${claimedCount} claimed · ${inTransitCount} in transit`,
      icon: Truck,
      tone: activeCount > 0 ? "text-blue-700" : "text-slate-900",
      topAccent: "border-t-4 border-t-slate-700",
      iconWrap: "bg-slate-100 text-slate-700 ring-1 ring-slate-200/80",
      flashClass: "animate-flash-alert",
    },
    {
      key: "alerts",
      label: "Open Alerts",
      value: openAlerts,
      detail: openAlerts > 0 ? "Mid-route reroute warnings" : "All routes clear",
      icon: AlertTriangle,
      tone: openAlerts > 0 ? "text-amber-800" : "text-emerald-700",
      topAccent: openAlerts > 0 ? "border-t-4 border-t-amber-500" : "border-t-4 border-t-emerald-500",
      iconWrap:
        openAlerts > 0
          ? "bg-amber-100 text-amber-600 ring-1 ring-amber-300/70"
          : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
      borderTone:
        openAlerts > 0 ? "border-amber-300 bg-amber-50/40" : "border-slate-200 bg-white",
      flashClass: "animate-flash-alert",
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        const isFlashing = Boolean(flashing[card.key]);
        return (
          <div
            key={card.key}
            className={`rounded-xl border px-4 py-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
              card.topAccent
            } ${card.borderTone || "border-slate-200 bg-white"} ${
              isFlashing ? card.flashClass : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {card.label}
              </span>
              <span className={`inline-flex rounded-lg p-2 ${card.iconWrap}`}>
                <Icon className="h-4 w-4 shrink-0" />
              </span>
            </div>
            <p className={`mt-1.5 text-2xl font-semibold tabular-nums ${card.tone}`}>
              {card.value}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{card.detail}</p>
          </div>
        );
      })}
    </section>
  );
}
