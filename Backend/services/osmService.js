"use strict";

const OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"
];

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CACHE_ENTRIES = 40;
const bboxCache = new Map();

const DAY_MAP = {
    su: 0,
    mo: 1,
    tu: 2,
    we: 3,
    th: 4,
    fr: 5,
    sa: 6
};

const POI_AMENITY_REGEX = "^(restaurant|cafe|pharmacy|hospital|clinic|bank|atm|fuel|fast_food|convenience|supermarket)$";

/**
 * Normalize an OSM `lit` tag value.
 * Returns "yes", "no", or "unknown".
 */
function normalizeLitTag(raw) {
    if (raw === undefined || raw === null) return "unknown";
    const v = String(raw).trim().toLowerCase();
    if (!v) return "unknown";
    if (["yes", "automatic", "24/7", "limited", "sunset-sunrise", "dusk-dawn", "interval"].includes(v)) {
        return "yes";
    }
    if (["no", "disused"].includes(v)) {
        return "no";
    }
    return "unknown";
}

function parseMinutes(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 24 || min < 0 || min > 59) return null;
    return h * 60 + min;
}

function expandDaySpec(spec) {
    const days = new Set();
    const parts = spec.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    for (const part of parts) {
        if (part.includes("-")) {
            const [a, b] = part.split("-").map((x) => x.trim().slice(0, 2));
            if (!(a in DAY_MAP) || !(b in DAY_MAP)) return null;
            let d = DAY_MAP[a];
            const end = DAY_MAP[b];
            for (let i = 0; i < 7; i++) {
                days.add(d);
                if (d === end) break;
                d = (d + 1) % 7;
            }
        } else {
            const k = part.slice(0, 2);
            if (!(k in DAY_MAP)) return null;
            days.add(DAY_MAP[k]);
        }
    }
    return days.size ? days : null;
}

/**
 * Evaluate common OSM `opening_hours` strings against a Date.
 * Returns:
 *   true  -> expected open
 *   false -> expected closed
 *   null  -> unknown / unparseable / missing
 */
function isOpenAt(openingHours, date = new Date()) {
    if (!openingHours || typeof openingHours !== "string") return null;
    const raw = openingHours.trim();
    if (!raw) return null;

    const lower = raw.toLowerCase();
    if (lower === "24/7") return true;
    if (lower === "off" || lower === "closed") return false;

    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return null;

    const currentDay = d.getDay(); // 0=Sun..6=Sat
    const prevDay = (currentDay + 6) % 7;
    const currentMin = d.getHours() * 60 + d.getMinutes();

    const rules = raw.split(";").map((r) => r.trim()).filter(Boolean);
    let matched = null;

    for (const rule of rules) {
        const rLower = rule.toLowerCase();
        // Match optional day range prefix + either "off"/"closed" or time ranges
        const m = /^([a-z]{2}(?:\s*[-,]\s*[a-z]{2})*)?\s*(off|closed|open|\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})*)$/i.exec(rLower);
        if (!m) continue;

        const daySpec = m[1] ? expandDaySpec(m[1]) : null;
        if (m[1] && !daySpec) continue;

        const dayMatchesNow = !daySpec || daySpec.has(currentDay);
        const dayMatchesPrev = !daySpec || daySpec.has(prevDay);
        const value = m[2].trim();

        if (value === "off" || value === "closed") {
            if (dayMatchesNow) matched = false;
            continue;
        }
        if (value === "open") {
            if (dayMatchesNow) matched = true;
            continue;
        }

        const timeRanges = value.split(",").map((t) => t.trim()).filter(Boolean);
        let inAnyRange = false;
        let validRule = false;

        for (const tr of timeRanges) {
            const [sStr, eStr] = tr.split("-").map((x) => x.trim());
            const start = parseMinutes(sStr);
            const end = parseMinutes(eStr);
            if (start === null || end === null) continue;
            validRule = true;

            if (start === end) {
                if (dayMatchesNow) inAnyRange = true;
            } else if (start < end) {
                // Normal same-day window
                if (dayMatchesNow && currentMin >= start && currentMin < end) {
                    inAnyRange = true;
                }
            } else {
                // Overnight window (e.g., 18:00-02:00)
                if ((dayMatchesNow && currentMin >= start) || (dayMatchesPrev && currentMin < end)) {
                    inAnyRange = true;
                }
            }
        }

        if (validRule) {
            if (dayMatchesNow || inAnyRange) {
                matched = inAnyRange;
            } else if (matched === null) {
                matched = false;
            }
        }
    }

    return matched;
}

/**
 * Compute a padded bounding box [south, west, north, east] from [lat, lng] points.
 */
function computeBBox(points, padDeg = 0.004) {
    let south = Infinity;
    let north = -Infinity;
    let west = Infinity;
    let east = -Infinity;

    for (const p of points) {
        const lat = Array.isArray(p) ? Number(p[0]) : Number(p.latitude ?? p.lat);
        const lng = Array.isArray(p) ? Number(p[1]) : Number(p.longitude ?? p.lng ?? p.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        if (lat < south) south = lat;
        if (lat > north) north = lat;
        if (lng < west) west = lng;
        if (lng > east) east = lng;
    }

    if (!Number.isFinite(south)) return null;
    return [south - padDeg, west - padDeg, north + padDeg, east + padDeg];
}

function bboxCacheKey(bbox) {
    return bbox.map((v) => v.toFixed(3)).join(",");
}

function buildOverpassQuery(bbox) {
    const [s, w, n, e] = bbox.map((v) => v.toFixed(5));
    const bb = `${s},${w},${n},${e}`;
    return `[out:json][timeout:12];
(
  way["highway"]["lit"](${bb});
  nwr["shop"](${bb});
  nwr["amenity"~"${POI_AMENITY_REGEX}"](${bb});
  nwr["amenity"="police"](${bb});
);
out center tags geom;`;
}

/**
 * Parse raw Overpass API JSON into normalized lighting ways, POIs, and police stations.
 */
function parseOverpassResponse(json) {
    const lightingWays = [];
    const pois = [];
    const policeStations = [];

    const elements = Array.isArray(json?.elements) ? json.elements : [];
    for (const el of elements) {
        const tags = el.tags || {};

        if (el.type === "way" && tags.highway) {
            const lit = normalizeLitTag(tags.lit);
            const coords = Array.isArray(el.geometry)
                ? el.geometry
                    .filter((g) => Number.isFinite(g.lat) && Number.isFinite(g.lon))
                    .map((g) => [g.lat, g.lon])
                : [];
            if (coords.length >= 2) {
                lightingWays.push({
                    id: el.id,
                    lit,
                    name: tags.name || "",
                    highway: tags.highway,
                    coords
                });
            }
            continue;
        }

        const lat = Number(el.lat ?? el.center?.lat);
        const lng = Number(el.lon ?? el.center?.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        if (tags.amenity === "police") {
            policeStations.push({
                id: `${el.type}/${el.id}`,
                name: tags.name || "Police Station",
                lat,
                lng,
                opening_hours: tags.opening_hours || "24/7"
            });
            continue;
        }

        if (tags.shop || tags.amenity) {
            pois.push({
                id: `${el.type}/${el.id}`,
                name: tags.name || tags.shop || tags.amenity || "Public place",
                kind: tags.shop ? `shop:${tags.shop}` : tags.amenity,
                lat,
                lng,
                opening_hours: tags.opening_hours || null
            });
        }
    }

    return { lightingWays, pois, policeStations };
}

/**
 * Fetch real OSM data for a list of route points using Overpass API.
 * Gracefully returns { available: false, lightingWays: [], pois: [], policeStations: [] } on error.
 */
async function fetchOsmDataForPoints(points, options = {}) {
    const fetchImpl = options.fetchImpl || global.fetch;
    const timeoutMs = options.timeoutMs || 12000;
    const padDeg = options.padDeg ?? 0.004;

    const bbox = computeBBox(points, padDeg);
    if (!bbox) {
        return {
            available: false,
            source: "none",
            error: "Invalid bounding box",
            lightingWays: [],
            pois: [],
            policeStations: []
        };
    }

    const key = bboxCacheKey(bbox);
    const cached = bboxCache.get(key);
    if (!options.bypassCache && cached && Date.now() - cached.at < CACHE_TTL_MS) {
        return { ...cached.data, cached: true };
    }

    const query = buildOverpassQuery(bbox);
    let lastError = "Overpass API unavailable";

    for (const endpoint of OVERPASS_ENDPOINTS) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetchImpl(endpoint, {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                    Accept: "application/json"
                },
                body: `data=${encodeURIComponent(query)}`,
                signal: controller.signal
            });
            if (!res.ok) {
                lastError = `Overpass HTTP ${res.status}`;
                continue;
            }
            const json = await res.json();
            const parsed = parseOverpassResponse(json);
            const result = {
                available: true,
                source: "overpass",
                endpoint,
                bbox,
                fetchedAt: new Date().toISOString(),
                ...parsed
            };

            if (bboxCache.size >= MAX_CACHE_ENTRIES) {
                const oldestKey = bboxCache.keys().next().value;
                bboxCache.delete(oldestKey);
            }
            bboxCache.set(key, { at: Date.now(), data: result });
            return result;
        } catch (err) {
            lastError = err.name === "AbortError" ? "Overpass request timed out" : (err.message || lastError);
        } finally {
            clearTimeout(timer);
        }
    }

    return {
        available: false,
        source: "fallback",
        error: lastError,
        bbox,
        lightingWays: [],
        pois: [],
        policeStations: []
    };
}

function clearOsmCache() {
    bboxCache.clear();
}

module.exports = {
    normalizeLitTag,
    isOpenAt,
    computeBBox,
    buildOverpassQuery,
    parseOverpassResponse,
    fetchOsmDataForPoints,
    clearOsmCache
};
