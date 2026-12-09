import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { getMailer } from "@/lib/mailer";
import { logActivity } from "@/lib/auth";

export async function POST(req: Request) {
  return withAuth(async ({ org, user }) => {
    const b = z.object({ to: z.string().email() }).parse(await req.json());
    const { transporter, row, error } = await getMailer(org.id);
    if (error || !transporter || !row) return fail(error || "SMTP not configured", 400);
    try {
      await transporter.verify();
      const from = row.fromName ? `"${row.fromName.replace(/"/g, "")}" <${row.fromEmail}>` : row.fromEmail!;
      await transporter.sendMail({ from, to: b.to, subject: "InvoicePulse test mail", text: "This is a test email from InvoicePulse AI by ZERAM. Your SMTP settings are working." });
      await logActivity(org.id, user.id, user.name, "mail.test_sent", "mail_settings", org.id, { to: b.to });
      return ok({ ok: true });
    } catch (e: any) {
      return fail("SMTP test failed: " + (e?.message || "connection error"), 400);
    }
  });
}
