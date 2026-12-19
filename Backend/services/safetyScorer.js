"use strict";

const { isOpenAt, normalizeLitTag } = require("./osmService");

const EARTH_RADIUS_M = 6371000;
const DAY_WEIGHTS = Object.freeze({ L: 0.15, P: 0.40, Pol: 0.25, H: 0.20 });
const NIGHT_WEIGHTS = Object.freeze({ L: 0.40, P: 0.25, Pol: 0.20, H: 0.15 });
const MAX_DAY_SCORE = 80;
const MAX_NIGHT_SCORE = 85;

function clamp(value, min = 0, max = 100) {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

function round1(value) {
    return Math.round(value * 10) / 10;
}

/**
 * Haversine distance in meters between two [lat, lng] points.
 */
function haversineMeters(a, b) {
    const rad = Math.PI / 180;
    const dLat = (b[0] - a[0]) * rad;
    const dLng = (b[1] - a[1]) * rad;
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const h = sinLat * sinLat + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * sinLng * sinLng;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Shortest distance in meters from point `p` ([lat, lng]) to segment `a`-`b` ([lat, lng]).
 */
function pointToSegmentMeters(p, a, b) {
    const latRef = (p[0] + a[0] + b[0]) / 3;
    const kx = 111320 * Math.cos((latRef * Math.PI) / 180);
    const ky = 110540;
    const px = (p[1] - a[1]) * kx;
    const py = (p[0] - a[0]) * ky;
    const bx = (b[1] - a[1]) * kx;
    const by = (b[0] - a[0]) * ky;
    const lenSq = bx * bx + by * by;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, (px * bx + py * by) / lenSq)) : 0;
    return Math.hypot(px - t * bx, py - t * by);
}

/**
 * True when local time of `date` is Night (6 PM – 6 AM: hour >= 18 or hour < 6).
 */
function isNightTime(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return false;
    const hour = d.getHours();
    return hour >= 18 || hour < 6;
}

/**
 * Exact R2 Safety Formula (unmodified weights):
 *   Night (18:00–06:00): clamp((0.40 * L) + (0.25 * P) + (0.20 * Pol) - (0.15 * H), 0, 100)  [max 85]
 *   Day   (06:00–18:00): clamp((0.15 * L) + (0.40 * P) + (0.25 * Pol) - (0.20 * H), 0, 100)  [max 80]
 */
function computeSafetyScore({ L, P, Pol, H, isNight }) {
    const lVal = clamp(Number(L));
    const pVal = clamp(Number(P));
    const polVal = clamp(Number(Pol));
    const hVal = clamp(Number(H));
    const w = isNight ? NIGHT_WEIGHTS : DAY_WEIGHTS;
    const raw = (w.L * lVal) + (w.P * pVal) + (w.Pol * polVal) - (w.H * hVal);
    return round1(clamp(raw, 0, 100));
}

/**
 * Segment color band required by R2:
 *   Green:  70–100
 *   Yellow: 40–69
 *   Red:    0–39
 */
function getScoreColor(score) {
    if (score >= 70) return "#16a34a";
    if (score >= 40) return "#eab308";
    return "#ef4444";
}

function getScoreBand(score) {
    if (score >= 70) return "green";
    if (score >= 40) return "yellow";
    return "red";
}

/**
 * Lighting score L (0–100) for a segment midpoint from nearby OSM highway ways with `lit` tag.
 *   lit=yes     -> 100
 *   lit=no      -> 0
 *   missing/unk -> 50 (neutral fallback, lowers confidence)
 */
function scoreLighting(midpoint, lightingWays = [], radiusM = 60) {
    let yesCount = 0;
    let noCount = 0;
    let nearestDist = Infinity;
    let nearestLit = "unknown";

    for (const way of lightingWays) {
        const coords = way.coords || [];
        let minD = Infinity;
        for (let i = 0; i < coords.length - 1; i++) {
            const d = pointToSegmentMeters(midpoint, coords[i], coords[i + 1]);
            if (d < minD) minD = d;
        }
        if (minD > radiusM) continue;
        const lit = normalizeLitTag(way.lit);
        if (lit === "yes") yesCount++;
        else if (lit === "no") noCount++;

        if (minD < nearestDist) {
            nearestDist = minD;
            nearestLit = lit;
        }
    }

    const total = yesCount + noCount;
    if (total === 0) {
        return { score: 50, status: "unknown", yesCount: 0, noCount: 0, nearestDistM: null };
    }

    // Weight by ratio of lit=yes vs lit=no nearby ways
    const score = round1((yesCount / total) * 100);
    return {
        score,
        status: nearestLit !== "unknown" ? nearestLit : (score >= 50 ? "yes" : "no"),
        yesCount,
        noCount,
        nearestDistM: Number.isFinite(nearestDist) ? Math.round(nearestDist) : null
    };
}

/**
 * Open shops/POIs score P (0–100) at estimated arrival time within `radiusM` of midpoint.
 * Only counts POIs expected to be open (`isOpenAt(opening_hours, arrivalTime) === true`).
 * Saturating curve: 0 -> 0, 1 -> 28, 2 -> 48, 4 -> 72, 6 -> 86, 8+ -> 95–100.
 */
function scoreOpenPois(midpoint, pois = [], arrivalTime = new Date(), radiusM = 150) {
    let nearbyTotal = 0;
    let openCount = 0;
    let closedCount = 0;
    let unknownHoursCount = 0;

    for (const poi of pois) {
        const d = haversineMeters(midpoint, [poi.lat, poi.lng]);
        if (d > radiusM) continue;
        nearbyTotal++;

        const openState = isOpenAt(poi.opening_hours, arrivalTime);
        if (openState === true) openCount++;
        else if (openState === false) closedCount++;
        else unknownHoursCount++;
    }

    // Saturating exponential normalization based on open POIs only
    const score = openCount > 0 ? round1(clamp(100 * (1 - Math.exp(-openCount / 3.0)), 0, 100)) : 0;

    return {
        score,
        nearbyTotal,
        openCount,
        closedCount,
        unknownHoursCount
    };
}

/**
 * Police proximity score Pol (0–100) using linear/exponential decay from nearest station.
 *   <= 100 m  -> 100
 *   >= 2500 m -> 0
 *   Between   -> smooth decay (e.g., 500 m ≈ 80, 1000 m ≈ 60, 1500 m ≈ 40)
 */
function scorePoliceProximity(midpoint, policeStations = []) {
    let nearestDistM = Infinity;
    let nearestName = null;

    for (const st of policeStations) {
        const d = haversineMeters(midpoint, [st.lat, st.lng]);
        if (d < nearestDistM) {
            nearestDistM = d;
            nearestName = st.name || "Police Station";
        }
    }

    if (!Number.isFinite(nearestDistM)) {
        return { score: 0, nearestDistM: null, nearestName: null };
    }

    const maxRangeM = 2500;
    const minFullM = 100;
    let score = 0;
    if (nearestDistM <= minFullM) {
        score = 100;
    } else if (nearestDistM < maxRangeM) {
        score = 100 * (1 - (nearestDistM - minFullM) / (maxRangeM - minFullM));
    }

    return {
        score: round1(clamp(score, 0, 100)),
        nearestDistM: Math.round(nearestDistM),
        nearestName
    };
}

/**
 * Community hazard risk score H (0–100) from approved reports only.
 * Ignores `rejected` and `removed` reports.
 * Factors:
 *   - Severity (1=low: 15, 2=medium: 30, 3=high: 50 base risk)
 *   - Confirmations bonus (logarithmic boost, capped)
 *   - Distance decay (within `radiusM`, closer = higher risk)
 *   - Time decay (half-life = 14 days so older reports fade smoothly)
 */
function scoreCommunityHazards(midpoint, reports = [], referenceTime = new Date(), radiusM = 250) {
    const refMs = (referenceTime instanceof Date ? referenceTime : new Date(referenceTime)).getTime();
    const halfLifeDays = 14;
    const lambda = Math.LN2 / halfLifeDays;
    const sevBase = { 1: 15, 2: 30, 3: 50 };

    let totalRisk = 0;
    let activeCount = 0;
    let ignoredCount = 0;

    for (const rep of reports) {
        const status = String(rep.status || "approved").trim().toLowerCase();
        if (status === "rejected" || status === "removed") {
            ignoredCount++;
            continue;
        }

        const lat = Number(rep.latitude ?? rep.lat ?? rep.pos?.[0]);
        const lng = Number(rep.longitude ?? rep.lng ?? rep.pos?.[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        const d = haversineMeters(midpoint, [lat, lng]);
        if (d > radiusM) continue;

        const sev = Math.max(1, Math.min(3, Number(rep.severity) || 1));
        const confirmations = Math.max(1, Number(rep.confirmations ?? rep.votes) || 1);
        const createdMs = rep.createdAt ? new Date(rep.createdAt).getTime() : refMs;
        const ageDays = Number.isFinite(createdMs) ? Math.max(0, (refMs - createdMs) / 86400000) : 0;

        const distFactor = 1 - (d / radiusM) * 0.7; // 1.0 at center -> 0.3 at edge
        const timeDecay = Math.exp(-lambda * ageDays);
        const confirmBoost = Math.min(2.0, 1 + 0.25 * Math.log2(confirmations));

        totalRisk += sevBase[sev] * distFactor * timeDecay * confirmBoost;
        activeCount++;
    }

    return {
        score: round1(clamp(totalRisk, 0, 100)),
        activeCount,
        ignoredCount
    };
}

/**
 * Score a single road segment using real OSM features, approved community reports,
 * and estimated arrival time (determines day vs night formula).
 */
function scoreSegment({ start, end, arrivalTime, osmData, reports = [] }) {
    const midpoint = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
    const lengthM = haversineMeters(start, end);
    const arrival = arrivalTime instanceof Date ? arrivalTime : new Date(arrivalTime || Date.now());
    const isNight = isNightTime(arrival);

    const osmAvailable = Boolean(osmData?.available);
    const lighting = scoreLighting(midpoint, osmData?.lightingWays || []);
    const pois = scoreOpenPois(midpoint, osmData?.pois || [], arrival);
    const police = scorePoliceProximity(midpoint, osmData?.policeStations || []);
    const hazards = scoreCommunityHazards(midpoint, reports, arrival);

    const score = computeSafetyScore({
        L: lighting.score,
        P: pois.score,
        Pol: police.score,
        H: hazards.score,
        isNight
    });

    // Data availability / confidence (0–100%)
    let confidence = 25; // base: geometry + reports lookup available
    if (osmAvailable) confidence += 20;
    if (lighting.status !== "unknown") confidence += 25;
    if (pois.nearbyTotal > 0 && pois.unknownHoursCount < pois.nearbyTotal) confidence += 20;
    else if (pois.nearbyTotal > 0) confidence += 8;
    if (police.nearestDistM !== null) confidence += 10;
    confidence = Math.round(clamp(confidence, 0, 100));

    return {
        start,
        end,
        midpoint,
        lengthM: round1(lengthM),
        arrivalTime: arrival.toISOString(),
        period: isNight ? "night" : "day",
        isNight,
        weights: isNight ? NIGHT_WEIGHTS : DAY_WEIGHTS,
        maxTheoretical: isNight ? MAX_NIGHT_SCORE : MAX_DAY_SCORE,
        variables: {
            L: lighting.score,
            P: pois.score,
            Pol: police.score,
            H: hazards.score
        },
        breakdown: { lighting, pois, police, hazards },
        score,
        band: getScoreColor(score),
        bandName: getScoreBand(score),
        confidence
    };
}

/**
 * Calculate overall route score as the length-weighted average of segment scores.
 */
function aggregateRouteScore(segments = []) {
    if (!segments.length) {
        return { score: 0, confidence: 0, totalLengthM: 0 };
    }
    let weightedScore = 0;
    let weightedConfidence = 0;
    let totalLength = 0;

    for (const seg of segments) {
        const len = Math.max(1, Number(seg.lengthM) || 0);
        weightedScore += (Number(seg.score) || 0) * len;
        weightedConfidence += (Number(seg.confidence) || 0) * len;
        totalLength += len;
    }

    return {
        score: round1(clamp(weightedScore / totalLength, 0, 100)),
        confidence: Math.round(clamp(weightedConfidence / totalLength, 0, 100)),
        totalLengthM: Math.round(totalLength)
    };
}

/**
 * Classify up to 3 alternative routes into Safest, Fastest, and Balanced
 * using the actual calculated safety scores.
 */
function classifyRoutes(scoredRoutes = []) {
    if (!scoredRoutes.length) return [];

    const result = scoredRoutes.map((r) => ({ ...r, label: "Alternative", icon: "🧭" }));
    if (result.length === 1) {
        result[0].label = "Safest";
        result[0].icon = "🛡️";
        return result;
    }

    // Safest = highest calculated safety score (tie-break: shorter duration)
    const safest = [...result].sort((a, b) => (b.safetyScore - a.safetyScore) || (a.durationSec - b.durationSec))[0];
    // Fastest = shortest duration (tie-break: higher safety score)
    const fastest = [...result].sort((a, b) => (a.durationSec - b.durationSec) || (b.safetyScore - a.safetyScore))[0];

    safest.label = "Safest";
    safest.icon = "🛡️";

    if (fastest !== safest) {
        fastest.label = "Fastest";
        fastest.icon = "⚡";
    }

    const remaining = result.filter((r) => r !== safest && r !== fastest);
    if (remaining.length) {
        // Balanced = best trade-off between safety and speed
        const maxDur = Math.max(...result.map((r) => r.durationSec || 1));
        const balanced = [...remaining].sort((a, b) => {
            const ba = a.safetyScore * 0.6 + (1 - (a.durationSec || 0) / maxDur) * 40;
            const bb = b.safetyScore * 0.6 + (1 - (b.durationSec || 0) / maxDur) * 40;
            return bb - ba;
        })[0];
        balanced.label = "Balanced";
        balanced.icon = "⚖️";
    }

    return result;
}

module.exports = {
    DAY_WEIGHTS,
    NIGHT_WEIGHTS,
    MAX_DAY_SCORE,
    MAX_NIGHT_SCORE,
    clamp,
    haversineMeters,
    pointToSegmentMeters,
    isNightTime,
    computeSafetyScore,
    getScoreColor,
    getScoreBand,
    scoreLighting,
    scoreOpenPois,
    scorePoliceProximity,
    scoreCommunityHazards,
    scoreSegment,
    aggregateRouteScore,
    classifyRoutes
};
