const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { CommunityReport, UserQuota, UserTrust, ModerationLog } = require("./report-model");

const PHOTO_DIR = path.join(__dirname, "uploads", "reports");
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const REPORT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_DAILY_REPORTS = 10;

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PHOTO_BYTES },
    fileFilter(req, file, callback) {
        if (!String(file.mimetype || "").startsWith("image/")) {
            return callback(new Error("Photo must be an image"));
        }
        callback(null, true);
    }
});

function utcDateKey() {
    // Quotas use UTC calendar days so all server instances agree.
    return new Date().toISOString().slice(0, 10);
}

function extensionFor(mimetype) {
    const map = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif"
    };
    return map[mimetype] || ".img";
}

function publicReportFilter() {
    return {
        status: "approved",
        decayAt: { $gt: new Date() },
        confirmCount: { $gte: 1 }
    };
}

function createReportRoutes({ requireAuth, requireModerator }) {
    const router = express.Router();

    router.post("/", requireAuth, upload.single("photo"), async (req, res) => {
        let photoPath = "";
        try {
            const category = String(req.body.category || "");
            const latitude = Number(req.body.latitude);
            const longitude = Number(req.body.longitude);
            const description = String(req.body.description || "").trim();

            if (!["dark_street", "harassment_spot", "broken_road"].includes(category)) {
                return res.status(400).json({ success: false, message: "Invalid report category" });
            }
            if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
                !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
                return res.status(400).json({ success: false, message: "Invalid coordinates" });
            }
            if (description.length > 500) {
                return res.status(400).json({ success: false, message: "Description is too long" });
            }
            if (!req.file) {
                return res.status(400).json({ success: false, message: "A photo is required" });
            }

            const dateKey = utcDateKey();
            const quota = await UserQuota.findOneAndUpdate(
                { userId: req.userId, dateKey },
                { $inc: { count: 1 } },
                { upsert: true, new: true, setDefaultsOnInsert: true }
            );

            if (quota.count > MAX_DAILY_REPORTS) {
                await UserQuota.updateOne({ _id: quota._id }, { $inc: { count: -1 } });
                return res.status(429).json({
                    success: false,
                    message: "Daily report limit reached",
                    limit: MAX_DAILY_REPORTS
                });
            }

            const reportId = new mongoose.Types.ObjectId().toString();
            await fs.promises.mkdir(PHOTO_DIR, { recursive: true });
            const filename = `${reportId}${extensionFor(req.file.mimetype)}`;
            photoPath = path.join(PHOTO_DIR, filename);
            await fs.promises.writeFile(photoPath, req.file.buffer);

            const createdAt = new Date();
            const report = await CommunityReport.create({
                _id: reportId,
                category,
                description,
                latitude,
                longitude,
                reporterId: req.userId,
                photoUrl: `/api/report-photos/${filename}`,
                status: "pending",
                createdAt,
                decayAt: new Date(createdAt.getTime() + REPORT_TTL_MS)
            });

            return res.status(201).json({ success: true, data: report });
        } catch (error) {
            if (photoPath) {
                await fs.promises.unlink(photoPath).catch(cleanupError => {
                    console.error("Could not clean up report photo:", cleanupError);
                });
            }
            console.error("Could not create community report:", error);
            return res.status(500).json({ success: false, message: "Could not save report" });
        }
    });

    router.get("/", async (req, res) => {
        try {
            const reports = await CommunityReport.find(publicReportFilter()).sort({ createdAt: -1 });
            res.json({ success: true, data: reports });
        } catch (error) {
            console.error("Could not load public reports:", error);
            res.status(500).json({ success: false, message: "Could not load reports" });
        }
    });

    router.get("/public", async (req, res) => {
        try {
            const reports = await CommunityReport.find(publicReportFilter()).sort({ createdAt: -1 });
            res.json({ success: true, data: reports });
        } catch (error) {
            console.error("Could not load public reports:", error);
            res.status(500).json({ success: false, message: "Could not load reports" });
        }
    });

    router.get("/pending", requireAuth, requireModerator, async (req, res) => {
        try {
            const filter = req.query.includeApproved === "1"
                ? { status: { $in: ["pending", "approved"] } }
                : { status: "pending" };
            const reports = await CommunityReport.find(filter).sort({ createdAt: -1 });
            res.json({ success: true, data: reports });
        } catch (error) {
            console.error("Could not load moderation queue:", error);
            res.status(500).json({ success: false, message: "Could not load moderation queue" });
        }
    });

    router.post("/:id/confirm", requireAuth, async (req, res) => {
        try {
            const report = await CommunityReport.findOneAndUpdate(
                {
                    _id: req.params.id,
                    status: { $in: ["pending", "approved"] },
                    decayAt: { $gt: new Date() },
                    confirmedBy: { $ne: req.userId }
                },
                { $addToSet: { confirmedBy: req.userId }, $inc: { confirmCount: 1 } },
                { new: true }
            );
            if (!report) {
                return res.status(409).json({ success: false, message: "Already confirmed or report not found" });
            }
            res.json({ success: true, data: report });
        } catch (error) {
            console.error("Could not confirm community report:", error);
            res.status(400).json({ success: false, message: "Could not confirm report" });
        }
    });

    router.post("/:id/moderate", requireAuth, requireModerator, async (req, res) => {
        try {
            const action = String(req.body.action || "");
            if (!["approve", "remove"].includes(action)) {
                return res.status(400).json({ success: false, message: "Invalid moderation action" });
            }

            const report = await CommunityReport.findById(req.params.id);
            if (!report || !["pending", "approved"].includes(report.status)) {
                return res.status(404).json({ success: false, message: "Active report not found" });
            }

            if (action === "approve") {
                if (report.status !== "pending") {
                    return res.status(400).json({ success: false, message: "Only pending reports can be approved" });
                }
                report.status = "approved";
                await report.save();
            } else {
                report.status = "removed";
                await report.save();
                await UserTrust.findOneAndUpdate(
                    { userId: report.reporterId },
                    [{ $set: { score: { $max: [0, { $subtract: [{ $ifNull: ["$score", 100] }, 5] }] } } }],
                    { upsert: true, new: true }
                );
            }

            await ModerationLog.create({
                reportId: report._id.toString(),
                reporterId: report.reporterId,
                action: action === "approve" ? "approved" : "removed",
                moderatorId: req.userId
            });

            res.json({ success: true, data: report });
        } catch (error) {
            console.error("Could not moderate community report:", error);
            res.status(500).json({ success: false, message: "Could not moderate report" });
        }
    });

    router.get("/trust/me", requireAuth, async (req, res) => {
        try {
            const [trust, quota] = await Promise.all([
                UserTrust.findOne({ userId: req.userId }),
                UserQuota.findOne({ userId: req.userId, dateKey: utcDateKey() })
            ]);
            res.json({
                success: true,
                score: trust ? trust.score : 100,
                reportsToday: quota ? quota.count : 0,
                dailyLimit: MAX_DAILY_REPORTS
            });
        } catch (error) {
            console.error("Could not load trust score:", error);
            res.status(500).json({ success: false, message: "Could not load trust score" });
        }
    });

    router.use((error, req, res, next) => {
        if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({ success: false, message: "Photo must be smaller than 5MB" });
        }
        if (error) {
            return res.status(400).json({ success: false, message: error.message || "Invalid upload" });
        }
        next();
    });

    return router;
}

module.exports = createReportRoutes;
