import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import mongoose from "mongoose";

let memoryServer = null;
let generatedName = null;

export function assertTestDatabaseName(name, applicationName) {
  if (!/^specdiff_test_[0-9a-z_]+$/.test(name) || (applicationName && name === applicationName)) {
    throw new Error(`Refusing unsafe test database name: ${name}`);
  }
}

function databaseName(uri) {
  if (!uri) return null;
  const match = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/);
  return match?.[1] ? decodeURIComponent(match[1]) : "test";
}

function applicationDatabaseName() {
  const envFile = new URL("../../.env", import.meta.url);
  const fileEnv = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
  return databaseName(process.env.MONGODB_URI ?? fileEnv.MONGODB_URI);
}

export async function startTestDatabase() {
  generatedName = `specdiff_test_${new Date().toISOString().replace(/[^0-9]/g, "")}_${randomBytes(4).toString("hex")}`;
  assertTestDatabaseName(generatedName, applicationDatabaseName());
  try {
    mongoose.set("sanitizeFilter", true);
    let uri = process.env.TEST_MONGODB_URI;
    if (!uri) {
      const { MongoMemoryServer } = await import("mongodb-memory-server");
      memoryServer = await MongoMemoryServer.create();
      uri = memoryServer.getUri();
    }
    await mongoose.connect(uri, { dbName: generatedName, serverSelectionTimeoutMS: 5000 });
    assertTestDatabaseName(mongoose.connection.name, applicationDatabaseName());
    if (mongoose.connection.name !== generatedName) throw new Error("Test database name mismatch");
    return true;
  } catch (error) {
    await mongoose.disconnect();
    if (memoryServer) await memoryServer.stop();
    memoryServer = null;
    if (process.env.REQUIRE_TEST_DB === "1") {
      throw new Error(
        `Database integration tests are required (REQUIRE_TEST_DB=1) but MongoDB could not be started: ${String(error.message).split("\n")[0]}`,
        { cause: error },
      );
    }
    console.warn(`Integration tests skipped: ${String(error.message).split("\n")[0]}`);
    return false;
  }
}

export async function clearDatabase() {
  assertTestDatabaseName(mongoose.connection.name, applicationDatabaseName());
  if (mongoose.connection.name !== generatedName) throw new Error("Test database name mismatch");
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

export async function stopTestDatabase() {
  assertTestDatabaseName(mongoose.connection.name, applicationDatabaseName());
  if (mongoose.connection.name !== generatedName) throw new Error("Test database name mismatch");
  await mongoose.connection.dropDatabase();
  console.info(`Dropped disposable test database ${generatedName}`);
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
  memoryServer = null;
  generatedName = null;
}
