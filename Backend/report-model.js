const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema({
    category: {
        type: String,
        enum: ["dark_street", "harassment_spot", "broken_road"],
        required: true
    },
    description: { type: String, maxlength: 500, default: "" },
    latitude: { type: Number, min: -90, max: 90, required: true },
    longitude: { type: Number, min: -180, max: 180, required: true },
    reporterId: { type: String, required: true, index: true },
    photoUrl: { type: String, required: true },
    status: {
        type: String,
        enum: ["pending", "approved", "removed"],
        default: "pending",
        index: true
    },
    confirmCount: { type: Number, default: 0, min: 0 },
    confirmedBy: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now, index: true },
    decayAt: { type: Date, required: true, index: true }
});

const quotaSchema = new mongoose.Schema({
    userId: { type: String, required: true },
    dateKey: { type: String, required: true },
    count: { type: Number, default: 0, min: 0 }
});
quotaSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

const trustSchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    score: { type: Number, default: 100, min: 0, max: 100 }
});

const moderationLogSchema = new mongoose.Schema({
    reportId: { type: String, required: true, index: true },
    reporterId: { type: String, required: true },
    action: { type: String, enum: ["approved", "removed"], required: true },
    moderatorId: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});

const CommunityReport = mongoose.models.CommunityReport || mongoose.model("CommunityReport", reportSchema);
const UserQuota = mongoose.models.UserQuota || mongoose.model("UserQuota", quotaSchema);
const UserTrust = mongoose.models.UserTrust || mongoose.model("UserTrust", trustSchema);
const ModerationLog = mongoose.models.ModerationLog || mongoose.model("ModerationLog", moderationLogSchema);

module.exports = { CommunityReport, UserQuota, UserTrust, ModerationLog };
