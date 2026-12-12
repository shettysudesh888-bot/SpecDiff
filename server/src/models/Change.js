import mongoose from "mongoose";

const { Schema } = mongoose;

/** One classified difference. Stored apart from comparisons so that large APIs stay under 16 MB. */
const changeSchema = new Schema(
  {
    comparisonId: { type: Schema.Types.ObjectId, ref: "Comparison", required: true },
    runToken: { type: String, default: null },
    severity: { type: String, required: true, enum: ["breaking", "risky", "unanalysed", "safe"] },
    severityRank: { type: Number, required: true, enum: [0, 1, 2, 3] },
    ruleId: { type: String, required: true, match: /^SD-[BRSU]\d{3}$/ },
    category: {
      type: String,
      required: true,
      enum: ["path", "operation", "parameter", "requestBody", "response", "schema", "unsupported"],
    },
    method: { type: String, default: null },
    path: { type: String, required: true, maxlength: 500 },
    location: { type: String, default: "", maxlength: 500 },
    oldValue: { type: String, default: "", maxlength: 8000 },
    newValue: { type: String, default: "", maxlength: 8000 },
    evidence: { type: Schema.Types.Mixed },
    evidenceTruncated: { type: Boolean, default: false },
    keyword: { type: String, default: "" },
    changeKey: { type: String },
    message: { type: String, required: true, maxlength: 500 },
    suggestion: { type: String, required: true, maxlength: 500 },
  },
  { collection: "changes", versionKey: false },
);

changeSchema.index({ comparisonId: 1, severityRank: 1, _id: 1 });
changeSchema.index({ comparisonId: 1, severity: 1, _id: 1 });
changeSchema.index({ comparisonId: 1, path: 1 });
changeSchema.index({ comparisonId: 1, changeKey: 1 });
changeSchema.index({ comparisonId: 1, runToken: 1 });

export const Change = mongoose.model("Change", changeSchema);
