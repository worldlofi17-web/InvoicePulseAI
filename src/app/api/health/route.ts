import { db } from "@/db";
import { sql } from "drizzle-orm";
import { documents, auditRuns } from "@/db/schema";

export const dynamic = "force-dynamic";
export async function GET() {
  const started = Date.now();
  let database = false; let failedJobs = 0; let queueDepth = 0;
  try {
    const { rows: [metrics] } = await db.execute<{ failed_jobs: number; queue_depth: number }>(sql`
      select
        (count(*) filter (where status = 'failed') +
          (select count(*) from ${auditRuns} where status = 'failed'))::int as failed_jobs,
        (count(*) filter (where status = 'extracting'))::int as queue_depth
      from ${documents}
      where status in ('failed', 'extracting')
    `);
    failedJobs = metrics.failed_jobs;
    queueDepth = metrics.queue_depth;
    database = true;
  } catch {}

  const body = {
    ok: database,
    app: "InvoicePulse AI by ZERAM",
    database: database ? "ok" : "unreachable",
    queue: { depth: queueDepth, failedJobs, mode: "db-backed (synchronous with graceful retry)" },
    storage: "local-disk (tmp) · S3 via env in production",
    ai: "disabled (manual review mode)",
    latencyMs: Date.now() - started,
    timestamp: new Date().toISOString(),
  };
  return Response.json(body, { status: database ? 200 : 503 });
}
