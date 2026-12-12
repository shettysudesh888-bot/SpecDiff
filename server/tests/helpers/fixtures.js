import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FIXTURE_DIR = fileURLToPath(new URL("../fixtures/specs/", import.meta.url));

export function loadFixture(name) {
  return readFileSync(`${FIXTURE_DIR}${name}`, "utf8");
}
