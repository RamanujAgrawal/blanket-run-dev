import React, { useCallback, useEffect, useMemo, useState } from "react";
import { MapPin, Plus, Users } from "lucide-react";
import { useValueFlash } from "../hooks/useValueFlash";

function CollectionPointCard({
  point,
  shelters,
  maxBlankets,
  maxJackets,
  flashBlankets,
  flashJackets,
  onClaim,
  onSimulateConcurrent,
}) {
  const [volunteerName, setVolunteerName] = useState("Volunteer 1");
  const [shelterId, setShelterId] = useState(shelters[0]?.shelterId || "");
  const [itemType, setItemType] = useState("blankets");
  const [quantity, setQuantity] = useState("10");
  const [busyAction, setBusyAction] = useState(null);

  useEffect(() => {
    if (!shelterId && shelters.length > 0) {
      setShelterId(shelters[0].shelterId);
    } else if (
      shelterId &&
      shelters.length > 0 &&
      !shelters.some((s) => s.shelterId === shelterId)
    ) {
      setShelterId(shelters[0].shelterId);
    }
  }, [shelters, shelterId]);

  const parsedQty = Math.max(1, Number.parseInt(quantity, 10) || 1);
  const blanketsCount = Number(point.blanketsAvailable || 0);
  const jacketsCount = Number(point.jacketsAvailable || 0);
  const available = itemType === "blankets" ? blanketsCount : jacketsCount;
  const blanketsPct = Math.min(100, Math.round((blanketsCount / maxBlankets) * 100));
  const jacketsPct = Math.min(100, Math.round((jacketsCount / maxJackets) * 100));
  const cardFlashing = flashBlankets || flashJackets;

  async function handleClaimSubmit(e) {
    e.preventDefault();
    if (!shelterId || !volunteerName.trim()) return;
    setBusyAction("claim");
    try {
      await onClaim({
        volunteerName: volunteerName.trim(),
        pointId: point.pointId,
        shelterId,
        itemType,
        quantity: parsedQty,
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConcurrentClick() {
    if (!shelterId) return;
    setBusyAction("concurrent");
    try {
      await onSimulateConcurrent({
        pointId: point.pointId,
        shelterId,
        itemType,
        quantity: parsedQty,
        volunteerA: volunteerName.trim() || "Volunteer A",
        volunteerB: "Volunteer B",
      });
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div
      className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        cardFlashing ? "animate-flash-drop border-red-400" : "border-slate-200"
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{point.name}</h3>
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5" />
              {point.location}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div
            className={`rounded-lg border p-3 transition-colors ${
              flashBlankets
                ? "animate-flash-drop border-red-400 bg-red-50"
                : "border-blue-100/80 bg-blue-50/60"
            }`}
          >
            <span className="text-xs font-medium text-slate-600">Blankets in Stock</span>
            <p
              className={`mt-0.5 text-2xl font-semibold tabular-nums ${
                flashBlankets ? "text-red-700" : "text-slate-900"
              }`}
            >
              {point.blanketsAvailable}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${blanketsPct}%` }}
              />
            </div>
          </div>

          <div
            className={`rounded-lg border p-3 transition-colors ${
              flashJackets
                ? "animate-flash-drop border-red-400 bg-red-50"
                : "border-teal-100/80 bg-teal-50/60"
            }`}
          >
            <span className="text-xs font-medium text-slate-600">Jackets in Stock</span>
            <p
              className={`mt-0.5 text-2xl font-semibold tabular-nums ${
                flashJackets ? "text-red-700" : "text-slate-900"
              }`}
            >
              {point.jacketsAvailable}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-teal-100">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-300"
                style={{ width: `${jacketsPct}%` }}
              />
            </div>
          </div>
        </div>

        <form onSubmit={handleClaimSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Volunteer Name
            </label>
            <input
              type="text"
              required
              value={volunteerName}
              onChange={(e) => setVolunteerName(e.target.value)}
              placeholder="Enter volunteer name"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Destination Shelter
            </label>
            <select
              value={shelterId}
              onChange={(e) => setShelterId(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            >
              {shelters.map((shelter) => (
                <option key={shelter.shelterId} value={shelter.shelterId}>
                  {shelter.name} ({shelter.urgency}) — needs{" "}
                  {itemType === "blankets"
                    ? shelter.blanketsNeeded
                    : shelter.jacketsNeeded}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Item</label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                <option value="blankets">Blankets</option>
                <option value="jackets">Jackets</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Quantity
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Selected hub stock:{" "}
            <strong className="tabular-nums text-slate-900">{available}</strong>{" "}
            {itemType}
          </p>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={busyAction !== null || shelters.length === 0}
              className="w-full rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-medium text-white shadow-[0_2px_0_0_#1e3a8a] transition-all hover:bg-blue-800 active:translate-y-[1px] active:shadow-none disabled:opacity-50"
            >
              {busyAction === "claim" ? "Claiming..." : "Claim Pickup"}
            </button>

            <button
              type="button"
              disabled={busyAction !== null || shelters.length === 0}
              onClick={handleConcurrentClick}
              title="Sends two simultaneous claim requests for the same stock"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Users className="h-3.5 w-3.5" />
              {busyAction === "concurrent"
                ? "Running Concurrent Claims..."
                : "Simulate Concurrent Claim"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function VolunteerView({
  collectionPoints,
  shelters,
  onClaim,
  onSimulateConcurrent,
  onCreatePoint,
}) {
  const stockMap = useMemo(() => {
    const map = {};
    for (const point of collectionPoints) {
      map[`${point.pointId}:blankets`] = Number(point.blanketsAvailable || 0);
      map[`${point.pointId}:jackets`] = Number(point.jacketsAvailable || 0);
    }
    return map;
  }, [collectionPoints]);

  const maxBlankets = useMemo(
    () =>
      Math.max(
        60,
        ...collectionPoints.map((p) => Number(p.blanketsAvailable || 0))
      ),
    [collectionPoints]
  );
  const maxJackets = useMemo(
    () =>
      Math.max(
        40,
        ...collectionPoints.map((p) => Number(p.jacketsAvailable || 0))
      ),
    [collectionPoints]
  );

  const didDrop = useCallback((prev, next) => next < prev, []);
  const flashingStock = useValueFlash(stockMap, didDrop, 1000);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Collection Points — Volunteer Dispatch
          </h2>
          <p className="text-sm text-slate-500">
            Select a destination shelter, item type, and quantity to atomically reserve stock.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreatePoint}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" />
          Add Collection Point
        </button>
      </div>

      {collectionPoints.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No collection points available yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {collectionPoints.map((point) => (
            <CollectionPointCard
              key={point.pointId}
              point={point}
              shelters={shelters}
              maxBlankets={maxBlankets}
              maxJackets={maxJackets}
              flashBlankets={Boolean(flashingStock[`${point.pointId}:blankets`])}
              flashJackets={Boolean(flashingStock[`${point.pointId}:jackets`])}
              onClaim={onClaim}
              onSimulateConcurrent={onSimulateConcurrent}
            />
          ))}
        </div>
      )}
    </div>
  );
}
