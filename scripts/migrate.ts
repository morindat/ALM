import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client, types } from "pg";

types.setTypeParser(20, (value) => Number(value));

const reset = process.argv.includes("--reset");

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local first.");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    if (reset) {
      console.log("Dropping schema public (reset requested)…");
      await client.query("DROP SCHEMA IF EXISTS public CASCADE");
      await client.query("CREATE SCHEMA public");
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version    text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const directory = path.join(process.cwd(), "db", "migrations");
    const files = readdirSync(directory)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const { rowCount } = await client.query(
        "SELECT 1 FROM schema_migrations WHERE version = $1",
        [file],
      );
      if (rowCount) {
        console.log(`  already applied  ${file}`);
        continue;
      }

      const sql = readFileSync(path.join(directory, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log(`  applied          ${file}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
      }
    }

    const { rows } = await client.query("SELECT version FROM schema_migrations ORDER BY version");
    console.log(`\nSchema is up to date (${rows.length} migration${rows.length === 1 ? "" : "s"}).`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
