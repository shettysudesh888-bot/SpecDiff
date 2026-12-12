import { ACCEPTED_EXTENSIONS, API_NAME_PATTERN, MAX_UPLOAD_BYTES } from "./limits.js";

/** Client-side file checks. Returns an error message, or null when the file may be uploaded. */
export function validateFile(file) {
  if (!file) {
    return "Choose a file.";
  }
  const lower = file.name.toLowerCase();
  if (!ACCEPTED_EXTENSIONS.some((extension) => lower.endsWith(extension))) {
    return "Choose a .json, .yaml or .yml file.";
  }
  if (file.size === 0) {
    return "The file is empty.";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `The file is larger than ${MAX_UPLOAD_BYTES.toLocaleString("en-US")} bytes.`;
  }
  return null;
}

export function validateApiName(value) {
  if (!value) {
    return "Enter an API name.";
  }
  if (value.length > 100) {
    return "Use 100 characters or fewer.";
  }
  if (!API_NAME_PATTERN.test(value)) {
    return "Use letters, digits, dots, underscores and hyphens only.";
  }
  return null;
}

export function validateVersionLabel(value) {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Enter a version label.";
  }
  if (trimmed.length > 50) {
    return "Use 50 characters or fewer.";
  }
  return null;
}

/** The Compare button is enabled only when both slots are complete, valid and name the same API. */
export function canCompare(oldSlot, newSlot) {
  const slots = [oldSlot, newSlot];
  const allValid = slots.every(
    (slot) =>
      validateFile(slot.file) === null &&
      validateApiName(slot.apiName) === null &&
      validateVersionLabel(slot.versionLabel) === null,
  );
  return allValid && oldSlot.apiName === newSlot.apiName;
}
