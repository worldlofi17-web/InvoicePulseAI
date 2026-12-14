import { pool } from "@/db";
import { sendMail } from "./mailer";

// Claim one row at a time so multiple Node processes cannot send the same reminder.
export async function deliverDueAlerts() {
  await pool.query("UPDATE invoices SET alert_state='check delivery',version=version+1 WHERE alert_state='sending' AND updated_at < now()-interval '30 minutes'");
  for (let i=0; i<20; i++) {
    const {rows:[inv]} = await pool.query(`
      UPDATE invoices SET alert_state='sending', updated_at=now(), version=version+1
      WHERE id=(SELECT id FROM invoices WHERE alert_state='scheduled' AND NOT paid
        AND deleted_at IS NULL AND alert_email IS NOT NULL
        AND due_date <= (now() AT TIME ZONE 'Asia/Kolkata')::date
        ORDER BY due_date LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING id, organization_id, alert_email, invoice_number, grand_total, due_date::text AS due`);
    if (!inv) return;
    let state = "sent";
    try {
      await sendMail(inv.organization_id,{
        to:inv.alert_email,subject:"Payment reminder for invoice "+inv.invoice_number,
        text:"Invoice "+inv.invoice_number+" for INR "+inv.grand_total+" has a due date of "+inv.due+". Please ignore this reminder if already paid."
      });
    } catch { state = "failed"; }
    await pool.query("UPDATE invoices SET alert_state=$1, version=version+1 WHERE id=$2 AND alert_state='sending'",[state,inv.id]);
  }
}
