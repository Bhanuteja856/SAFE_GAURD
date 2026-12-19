const mongoose = require("mongoose");

const coordSchema = new mongoose.Schema(
    {
        latitude: { type: Number, required: true },
        longitude: { type: Number, required: true }
    },
    { _id: false }
);

const namedCoordSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        latitude: { type: Number, required: true },
        longitude: { type: Number, required: true }
    },
    { _id: false }
);

const alertSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: ["deviation", "missed_checkin", "sos", "arrived", "checkin", "info"],
            required: true
        },
        message: { type: String, required: true, trim: true },
        latitude: Number,
        longitude: Number,
        distance_m: Number,
        createdAt: { type: Date, default: Date.now }
    },
    { _id: false }
);

const journeySchema = new mongoose.Schema(
    {
        owner_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            index: true
        },
        user_name: { type: String, default: "SafeGuard User", trim: true },
        route_name: { type: String, default: "Safest", trim: true },
        travel_route_id: { type: mongoose.Schema.Types.ObjectId, ref: "TravelRoute" },
        from: { type: namedCoordSchema, required: true },
        to: { type: namedCoordSchema, required: true },
        route_pts: { type: [coordSchema], default: [] },
        path: { type: [coordSchema], default: [] },
        current_pos: coordSchema,
        accuracy_m: { type: Number, default: 0 },
        status: {
            type: String,
            enum: ["active", "alert", "arrived", "stopped"],
            default: "active"
        },
        deviation_m: { type: Number, default: 0 },
        distance_to_dest_m: { type: Number, default: 0 },
        checkin_interval_sec: { type: Number, default: 120 },
        last_checkin_at: { type: Date, default: Date.now },
        next_checkin_at: { type: Date },
        trusted_contacts: {
            type: [
                new mongoose.Schema(
                    { name: String, phone: String, rel: String },
                    { _id: false }
                )
            ],
            default: []
        },
        alerts: { type: [alertSchema], default: [] },
        started_at: { type: Date, default: Date.now },
        ended_at: Date
    },
    { timestamps: true }
);

module.exports = mongoose.model("Journey", journeySchema);
