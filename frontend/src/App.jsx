import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { api } from "./api/client";
import { ActivityFeed } from "./components/ActivityFeed";
import { CollectionPointForm } from "./components/CollectionPointForm";
import { Navbar } from "./components/Navbar";
import { RerouteModal } from "./components/RerouteModal";
import { ShelterForm } from "./components/ShelterForm";
import { StatsBar } from "./components/StatsBar";
import { LogisticsLogView } from "./pages/LogisticsLogView";
import { ShelterView } from "./pages/ShelterView";
import { VolunteerView } from "./pages/VolunteerView";

function formatClockTime(date = new Date()) {
  return date.toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function makeActivityEntry(message, tone = "neutral") {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: formatClockTime(),
    message,
    tone,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState("volunteer");
  const [collectionPoints, setCollectionPoints] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [activityEvents, setActivityEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState(null);
  const [noticeBanner, setNoticeBanner] = useState(null);
  const [busyPickupId, setBusyPickupId] = useState(null);

  const [pointFormOpen, setPointFormOpen] = useState(false);
  const [shelterFormOpen, setShelterFormOpen] = useState(false);
  const [rerouteTarget, setRerouteTarget] = useState(null);

  const syncChannelRef = useRef(null);

  const pushActivity = useCallback((entries, { broadcast = true } = {}) => {
    const list = Array.isArray(entries) ? entries : [entries];
    if (list.length === 0) return;
    setActivityEvents((prev) => [...list, ...prev].slice(0, 40));
    if (broadcast) {
      try {
        syncChannelRef.current?.postMessage({
          updatedAt: Date.now(),
          activities: list,
        });
      } catch {
        // Ignore if channel is closed.
      }
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const dashboard = await api.getDashboard();
      setCollectionPoints(dashboard.collectionPoints || []);
      setShelters(dashboard.shelters || []);
      setPickups(dashboard.pickups || []);
    } catch (err) {
      setErrorBanner(err?.message || "Unable to load dispatch data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return undefined;
    const channel = new BroadcastChannel("blanket-run-sync");
    syncChannelRef.current = channel;
    channel.onmessage = (event) => {
      loadAll();
      const incoming = event?.data?.activities;
      if (Array.isArray(incoming) && incoming.length > 0) {
        setActivityEvents((prev) => [...incoming, ...prev].slice(0, 40));
      }
    };
    return () => {
      channel.close();
      syncChannelRef.current = null;
    };
  }, [loadAll]);

  function notifyOtherTabs() {
    try {
      syncChannelRef.current?.postMessage({ updatedAt: Date.now() });
    } catch {
      // Ignore if channel is closed.
    }
  }

  const alertCount = pickups.filter(
    (p) => p.status === "IN_TRANSIT" && Boolean(p.alertMessage)
  ).length;

  async function handleClaim(payload) {
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      await api.createPickup(payload);
      setNoticeBanner(
        `Reserved ${payload.quantity} ${payload.itemType} for ${payload.volunteerName}.`
      );
      pushActivity(
        makeActivityEntry(
          `${payload.volunteerName} claimed ${payload.quantity} ${payload.itemType}`,
          "success"
        )
      );
      await loadAll();
    } catch (err) {
      if (err?.status === 409) {
        setErrorBanner(
          "Claim rejected (409 Conflict): another volunteer claimed this stock first or remaining inventory is insufficient. Data refreshed."
        );
        pushActivity(
          makeActivityEntry(
            `Conflict (409) blocked ${payload.volunteerName} (${payload.quantity} ${payload.itemType})`,
            "conflict"
          )
        );
        await loadAll();
      } else {
        setErrorBanner(err?.message || "Failed to claim pickup.");
      }
    }
  }

  async function handleSimulateConcurrent({
    pointId,
    shelterId,
    itemType,
    quantity,
    volunteerA,
    volunteerB,
  }) {
    setErrorBanner(null);
    setNoticeBanner(null);

    const results = await Promise.allSettled([
      api.createPickup({
        volunteerName: volunteerA,
        pointId,
        shelterId,
        itemType,
        quantity,
      }),
      api.createPickup({
        volunteerName: volunteerB,
        pointId,
        shelterId,
        itemType,
        quantity,
      }),
    ]);

    const entries = [];
    const volunteers = [volunteerA, volunteerB];
    results.forEach((result, idx) => {
      const name = volunteers[idx];
      if (result.status === "fulfilled") {
        entries.push(
          makeActivityEntry(`${name} claimed ${quantity} ${itemType}`, "success")
        );
      } else if (result.reason?.status === 409) {
        entries.push(
          makeActivityEntry(`Conflict (409) blocked ${name}`, "conflict")
        );
      }
    });

    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const conflicts = results.filter(
      (r) => r.status === "rejected" && r.reason?.status === 409
    ).length;

    if (succeeded === 1 && conflicts === 1) {
      setNoticeBanner(
        `Concurrent claim test: 1 claim succeeded (${volunteerA}/${volunteerB}); the competing claim returned 409 Conflict.`
      );
      setErrorBanner(
        "409 Conflict caught on the second simultaneous request — another volunteer claimed the stock first. Live data refreshed."
      );
    } else if (conflicts === 2) {
      setErrorBanner(
        "409 Conflict: insufficient stock remained for either concurrent claim. Live data refreshed."
      );
    } else if (succeeded === 2) {
      setNoticeBanner(
        "Both concurrent claims succeeded because sufficient stock remained for both loads."
      );
    } else {
      const firstErr = results.find((r) => r.status === "rejected")?.reason;
      setErrorBanner(firstErr?.message || "Concurrent claim request failed.");
    }

    if (entries.length > 0) {
      pushActivity(entries.reverse());
    } else {
      notifyOtherTabs();
    }
    await loadAll();
  }

  async function handleAdjustNeed(shelterId, payload) {
    setErrorBanner(null);
    setNoticeBanner(null);
    const prevShelter = shelters.find((s) => s.shelterId === shelterId);
    const shelterLabel = prevShelter?.name || shelterId;
    try {
      const res = await api.updateShelter(shelterId, payload);
      const flagged = res.flaggedPickups || [];
      const [field, newValue] = Object.entries(payload)[0];
      const itemLabel = field === "blanketsNeeded" ? "blankets" : "jackets";
      const oldValue = Number(prevShelter?.[field] ?? newValue);
      const verb = newValue < oldValue ? "dropped" : "set";

      if (flagged.length > 0) {
        setNoticeBanner(
          `Shelter need updated. ${flagged.length} in-transit pickup${
            flagged.length === 1 ? "" : "s"
          } flagged with a reroute warning.`
        );
        pushActivity(
          makeActivityEntry(
            `${shelterLabel} ${verb} ${itemLabel} need to ${newValue}; alert raised`,
            "alert"
          )
        );
      } else {
        setNoticeBanner("Shelter need updated.");
        pushActivity(
          makeActivityEntry(
            `${shelterLabel} ${verb} ${itemLabel} need to ${newValue}`,
            "neutral"
          )
        );
      }
      await loadAll();
    } catch (err) {
      setErrorBanner(err?.message || "Failed to update shelter need.");
    }
  }

  async function handleUpdatePickupStatus(pickupId, status) {
    setBusyPickupId(pickupId);
    setErrorBanner(null);
    setNoticeBanner(null);
    const pickup = pickups.find((p) => p.pickupId === pickupId);
    const who = pickup?.volunteerName || "Volunteer";
    const loadText = pickup ? `${pickup.quantity} ${pickup.itemType}` : "pickup";

    try {
      await api.updatePickup(pickupId, { status });
      if (status === "CANCELLED") {
        setNoticeBanner("Pickup cancelled and stock restored to collection point.");
        pushActivity(
          makeActivityEntry(`${who} cancelled ${loadText}; stock restored`, "neutral")
        );
      } else if (status === "IN_TRANSIT") {
        setNoticeBanner("Pickup marked in transit.");
        pushActivity(
          makeActivityEntry(`${who} started transit (${loadText})`, "info")
        );
      } else if (status === "DELIVERED") {
        setNoticeBanner("Pickup marked delivered.");
        pushActivity(
          makeActivityEntry(`${who} delivered ${loadText}`, "success")
        );
      }
      await loadAll();
    } catch (err) {
      setErrorBanner(err?.message || "Could not update pickup status.");
      await loadAll();
    } finally {
      setBusyPickupId(null);
    }
  }

  async function handleRerouteSubmit(pickupId, rerouteShelterId) {
    setBusyPickupId(pickupId);
    setErrorBanner(null);
    const pickup = pickups.find((p) => p.pickupId === pickupId);
    const targetShelter = shelters.find((s) => s.shelterId === rerouteShelterId);
    const who = pickup?.volunteerName || "Volunteer";
    try {
      await api.updatePickup(pickupId, { rerouteShelterId });
      setNoticeBanner("Pickup rerouted and alert cleared.");
      pushActivity(
        makeActivityEntry(
          `${who} rerouted to ${targetShelter?.name || rerouteShelterId}`,
          "info"
        )
      );
      await loadAll();
    } finally {
      setBusyPickupId(null);
    }
  }

  async function handleSplitReroute(pickupId, { keepQuantity, targetShelterId }) {
    setBusyPickupId(pickupId);
    setErrorBanner(null);
    setNoticeBanner(null);
    const pickup = pickups.find((p) => p.pickupId === pickupId);
    const targetShelter = shelters.find((s) => s.shelterId === targetShelterId);
    const origShelter = shelters.find((s) => s.shelterId === pickup?.shelterId);
    const who = pickup?.volunteerName || "Volunteer";
    const surplus = Number(pickup?.quantity || 0) - Number(keepQuantity);
    const targetName = targetShelter?.name || targetShelterId;
    const origName = origShelter?.name || pickup?.shelterId || "original shelter";

    try {
      await api.rerouteSurplus(pickupId, { keepQuantity, targetShelterId });
      if (keepQuantity > 0) {
        setNoticeBanner(
          `Split complete: kept ${keepQuantity} at ${origName} and rerouted ${surplus} to ${targetName}.`
        );
        pushActivity(
          makeActivityEntry(
            `${who} split load: ${keepQuantity} kept at ${origName}, ${surplus} rerouted to ${targetName}`,
            "info"
          )
        );
      } else {
        setNoticeBanner(`Rerouted all ${surplus} to ${targetName}.`);
        pushActivity(
          makeActivityEntry(
            `${who} rerouted all ${surplus} to ${targetName}`,
            "info"
          )
        );
      }
      await loadAll();
    } catch (err) {
      setErrorBanner(err?.message || "Could not split and reroute pickup.");
      await loadAll();
    } finally {
      setBusyPickupId(null);
    }
  }

  async function handleCreatePoint(payload) {
    await api.createCollectionPoint(payload);
    setNoticeBanner("Collection point created.");
    pushActivity(makeActivityEntry(`Added hub ${payload.name}`, "neutral"));
    await loadAll();
  }

  async function handleCreateShelter(payload) {
    await api.createShelter(payload);
    setNoticeBanner("Shelter registered.");
    pushActivity(makeActivityEntry(`Registered shelter ${payload.name}`, "neutral"));
    await loadAll();
  }

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alertCount={alertCount}
        loading={loading}
        onRefresh={loadAll}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {errorBanner && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded p-1 hover:bg-rose-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {noticeBanner && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{noticeBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setNoticeBanner(null)}
              className="rounded p-1 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <StatsBar
          collectionPoints={collectionPoints}
          shelters={shelters}
          pickups={pickups}
        />

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            {activeTab === "volunteer" && (
              <VolunteerView
                collectionPoints={collectionPoints}
                shelters={shelters}
                onClaim={handleClaim}
                onSimulateConcurrent={handleSimulateConcurrent}
                onCreatePoint={() => setPointFormOpen(true)}
              />
            )}

            {activeTab === "shelter" && (
              <ShelterView
                shelters={shelters}
                pickups={pickups}
                onAdjustNeed={handleAdjustNeed}
                onCreateShelter={() => setShelterFormOpen(true)}
              />
            )}

            {activeTab === "logistics" && (
              <LogisticsLogView
                pickups={pickups}
                collectionPoints={collectionPoints}
                shelters={shelters}
                onUpdateStatus={handleUpdatePickupStatus}
                onReroutePickup={(pickup) => setRerouteTarget(pickup)}
                onSplitReroute={handleSplitReroute}
                busyPickupId={busyPickupId}
              />
            )}
          </div>

          <div className="xl:sticky xl:top-20">
            <ActivityFeed
              events={activityEvents}
              onClear={() => setActivityEvents([])}
            />
          </div>
        </div>
      </main>

      <CollectionPointForm
        isOpen={pointFormOpen}
        initialPoint={null}
        onClose={() => setPointFormOpen(false)}
        onSubmit={handleCreatePoint}
      />

      <ShelterForm
        isOpen={shelterFormOpen}
        initialShelter={null}
        onClose={() => setShelterFormOpen(false)}
        onSubmit={handleCreateShelter}
      />

      <RerouteModal
        pickup={rerouteTarget}
        shelters={shelters}
        onClose={() => setRerouteTarget(null)}
        onSubmit={handleRerouteSubmit}
      />
    </div>
  );
}
