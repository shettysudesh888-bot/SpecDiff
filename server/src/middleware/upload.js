import multer from "multer";
import { AppError } from "../utils/errors.js";

/**
 * Accepts one file in the "spec" field, held in memory. The size limit is enforced by multer
 * before the file is read, so an oversized upload never reaches the parser.
 */
export function createUpload(maxBytes) {
  const single = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 10, fieldSize: 200 },
  }).single("spec");

  return (req, res, next) =>
    single(req, res, (error) => {
      if (!error) {
        next();
        return;
      }
      if (error.code === "LIMIT_FILE_SIZE") {
        next(
          new AppError(413, "FILE_TOO_LARGE", `Each spec must be at most ${maxBytes} bytes.`, []),
        );
        return;
      }
      next(
        new AppError(
          400,
          "VALIDATION_FAILED",
          "The upload could not be read. Send one file in the spec field.",
          [error.message],
        ),
      );
    });
}
