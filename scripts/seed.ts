/**
 * Seed script — run with: npx tsx scripts/seed.ts
 */
import "dotenv/config";
import { ensureDemoSeed } from "../src/lib/seed";
import { pool } from "../src/db";

async function main() {
  const created = await ensureDemoSeed();
  console.log(created ? "Demo workspace seeded: demo@zeram.in / Demo1234! — 34 invoices, 6 suppliers" : "Database already seeded — nothing to do.");
  await pool.end();
}
main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
