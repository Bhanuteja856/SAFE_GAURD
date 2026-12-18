
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
const dns = require("dns");
const Profile = require("./profile");
const TravelRoute = require("./travelroutes");
const Journey = require("./journey");
require("dotenv").config({ path: path.join(__dirname, ".env") });

// Work around Node.js defaulting to loopback DNS (127.0.0.1) on Windows,
// which causes querySrv ECONNREFUSED for mongodb+srv:// URIs.
if (dns.getServers().every((server) => server === "127.0.0.1" || server === "::1")) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

const app = express();

app.use(cors());
app.use(express.json({ limit: "5mb" }));

// Serve frontend and client script for single-service deployment (e.g., Render)
app.use(express.static(path.join(__dirname, "..", "frontend")));
app.get("/Backend/app.js", (req, res) => {
    res.sendFile(path.join(__dirname, "app.js"));
});

// MongoDB connection
async function connectDB() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing. Add it to backend/.env.");
        }

        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB Atlas Connected Successfully!");
        console.log("Database Name:", mongoose.connection.name);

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

// Save safety report
app.post("/api/reports", async (req, res) => {
    try {
        const report = new Report(req.body);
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

// Get all safety reports
app.get("/api/reports", async (req, res) => {
    try {
        const reports = await Report.find().sort({
            createdAt: -1
        });

        res.json(reports);

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

// Delete a report by ID
app.delete("/api/reports/:id", async (req, res) => {
    try {
        const deleted = await Report.findByIdAndDelete(
            req.params.id
        );

        if (!deleted) {
            return res.status(404).json({
                message: "Report not found"
            });
        }

        res.json({
            message: "Report deleted successfully"
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

// Create a profile
app.post("/api/profiles", async (req, res) => {
    try {
        const profile = new Profile(req.body);
        const savedProfile = await profile.save();

        res.status(201).json({
            success: true,
            message: "Profile saved successfully",
            data: savedProfile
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

// Get all profiles
app.get("/api/profiles", async (req, res) => {
    try {
        const profiles = await Profile.find().sort({ createdAt: -1 });
        res.json(profiles);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Get a profile by ID
app.get("/api/profiles/:id", async (req, res) => {
    try {
        const profile = await Profile.findById(req.params.id);

        if (!profile) {
            return res.status(404).json({ message: "Profile not found" });
        }

        res.json(profile);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// Update a profile by ID
app.put("/api/profiles/:id", async (req, res) => {
    try {
        const updated = await Profile.findByIdAndUpdate(
            req.params.id,
            req.body,
            { returnDocument: "after", runValidators: true }
        );

        if (!updated) {
            return res.status(404).json({ message: "Profile not found" });
        }

        res.json({
            success: true,
            message: "Profile updated successfully",
            data: updated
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

// Delete a profile by ID
app.delete("/api/profiles/:id", async (req, res) => {
    try {
        const deleted = await Profile.findByIdAndDelete(req.params.id);

        if (!deleted) {
            return res.status(404).json({ message: "Profile not found" });
        }

        res.json({ message: "Profile deleted successfully" });
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// Save a travel route
app.post("/api/travelroutes", async (req, res) => {
    try {
        const travelRoute = new TravelRoute(req.body);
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

// Get all travel routes
app.get("/api/travelroutes", async (req, res) => {
    try {
        const routes = await TravelRoute.find().sort({ date: -1, createdAt: -1 });
        res.json(routes);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Get a travel route by ID
app.get("/api/travelroutes/:id", async (req, res) => {
    try {
        const route = await TravelRoute.findById(req.params.id);

        if (!route) {
            return res.status(404).json({ message: "Travel route not found" });
        }

        res.json(route);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
});

// Update a travel route by ID
app.put("/api/travelroutes/:id", async (req, res) => {
    try {
        const updated = await TravelRoute.findByIdAndUpdate(
            req.params.id,
            req.body,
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

// Delete all travel routes
app.delete("/api/travelroutes", async (req, res) => {
    try {
        await TravelRoute.deleteMany({});
        res.json({ success: true, message: "All travel routes deleted successfully" });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Delete a travel route by ID
app.delete("/api/travelroutes/:id", async (req, res) => {
    try {
        const deleted = await TravelRoute.findByIdAndDelete(req.params.id);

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
        const interval = Math.max(15, Number(req.body.checkin_interval_sec) || 120);
        const now = new Date();
        const journey = new Journey({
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

app.get("/api/journeys", async (req, res) => {
    try {
        const journeys = await Journey.find().sort({ createdAt: -1 }).limit(20);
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
        res.json({ success: true, data: journey });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
});

// Connect database and start backend
connectDB();
