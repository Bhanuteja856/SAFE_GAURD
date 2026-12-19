const mongoose = require("mongoose");

const sosDetailSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        relation: {
            type: String,
            required: true,
            trim: true
        },
        contact_no: {
            type: String,
            required: true,
            trim: true
        }
    },
    { _id: false }
);

const profileSchema = new mongoose.Schema(
    {
        profile_image: {
            type: String,
            default: ""
        },
        profile_name: {
            type: String,
            required: true,
            trim: true
        },
        contact_no: {
            type: String,
            required: true,
            trim: true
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
            select: false,
            default: ""
        },
        role: {
            type: String,
            enum: ["user", "moderator", "admin"],
            default: "user"
        },
        sos_details: {
            type: [sosDetailSchema],
            default: [],
            validate: {
                validator: (contacts) => contacts.length <= 5,
                message: "You can add up to 5 SOS contacts"
            }
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Profile", profileSchema);
