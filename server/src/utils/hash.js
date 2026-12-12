import { createHash } from "node:crypto";

/** SHA-256 of the raw uploaded bytes, as lowercase hex. Used for duplicate detection. */
export function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}
