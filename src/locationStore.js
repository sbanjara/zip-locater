const STORAGE_KEY = "world_locator.saved_locations.v1";
const CHANNEL_NAME = "world_locator.locations_changed";
const TABLE_NAME = "location_points";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const databaseMode =
  SUPABASE_URL && SUPABASE_ANON_KEY ? "supabase" : "local";

function isValidPoint(point) {
  return (
    typeof point?.id === "string" &&
    typeof point?.label === "string" &&
    typeof point?.detail === "string" &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lon)
  );
}

function normalizePoints(points) {
  if (!Array.isArray(points)) {
    return [];
  }

  return points.filter(isValidPoint);
}

function loadLocalLocations() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return normalizePoints(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

function saveLocalLocations(locations) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(locations));
}

function supabaseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

function toDbRow(point) {
  return {
    id: point.id,
    type: point.type,
    country_code: point.countryCode,
    country_name: point.countryName,
    label: point.label,
    detail: point.detail,
    lat: point.lat,
    lon: point.lon,
    precision: point.precision,
    saved_at: point.savedAt,
  };
}

function fromDbRow(row) {
  return {
    id: row.id,
    type: row.type,
    countryCode: row.country_code,
    countryName: row.country_name,
    label: row.label,
    detail: row.detail,
    lat: Number(row.lat),
    lon: Number(row.lon),
    precision: row.precision,
    savedAt: row.saved_at,
  };
}

async function loadSupabaseLocations() {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/${TABLE_NAME}?select=*&order=saved_at.desc`,
    {
      headers: supabaseHeaders(),
    },
  );

  if (!response.ok) {
    throw new Error("Could not load saved points");
  }

  return normalizePoints((await response.json()).map(fromDbRow));
}

async function upsertSupabaseLocation(point) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/${TABLE_NAME}?on_conflict=id`,
    {
      method: "POST",
      headers: supabaseHeaders({
        Prefer: "resolution=merge-duplicates,return=representation",
      }),
      body: JSON.stringify(toDbRow(point)),
    },
  );

  if (!response.ok) {
    throw new Error("Could not save point");
  }

  const rows = await response.json();
  return fromDbRow(rows[0]);
}

export async function loadLocations() {
  if (databaseMode === "supabase") {
    return loadSupabaseLocations();
  }

  return loadLocalLocations();
}

export async function saveLocation(point) {
  let savedPoint = point;

  if (databaseMode === "supabase") {
    savedPoint = await upsertSupabaseLocation(point);
  } else {
    const current = loadLocalLocations();
    const next = [point, ...current.filter((location) => location.id !== point.id)];
    saveLocalLocations(next);
  }

  notifyLocationsChanged();
  return savedPoint;
}

export function notifyLocationsChanged() {
  window.dispatchEvent(new Event(CHANNEL_NAME));

  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage({ type: "locations-changed" });
    window.setTimeout(() => channel.close(), 0);
  } catch {
    // BroadcastChannel is a convenience for same-browser tabs, not required.
  }
}

export function subscribeToLocationChanges(callback) {
  window.addEventListener(CHANNEL_NAME, callback);
  window.addEventListener("storage", callback);

  let channel;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.addEventListener("message", callback);
  } catch {
    channel = undefined;
  }

  return () => {
    window.removeEventListener(CHANNEL_NAME, callback);
    window.removeEventListener("storage", callback);
    channel?.close();
  };
}
