const mongoose = require("mongoose");

const adminSchema = new mongoose.Schema(
    {
        profile_name: {
            type: String,
            required: true,
            trim: true
        },
        contact_no: {
            type: String,
            required: true,
            trim: true,
            maxlength: 20
        },
        mail: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            unique: true,
            match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email address"]
        },
        password_hash: {
            type: String,
            required: true,
            select: false
        }
    },
    {
        timestamps: true,
        collection: "admins"
    }
);

module.exports = mongoose.model("Admin", adminSchema);
