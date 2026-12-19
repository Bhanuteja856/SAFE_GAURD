const mongoose = require("mongoose");

const locationSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        latitude: {
            type: Number,
            required: true
        },
        longitude: {
            type: Number,
            required: true
        }
    },
    { _id: false }
);

const pathPointSchema = new mongoose.Schema(
    {
        latitude: {
            type: Number,
            required: true
        },
        longitude: {
            type: Number,
            required: true
        }
    },
    { _id: false }
);

const travelRouteSchema = new mongoose.Schema(
    {
        owner_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            index: true
        },
        from: {
            type: locationSchema,
            required: true
        },
        to: {
            type: locationSchema,
            required: true
        },
        time: {
            type: String,
            required: true,
            trim: true
        },
        date: {
            type: Date,
            default: Date.now
        },
        distance: {
            type: Number,
            required: true,
            min: 0
        },
        safety_percentage: {
            type: Number,
            required: true,
            min: 0,
            max: 100
        },
        current_path: {
            type: [pathPointSchema],
            default: []
        },
        mode: {
            type: String,
            default: "Safest Route",
            trim: true
        },
        status: {
            type: String,
            default: "Completed safely",
            trim: true
        },
        notes: {
            type: String,
            default: "",
            trim: true
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("TravelRoute", travelRouteSchema);
