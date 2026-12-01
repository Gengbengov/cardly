import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const ROOT = path.resolve(import.meta.dirname, "..");
const dataDir = process.env.PG_DATA_DIR
  ? path.resolve(process.env.PG_DATA_DIR)
  : path.join(ROOT, ".pgdata");
const port = Number(process.env.PG_PORT || 5432);
const user = process.env.PG_USER || "cardly";
const password = process.env.PG_PASSWORD || "cardly";
const database = process.env.PG_DATABASE || "cardly";

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  autoRehydrateSymlinks: true
});

let started = false;

async function stop(signal) {
  if (!started) return;
  started = false;
  console.log(`\n${signal} received, stopping PostgreSQL...`);
  try {
    await pg.stop();
  } catch (error) {
    console.warn(`Could not stop PostgreSQL cleanly: ${error.message}`);
  }
  process.exit(0);
}

process.on("SIGINT", () => void stop("SIGINT"));
process.on("SIGTERM", () => void stop("SIGTERM"));

async function main() {
  const initialised = fs.existsSync(path.join(dataDir, "PG_VERSION"));
  if (!initialised) {
    console.log(`Initialising PostgreSQL cluster in ${dataDir} ...`);
    await pg.initialise();
  }
  await pg.start();
  started = true;

  try {
    await pg.createDatabase(database);
    console.log(`Created database "${database}".`);
  } catch (error) {
    if (!/already exists/i.test(error.message)) throw error;
  }

  console.log("");
  console.log("PostgreSQL (embedded) is running.");
  console.log(`  URL:  postgresql://${user}:${password}@localhost:${port}/${database}?schema=public`);
  console.log(`  Data: ${dataDir}`);
  console.log("Press Ctrl+C to stop.");
  console.log("");

  await new Promise(() => {});
}

main().catch(async (error) => {
  console.error(error);
  await stop("ERROR");
  process.exit(1);
});
