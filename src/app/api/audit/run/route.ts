import { withAuth, ok, fail } from "@/lib/api";
import { runAuditForOrg } from "@/lib/audit-db";
import { logActivity } from "@/lib/auth";
export async function POST() {
  return withAuth(async ({ org, user }) => {
    try {
      const result = await runAuditForOrg(org.id, user.id);
      await logActivity(org.id, user.id, user.name, "audit.run", "audit_run", null, result);
      return ok(result);
    } catch (e) { console.error(e); return fail("The audit run hit a problem and was rolled back. No findings were half-saved. Please try again.", 500); }
  });
}
