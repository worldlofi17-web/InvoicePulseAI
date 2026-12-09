import { z } from "zod";
import { withAuth, ok, fail } from "@/lib/api";
import { sendMail } from "@/lib/mailer";
import { logActivity } from "@/lib/auth";

export async function POST(req: Request) {
  return withAuth(async ({ org, user }) => {
    const b = z.object({
      to: z.string().email(),
      subject: z.string().min(1).max(200),
      message: z.string().min(1).max(5000),
    }).parse(await req.json());
    try {
      await sendMail(org.id, { to: b.to, subject: b.subject, text: b.message });
      await logActivity(org.id, user.id, user.name, "mail.sent", "mail", null, { to: b.to, subject: b.subject });
      return ok({ ok: true });
    } catch (e: any) {
      return fail(e?.message || "Could not send the email. Check your SMTP settings.", 400);
    }
  });
}
