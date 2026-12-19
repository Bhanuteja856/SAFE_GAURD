"use strict";

const { fetchOsmDataForPoints } = require("./osmService");
const {
    haversineMeters,
    scoreSegment,
    aggregateRouteScore,
    classifyRoutes
} = require("./safetyScorer");

const DEFAULT_WALK_SPEED_MPS = 1.35; // ~4.9 km/h

/**
 * Normalize coordinate array to [[lat, lng], ...].
 */
function normalizePts(pts = []) {
    return pts
        .map((p) => {
            if (Array.isArray(p) && p.length >= 2) return [Number(p[0]), Number(p[1])];
            if (p && typeof p === "object") return [Number(p.latitude ?? p.lat), Number(p.longitude ?? p.lng ?? p.lon)];
            return null;
        })
        .filter((p) => p && Number.isFinite(p[0]) && Number.isFinite(p[1]));
}

/**
 * Downsample a dense route polyline into road segments of roughly `targetSegmentM`,
 * preserving start and end points and capping total segments at `maxSegments`.
 */
function buildRouteSegments(pts, targetSegmentM = 150, maxSegments = 40) {
    if (pts.length < 2) return [];

    // Compute total length to auto-scale segment target on long routes
    let totalLen = 0;
    for (let i = 0; i < pts.length - 1; i++) {
        totalLen += haversineMeters(pts[i], pts[i + 1]);
    }
    const effectiveTarget = Math.max(targetSegmentM, totalLen / maxSegments);

    const anchorIndices = [0];
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
        const d = haversineMeters(pts[i], pts[i + 1]);
        acc += d;
        if (acc >= effectiveTarget) {
            anchorIndices.push(i + 1);
            acc = 0;
        }
    }

    const lastIdx = pts.length - 1;
    if (anchorIndices[anchorIndices.length - 1] !== lastIdx) {
        anchorIndices.push(lastIdx);
    }

    const segments = [];
    for (let i = 0; i < anchorIndices.length - 1; i++) {
        const sIdx = anchorIndices[i];
        const eIdx = anchorIndices[i + 1];
        const coords = pts.slice(sIdx, eIdx + 1);
        const start = coords[0];
        const end = coords[coords.length - 1];
        let lengthM = 0;
        for (let j = 0; j < coords.length - 1; j++) {
            lengthM += haversineMeters(coords[j], coords[j + 1]);
        }
        if (lengthM < 1 && segments.length > 0) continue;
        segments.push({ start, end, coords, lengthM });
    }
    return segments;
}

/**
 * Score a single route object using provided OSM data and community reports.
 */
function scoreRoute({ id, pts, durationSec, distanceM, departureTime, osmData, reports = [] }) {
    const cleanPts = normalizePts(pts);
    if (cleanPts.length < 2) {
        return {
            id: id || "r0",
            safetyScore: 0,
            confidence: 0,
            distanceM: 0,
            durationSec: 0,
            segments: [],
            variableAverages: { L: 0, P: 0, Pol: 0, H: 0 },
            reportCount: 0,
            period: "day"
        };
    }

    const rawSegments = buildRouteSegments(cleanPts);
    const totalGeomM = rawSegments.reduce((s, seg) => s + seg.lengthM, 0) || 1;
    const totalDistM = Number(distanceM) > 0 ? Number(distanceM) : totalGeomM;
    const totalDurSec = Number(durationSec) > 0 ? Number(durationSec) : totalDistM / DEFAULT_WALK_SPEED_MPS;
    const departMs = (departureTime ? new Date(departureTime) : new Date()).getTime();
    const safeDepartMs = Number.isFinite(departMs) ? departMs : Date.now();

    let cumulativeM = 0;
    const scoredSegments = rawSegments.map((seg, idx) => {
        const midCumM = cumulativeM + seg.lengthM / 2;
        cumulativeM += seg.lengthM;
        const arrivalMs = safeDepartMs + (midCumM / totalGeomM) * totalDurSec * 1000;
        const scored = scoreSegment({
            start: seg.start,
            end: seg.end,
            arrivalTime: new Date(arrivalMs),
            osmData,
            reports
        });
        return { index: idx, ...scored, coords: seg.coords };
    });

    const agg = aggregateRouteScore(scoredSegments);
    let sumL = 0;
    let sumP = 0;
    let sumPol = 0;
    let sumH = 0;
    let lenTotal = 0;
    let maxReportCount = 0;

    for (const seg of scoredSegments) {
        const len = Math.max(1, seg.lengthM);
        sumL += seg.variables.L * len;
        sumP += seg.variables.P * len;
        sumPol += seg.variables.Pol * len;
        sumH += seg.variables.H * len;
        lenTotal += len;
        if (seg.breakdown.hazards.activeCount > 0) maxReportCount += seg.breakdown.hazards.activeCount;
    }

    const round1 = (v) => Math.round(v * 10) / 10;
    const nightSegs = scoredSegments.filter((s) => s.isNight).length;

    return {
        id: id || "r0",
        safetyScore: agg.score,
        confidence: agg.confidence,
        distanceM: Math.round(totalDistM),
        durationSec: Math.round(totalDurSec),
        period: nightSegs > scoredSegments.length / 2 ? "night" : "day",
        variableAverages: {
            L: lenTotal ? round1(sumL / lenTotal) : 0,
            P: lenTotal ? round1(sumP / lenTotal) : 0,
            Pol: lenTotal ? round1(sumPol / lenTotal) : 0,
            H: lenTotal ? round1(sumH / lenTotal) : 0
        },
        reportCount: maxReportCount,
        segments: scoredSegments
    };
}

/**
 * Score up to 3 alternative routes against a single real Overpass fetch + MongoDB reports,
 * then classify them into Safest, Fastest, and Balanced.
 */
async function scoreAlternativeRoutes({ routes = [], departureTime, reports = [], fetchImpl, osmDataOverride }) {
    const trimmed = routes.slice(0, 3);
    const allPts = trimmed.flatMap((r) => normalizePts(r.pts));

    const osmData = osmDataOverride || (await fetchOsmDataForPoints(allPts, { fetchImpl }));

    const scored = trimmed.map((r, i) =>
        scoreRoute({
            id: r.id || `r${i}`,
            pts: r.pts,
            durationSec: r.durationSec ?? (r.min ? r.min * 60 : 0),
            distanceM: r.distanceM ?? (r.dist ? r.dist * 1000 : 0),
            departureTime,
            osmData,
            reports
        })
    );

    const classified = classifyRoutes(scored);

    return {
        osm: {
            available: Boolean(osmData?.available),
            source: osmData?.source || "none",
            cached: Boolean(osmData?.cached),
            error: osmData?.error || null,
            counts: {
                lightingWays: osmData?.lightingWays?.length || 0,
                pois: osmData?.pois?.length || 0,
                policeStations: osmData?.policeStations?.length || 0
            }
        },
        routes: classified
    };
}

module.exports = {
    normalizePts,
    buildRouteSegments,
    scoreRoute,
    scoreAlternativeRoutes
};
