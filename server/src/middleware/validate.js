import { AppError } from "../utils/errors.js";

/** Runs a zod schema and converts failures into a 400 with up to five messages. */
export function parseOrThrow(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "request"}: ${issue.message}`);
    throw new AppError(400, "VALIDATION_FAILED", "The request is not valid.", details);
  }
  return result.data;
}

/** Validates query parameters. The result is stored in req.validatedQuery, because Express 5 makes req.query read-only. */
export function validateQuery(schema) {
  return (req, _res, next) => {
    try {
      req.validatedQuery = parseOrThrow(schema, req.query);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Validates route parameters. The result is stored in req.validatedParams. */
export function validateParams(schema) {
  return (req, _res, next) => {
    try {
      req.validatedParams = parseOrThrow(schema, req.params);
      next();
    } catch (error) {
      next(error);
    }
  };
}
