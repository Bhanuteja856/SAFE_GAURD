"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
    normalizeLitTag,
    isOpenAt,
    parseOverpassResponse,
    fetchOsmDataForPoints,
    clearOsmCache
} = require("../services/osmService");

const {
    computeSafetyScore,
    isNightTime,
    getScoreColor,
    scoreLighting,
    scoreOpenPois,
    scorePoliceProximity,
    scoreCommunityHazards,
    scoreSegment,
    aggregateRouteScore,
    classifyRoutes
} = require("../services/safetyScorer");

const { scoreAlternativeRoutes } = require("../services/routeScoringService");
const { calculatePearson } = require("../validation");

test("Day formula uses exact weights and max theoretical score is 80", () => {
    assert.equal(computeSafetyScore({ L: 100, P: 100, Pol: 100, H: 0, isNight: false }), 80);
    // 0.15*60 + 0.40*50 + 0.25*40 - 0.20*25 = 9 + 20 + 10 - 5 = 34
    assert.equal(computeSafetyScore({ L: 60, P: 50, Pol: 40, H: 25, isNight: false }), 34);
    assert.equal(isNightTime(new Date("2026-12-19T06:00:00")), false);
    assert.equal(isNightTime(new Date("2026-12-19T17:59:00")), false);
});

test("Night formula uses exact weights and max theoretical score is 85", () => {
    assert.equal(computeSafetyScore({ L: 100, P: 100, Pol: 100, H: 0, isNight: true }), 85);
    // 0.40*80 + 0.25*40 + 0.20*50 - 0.15*20 = 32 + 10 + 10 - 3 = 49
    assert.equal(computeSafetyScore({ L: 80, P: 40, Pol: 50, H: 20, isNight: true }), 49);
    assert.equal(isNightTime(new Date("2026-12-19T18:00:00")), true);
    assert.equal(isNightTime(new Date("2026-12-19T05:59:00")), true);
});

test("Clamp behavior floors negative raw scores to 0 and caps inputs at 100", () => {
    assert.equal(computeSafetyScore({ L: 0, P: 0, Pol: 0, H: 100, isNight: true }), 0);
    assert.equal(computeSafetyScore({ L: 0, P: 0, Pol: 0, H: 100, isNight: false }), 0);
    assert.equal(computeSafetyScore({ L: 150, P: 120, Pol: 100, H: -20, isNight: true }), 85);
    assert.equal(getScoreColor(70), "#16a34a");
    assert.equal(getScoreColor(69.9), "#eab308");
    assert.equal(getScoreColor(40), "#eab308");
    assert.equal(getScoreColor(39.9), "#ef4444");
});

test("Lighting normalization handles yes, no, and unknown/missing tags", () => {
    assert.equal(normalizeLitTag("yes"), "yes");
    assert.equal(normalizeLitTag("automatic"), "yes");
    assert.equal(normalizeLitTag("no"), "no");
    assert.equal(normalizeLitTag(undefined), "unknown");
    assert.equal(normalizeLitTag(""), "unknown");

    const mid = [12.975, 77.605];
    const litYes = [{ lit: "yes", coords: [[12.974, 77.605], [12.976, 77.605]] }];
    const litNo = [{ lit: "no", coords: [[12.974, 77.605], [12.976, 77.605]] }];

    assert.equal(scoreLighting(mid, litYes).score, 100);
    assert.equal(scoreLighting(mid, litNo).score, 0);
    const missing = scoreLighting(mid, []);
    assert.equal(missing.score, 50);
    assert.equal(missing.status, "unknown");
});

test("POI opening_hours parser evaluates 24/7, weekday, closed, and overnight windows", () => {
    // 2026-12-19 is a Saturday
    const satNoon = new Date("2026-12-19T12:00:00");
    const satLate = new Date("2026-12-19T23:30:00");
    const sunMidnight = new Date("2026-12-20T01:00:00");
    const monMorning = new Date("2026-12-21T10:00:00");

    assert.equal(isOpenAt("24/7", satLate), true);
    assert.equal(isOpenAt("off", satNoon), false);
    assert.equal(isOpenAt("Mo-Fr 09:00-18:00", monMorning), true);
    assert.equal(isOpenAt("Mo-Fr 09:00-18:00", satNoon), false);
    assert.equal(isOpenAt("Sa 18:00-02:00", satLate), true);
    assert.equal(isOpenAt("Sa 18:00-02:00", sunMidnight), true);
    assert.equal(isOpenAt(null, satNoon), null);

    const mid = [12.975, 77.605];
    const pois = [
        { lat: 12.9751, lng: 77.6051, opening_hours: "24/7" },
        { lat: 12.9752, lng: 77.6051, opening_hours: "Mo-Fr 09:00-18:00" },
        { lat: 12.9751, lng: 77.6052, opening_hours: "Sa 08:00-20:00" }
    ];
    const res = scoreOpenPois(mid, pois, satNoon);
    assert.equal(res.nearbyTotal, 3);
    assert.equal(res.openCount, 2);
    assert.equal(res.closedCount, 1);
    assert.ok(res.score > 40 && res.score < 60);
});

test("Police proximity decreases with distance and returns 0 when none are nearby", () => {
    const mid = [12.975, 77.605];
    assert.equal(scorePoliceProximity(mid, []).score, 0);
    assert.equal(scorePoliceProximity(mid, [{ lat: 12.9752, lng: 77.605, name: "Nearby PS" }]).score, 100);
    const far = scorePoliceProximity(mid, [{ lat: 13.02, lng: 77.605, name: "Far PS" }]);
    assert.equal(far.score, 0);
    const midDist = scorePoliceProximity(mid, [{ lat: 12.985, lng: 77.605, name: "Mid PS" }]);
    assert.ok(midDist.score > 40 && midDist.score < 70);
});

test("Community hazard scoring ignores rejected/removed reports and applies time decay", () => {
    const mid = [12.975, 77.605];
    const now = new Date("2026-12-19T20:00:00");
    const oldDate = new Date(now.getTime() - 42 * 86400000); // 42 days ago (3 half-lives)

    const fresh = scoreCommunityHazards(mid, [
        { latitude: 12.975, longitude: 77.605, severity: 3, confirmations: 4, status: "approved", createdAt: now }
    ], now);

    const aged = scoreCommunityHazards(mid, [
        { latitude: 12.975, longitude: 77.605, severity: 3, confirmations: 4, status: "approved", createdAt: oldDate }
    ], now);

    const ignored = scoreCommunityHazards(mid, [
        { latitude: 12.975, longitude: 77.605, severity: 3, confirmations: 10, status: "rejected", createdAt: now },
        { latitude: 12.975, longitude: 77.605, severity: 3, confirmations: 10, status: "removed", createdAt: now }
    ], now);

    assert.ok(fresh.score > aged.score);
    assert.equal(ignored.score, 0);
    assert.equal(ignored.ignoredCount, 2);
});

test("Segment scoring switches between day and night based on arrival time", () => {
    const osmData = {
        available: true,
        lightingWays: [{ lit: "yes", coords: [[12.974, 77.605], [12.976, 77.605]] }],
        pois: [{ lat: 12.975, lng: 77.605, opening_hours: "24/7" }],
        policeStations: [{ lat: 12.9751, lng: 77.6051, name: "Central PS" }]
    };

    const nightSeg = scoreSegment({
        start: [12.9745, 77.605],
        end: [12.9755, 77.605],
        arrivalTime: new Date("2026-12-19T21:00:00"),
        osmData,
        reports: []
    });

    const daySeg = scoreSegment({
        start: [12.9745, 77.605],
        end: [12.9755, 77.605],
        arrivalTime: new Date("2026-12-19T12:00:00"),
        osmData,
        reports: []
    });

    assert.equal(nightSeg.period, "night");
    assert.equal(daySeg.period, "day");
    assert.notEqual(nightSeg.score, daySeg.score);
    assert.ok(nightSeg.confidence >= 80);
});

test("Route aggregation uses length-weighted average of segment scores", () => {
    const agg = aggregateRouteScore([
        { lengthM: 300, score: 80, confidence: 90 },
        { lengthM: 100, score: 40, confidence: 50 }
    ]);
    // (300*80 + 100*40) / 400 = 28000 / 400 = 70
    assert.equal(agg.score, 70);
    assert.equal(agg.confidence, 80);
    assert.equal(agg.totalLengthM, 400);
});

test("Safest route selection uses actual calculated safety scores", () => {
    const classified = classifyRoutes([
        { id: "r0", safetyScore: 48, durationSec: 400 },
        { id: "r1", safetyScore: 76, durationSec: 700 },
        { id: "r2", safetyScore: 65, durationSec: 520 }
    ]);
    const byId = Object.fromEntries(classified.map((r) => [r.id, r.label]));
    assert.equal(byId.r1, "Safest");
    assert.equal(byId.r0, "Fastest");
    assert.equal(byId.r2, "Balanced");
});

test("Pearson correlation calculates positive, negative, zero-variance, and short arrays", () => {
    assert.equal(calculatePearson([10, 20, 30, 40], [20, 40, 60, 80]), 1);
    assert.equal(calculatePearson([10, 20, 30, 40], [80, 60, 40, 20]), -1);
    assert.equal(calculatePearson([50], [50]), null);
    assert.equal(calculatePearson([50, 50, 50], [10, 20, 30]), null);
});

test("Missing geographical data and Overpass failures degrade gracefully", async () => {
    clearOsmCache();
    const mockFailFetch = async () => { throw new Error("Network down"); };
    const osmRes = await fetchOsmDataForPoints([[12.97, 77.60], [12.98, 77.61]], {
        fetchImpl: mockFailFetch,
        bypassCache: true
    });
    assert.equal(osmRes.available, false);
    assert.deepEqual(osmRes.lightingWays, []);

    const parsed = parseOverpassResponse({
        elements: [
            { type: "way", id: 1, tags: { highway: "residential", lit: "yes" }, geometry: [{ lat: 12.97, lon: 77.60 }, { lat: 12.971, lon: 77.601 }] },
            { type: "node", id: 2, lat: 12.9705, lon: 77.6005, tags: { amenity: "police", name: "Test PS" } }
        ]
    });
    assert.equal(parsed.lightingWays.length, 1);
    assert.equal(parsed.policeStations.length, 1);

    const out = await scoreAlternativeRoutes({
        routes: [{ id: "r0", pts: [[12.97, 77.60], [12.972, 77.602]], durationSec: 300, distanceM: 320 }],
        departureTime: "2026-12-19T22:00:00",
        reports: [],
        fetchImpl: mockFailFetch
    });
    assert.equal(out.osm.available, false);
    assert.equal(out.routes.length, 1);
    assert.ok(out.routes[0].confidence < 50);
});
