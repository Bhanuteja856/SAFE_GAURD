const mongoose = require("mongoose");

const adminSetupSchema = new mongoose.Schema(
    {
        _id: {
            type: String,
            default: "initial-admin"
        },
        admin_profile_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            required: true
        },
        createdAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        collection: "admin_setup",
        versionKey: false
    }
);

module.exports = mongoose.model("AdminSetup", adminSetupSchema);
