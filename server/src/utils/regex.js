/** Escapes text so it can be used as a literal inside a regular expression. */
export function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
