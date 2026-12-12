import mongoose from "mongoose";

const { Schema } = mongoose;

const summarySchema = new Schema(
  {
    breaking: { type: Number, min: 0, default: 0 },
    risky: { type: Number, min: 0, default: 0 },
    unanalysed: { type: Number, min: 0, default: 0 },
    safe: { type: Number, min: 0, default: 0 },
  },
  { _id: false },
);

/**
 * One engine run between two specs. Status moves pending, then completed or failed. A failed run
 * is reset and run again when the same pair is requested.
 */
const comparisonSchema = new Schema(
  {
    apiName: { type: String, required: true },
    oldSpecId: { type: Schema.Types.ObjectId, ref: "Spec", required: true },
    newSpecId: { type: Schema.Types.ObjectId, ref: "Spec", required: true },
    oldVersionLabel: { type: String, required: true, maxlength: 50 },
    newVersionLabel: { type: String, required: true, maxlength: 50 },
    engineVersion: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ["pending", "completed", "failed"],
      default: "pending",
    },
    summary: { type: summarySchema, default: () => ({}) },
    verdict: { type: String, default: null },
    notAnalysed: { type: [String], default: [] },
    durationMs: { type: Number, min: 0, default: 0 },
    failureMessage: { type: String, maxlength: 500, default: null },
    runToken: { type: String, default: null },
    publishedRunToken: { type: String, default: null },
    semverRecommendation: { type: Schema.Types.Mixed, default: null },
  },
  {
    collection: "comparisons",
    timestamps: { createdAt: true, updatedAt: true },
    versionKey: false,
  },
);

comparisonSchema.index(
  { oldSpecId: 1, newSpecId: 1, engineVersion: 1, oldVersionLabel: 1, newVersionLabel: 1 },
  { unique: true },
);
comparisonSchema.index({ apiName: 1, createdAt: -1 });

export const Comparison = mongoose.model("Comparison", comparisonSchema);
