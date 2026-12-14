ALTER TABLE organizations ADD COLUMN IF NOT EXISTS workspace varchar(20) NOT NULL DEFAULT 'default';
--> statement-breakpoint
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS buyer text,
  ADD COLUMN IF NOT EXISTS recipient text,
  ADD COLUMN IF NOT EXISTS sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS paid boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS alert_email text,
  ADD COLUMN IF NOT EXISTS alert_state text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS invoice_alerts_due ON invoices (due_date) WHERE alert_state = 'scheduled' AND NOT paid AND deleted_at IS NULL;
