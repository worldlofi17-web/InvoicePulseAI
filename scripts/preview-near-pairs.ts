import { runAuditForOrg } from "../src/lib/audit-db";
import { pool } from "../src/db";

async function main() {
  const org = process.argv[2];
  if (!org) throw new Error("Pass the synthetic staging organisation ID");
  const { superseded } = await runAuditForOrg(org, null, true);
  console.log(JSON.stringify({ dryRun: true, org, openNearFindingIdsToSupersede: superseded }, null, 2));
}
main().finally(() => pool.end());
