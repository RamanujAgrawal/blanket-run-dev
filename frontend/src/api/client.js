import { getToken, signOut } from "../lib/auth";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(status, message, code = null, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function request(path, options = {}) {
  const { auth = true, headers = {}, ...fetchOptions } = options;
  const url = `${BASE_URL}${path}`;
  const token = auth ? getToken() : null;

  const response = await fetch(url, {
    ...fetchOptions,
    headers: {
      "Content-Type": "application/json",
      ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  if (auth && response.status === 401) {
    signOut();
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.replace("/login");
    }
    throw new ApiError(401, "Session expired. Please sign in again.", "UNAUTHORIZED");
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error || `Request failed with status ${response.status}`,
      data?.code || null,
      data
    );
  }

  return data;
}

export const api = {
  getDashboard: () => request("/dashboard"),

  listCollectionPoints: () => request("/collection-points"),
  createCollectionPoint: (payload) =>
    request("/collection-points", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCollectionPoint: (pointId, payload) =>
    request(`/collection-points/${encodeURIComponent(pointId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  listShelters: () => request("/shelters"),
  createShelter: (payload) =>
    request("/shelters", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateShelter: (shelterId, payload) =>
    request(`/shelters/${encodeURIComponent(shelterId)}/needs`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  listPickups: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        params.set(key, String(val).trim());
      }
    });
    const qs = params.toString();
    return request(`/pickups${qs ? `?${qs}` : ""}`);
  },
  createPickup: (payload) =>
    request("/claims", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePickup: (pickupId, payload) =>
    request(`/claims/${encodeURIComponent(pickupId)}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  rerouteSurplus: (pickupId, payload) =>
    request(`/claims/${encodeURIComponent(pickupId)}/reroute`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Public community intake routes (no Authorization header)
  submitSupplyIntake: (payload) =>
    request("/intake/supply", {
      method: "POST",
      auth: false,
      body: JSON.stringify(payload),
    }),
  submitShelterIntake: (payload) =>
    request("/intake/shelter", {
      method: "POST",
      auth: false,
      body: JSON.stringify(payload),
    }),
};
