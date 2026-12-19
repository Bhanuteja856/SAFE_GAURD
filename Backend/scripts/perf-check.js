"use strict";

const { performance } = require("node:perf_hooks");
const { scoreAlternativeRoutes } = require("../services/routeScoringService");

function makeSampleRoute(id, offsetLat, pointsCount = 60, durationSec = 720, distanceM = 1100) {
    const pts = [];
    for (let i = 0; i < pointsCount; i++) {
        pts.push([12.9716 + offsetLat + i * 0.00025, 77.6069 + i * 0.00022]);
    }
    return { id, pts, durationSec, distanceM };
}

async function runPerformanceBenchmark() {
    const routes = [
        makeSampleRoute("r0", 0.000, 60, 660, 1050),
        makeSampleRoute("r1", 0.002, 70, 780, 1220),
        makeSampleRoute("r2", -0.002, 65, 710, 1140)
    ];

    const osmDataOverride = {
        available: true,
        source: "benchmark",
        lightingWays: [
            { lit: "yes", coords: [[12.971, 77.606], [12.986, 77.620]] },
            { lit: "no", coords: [[12.969, 77.606], [12.984, 77.620]] }
        ],
        pois: [
            { lat: 12.975, lng: 77.610, opening_hours: "24/7" },
            { lat: 12.978, lng: 77.613, opening_hours: "Mo-Su 08:00-23:00" }
        ],
        policeStations: [
            { lat: 12.976, lng: 77.611, name: "Benchmark Police Station" }
        ]
    };

    const reports = [
        { latitude: 12.970, longitude: 77.609, severity: 3, confirmations: 2, status: "approved", createdAt: new Date() }
    ];

    const t0 = performance.now();
    const result = await scoreAlternativeRoutes({
        routes,
        departureTime: "2026-12-20T21:00:00",
        reports,
        osmDataOverride
    });
    const elapsedMs = performance.now() - t0;

    console.log("SafeGuard Route Scoring Performance Benchmark");
    console.log("-------------------------------------------");
    console.log(`Routes scored : ${result.routes.length}`);
    console.log(`Total segments: ${result.routes.reduce((s, r) => s + r.segments.length, 0)}`);
    console.log(`Elapsed time  : ${elapsedMs.toFixed(2)} ms (Target: < 3000 ms)`);
    result.routes.forEach((r) => {
        console.log(`  - ${r.label.padEnd(8)} | Score: ${r.safetyScore} | ${Math.round(r.durationSec / 60)} min | ${r.segments.length} segments`);
    });

    if (elapsedMs >= 3000) {
        console.error(`FAIL: Route scoring took ${elapsedMs.toFixed(2)} ms (>= 3000 ms limit)`);
        process.exit(1);
    }
    console.log("PASS: Route options computed well under 3 seconds.");
}

runPerformanceBenchmark().catch((err) => {
    console.error("Benchmark failed:", err);
    process.exit(1);
});
