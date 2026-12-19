"use strict";

const mongoose = require("mongoose");

const validationSchema = new mongoose.Schema(
    {
        routeId: { type: String, required: true, trim: true },
        origin: { type: String, required: true, trim: true },
        destination: { type: String, required: true, trim: true },
        volunteerScore: { type: Number, required: true, min: 0, max: 100 },
        modelScore: { type: Number, required: true, min: 0, max: 100 },
        assessmentDate: { type: Date, default: Date.now }
    },
    { timestamps: true }
);

/**
 * Compute Pearson correlation coefficient r between two equal-length numeric arrays.
 * Returns null if fewer than 2 valid pairs or if variance of either array is 0.
 */
function calculatePearson(xs = [], ys = []) {
    const n = Math.min(xs.length, ys.length);
    if (n < 2) return null;

    const pairs = [];
    for (let i = 0; i < n; i++) {
        const x = Number(xs[i]);
        const y = Number(ys[i]);
        if (Number.isFinite(x) && Number.isFinite(y)) {
            pairs.push([x, y]);
        }
    }
    if (pairs.length < 2) return null;

    const meanX = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
    const meanY = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;

    let num = 0;
    let denX = 0;
    let denY = 0;
    for (const [x, y] of pairs) {
        const dx = x - meanX;
        const dy = y - meanY;
        num += dx * dy;
        denX += dx * dx;
        denY += dy * dy;
    }

    const denom = Math.sqrt(denX * denY);
    if (denom === 0) return null;
    return Math.round((num / denom) * 10000) / 10000;
}

const ValidationEntry = mongoose.model("ValidationEntry", validationSchema);

module.exports = { ValidationEntry, calculatePearson };
