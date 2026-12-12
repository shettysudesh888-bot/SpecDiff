import { parseOrThrow } from "../middleware/validate.js";
import { sampleParams } from "../validation/schemas.js";
import { listSamples, readSample } from "../services/sampleService.js";

export function listSamplesHandler(_req, res) {
  res.json({ items: listSamples() });
}

export async function getSampleHandler(req, res) {
  const { name } = parseOrThrow(sampleParams, req.params);
  res.type("text/yaml; charset=utf-8").send(await readSample(name));
}
