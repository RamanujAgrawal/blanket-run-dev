import React from "react";
import { AlertTriangle, Building2, PackageCheck, Truck } from "lucide-react";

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
  const activePickups = pickups.filter(
    (p) => p.status === "CLAIMED" || p.status === "IN_TRANSIT"
  );
  const inTransitCount = pickups.filter((p) => p.status === "IN_TRANSIT").length;
  const flaggedCount = pickups.filter(
    (p) => p.status === "IN_TRANSIT" && Boolean(p.alertMessage)
  ).length;

  const cards = [
    {
      label: "Available at Hubs",
      value: `${blanketsAvailable + jacketsAvailable}`,
      detail: `${blanketsAvailable} blankets · ${jacketsAvailable} jackets`,
      icon: PackageCheck,
      tone: "text-stone-700",
    },
    {
      label: "Open Shelter Need",
      value: `${blanketsNeeded + jacketsNeeded}`,
      detail: `${blanketsNeeded} blankets · ${jacketsNeeded} jackets`,
      icon: Building2,
      tone: "text-stone-700",
    },
    {
      label: "Active Volunteer Runs",
      value: `${activePickups.length}`,
      detail: `${inTransitCount} currently in transit`,
      icon: Truck,
      tone: "text-indigo-700",
    },
    {
      label: "Reroute Warnings",
      value: `${flaggedCount}`,
      detail: flaggedCount > 0 ? "Mid-route shelter changes" : "All active routes clear",
      icon: AlertTriangle,
      tone: flaggedCount > 0 ? "text-amber-700" : "text-emerald-700",
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-stone-500">
                {card.label}
              </span>
              <Icon className={`h-4 w-4 ${card.tone}`} />
            </div>
            <p className={`mt-2 text-2xl font-semibold tabular-nums ${card.tone}`}>
              {card.value}
            </p>
            <p className="mt-1 text-xs text-stone-500">{card.detail}</p>
          </div>
        );
      })}
    </section>
  );
}
