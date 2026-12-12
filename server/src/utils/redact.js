/** Hides credentials in connection strings before they reach logs or error messages. */
export function redactSecrets(text) {
  return String(text).replace(/(mongodb(?:\+srv)?:\/\/)[^@/\s]+@/gi, "$1***@");
}

/** Message for an error, with credentials removed. */
export function describeError(error) {
  return redactSecrets(error?.message ?? String(error));
}
