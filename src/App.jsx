import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  databaseMode,
  loadLocations,
  saveLocation,
  subscribeToLocationChanges,
} from "./locationStore";

const FALLBACK_COUNTRIES = [
  { code: "US", name: "United States", lat: 39.8283, lon: -98.5795 },
  { code: "AR", name: "Argentina", lat: -38.4161, lon: -63.6167 },
  { code: "AU", name: "Australia", lat: -25.2744, lon: 133.7751 },
  { code: "BR", name: "Brazil", lat: -14.235, lon: -51.9253 },
  { code: "CA", name: "Canada", lat: 56.1304, lon: -106.3468 },
  { code: "CL", name: "Chile", lat: -35.6751, lon: -71.543 },
  { code: "CN", name: "China", lat: 35.8617, lon: 104.1954 },
  { code: "CO", name: "Colombia", lat: 4.5709, lon: -74.2973 },
  { code: "EG", name: "Egypt", lat: 26.8206, lon: 30.8025 },
  { code: "FR", name: "France", lat: 46.2276, lon: 2.2137 },
  { code: "DE", name: "Germany", lat: 51.1657, lon: 10.4515 },
  { code: "IN", name: "India", lat: 20.5937, lon: 78.9629 },
  { code: "ID", name: "Indonesia", lat: -0.7893, lon: 113.9213 },
  { code: "IT", name: "Italy", lat: 41.8719, lon: 12.5674 },
  { code: "JP", name: "Japan", lat: 36.2048, lon: 138.2529 },
  { code: "KE", name: "Kenya", lat: -0.0236, lon: 37.9062 },
  { code: "MX", name: "Mexico", lat: 23.6345, lon: -102.5528 },
  { code: "NG", name: "Nigeria", lat: 9.082, lon: 8.6753 },
  { code: "NO", name: "Norway", lat: 60.472, lon: 8.4689 },
  { code: "ZA", name: "South Africa", lat: -30.5595, lon: 22.9375 },
  { code: "KR", name: "South Korea", lat: 35.9078, lon: 127.7669 },
  { code: "ES", name: "Spain", lat: 40.4637, lon: -3.7492 },
  { code: "SE", name: "Sweden", lat: 60.1282, lon: 18.6435 },
  { code: "TR", name: "Turkey", lat: 38.9637, lon: 35.2433 },
  { code: "GB", name: "United Kingdom", lat: 55.3781, lon: -3.436 },
  { code: "AE", name: "United Arab Emirates", lat: 23.4241, lon: 53.8478 },
];

const ZIP_EXAMPLES = {
  "00501": { lat: 40.8179, lon: -73.0453, place: "Holtsville, NY" },
  "02108": { lat: 42.3576, lon: -71.0646, place: "Boston, MA" },
  "10001": { lat: 40.7506, lon: -73.9972, place: "New York, NY" },
  "19104": { lat: 39.961, lon: -75.1996, place: "Philadelphia, PA" },
  "20001": { lat: 38.9101, lon: -77.0171, place: "Washington, DC" },
  "30301": { lat: 33.749, lon: -84.388, place: "Atlanta, GA" },
  "32801": { lat: 28.5421, lon: -81.379, place: "Orlando, FL" },
  "33101": { lat: 25.7752, lon: -80.2086, place: "Miami, FL" },
  "60601": { lat: 41.8864, lon: -87.6231, place: "Chicago, IL" },
  "70112": { lat: 29.9564, lon: -90.0773, place: "New Orleans, LA" },
  "75201": { lat: 32.7876, lon: -96.7994, place: "Dallas, TX" },
  "77001": { lat: 29.8131, lon: -95.3098, place: "Houston, TX" },
  "80202": { lat: 39.7525, lon: -104.9995, place: "Denver, CO" },
  "85001": { lat: 33.4484, lon: -112.074, place: "Phoenix, AZ" },
  "90001": { lat: 33.9731, lon: -118.2479, place: "Los Angeles, CA" },
  "90210": { lat: 34.0901, lon: -118.4065, place: "Beverly Hills, CA" },
  "94105": { lat: 37.7898, lon: -122.3942, place: "San Francisco, CA" },
  "98101": { lat: 47.6101, lon: -122.3344, place: "Seattle, WA" },
};

const ZIP_REGIONS = {
  0: { lat: 42.4, lon: -72.7, place: "Northeast United States" },
  1: { lat: 41.0, lon: -75.1, place: "Mid-Atlantic United States" },
  2: { lat: 37.9, lon: -78.3, place: "Capital and coastal Southeast" },
  3: { lat: 32.7, lon: -83.3, place: "Southeast United States" },
  4: { lat: 40.1, lon: -86.2, place: "Great Lakes region" },
  5: { lat: 43.6, lon: -94.8, place: "Upper Midwest" },
  6: { lat: 39.2, lon: -92.5, place: "Central United States" },
  7: { lat: 32.3, lon: -95.5, place: "South Central United States" },
  8: { lat: 39.0, lon: -108.2, place: "Mountain West" },
  9: { lat: 37.4, lon: -120.1, place: "Pacific United States" },
};

const FORM_STATUS_TEXT = {
  ready: "Ready",
  incomplete: "ZIP code needs 5 digits",
  lookup: "Checking ZIP code",
  located: "Location saved",
  estimated: "Estimated location saved",
  country: "Country saved",
  error: "Location could not be saved",
};

const MAP_STATUS_TEXT = {
  empty: "No points yet",
  error: "Could not load points",
  loaded: "Live map",
  loading: "Loading points",
};

function sortCountries(countries) {
  return [...countries].sort((a, b) => {
    if (a.code === "US") return -1;
    if (b.code === "US") return 1;
    return a.name.localeCompare(b.name);
  });
}

function normalizeCountries(countries) {
  return countries
    .map((country) => ({
      code: country.cca2,
      name: country.name?.common,
      lat: Number(country.latlng?.[0]),
      lon: Number(country.latlng?.[1]),
    }))
    .filter(
      (country) =>
        country.code &&
        country.name &&
        Number.isFinite(country.lat) &&
        Number.isFinite(country.lon),
    );
}

function getZipFallback(zip) {
  return ZIP_EXAMPLES[zip] ?? ZIP_REGIONS[zip[0]];
}

function createZipPoint(zip, location, precision) {
  return {
    id: `zip:${zip}`,
    type: "zip",
    countryCode: "US",
    countryName: "United States",
    label: zip,
    detail: location.place,
    lat: location.lat,
    lon: location.lon,
    precision,
    savedAt: new Date().toISOString(),
  };
}

function createCountryPoint(country) {
  return {
    id: `country:${country.code}`,
    type: "country",
    countryCode: country.code,
    countryName: country.name,
    label: country.name,
    detail: "Country center",
    lat: country.lat,
    lon: country.lon,
    precision: "country",
    savedAt: new Date().toISOString(),
  };
}

function popupContent(point) {
  const wrapper = document.createElement("div");
  wrapper.className = "marker-popup";

  const title = document.createElement("strong");
  title.textContent = point.label;

  const detail = document.createElement("span");
  detail.textContent = point.detail;

  const meta = document.createElement("small");
  meta.textContent =
    point.type === "zip"
      ? `${point.countryName} ZIP`
      : `${point.countryName} selection`;

  wrapper.append(title, detail, meta);
  return wrapper;
}

function pointIcon(isActive) {
  return L.divIcon({
    className: "red-point-icon",
    html: `<span class="red-point${isActive ? " is-active" : ""}"></span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

async function fetchZipLocation(zip, signal) {
  const response = await fetch(`https://api.zippopotam.us/us/${zip}`, {
    signal,
  });

  if (!response.ok) {
    throw new Error("ZIP code not found");
  }

  const payload = await response.json();
  const place = payload.places?.[0];

  if (!place) {
    throw new Error("ZIP code not found");
  }

  return {
    lat: Number(place.latitude),
    lon: Number(place.longitude),
    place: `${place["place name"]}, ${place["state abbreviation"]}`,
  };
}

function useCountries() {
  const [countries, setCountries] = useState(() =>
    sortCountries(FALLBACK_COUNTRIES),
  );

  useEffect(() => {
    fetch("https://restcountries.com/v3.1/all?fields=cca2,name,latlng")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Countries unavailable");
        }
        return response.json();
      })
      .then((payload) => {
        const normalized = normalizeCountries(payload);
        if (normalized.length > 0) {
          setCountries(sortCountries(normalized));
        }
      })
      .catch(() => {
        setCountries(sortCountries(FALLBACK_COUNTRIES));
      });
  }, []);

  return countries;
}

function WorldMap({ activeId, locations }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerLayerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return undefined;
    }

    const map = L.map(containerRef.current, {
      attributionControl: false,
      maxBoundsViscosity: 0.7,
      minZoom: 2,
      worldCopyJump: true,
      zoomControl: false,
    }).setView([22, 0], 2);

    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 18,
        attribution: "Tiles: Esri World Imagery",
      },
    ).addTo(map);

    L.tileLayer(
      "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 18,
        opacity: 0.78,
        attribution: "Labels: Esri",
      },
    ).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.control.attribution({ position: "bottomleft" }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = markerLayerRef.current;
    const map = mapRef.current;

    if (!layer || !map) {
      return;
    }

    layer.clearLayers();

    locations.forEach((point) => {
      L.marker([point.lat, point.lon], {
        icon: pointIcon(point.id === activeId),
      })
        .bindPopup(popupContent(point), {
          closeButton: false,
          offset: [0, -4],
        })
        .addTo(layer);
    });
  }, [activeId, locations]);

  useEffect(() => {
    const map = mapRef.current;
    const activePoint = locations.find((point) => point.id === activeId);

    if (!map || !activePoint) {
      return;
    }

    const zoom = activePoint.type === "zip" ? 8 : 4;
    map.flyTo([activePoint.lat, activePoint.lon], zoom, {
      duration: 0.75,
      easeLinearity: 0.35,
    });
  }, [activeId, locations]);

  return <div ref={containerRef} className="world-map" aria-label="World map" />;
}

function MapPage() {
  const [locations, setLocations] = useState([]);
  const [activeId, setActiveId] = useState();
  const [status, setStatus] = useState("loading");

  const refreshLocations = useCallback(async () => {
    try {
      const nextLocations = await loadLocations();
      setLocations(nextLocations);
      setActiveId((currentId) =>
        nextLocations.some((point) => point.id === currentId)
          ? currentId
          : nextLocations[0]?.id,
      );
      setStatus(nextLocations.length > 0 ? "loaded" : "empty");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    document.title = "World Location Map";
    refreshLocations();

    const unsubscribe = subscribeToLocationChanges(refreshLocations);
    const pollTimer = window.setInterval(refreshLocations, 5000);

    return () => {
      unsubscribe();
      window.clearInterval(pollTimer);
    };
  }, [refreshLocations]);

  const activeLocation = useMemo(
    () => locations.find((point) => point.id === activeId) ?? locations[0],
    [activeId, locations],
  );

  return (
    <main className="map-shell">
      <WorldMap activeId={activeId} locations={locations} />
      <aside className="map-overlay" aria-label="Map status">
        <div>
          <p className="eyebrow">World Locator</p>
          <h1>World Location Map</h1>
        </div>
        <div className="map-stats">
          <span>{MAP_STATUS_TEXT[status]}</span>
          <strong>{locations.length}</strong>
          <small>{databaseMode === "supabase" ? "Supabase" : "Local"}</small>
        </div>
        {activeLocation && (
          <div className="active-summary">
            <strong>{activeLocation.label}</strong>
            <span>{activeLocation.detail}</span>
          </div>
        )}
        <a className="form-link" href="#/form">
          Open form
        </a>
      </aside>
    </main>
  );
}

function FormPage() {
  const countries = useCountries();
  const [selectedCountry, setSelectedCountry] = useState("US");
  const [zipCode, setZipCode] = useState("");
  const [status, setStatus] = useState("ready");

  const isUnitedStates = selectedCountry === "US";
  const zipIsComplete = /^\d{5}$/.test(zipCode);

  const currentCountry = useMemo(
    () => countries.find((country) => country.code === selectedCountry),
    [countries, selectedCountry],
  );

  const persistPoint = useCallback(async (point, nextStatus) => {
    try {
      await saveLocation(point);
      setStatus(nextStatus);
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    document.title = "World Location Form";
  }, []);

  useEffect(() => {
    if (!currentCountry || isUnitedStates) {
      return;
    }

    persistPoint(createCountryPoint(currentCountry), "country");
  }, [currentCountry, isUnitedStates, persistPoint]);

  useEffect(() => {
    if (!isUnitedStates) {
      return undefined;
    }

    if (!zipCode) {
      setStatus("ready");
      return undefined;
    }

    if (!zipIsComplete) {
      setStatus("incomplete");
      return undefined;
    }

    const fallback = getZipFallback(zipCode);
    const fallbackPoint = createZipPoint(
      zipCode,
      fallback,
      ZIP_EXAMPLES[zipCode] ? "local" : "estimated",
    );

    persistPoint(
      fallbackPoint,
      ZIP_EXAMPLES[zipCode] ? "located" : "estimated",
    );

    const controller = new AbortController();
    const lookupTimer = window.setTimeout(() => {
      setStatus("lookup");
      fetchZipLocation(zipCode, controller.signal)
        .then((location) =>
          persistPoint(createZipPoint(zipCode, location, "exact"), "located"),
        )
        .catch((error) => {
          if (error.name !== "AbortError") {
            setStatus("estimated");
          }
        });
    }, 220);

    return () => {
      window.clearTimeout(lookupTimer);
      controller.abort();
    };
  }, [isUnitedStates, persistPoint, zipCode, zipIsComplete]);

  function handleCountryChange(event) {
    const nextCountry = event.target.value;
    setSelectedCountry(nextCountry);

    if (nextCountry !== "US") {
      setZipCode("");
    }
  }

  function handleZipChange(event) {
    setZipCode(event.target.value.replace(/\D/g, "").slice(0, 5));
  }

  function handleSubmit(event) {
    event.preventDefault();
  }

  return (
    <main className="form-shell">
      <h1 className="visually-hidden">Location form</h1>
      <form className="entry-form" onSubmit={handleSubmit}>
        <label>
          <span>Country</span>
          <select value={selectedCountry} onChange={handleCountryChange}>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </label>

        {isUnitedStates && (
          <label>
            <span>ZIP code</span>
            <input
              aria-label="United States ZIP code"
              inputMode="numeric"
              maxLength="5"
              onChange={handleZipChange}
              pattern="[0-9]{5}"
              placeholder="32801"
              type="text"
              value={zipCode}
            />
          </label>
        )}

        <span className="visually-hidden" aria-live="polite">
          {FORM_STATUS_TEXT[status]}
        </span>
      </form>
    </main>
  );
}

function getRoute() {
  const hashPath = window.location.hash.replace(/^#/, "");

  if (hashPath === "/form") {
    return "form";
  }

  if (window.location.pathname.endsWith("/form")) {
    return "form";
  }

  return "map";
}

function useRoute() {
  const [route, setRoute] = useState(getRoute);

  useEffect(() => {
    function handleRouteChange() {
      setRoute(getRoute());
    }

    window.addEventListener("hashchange", handleRouteChange);
    window.addEventListener("popstate", handleRouteChange);

    return () => {
      window.removeEventListener("hashchange", handleRouteChange);
      window.removeEventListener("popstate", handleRouteChange);
    };
  }, []);

  return route;
}

export default function App() {
  const route = useRoute();
  return route === "form" ? <FormPage /> : <MapPage />;
}
