import { db } from "@/db";
import { sql } from "drizzle-orm";
import { documents, auditRuns } from "@/db/schema";

export const dynamic = "force-dynamic";
export async function GET() {
  const started = Date.now();
  let database = false; let failedJobs = 0; let queueDepth = 0;
  let databaseIssue: string | undefined;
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
  } catch (error) {
    const cause = error instanceof Error ? error.cause ?? error : error;
    const code = cause instanceof Error && "code" in cause ? cause.code : undefined;
    const message = cause instanceof Error ? cause.message : "";
    if (code === "28P01" || code === "28000" || /tenant or user not found/i.test(message)) {
      databaseIssue = "authentication_failed";
    } else if (code === "42P01" || code === "42501") {
      databaseIssue = "schema_or_permissions";
    } else if (code === "ENOENT" || code === "SELF_SIGNED_CERT_IN_CHAIN" || code === "ERR_TLS_CERT_ALTNAME_INVALID") {
      databaseIssue = "certificate_error";
    } else if (code === "ERR_INVALID_URL") {
      databaseIssue = "invalid_connection_url";
    } else {
      databaseIssue = "connection_failed";
    }
  }

  const body = {
    ok: database,
    app: "InvoicePulse AI by ZERAM",
    database: database ? "ok" : "unreachable",
    databaseIssue,
    queue: { depth: queueDepth, failedJobs, mode: "db-backed (synchronous with graceful retry)" },
    storage: "local-disk (tmp) · S3 via env in production",
    ai: "disabled (manual review mode)",
    latencyMs: Date.now() - started,
    timestamp: new Date().toISOString(),
  };
  return Response.json(body, { status: database ? 200 : 503 });
}
