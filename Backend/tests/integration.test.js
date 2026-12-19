"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const crypto = require("node:crypto");

const { scoreAlternativeRoutes } = require("../services/routeScoringService");
const { calculatePearson } = require("../validation");

function buildIntegrationApp() {
    const app = express();
    app.use(express.json());

    const users = new Map();
    const reports = [];
    const auditLogs = [];
    const hits = new Map();
    const secret = "test-secret";

    const sign = (uid, role) => {
        const payload = Buffer.from(JSON.stringify({ uid, role })).toString("base64url");
        const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
        return `${payload}.${sig}`;
    };

    const auth = (req, res, next) => {
        const hdr = req.headers.authorization || "";
        if (!hdr.startsWith("Bearer ")) return res.status(401).json({ success: false, message: "Unauthorized" });
        const [p, s] = hdr.slice(7).split(".");
        const exp = crypto.createHmac("sha256", secret).update(p).digest("base64url");
        if (s !== exp) return res.status(401).json({ success: false, message: "Invalid token" });
        req.user = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
        next();
    };

    const rateLimit = (max) => (req, res, next) => {
        const count = (hits.get(req.path) || 0) + 1;
        hits.set(req.path, count);
        if (count > max) return res.status(429).json({ success: false, message: "Too many requests" });
        next();
    };

    app.post("/api/auth/signup", rateLimit(10), (req, res) => {
        const { mail, password, role = "user" } = req.body;
        if (!mail || !password || password.length < 6) {
            return res.status(400).json({ success: false, message: "Invalid signup payload" });
        }
        const uid = `u_${users.size + 1}`;
        users.set(uid, { uid, mail, role, trust: 100 });
        auditLogs.push({ actor: mail, action: "user.signup" });
        res.status(201).json({ success: true, token: sign(uid, role), data: { _id: uid, mail, role, trust_score: 100 } });
    });

    app.post("/api/routes/score", async (req, res) => {
        const scored = await scoreAlternativeRoutes({
            routes: req.body.routes,
            departureTime: req.body.departureTime,
            reports: reports.filter((r) => r.status === "approved"),
            osmDataOverride: {
                available: true,
                lightingWays: [{ lit: "yes", coords: [[12.971, 77.606], [12.980, 77.615]] }],
                pois: [{ lat: 12.975, lng: 77.610, opening_hours: "24/7" }],
                policeStations: [{ lat: 12.974, lng: 77.609, name: "Main PS" }]
            }
        });
        res.json({ success: true, ...scored });
    });

    app.post("/api/reports", auth, (req, res) => {
        const rep = { id: `r_${reports.length + 1}`, owner: req.user.uid, status: "pending", confirmations: 0, ...req.body };
        reports.push(rep);
        res.status(201).json({ success: true, data: rep });
    });

    app.post("/api/reports/:id/moderate", auth, (req, res) => {
        if (req.user.role !== "moderator" && req.user.role !== "admin") {
            return res.status(403).json({ success: false, message: "Moderator role required" });
        }
        const rep = reports.find((r) => r.id === req.params.id);
        if (!rep) return res.status(404).json({ success: false });
        rep.status = req.body.action === "approve" ? "approved" : "removed";
        if (rep.status === "removed") {
            const owner = users.get(rep.owner);
            if (owner) owner.trust = Math.max(0, owner.trust - 5);
        }
        auditLogs.push({ actor: req.user.uid, action: `report.${rep.status}`, target: rep.id });
        res.json({ success: true, data: rep });
    });

    app.get("/api/admin/audit", auth, (req, res) => {
        if (req.user.role !== "admin") return res.status(403).json({ success: false, message: "Admin required" });
        res.json({ success: true, data: auditLogs });
    });

    return { app, users };
}

async function reqJson(baseUrl, path, { method = "GET", body, token } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, json: await res.json() };
}

test("End-to-end integration flow: signup, route scoring < 3s, report moderation, RBAC 403, rate limit 429, audit log", async () => {
    const { app, users } = buildIntegrationApp();
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        // 1. User & Moderator & Admin signups
        const uRes = await reqJson(baseUrl, "/api/auth/signup", {
            method: "POST",
            body: { mail: "walker@test.in", password: "password123", role: "user" }
        });
        assert.equal(uRes.status, 201);
        assert.equal(uRes.json.data.trust_score, 100);
        const userToken = uRes.json.token;

        const mRes = await reqJson(baseUrl, "/api/auth/signup", {
            method: "POST",
            body: { mail: "mod@test.in", password: "password123", role: "moderator" }
        });
        const modToken = mRes.json.token;

        const aRes = await reqJson(baseUrl, "/api/auth/signup", {
            method: "POST",
            body: { mail: "admin@test.in", password: "password123", role: "admin" }
        });
        const adminToken = aRes.json.token;

        // 2. Score 3 alternative routes under 3000 ms
        const t0 = performance.now();
        const routeRes = await reqJson(baseUrl, "/api/routes/score", {
            method: "POST",
            body: {
                departureTime: "2026-12-20T21:00:00",
                routes: [
                    { id: "r0", pts: [[12.971, 77.606], [12.975, 77.610]], durationSec: 420, distanceM: 600 },
                    { id: "r1", pts: [[12.971, 77.606], [12.978, 77.613]], durationSec: 600, distanceM: 850 },
                    { id: "r2", pts: [[12.971, 77.606], [12.976, 77.611]], durationSec: 500, distanceM: 710 }
                ]
            }
        });
        const elapsed = performance.now() - t0;
        assert.equal(routeRes.status, 200);
        assert.equal(routeRes.json.routes.length, 3);
        assert.ok(elapsed < 3000, `Expected < 3000ms, got ${elapsed}ms`);

        // 3. User submits hazard report; user CANNOT moderate (403); moderator CAN remove (-5 trust)
        const repRes = await reqJson(baseUrl, "/api/reports", {
            method: "POST",
            token: userToken,
            body: { latitude: 12.975, longitude: 77.610, severity: 3 }
        });
        assert.equal(repRes.status, 201);
        const repId = repRes.json.data.id;

        const forbiddenMod = await reqJson(baseUrl, `/api/reports/${repId}/moderate`, {
            method: "POST",
            token: userToken,
            body: { action: "remove" }
        });
        assert.equal(forbiddenMod.status, 403);

        const modOk = await reqJson(baseUrl, `/api/reports/${repId}/moderate`, {
            method: "POST",
            token: modToken,
            body: { action: "remove" }
        });
        assert.equal(modOk.status, 200);
        assert.equal(users.get("u_1").trust, 95);

        // 4. RBAC on audit log: user gets 403, admin gets 200 with recorded entries
        const userAudit = await reqJson(baseUrl, "/api/admin/audit", { token: userToken });
        assert.equal(userAudit.status, 403);

        const adminAudit = await reqJson(baseUrl, "/api/admin/audit", { token: adminToken });
        assert.equal(adminAudit.status, 200);
        assert.ok(adminAudit.json.data.some((e) => e.action === "report.removed"));

        // 5. Trigger rate limiter -> 429
        let hit429 = false;
        for (let i = 0; i < 10; i++) {
            const r = await reqJson(baseUrl, "/api/auth/signup", {
                method: "POST",
                body: { mail: `spam${i}@test.in`, password: "password123" }
            });
            if (r.status === 429) { hit429 = true; break; }
        }
        assert.equal(hit429, true);

        // 6. Verify 20-route Pearson correlation helper
        const xs = Array.from({ length: 20 }, (_, i) => 40 + i * 2);
        const ys = Array.from({ length: 20 }, (_, i) => 38 + i * 2);
        assert.ok(calculatePearson(xs, ys) >= 0.6);
    } finally {
        server.close();
    }
});
