#!/usr/bin/env node
import process from "node:process";
import { runCli } from "../src/cli/runCli.js";

const code = await runCli(process.argv.slice(2), {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
});
process.exitCode = code;
