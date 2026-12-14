import { z } from "zod";
import { and, eq, isNull, ne, or, gt } from "drizzle-orm";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { withAuth, fail, ok } from "@/lib/api";
import { logActivity } from "@/lib/auth";

export async function PATCH(req: Request) {
  return withAuth(async ({org,user})=>{
    const body = z.object({
      id:z.uuid(), version:z.number().int(), paid:z.boolean(),
      dueDate:z.iso.date().nullable(), alertEmail:z.email().nullable()
    }).parse(await req.json());
    const {id,version,dueDate,paid,alertEmail} = body;
    if (!paid && alertEmail && !dueDate) return fail("Choose a due date for the reminder.");
    const [row] = await db.update(invoices).set({
      dueDate, paid, alertEmail:paid ? null : alertEmail,
      alertState:!paid && alertEmail ? "scheduled" : null, version:version+1
    }).where(and(eq(invoices.id,id),eq(invoices.orgId,org.id),isNull(invoices.deletedAt),
      eq(invoices.version,version),or(ne(invoices.source,"upload"),ne(invoices.status,"needs_review"),gt(invoices.version,1)),or(isNull(invoices.alertState),ne(invoices.alertState,"sending"))))
      .returning({id:invoices.id});
    if (!row) return fail("Invoice changed or reminder in progress. Refresh and retry.",409);
    await logActivity(org.id,user.id,user.name,"invoice.tracking","invoice",id,{paid,dueDate});
    return ok({ok:true});
  });
}
