"use strict";

const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
    {
        actorId: { type: String, default: "anonymous", index: true },
        actorEmail: { type: String, default: "" },
        actorRole: {
            type: String,
            enum: ["user", "moderator", "admin", "system", "anonymous"],
            default: "anonymous"
        },
        action: { type: String, required: true, trim: true, index: true },
        target: { type: String, default: "", trim: true },
        details: { type: String, default: "", maxlength: 300 },
        ip: { type: String, default: "" },
        createdAt: { type: Date, default: Date.now, index: true }
    },
    {
        collection: "audit_logs",
        versionKey: false
    }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
