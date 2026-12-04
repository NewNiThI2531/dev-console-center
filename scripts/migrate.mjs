#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

function loadEnvFile(filename) {
  const fullPath = path.join(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("ERROR: DATABASE_URL is not set.");
  console.error("Paste your Neon connection string into .env.local and run:");
  console.error("  npm run db:migrate");
  process.exit(1);
}

const sqlPath = path.join(process.cwd(), "migrations", "001_init.sql");
const sql = fs.readFileSync(sqlPath, "utf8");

const pool = new Pool({
  connectionString: databaseUrl,
  connectionTimeoutMillis: 10000,
  ssl: databaseUrl.includes("localhost")
    ? undefined
    : { rejectUnauthorized: false },
});

try {
  console.log("Connecting to PostgreSQL...");
  await pool.query(sql);
  console.log("Applied migrations/001_init.sql successfully.");

  const { rows } = await pool.query(`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename IN (
        'console_users',
        'project_links',
        'project_runtime_states',
        'audit_logs',
        'health_history'
      )
    ORDER BY tablename ASC
  `);

  console.log("\nVerified tables:");
  for (const r of rows) {
    const cnt = await pool.query(
      `SELECT COUNT(*)::int AS c FROM "${r.tablename}"`
    );
    console.log(`  - ${r.tablename} (${cnt.rows[0].c} rows)`);
  }
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
} finally {
  await pool.end();
}
