import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { api } from "./api/client";
import { CollectionPointForm } from "./components/CollectionPointForm";
import { Navbar } from "./components/Navbar";
import { RerouteModal } from "./components/RerouteModal";
import { ShelterForm } from "./components/ShelterForm";
import { StatsBar } from "./components/StatsBar";
import { LogisticsLogView } from "./pages/LogisticsLogView";
import { ShelterView } from "./pages/ShelterView";
import { VolunteerView } from "./pages/VolunteerView";

export default function App() {
  const [activeTab, setActiveTab] = useState("volunteer");
  const [collectionPoints, setCollectionPoints] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState(null);
  const [noticeBanner, setNoticeBanner] = useState(null);
  const [busyPickupId, setBusyPickupId] = useState(null);

  const [pointFormOpen, setPointFormOpen] = useState(false);
  const [shelterFormOpen, setShelterFormOpen] = useState(false);
  const [rerouteTarget, setRerouteTarget] = useState(null);

  const syncChannelRef = useRef(null);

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
    channel.onmessage = () => {
      loadAll();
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
      await loadAll();
      notifyOtherTabs();
    } catch (err) {
      if (err?.status === 409) {
        setErrorBanner(
          "Claim rejected (409 Conflict): another volunteer claimed this stock first or remaining inventory is insufficient. Data refreshed."
        );
        await loadAll();
        notifyOtherTabs();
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

    await loadAll();
    notifyOtherTabs();
  }

  async function handleAdjustNeed(shelterId, payload) {
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      const res = await api.updateShelter(shelterId, payload);
      const flagged = res.flaggedPickups || [];
      if (flagged.length > 0) {
        setNoticeBanner(
          `Shelter need updated. ${flagged.length} in-transit pickup${
            flagged.length === 1 ? "" : "s"
          } flagged with a reroute warning.`
        );
      } else {
        setNoticeBanner("Shelter need updated.");
      }
      await loadAll();
      notifyOtherTabs();
    } catch (err) {
      setErrorBanner(err?.message || "Failed to update shelter need.");
    }
  }

  async function handleUpdatePickupStatus(pickupId, status) {
    setBusyPickupId(pickupId);
    setErrorBanner(null);
    setNoticeBanner(null);
    try {
      await api.updatePickup(pickupId, { status });
      setNoticeBanner(
        status === "CANCELLED"
          ? "Pickup cancelled and stock restored to collection point."
          : `Pickup marked ${status.toLowerCase().replace("_", " ")}.`
      );
      await loadAll();
      notifyOtherTabs();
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
    try {
      await api.updatePickup(pickupId, { rerouteShelterId });
      setNoticeBanner("Pickup rerouted and alert cleared.");
      await loadAll();
      notifyOtherTabs();
    } finally {
      setBusyPickupId(null);
    }
  }

  async function handleCreatePoint(payload) {
    await api.createCollectionPoint(payload);
    setNoticeBanner("Collection point created.");
    await loadAll();
    notifyOtherTabs();
  }

  async function handleCreateShelter(payload) {
    await api.createShelter(payload);
    setNoticeBanner("Shelter registered.");
    await loadAll();
    notifyOtherTabs();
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
            busyPickupId={busyPickupId}
          />
        )}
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
