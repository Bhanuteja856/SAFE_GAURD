
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
const dns = require("dns");
const crypto = require("crypto");
const Profile = require("./profile");
const TravelRoute = require("./travelroutes");
const Journey = require("./journey");
const { ValidationEntry, calculatePearson } = require("./validation");
const { scoreAlternativeRoutes } = require("./services/routeScoringService");
const createReportRoutes = require("./report-routes");
const { CommunityReport, ModerationLog, UserTrust } = require("./report-model");
const Admin = require("./admin");
const AdminSetup = require("./adminsetup");
const AuditLog = require("./audit");
require("dotenv").config({ path: path.join(__dirname, ".env") });

/* ---------- AUTH HELPERS (built-in crypto, zero extra deps) ---------- */
function getAuthSecret() {
    if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
    return crypto.createHash("sha256").update(process.env.MONGO_URI || "safeguard-local-secret").digest("hex");
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
    return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
    if (!storedHash || !storedHash.includes(":")) return false;
    const [salt, keyHex] = storedHash.split(":");
    const derived = crypto.scryptSync(String(password), salt, 64);
    const keyBuf = Buffer.from(keyHex, "hex");
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(userId, accountType = "user") {
    const payload = Buffer.from(JSON.stringify({ uid: String(userId), kind: accountType, iat: Date.now() })).toString("base64url");
    const sig = crypto.createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
    return `${payload}.${sig}`;
}

function verifyToken(token) {
    if (!token || !token.includes(".")) return null;
    const [payload, sig] = token.split(".");
    const expected = crypto.createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
    const sigBuf = Buffer.from(sig || "");
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    try {
        return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
        return null;
    }
}

function getBearerTokenData(req) {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return null;
    return verifyToken(auth.slice(7).trim());
}

function getBearerUserId(req) {
    const decoded = getBearerTokenData(req);
    return decoded && decoded.kind !== "admin" ? decoded.uid || null : null;
}

function requireAuth(req, res, next) {
    const decoded = getBearerTokenData(req);
    if (!decoded?.uid) {
        return res.status(401).json({ success: false, message: "Please sign in to continue" });
    }
    if (decoded.kind === "admin") {
        return res.status(403).json({ success: false, message: "This endpoint is not available to administrator accounts" });
    }
    req.userId = decoded.uid;
    next();
}

async function requireAdminAuth(req, res, next) {
    const decoded = getBearerTokenData(req);
    if (!decoded?.uid) {
        return res.status(401).json({ success: false, message: "Administrator sign-in is required" });
    }
    if (decoded.kind !== "admin") {
        return res.status(403).json({ success: false, message: "Administrator access required" });
    }
    try {
        const admin = await Admin.findById(decoded.uid);
        if (!admin) {
            return res.status(401).json({ success: false, message: "Administrator account not found" });
        }
        req.adminId = String(admin._id);
        req.admin = admin;
        next();
    } catch (error) {
        console.error("Could not verify administrator access:", error.message);
        return res.status(500).json({ success: false, message: "Could not verify administrator access" });
    }
}

async function requireModerator(req, res, next) {
    // Allow users whose DB role is moderator/admin OR valid server-side moderator key header
    try {
        const profile = req.userId ? await Profile.findById(req.userId).select("role mail") : null;
        if (profile && (profile.role === "moderator" || profile.role === "admin")) {
            req.userRole = profile.role;
            return next();
        }
    } catch { }

    if (req.headers["x-user-role"] !== "moderator") {
        return res.status(403).json({ success: false, message: "Moderator role required" });
    }
    const expectedKey = process.env.MODERATOR_KEY || "";
    if (!expectedKey || !secureStringEqual(req.headers["x-moderator-key"] || "", expectedKey)) {
        return res.status(403).json({ success: false, message: "Invalid moderator key" });
    }
    req.userRole = "moderator";
    next();
}

function sanitizeProfile(doc) {
    const obj = doc.toObject ? doc.toObject() : { ...doc };
    delete obj.password_hash;
    if (!["user", "moderator", "admin"].includes(obj.role)) {
        obj.role = "user";
    }
    return obj;
}

function secureStringEqual(left, right) {
    const leftBuffer = Buffer.from(String(left));
    const rightBuffer = Buffer.from(String(right));
    return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function sanitizeAdmin(doc) {
    return {
        _id: String(doc._id),
        profile_name: doc.profile_name,
        contact_no: doc.contact_no || "",
        mail: doc.mail
    };
}

/* ---------- R4: RATE LIMITER (zero extra deps, returns 429) ---------- */
function createRateLimiter({ windowMs = 60000, max = 60, name = "api" } = {}) {
    const hits = new Map();
    const timer = setInterval(() => {
        const cutoff = Date.now() - windowMs;
        for (const [key, list] of hits.entries()) {
            const active = list.filter((ts) => ts > cutoff);
            if (active.length) hits.set(key, active);
            else hits.delete(key);
        }
    }, Math.min(windowMs, 60000));
    if (timer.unref) timer.unref();

    return (req, res, next) => {
        const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
        const key = `${name}:${ip}`;
        const now = Date.now();
        const cutoff = now - windowMs;
        const recent = (hits.get(key) || []).filter((ts) => ts > cutoff);

        res.setHeader("X-RateLimit-Limit", String(max));
        res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - recent.length - 1)));

        if (recent.length >= max) {
            const retrySec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
            res.setHeader("Retry-After", String(retrySec));
            return res.status(429).json({
                success: false,
                message: `Too many requests. Please wait ${retrySec}s and try again.`
            });
        }

        recent.push(now);
        hits.set(key, recent);
        next();
    };
}

/* ---------- R4: AUDIT LOGGER ---------- */
async function logAudit({ actorId = "anonymous", actorEmail = "", actorRole = "anonymous", action, target = "", details = "", req = null }) {
    try {
        const ip = req ? String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim() : "";
        await AuditLog.create({
            actorId: String(actorId || "anonymous"),
            actorEmail: String(actorEmail || "").slice(0, 80),
            actorRole: ["user", "moderator", "admin", "system", "anonymous"].includes(actorRole) ? actorRole : "anonymous",
            action: String(action || "unknown").slice(0, 80),
            target: String(target || "").slice(0, 100),
            details: String(details || "").slice(0, 300),
            ip: ip.slice(0, 64)
        });
    } catch (err) {
        console.warn("Audit log write skipped:", err.message);
    }
}

// Work around Node.js defaulting to loopback DNS (127.0.0.1) on Windows,
// which causes querySrv ECONNREFUSED for mongodb+srv:// URIs.
if (dns.getServers().every((server) => server === "127.0.0.1" || server === "::1")) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

const app = express();

app.use(cors());
app.use(express.json({ limit: "5mb" }));

// R4 rate limiters (auth stricter: 15/min, general API: 60/min)
const authLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 15, name: "auth" });
const apiLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60, name: "api" });
app.use("/api/auth/signin", authLimiter);
app.use("/api/auth/signup", authLimiter);
app.use("/api/admin/auth/signin", authLimiter);
app.use("/api/auth/setup-admin", authLimiter);
app.use("/api", apiLimiter);

// Serve frontend and client script for single-service deployment (e.g., Render)
app.use(express.static(path.join(__dirname, "..", "frontend")));
app.get("/Backend/app.js", (req, res) => {
    res.sendFile(path.join(__dirname, "app.js"));
});
app.use("/api/report-photos", express.static(path.join(__dirname, "uploads", "reports")));
app.use("/api/community-reports", createReportRoutes({ requireAuth, requireModerator }));

// MongoDB connection
async function connectDB() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing. Add it to backend/.env.");
        }

        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB Atlas Connected Successfully!");
        console.log("Database Name:", mongoose.connection.name);
        await Admin.init();
        await AdminSetup.init();
        await AuditLog.init();

        // Drop legacy unique index on `gmail` (renamed to `mail`) so multiple users can sign up
        try {
            const idx = await Profile.collection.indexes();
            if (idx.some((i) => i.name === "gmail_1")) {
                await Profile.collection.dropIndex("gmail_1");
                console.log("Dropped stale index: gmail_1");
            }
        } catch (err) {
            if (err.codeName !== "IndexNotFound" && err.code !== 27) {
                console.warn("Could not check/drop legacy gmail_1 index:", err.message);
            }
        }

        // Start server only after successful connection
        app.listen(process.env.PORT || 5000, () => {
            console.log("SafeGuard Backend running on port 5000");
        });

    } catch (error) {
        console.error("MongoDB Connection Failed:", error.message);
        process.exit(1);
    }
}

// Safety Report Schema
const reportSchema = new mongoose.Schema({
    category: {
        type: String,
        required: true
    },

    description: {
        type: String,
        default: ""
    },

    severity: {
        type: Number,
        min: 1,
        max: 3,
        default: 1
    },

    status: {
        type: String,
        enum: ["approved", "pending", "rejected", "removed"],
        default: "approved"
    },

    confirmations: {
        type: Number,
        min: 0,
        default: 1
    },

    owner_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Profile",
        index: true
    },

    latitude: Number,
    longitude: Number,

    createdAt: {
        type: Date,
        default: Date.now
    }
});

const Report = mongoose.model("Report", reportSchema);

// Health check route
app.get("/api/health", (req, res) => {
    res.send("SafeGuard Backend is Working!");
});

// Serve main app on root
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "frontend", "index.html"));
});

// Save safety report (records owner_id when signed in)
app.post("/api/reports", async (req, res) => {
    try {
        const uid = getBearerUserId(req);
        const body = { ...req.body };
        delete body.role;
        delete body.owner_id;
        if (uid) body.owner_id = uid;
        const report = new Report(body);
        const savedReport = await report.save();

        res.status(201).json({
            success: true,
            message: "Report saved successfully",
            data: savedReport
        });

    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
});

// Get safety reports (defaults to approved/active community reports)
app.get("/api/reports", async (req, res) => {
    try {
        const filter = req.query.all === "1"
            ? {}
            : { status: { $nin: ["rejected", "removed"] } };
        const reports = await Report.find(filter).sort({
            createdAt: -1
        });

        res.json(reports);

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// Confirm / upvote a community report
app.post("/api/reports/:id/confirm", async (req, res) => {
    try {
        const updated = await Report.findByIdAndUpdate(
            req.params.id,
            { $inc: { confirmations: 1 } },
            { returnDocument: "after" }
        );
        if (!updated) {
            return res.status(404).json({ success: false, message: "Report not found" });
        }
        res.json({ success: true, data: updated });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

// Moderate report status (approved, pending, rejected, removed — moderator/admin only)
app.patch("/api/reports/:id/status", requireAuth, requireModerator, async (req, res) => {
    try {
        const status = String(req.body.status || "").trim().toLowerCase();
        if (!["approved", "pending", "rejected", "removed"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid report status" });
        }
        const updated = await Report.findByIdAndUpdate(
            req.params.id,
            { status },
            { returnDocument: "after", runValidators: true }
        );
        if (!updated) {
            return res.status(404).json({ success: false, message: "Report not found" });
        }
        if ((status === "rejected" || status === "removed") && updated.owner_id) {
            await UserTrust.findOneAndUpdate(
                { userId: String(updated.owner_id) },
                [{ $set: { score: { $max: [0, { $subtract: [{ $ifNull: ["$score", 100] }, 5] }] } } }],
                { upsert: true, new: true }
            );
        }
        logAudit({ actorId: req.userId, actorRole: req.userRole || "moderator", action: "report.status_changed", target: req.params.id, details: `Status set to ${status}`, req });
        res.json({ success: true, data: updated });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

// Delete a report by ID (owner only)
app.delete("/api/reports/:id", requireAuth, async (req, res) => {
    try {
        const report = await Report.findById(req.params.id);

        if (!report) {
            return res.status(404).json({
                success: false,
                message: "Report not found"
            });
        }

        if (report.owner_id && String(report.owner_id) !== String(req.userId)) {
            return res.status(403).json({
                success: false,
                message: "You can only remove hazards reported by your account"
            });
        }

        await Report.findByIdAndDelete(req.params.id);
        logAudit({ actorId: req.userId, actorRole: "user", action: "report.delete", target: req.params.id, req });

        res.json({
            success: true,
            message: "Report deleted successfully"
        });

    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
});

// Geocode autocomplete proxy (Photon primary, Nominatim fallback — avoids browser 403 blocking)
app.get("/api/geocode", async (req, res) => {
    const q = String(req.query.q || "").trim();
    if (q.length < 2) return res.json([]);

    const tryFetchJson = async (url, headers = {}) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        try {
            const r = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: controller.signal });
            if (!r.ok) return null;
            return await r.json();
        } catch {
            return null;
        } finally {
            clearTimeout(timer);
        }
    };

    const photon = await tryFetchJson(
        `https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(q)}`,
        { "User-Agent": "SafeGuard-App/1.0" }
    );
    if (Array.isArray(photon?.features) && photon.features.length) {
        const mapped = photon.features
            .map((f) => {
                const coords = f.geometry?.coordinates || [];
                const p = f.properties || {};
                const parts = [p.name, p.street, p.district || p.suburb, p.city || p.county, p.state, p.country].filter(Boolean);
                const uniq = [...new Set(parts)];
                if (coords.length < 2 || !uniq.length) return null;
                return { lat: String(coords[1]), lon: String(coords[0]), display_name: uniq.join(", ") };
            })
            .filter(Boolean);
        if (mapped.length) return res.json(mapped);
    }

    const nom = await tryFetchJson(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`,
        { "User-Agent": "SafeGuard-Hackathon-App/1.0" }
    );
    if (Array.isArray(nom)) return res.json(nom);

    return res.json([]);
});

/* ---------- R2: DATA-DRIVEN ROUTE SAFETY SCORING ---------- */
app.post("/api/routes/score", async (req, res) => {
    try {
        const { routes, departureTime } = req.body || {};
        if (!Array.isArray(routes) || !routes.length) {
            return res.status(400).json({ success: false, message: "At least one route is required" });
        }

        // Load only approved/active community reports (ignore rejected/removed)
        const [legacyReports, communityReports] = await Promise.all([
            Report.find({ status: { $nin: ["rejected", "removed"] } }).lean(),
            CommunityReport.find({
                status: "approved",
                decayAt: { $gt: new Date() },
                confirmCount: { $gte: 1 }
            }).lean()
        ]);

        const sevMap = { harassment_spot: 3, dark_street: 2, broken_road: 1 };
        const reports = [
            ...legacyReports,
            ...communityReports.map((c) => ({
                latitude: c.latitude,
                longitude: c.longitude,
                severity: sevMap[c.category] || 2,
                confirmations: Math.max(1, c.confirmCount || 1),
                status: "approved",
                createdAt: c.createdAt
            }))
        ];

        const scored = await scoreAlternativeRoutes({
            routes: routes.slice(0, 3),
            departureTime: departureTime || new Date().toISOString(),
            reports
        });

        res.json({
            success: true,
            formulas: {
                night: {
                    hours: "18:00-06:00",
                    expression: "clamp((0.40 * L) + (0.25 * P) + (0.20 * Pol) - (0.15 * H), 0, 100)",
                    maxTheoretical: 85
                },
                day: {
                    hours: "06:00-18:00",
                    expression: "clamp((0.15 * L) + (0.40 * P) + (0.25 * Pol) - (0.20 * H), 0, 100)",
                    maxTheoretical: 80
                }
            },
            disclaimer: "Safety scores are estimates based on available geographical data and community reports. They do not guarantee personal safety. Missing geographical information may reduce score confidence.",
            ...scored
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

/* ---------- R2: VALIDATION (20 ROUTES + PEARSON CORRELATION) ---------- */
app.get("/api/validation", async (req, res) => {
    try {
        const entries = await ValidationEntry.find().sort({ assessmentDate: -1, createdAt: -1 }).lean();
        const r = calculatePearson(
            entries.map((e) => e.volunteerScore),
            entries.map((e) => e.modelScore)
        );
        const count = entries.length;
        res.json({
            success: true,
            count,
            targetCount: 20,
            targetReached: count >= 20,
            pearsonCorrelation: r,
            meetsThreshold: r !== null ? r >= 0.6 : false,
            entries
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post("/api/validation", async (req, res) => {
    try {
        const routeId = String(req.body.routeId || "").trim();
        const origin = String(req.body.origin || "").trim();
        const destination = String(req.body.destination || "").trim();
        const volunteerScore = Number(req.body.volunteerScore);
        const modelScore = Number(req.body.modelScore);
        const assessmentDate = req.body.assessmentDate ? new Date(req.body.assessmentDate) : new Date();

        if (!routeId || !origin || !destination) {
            return res.status(400).json({ success: false, message: "Route ID, origin, and destination are required" });
        }
        if (!Number.isFinite(volunteerScore) || volunteerScore < 0 || volunteerScore > 100) {
            return res.status(400).json({ success: false, message: "Volunteer score must be between 0 and 100" });
        }
        if (!Number.isFinite(modelScore) || modelScore < 0 || modelScore > 100) {
            return res.status(400).json({ success: false, message: "Model score must be between 0 and 100" });
        }

        const saved = await new ValidationEntry({
            routeId,
            origin,
            destination,
            volunteerScore,
            modelScore,
            assessmentDate: Number.isNaN(assessmentDate.getTime()) ? new Date() : assessmentDate
        }).save();

        res.status(201).json({ success: true, data: saved });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

app.delete("/api/validation/:id", async (req, res) => {
    try {
        const deleted = await ValidationEntry.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Validation entry not found" });
        }
        res.json({ success: true, message: "Validation entry deleted" });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

/* ---------- AUTH ROUTES ---------- */
app.post("/api/auth/signup", async (req, res) => {
    try {
        const profile_name = String(req.body.profile_name || req.body.name || "").trim();
        const contact_no = String(req.body.contact_no || req.body.phone || "").trim();
        const mail = String(req.body.mail || req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        if (!profile_name || !contact_no || !mail || !password) {
            return res.status(400).json({ success: false, message: "Name, contact number, email, and password are required" });
        }
        if (password.length < 6) {
            return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
        }

        const existing = await Profile.findOne({ mail });
        if (existing) {
            return res.status(409).json({ success: false, message: "An account with this email already exists. Please sign in." });
        }

        const profile = new Profile({
            profile_name,
            contact_no,
            mail,
            profile_image: "",
            password_hash: hashPassword(password),
            role: "user",
            sos_details: []
        });
        const saved = await profile.save();
        await UserTrust.findOneAndUpdate(
            { userId: String(saved._id) },
            { $setOnInsert: { score: 100 } },
            { upsert: true }
        );
        logAudit({ actorId: saved._id, actorEmail: saved.mail, actorRole: "user", action: "user.signup", target: saved.mail, req });
        const token = signToken(saved._id);
        res.status(201).json({
            success: true,
            message: "Account created successfully",
            token,
            data: { ...sanitizeProfile(saved), trust_score: 100 }
        });
    } catch (error) {
        const isDup = error.code === 11000;
        const dupField = error.keyPattern ? Object.keys(error.keyPattern)[0] : "";
        const status = isDup ? 409 : 400;
        const message = isDup
            ? (dupField === "mail" ? "An account with this email already exists" : `Duplicate value for ${dupField || "field"}`)
            : error.message;
        res.status(status).json({ success: false, message });
    }
});

// Promote one existing account using a server-only setup key; this endpoint is usable once.
app.post("/api/auth/setup-admin", async (req, res) => {
    const configuredKey = process.env.ADMIN_SETUP_KEY || "";
    if (!configuredKey) {
        return res.status(503).json({ success: false, message: "Admin setup is not configured" });
    }
    if (!secureStringEqual(req.get("x-admin-setup-key") || "", configuredKey)) {
        return res.status(403).json({ success: false, message: "Invalid admin setup key" });
    }

    const mail = String(req.body?.mail || req.body?.email || "").trim().toLowerCase();
    if (mail.length > 60 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
        return res.status(400).json({ success: false, message: "A valid account email is required" });
    }

    let session;
    let promotedProfile;
    try {
        session = await mongoose.startSession();
        await session.withTransaction(async () => {
            const setupUsed = await AdminSetup.exists({ _id: "initial-admin" }).session(session);
            if (setupUsed) {
                const error = new Error("Admin setup has already been completed");
                error.status = 409;
                throw error;
            }
            const existingAdmin = await Admin.exists({}).session(session);
            if (existingAdmin) {
                const error = new Error("An administrator already exists");
                error.status = 409;
                throw error;
            }
            const profile = await Profile.findOne({ mail }).select("+password_hash").session(session);
            if (!profile) {
                const error = new Error("No account found with this email");
                error.status = 404;
                throw error;
            }
            if (!profile.password_hash) {
                const error = new Error("The selected account does not have a password set");
                error.status = 409;
                throw error;
            }
            await AdminSetup.create([{ _id: "initial-admin", admin_profile_id: profile._id }], { session });
            const [admin] = await Admin.create([{
                profile_name: profile.profile_name,
                contact_no: profile.contact_no,
                mail: profile.mail,
                password_hash: profile.password_hash
            }], { session });
            if (profile.role !== "user") {
                profile.role = "user";
                await profile.save({ session });
            }
            promotedProfile = admin;
        });

        logAudit({ actorId: promotedProfile._id, actorEmail: promotedProfile.mail, actorRole: "system", action: "admin.setup", target: promotedProfile.mail, req });
        return res.status(200).json({ success: true, message: "Administrator access enabled", data: sanitizeAdmin(promotedProfile) });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ success: false, message: "Admin setup has already been completed" });
        }
        const status = error.status || 500;
        return res.status(status).json({ success: false, message: status < 500 ? error.message : "Could not complete admin setup" });
    } finally {
        if (session) {
            try { await session.endSession(); } catch { }
        }
    }
});

// Move an administrator created by the previous role-in-profile setup into the admins collection.
app.post("/api/auth/migrate-admin", async (req, res) => {
    const configuredKey = process.env.ADMIN_SETUP_KEY || "";
    if (!configuredKey) {
        return res.status(503).json({ success: false, message: "Admin setup is not configured" });
    }
    if (!secureStringEqual(req.get("x-admin-setup-key") || "", configuredKey)) {
        return res.status(403).json({ success: false, message: "Invalid admin setup key" });
    }
    const mail = String(req.body?.mail || req.body?.email || "").trim().toLowerCase();
    if (mail.length > 60 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
        return res.status(400).json({ success: false, message: "A valid account email is required" });
    }
    let session;
    let migratedAdmin;
    try {
        session = await mongoose.startSession();
        await session.withTransaction(async () => {
            const setup = await AdminSetup.findById("initial-admin").session(session);
            if (!setup) {
                const error = new Error("Initial admin setup was not found");
                error.status = 409;
                throw error;
            }
            const profile = await Profile.findOne({ mail }).select("+password_hash").session(session);
            if (!profile || String(setup.admin_profile_id) !== String(profile._id)) {
                const error = new Error("The email does not match the originally designated admin account");
                error.status = 403;
                throw error;
            }
            const existingAdmin = await Admin.findOne({ mail }).session(session);
            if (existingAdmin) {
                if (!existingAdmin.contact_no && profile.contact_no) {
                    existingAdmin.contact_no = profile.contact_no;
                    await existingAdmin.save({ session });
                }
                if (profile.role === "admin") {
                    profile.role = "user";
                    await profile.save({ session });
                }
                migratedAdmin = existingAdmin;
                return;
            }
            if (profile.role !== "admin" || !profile.password_hash) {
                const error = new Error("This account is not an unmigrated administrator");
                error.status = 409;
                throw error;
            }
            const [admin] = await Admin.create([{
                profile_name: profile.profile_name,
                contact_no: profile.contact_no,
                mail: profile.mail,
                password_hash: profile.password_hash
            }], { session });
            profile.role = "user";
            await profile.save({ session });
            migratedAdmin = admin;
        });
        return res.status(200).json({ success: true, message: "Administrator account moved to separate admin storage", data: sanitizeAdmin(migratedAdmin) });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ success: false, message: "An admin account with this email already exists" });
        }
        const status = error.status || 500;
        return res.status(status).json({ success: false, message: status < 500 ? error.message : "Could not migrate administrator account" });
    } finally {
        if (session) {
            try { await session.endSession(); } catch { }
        }
    }
});

app.post("/api/auth/signin", async (req, res) => {
    try {
        const mail = String(req.body.mail || req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");
        if (!mail || !password) {
            return res.status(400).json({ success: false, message: "Email and password are required" });
        }
        const profile = await Profile.findOne({ mail }).select("+password_hash");
        if (!profile) {
            return res.status(401).json({ success: false, message: "No account found with this email" });
        }
        // Allow legacy accounts created before passwords existed to claim/set password on first sign-in? Better: require password match cleanly.
        if (!profile.password_hash) {
            return res.status(401).json({ success: false, message: "This older account has no password. Please sign up with a new email." });
        }
        if (!verifyPassword(password, profile.password_hash)) {
            return res.status(401).json({ success: false, message: "Incorrect password" });
        }
        const token = signToken(profile._id);
        const trust = await UserTrust.findOne({ userId: String(profile._id) }).lean();
        logAudit({ actorId: profile._id, actorEmail: profile.mail, actorRole: profile.role || "user", action: "user.signin", target: profile.mail, req });
        res.json({
            success: true,
            message: "Signed in successfully",
            token,
            data: { ...sanitizeProfile(profile), trust_score: trust ? trust.score : 100 }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post("/api/admin/auth/signin", async (req, res) => {
    try {
        const mail = String(req.body?.mail || req.body?.email || "").trim().toLowerCase();
        const password = String(req.body?.password || "");
        if (!mail || !password || mail.length > 60 || password.length > 256) {
            return res.status(400).json({ success: false, message: "Valid email and password are required" });
        }
        const admin = await Admin.findOne({ mail }).select("+password_hash");
        if (!admin || !verifyPassword(password, admin.password_hash)) {
            logAudit({ actorEmail: mail, actorRole: "anonymous", action: "admin.signin_failed", target: mail, req });
            return res.status(401).json({ success: false, message: "Invalid admin email or password" });
        }
        logAudit({ actorId: admin._id, actorEmail: admin.mail, actorRole: "admin", action: "admin.signin", target: admin.mail, req });
        return res.json({
            success: true,
            message: "Administrator signed in",
            token: signToken(admin._id, "admin"),
            data: sanitizeAdmin(admin)
        });
    } catch {
        return res.status(500).json({ success: false, message: "Administrator sign-in failed" });
    }
});

app.get("/api/admin/auth/me", requireAdminAuth, (req, res) => {
    res.json({ success: true, data: sanitizeAdmin(req.admin) });
});

app.put("/api/admin/auth/me", requireAdminAuth, async (req, res) => {
    try {
        const profile_name = String(req.body?.profile_name || "").trim();
        const contact_no = String(req.body?.contact_no || "").trim();
        const mail = String(req.body?.mail || "").trim().toLowerCase();

        if (!profile_name || !contact_no || !mail) {
            return res.status(400).json({ success: false, message: "Name, contact number, and email are required" });
        }
        if (profile_name.length > 60 || contact_no.length > 20 || mail.length > 60 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
            return res.status(400).json({ success: false, message: "Please enter valid profile details" });
        }

        const updated = await Admin.findByIdAndUpdate(
            req.adminId,
            { profile_name, contact_no, mail },
            { returnDocument: "after", runValidators: true }
        );
        if (!updated) {
            return res.status(404).json({ success: false, message: "Administrator account not found" });
        }

        logAudit({
            actorId: req.adminId,
            actorEmail: updated.mail,
            actorRole: "admin",
            action: "admin.profile_updated",
            target: updated.mail,
            details: `Updated name/contact/email`,
            req
        });
        return res.json({ success: true, message: "Admin profile saved to database", data: sanitizeAdmin(updated) });
    } catch (error) {
        const isDup = error.code === 11000;
        const status = isDup ? 409 : 400;
        const message = isDup ? "An administrator with this email already exists" : (error.message || "Could not update admin profile");
        return res.status(status).json({ success: false, message });
    }
});

/* ---------- R4: ADMIN CONSOLE LIVE ENDPOINTS (admin role only) ---------- */
app.get("/api/admin/overview", requireAdminAuth, async (req, res) => {
    try {
        const [usersCount, moderatorsCount, reportsCount, communityPendingCount, auditCount] = await Promise.all([
            Profile.countDocuments(),
            Profile.countDocuments({ role: "moderator" }),
            Report.countDocuments(),
            CommunityReport.countDocuments({ status: "pending" }),
            AuditLog.countDocuments()
        ]);
        res.json({
            success: true,
            data: { usersCount, moderatorsCount, reportsCount, communityPendingCount, auditCount }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get("/api/admin/users", requireAdminAuth, async (req, res) => {
    try {
        const users = await Profile.find().select("-password_hash").sort({ createdAt: -1 }).lean();
        res.json({ success: true, data: users.map(sanitizeProfile) });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.patch("/api/admin/users/:id/role", requireAdminAuth, async (req, res) => {
    try {
        const role = String(req.body?.role || "").trim().toLowerCase();
        if (!["user", "moderator", "admin"].includes(role)) {
            return res.status(400).json({ success: false, message: "Role must be user, moderator, or admin" });
        }
        const updated = await Profile.findByIdAndUpdate(
            req.params.id,
            { role },
            { returnDocument: "after", runValidators: true }
        ).select("-password_hash");
        if (!updated) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        logAudit({
            actorId: req.adminId,
            actorEmail: req.admin.mail,
            actorRole: "admin",
            action: "admin.role_changed",
            target: updated.mail,
            details: `Set role to ${role}`,
            req
        });
        res.json({ success: true, message: `Updated ${updated.profile_name} to ${role}`, data: sanitizeProfile(updated) });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

app.get("/api/admin/audit", requireAdminAuth, async (req, res) => {
    try {
        const entries = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
        res.json({ success: true, data: entries });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get("/api/admin/activity", requireAdminAuth, async (req, res) => {
    try {
        const [recentMod, recentAlerts] = await Promise.all([
            ModerationLog.find().sort({ createdAt: -1 }).limit(10).lean(),
            Journey.find({ status: "alert" }).sort({ updatedAt: -1 }).limit(10).select("user_name to status updatedAt alerts").lean()
        ]);
        const items = [
            ...recentMod.map((m) => ({
                title: `Report ${m.action}`,
                detail: `Report ${m.reportId} moderated by ${m.moderatorId}`,
                severity: m.action === "removed" ? "High" : "Review",
                time: m.createdAt
            })),
            ...recentAlerts.map((j) => ({
                title: `Live alert: ${j.user_name}`,
                detail: j.alerts?.[j.alerts.length - 1]?.message || `Alert on route to ${j.to?.name || "destination"}`,
                severity: "Active",
                time: j.updatedAt
            }))
        ].sort((a, b) => new Date(b.time) - new Date(a.time)).slice(0, 20);
        res.json({ success: true, data: items });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
    try {
        const [profile, trust] = await Promise.all([
            Profile.findById(req.userId),
            UserTrust.findOne({ userId: String(req.userId) }).lean()
        ]);
        if (!profile) {
            return res.status(404).json({ success: false, message: "Account not found" });
        }
        res.json({ success: true, data: { ...sanitizeProfile(profile), trust_score: trust ? trust.score : 100 } });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

// Create a profile (legacy compatibility)
app.post("/api/profiles", async (req, res) => {
    try {
        const body = { ...req.body };
        delete body.role;
        if (body.password) {
            body.password_hash = hashPassword(body.password);
            delete body.password;
        }
        const profile = new Profile(body);
        const savedProfile = await profile.save();

        res.status(201).json({
            success: true,
            message: "Profile saved successfully",
            data: sanitizeProfile(savedProfile)
        });
    } catch (error) {
        const status = error.code === 11000 ? 409 : 400;
        const message =
            error.code === 11000
                ? "A profile with this Gmail already exists"
                : error.message;

        res.status(status).json({
            success: false,
            message
        });
    }
});

// Get the signed-in user's profile only (no cross-user leak)
app.get("/api/profiles", requireAuth, async (req, res) => {
    try {
        const profile = await Profile.findById(req.userId);
        res.json(profile ? [sanitizeProfile(profile)] : []);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Get a profile by ID (own profile only)
app.get("/api/profiles/:id", requireAuth, async (req, res) => {
    try {
        if (String(req.params.id) !== String(req.userId)) {
            return res.status(403).json({ message: "Forbidden" });
        }
        const profile = await Profile.findById(req.params.id);

        if (!profile) {
            return res.status(404).json({ message: "Profile not found" });
        }

        res.json(sanitizeProfile(profile));
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// Update a profile by ID (own profile only)
app.put("/api/profiles/:id", requireAuth, async (req, res) => {
    try {
        if (String(req.params.id) !== String(req.userId)) {
            return res.status(403).json({ message: "Forbidden" });
        }
        const update = { ...req.body };
        delete update.password_hash;
        delete update._id;
        delete update.role;
        const updated = await Profile.findByIdAndUpdate(
            req.params.id,
            update,
            { returnDocument: "after", runValidators: true }
        );

        if (!updated) {
            return res.status(404).json({ message: "Profile not found" });
        }

        res.json({
            success: true,
            message: "Profile updated successfully",
            data: sanitizeProfile(updated)
        });
    } catch (error) {
        const status = error.code === 11000 ? 409 : 400;
        const message =
            error.code === 11000
                ? "A profile with this Gmail already exists"
                : error.message;

        res.status(status).json({
            success: false,
            message
        });
    }
});

// Delete a profile by ID (own account + own routes/journeys)
app.delete("/api/profiles/:id", requireAuth, async (req, res) => {
    try {
        if (String(req.params.id) !== String(req.userId)) {
            return res.status(403).json({ message: "Forbidden" });
        }
        const deleted = await Profile.findByIdAndDelete(req.params.id);

        if (!deleted) {
            return res.status(404).json({ message: "Profile not found" });
        }

        await TravelRoute.deleteMany({ owner_id: req.userId });
        await Journey.deleteMany({ owner_id: req.userId });
        logAudit({ actorId: req.userId, actorEmail: deleted.mail, actorRole: deleted.role || "user", action: "profile.delete", target: deleted.mail, req });

        res.json({ message: "Profile deleted successfully" });
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// Save a travel route (scoped to signed-in user)
app.post("/api/travelroutes", requireAuth, async (req, res) => {
    try {
        const travelRoute = new TravelRoute({ ...req.body, owner_id: req.userId });
        const savedRoute = await travelRoute.save();

        res.status(201).json({
            success: true,
            message: "Travel route saved successfully",
            data: savedRoute
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
});

// Get signed-in user's travel routes only
app.get("/api/travelroutes", requireAuth, async (req, res) => {
    try {
        const routes = await TravelRoute.find({ owner_id: req.userId }).sort({ date: -1, createdAt: -1 });
        res.json(routes);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Get a travel route by ID (own only)
app.get("/api/travelroutes/:id", requireAuth, async (req, res) => {
    try {
        const route = await TravelRoute.findOne({ _id: req.params.id, owner_id: req.userId });

        if (!route) {
            return res.status(404).json({ message: "Travel route not found" });
        }

        res.json(route);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// Update a travel route by ID (own only)
app.put("/api/travelroutes/:id", requireAuth, async (req, res) => {
    try {
        const body = { ...req.body };
        delete body.role;
        delete body.owner_id;
        const updated = await TravelRoute.findOneAndUpdate(
            { _id: req.params.id, owner_id: req.userId },
            body,
            { returnDocument: "after", runValidators: true }
        );

        if (!updated) {
            return res.status(404).json({ message: "Travel route not found" });
        }

        res.json({
            success: true,
            message: "Travel route updated successfully",
            data: updated
        });
    } catch (error) {
        res.status(400).json({
            success: false,
            message: error.message
        });
    }
});

// Delete all travel routes for signed-in user
app.delete("/api/travelroutes", requireAuth, async (req, res) => {
    try {
        await TravelRoute.deleteMany({ owner_id: req.userId });
        res.json({ success: true, message: "All travel routes deleted successfully" });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Delete a travel route by ID (own only)
app.delete("/api/travelroutes/:id", requireAuth, async (req, res) => {
    try {
        const deleted = await TravelRoute.findOneAndDelete({ _id: req.params.id, owner_id: req.userId });

        if (!deleted) {
            return res.status(404).json({ message: "Travel route not found" });
        }

        res.json({ message: "Travel route deleted successfully" });
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

/* ---------- R1: LIVE JOURNEYS ---------- */
app.post("/api/journeys", async (req, res) => {
    try {
        const uid = getBearerUserId(req);
        const interval = Math.max(15, Number(req.body.checkin_interval_sec) || 120);
        const now = new Date();
        const journey = new Journey({
            owner_id: uid || undefined,
            user_name: req.body.user_name || "SafeGuard User",
            route_name: req.body.route_name || "Safest",
            travel_route_id: req.body.travel_route_id || undefined,
            from: req.body.from,
            to: req.body.to,
            route_pts: Array.isArray(req.body.route_pts) ? req.body.route_pts : [],
            path: req.body.current_pos ? [req.body.current_pos] : [],
            current_pos: req.body.current_pos || req.body.from,
            accuracy_m: Number(req.body.accuracy_m) || 0,
            status: "active",
            checkin_interval_sec: interval,
            last_checkin_at: now,
            next_checkin_at: new Date(now.getTime() + interval * 1000),
            trusted_contacts: Array.isArray(req.body.trusted_contacts) ? req.body.trusted_contacts : [],
            alerts: [
                {
                    type: "info",
                    message: `Journey started to ${req.body.to?.name || "destination"}`,
                    latitude: req.body.current_pos?.latitude ?? req.body.from?.latitude,
                    longitude: req.body.current_pos?.longitude ?? req.body.from?.longitude
                }
            ],
            started_at: now
        });
        const saved = await journey.save();
        res.status(201).json({ success: true, data: saved });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

// List live journeys — scoped to the signed-in user so others' live locations are never exposed
app.get("/api/journeys", requireAuth, async (req, res) => {
    try {
        const journeys = await Journey.find({ owner_id: req.userId }).sort({ createdAt: -1 }).limit(20);
        res.json(journeys);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

app.get("/api/journeys/:id", async (req, res) => {
    try {
        const journey = await Journey.findById(req.params.id);
        if (!journey) {
            return res.status(404).json({ message: "Journey not found" });
        }
        res.json(journey);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

app.post("/api/journeys/:id/location", async (req, res) => {
    try {
        const { latitude, longitude, accuracy_m, deviation_m, distance_to_dest_m } = req.body;
        if (typeof latitude !== "number" || typeof longitude !== "number") {
            return res.status(400).json({ success: false, message: "Valid latitude and longitude required" });
        }
        const update = {
            $set: {
                current_pos: { latitude, longitude },
                accuracy_m: Number(accuracy_m) || 0,
                deviation_m: Number(deviation_m) || 0,
                distance_to_dest_m: Number(distance_to_dest_m) || 0
            },
            $push: {
                path: { $each: [{ latitude, longitude }], $slice: -200 }
            }
        };
        const updated = await Journey.findByIdAndUpdate(req.params.id, update, { returnDocument: "after" });
        if (!updated) return res.status(404).json({ message: "Journey not found" });
        res.json({ success: true, data: updated });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

app.post("/api/journeys/:id/checkin", async (req, res) => {
    try {
        const journey = await Journey.findById(req.params.id);
        if (!journey) return res.status(404).json({ message: "Journey not found" });
        const now = new Date();
        const interval = Math.max(15, journey.checkin_interval_sec || 120);
        journey.last_checkin_at = now;
        journey.next_checkin_at = new Date(now.getTime() + interval * 1000);
        if (journey.status === "alert") journey.status = "active";
        journey.alerts.push({
            type: "checkin",
            message: `${journey.user_name} checked in safely`,
            latitude: journey.current_pos?.latitude,
            longitude: journey.current_pos?.longitude
        });
        await journey.save();
        logAudit({ actorId: journey.owner_id || "anonymous", actorRole: "user", action: `journey.alert.${type || "sos"}`, target: String(journey._id), details: message || "Safety alert triggered", req });
        res.json({ success: true, data: journey });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

app.post("/api/journeys/:id/alert", async (req, res) => {
    try {
        const { type, message, latitude, longitude, distance_m } = req.body;
        const journey = await Journey.findById(req.params.id);
        if (!journey) return res.status(404).json({ message: "Journey not found" });
        journey.status = "alert";
        journey.alerts.push({
            type: type || "sos",
            message: message || "Safety alert triggered",
            latitude: latitude ?? journey.current_pos?.latitude,
            longitude: longitude ?? journey.current_pos?.longitude,
            distance_m: distance_m !== undefined ? Number(distance_m) : undefined
        });
        await journey.save();
        logAudit({ actorId: journey.owner_id || "anonymous", actorRole: "user", action: `journey.alert.${type || "sos"}`, target: String(journey._id), details: message || "Safety alert triggered", req });
        res.json({ success: true, data: journey });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

app.post("/api/journeys/:id/end", async (req, res) => {
    try {
        const journey = await Journey.findById(req.params.id);
        if (!journey) return res.status(404).json({ message: "Journey not found" });
        const arrived = req.body.reason === "arrived";
        journey.status = arrived ? "arrived" : "stopped";
        journey.ended_at = new Date();
        journey.alerts.push({
            type: arrived ? "arrived" : "info",
            message: arrived
                ? `${journey.user_name} arrived safely within 50 m of ${journey.to.name}`
                : `${journey.user_name} ended the journey`,
            latitude: req.body.latitude ?? journey.current_pos?.latitude,
            longitude: req.body.longitude ?? journey.current_pos?.longitude,
            distance_m: req.body.distance_m !== undefined ? Number(req.body.distance_m) : journey.distance_to_dest_m
        });
        await journey.save();
        logAudit({ actorId: journey.owner_id || "anonymous", actorRole: "user", action: `journey.alert.${type || "sos"}`, target: String(journey._id), details: message || "Safety alert triggered", req });
        res.json({ success: true, data: journey });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

// Global error handler — ensures unexpected or malformed JSON errors never crash the app
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({ success: false, message: "Invalid JSON payload" });
    }
    console.error("Unhandled server error:", err.message);
    return res.status(err.status || 500).json({ success: false, message: err.status && err.status < 500 ? err.message : "Internal server error" });
});

// Connect database and start backend
connectDB();
