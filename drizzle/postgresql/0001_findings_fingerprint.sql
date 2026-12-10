ALTER TABLE "findings" ADD COLUMN "fingerprint" varchar(191);--> statement-breakpoint
CREATE UNIQUE INDEX "findings_invoice_fingerprint_idx" ON "findings" USING btree ("invoice_id","fingerprint");