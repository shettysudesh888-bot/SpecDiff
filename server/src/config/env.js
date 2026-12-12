import { z } from "zod";

/** Environment variables read once at startup. Errors name the variable, never its value. */
const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  HOST: z.string().min(1).default("127.0.0.1"),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  MONGODB_URI: z
    .string()
    .min(1)
    .refine(
      (value) => /^mongodb(\+srv)?:\/\//.test(value),
      "must start with mongodb:// or mongodb+srv://",
    ),
  CLIENT_ORIGIN: z.string().url(),
  MAX_UPLOAD_BYTES: z.coerce.number().int().min(1).max(10485760).default(1048576),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(60),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export function loadEnv(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`);
    throw new Error(`Invalid environment configuration: ${problems.join("; ")}.`);
  }
  return parsed.data;
}
