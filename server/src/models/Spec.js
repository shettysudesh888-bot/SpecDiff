import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * An uploaded OpenAPI document. The parsed document is stored as JSON text. Keys such as "$ref"
 * are not valid MongoDB field names, so the text form avoids that restriction.
 */
const specSchema = new Schema(
  {
    apiName: {
      type: String,
      required: true,
      minlength: 1,
      maxlength: 100,
      match: /^[A-Za-z0-9._-]+$/,
    },
    versionLabel: { type: String, required: true, minlength: 1, maxlength: 50 },
    contentHash: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
    format: { type: String, required: true, enum: ["json", "yaml"] },
    openapiVersion: { type: String, required: true, match: /^3\.0\.\d+$/ },
    documentJson: { type: String, required: true },
  },
  { collection: "specs", timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

specSchema.index({ apiName: 1, contentHash: 1 }, { unique: true });
specSchema.index({ apiName: 1, createdAt: -1 });

export const Spec = mongoose.model("Spec", specSchema);
