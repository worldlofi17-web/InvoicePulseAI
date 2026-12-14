import { db } from "@/db";
import { invoices } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { sendMail } from "@/lib/mailer";
import { logActivity } from "@/lib/auth";

export async function POST(req: Request) {
  return withAuth(async ({ org, user }) => {
    const b = z.object({
      invoiceId: z.uuid().optional(), version:z.number().int().optional(), buyer:z.string().trim().min(1).max(120).optional(),
      pdf: z.string().max(8000000).startsWith("JVBERi0").base64().optional(),
      to: z.string().email(),
      subject: z.string().min(1).max(200),
      message: z.string().min(1).max(5000),
    }).safeParse(await req.json());
    if (!b.success) return fail("Check the recipient address and attachment (6 MB maximum).");
    const mail = b.data;
    const scope = mail.invoiceId && and(eq(invoices.id,mail.invoiceId),eq(invoices.orgId,org.id),isNull(invoices.deletedAt));
    if (mail.pdf) {
      if (!scope || mail.version == null) return fail("Select a saved invoice.");
      const [row] = await db.select({version:invoices.version}).from(invoices).where(scope);
      if (row?.version !== mail.version) return fail("Invoice changed. Refresh and preview again.",409);
    }
    try {
      await sendMail(org.id, { to: mail.to, subject: mail.subject, text: mail.message, pdf: mail.pdf });
      if (mail.pdf && scope) {
        try { await db.update(invoices).set({sentAt:new Date(),recipient:mail.to,buyer:mail.buyer}).where(scope); }
        catch { return ok({trackingFailed:true}); }
      }
      await logActivity(org.id, user.id, user.name, "mail.sent", "mail", null, { to: mail.to, subject: mail.subject }).catch(() => console.error("Mail activity log failed"));
      return ok({ ok: true });
    } catch (e: any) {
      return fail(e?.message || "Could not send the email. Check your SMTP settings.", 400);
    }
  });
}
