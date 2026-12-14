import nodemailer from "nodemailer";
import { db } from "@/db";
import { mailSettings } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function getMailer(orgId: string) {
  const row = (await db.select().from(mailSettings).where(eq(mailSettings.orgId, orgId)).limit(1))[0];
  if (!row || !row.smtpHost || !row.smtpUser || !row.smtpPass || !row.fromEmail) {
    return { error: "In Settings, save your SMTP host, port, username, password, and From Email.", row: row || null, transporter: null as any };
  }
  const transporter = nodemailer.createTransport({
    host: row.smtpHost,
    port: row.smtpPort || 587,
    secure: !!row.smtpSecure,
    auth: { user: row.smtpUser, pass: row.smtpPass },
  } as any);
  return { transporter, row, error: null as string | null };
}

export async function sendMail(orgId: string, opts: { to: string; subject: string; text: string; html?: string; pdf?: string }) {
  const { transporter, row, error } = await getMailer(orgId);
  if (error || !transporter || !row) throw new Error(error || "SMTP not configured");
  const from = row.fromName ? `"${row.fromName.replace(/"/g, "")}" <${row.fromEmail}>` : row.fromEmail!;
  await transporter.sendMail({ from, to: opts.to, subject: opts.subject, text: opts.text, html: opts.html || undefined,
    attachments: opts.pdf ? [{ filename: "invoice.pdf", content: Buffer.from(opts.pdf, "base64"), contentType: "application/pdf" }] : undefined });
  return { ok: true };
}
