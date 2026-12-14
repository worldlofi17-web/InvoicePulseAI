import { pgTable, varchar, text, timestamp, integer, decimal, boolean, json, date, uniqueIndex, index } from "drizzle-orm/pg-core";
import { randomUUID } from "crypto";

const money = (name: string) => decimal(name, { precision: 14, scale: 2 });
const uuid = (name: string) => varchar(name, { length: 36 }).$defaultFn(() => randomUUID());
const now = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const upd = () => timestamp("updated_at", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull();

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  slug: varchar("slug", { length: 191 }).notNull().unique(),
  gstin: varchar("gstin", { length: 32 }),
  email: varchar("email", { length: 191 }),
  phone: varchar("phone", { length: 32 }),
  city: varchar("city", { length: 128 }),
  workspace: varchar("workspace", { length: 20 }).notNull().default("default"),
  industry: varchar("industry", { length: 128 }),
  currency: varchar("currency", { length: 8 }).notNull().default("INR"),
  plan: varchar("plan", { length: 64 }).notNull().default("Free Pilot"),
  pilotLimit: integer("pilot_limit").notNull().default(100),
  createdAt: now(), updatedAt: upd(), deletedAt: timestamp("deleted_at", { withTimezone: true }),
}).enableRLS();

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  email: varchar("email", { length: 191 }).notNull().unique(),
  name: varchar("name", { length: 191 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: now(), updatedAt: upd(),
}).enableRLS();

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: now(),
}).enableRLS();

export const memberships = pgTable("memberships", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 32 }).notNull().default("viewer"),
  createdAt: now(), updatedAt: upd(),
}, (t) => [uniqueIndex("memberships_org_user_idx").on(t.orgId, t.userId)]).enableRLS();

export const suppliers = pgTable("suppliers", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(), gstin: varchar("gstin", { length: 32 }), email: varchar("email", { length: 191 }), contactPerson: varchar("contact_person", { length: 191 }),
  phone: varchar("phone", { length: 32 }), category: varchar("category", { length: 64 }), city: varchar("city", { length: 128 }), notes: text("notes"),
  createdAt: now(), updatedAt: upd(), deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [index("suppliers_org_idx").on(t.orgId)]).enableRLS();

export const items = pgTable("items", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(), sku: varchar("sku", { length: 64 }), unit: varchar("unit", { length: 32 }).notNull().default("pcs"),
  category: varchar("category", { length: 64 }), gstRate: money("gst_rate").notNull().default("18"),
  createdAt: now(), updatedAt: upd(),
}).enableRLS();

export const contracts = pgTable("contracts", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  supplierId: varchar("supplier_id", { length: 36 }).notNull().references(() => suppliers.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(), startsOn: date("starts_on", { mode: "string" }), endsOn: date("ends_on", { mode: "string" }), status: varchar("status", { length: 32 }).notNull().default("active"),
  createdAt: now(), updatedAt: upd(),
}, (t) => [index("contracts_org_supplier_idx").on(t.orgId, t.supplierId)]).enableRLS();

export const contractRates = pgTable("contract_rates", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  supplierId: varchar("supplier_id", { length: 36 }).notNull().references(() => suppliers.id, { onDelete: "cascade" }),
  itemId: varchar("item_id", { length: 36 }).references(() => items.id, { onDelete: "set null" }),
  itemName: varchar("item_name", { length: 255 }).notNull(),
  agreedRate: money("agreed_rate").notNull(),
  validFrom: date("valid_from", { mode: "string" }), validTo: date("valid_to", { mode: "string" }),
  gstRate: money("gst_rate"),
  createdAt: now(), updatedAt: upd(),
}, (t) => [index("contract_rates_org_supplier_idx").on(t.orgId, t.supplierId), index("contract_rates_item_idx").on(t.itemName)]).enableRLS();

export const purchaseOrders = pgTable("purchase_orders", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  supplierId: varchar("supplier_id", { length: 36 }).references(() => suppliers.id, { onDelete: "set null" }),
  supplierName: varchar("supplier_name", { length: 255 }),
  poNumber: varchar("po_number", { length: 128 }).notNull(), poDate: date("po_date", { mode: "string" }), status: varchar("status", { length: 32 }).notNull().default("received"),
  totalAmount: money("total_amount"),
  createdAt: now(), updatedAt: upd(), deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [uniqueIndex("po_org_number_idx").on(t.orgId, t.poNumber)]).enableRLS();

export const poLines = pgTable("po_lines", {
  id: uuid("id").primaryKey(),
  poId: varchar("po_id", { length: 36 }).notNull().references(() => purchaseOrders.id, { onDelete: "cascade" }),
  itemName: varchar("item_name", { length: 255 }).notNull(), qty: money("qty").notNull(), unit: varchar("unit", { length: 32 }).notNull().default("pcs"),
  rate: money("rate").notNull(), amount: money("amount"),
  createdAt: now(),
}).enableRLS();

export const invoices = pgTable("invoices", {
  buyer: text("buyer"),
  recipient: text("recipient"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  paid: boolean("paid").default(false).notNull(),
  dueDate: date("due_date", {mode:"string"}),
  alertEmail: text("alert_email"),
  alertState: text("alert_state"),
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  supplierId: varchar("supplier_id", { length: 36 }).references(() => suppliers.id, { onDelete: "set null" }),
  supplierName: varchar("supplier_name", { length: 255 }).notNull(),
  supplierGstin: varchar("supplier_gstin", { length: 32 }),
  invoiceNumber: varchar("invoice_number", { length: 128 }).notNull(),
  invoiceDate: date("invoice_date", { mode: "string" }),
  poNumber: varchar("po_number", { length: 128 }),
  subtotal: money("subtotal").notNull().default("0"),
  taxTotal: money("tax_total").notNull().default("0"),
  grandTotal: money("grand_total").notNull().default("0"),
  status: varchar("status", { length: 32 }).notNull().default("extracted"),
  source: varchar("source", { length: 32 }).notNull().default("upload"),
  confidence: json("confidence").$type<Record<string, number>>(),
  taxType: varchar("tax_type", { length: 32 }).default("CGST+SGST"),
  isCreditNote: boolean("is_credit_note").notNull().default(false),
  supersedesId: varchar("supersedes_id", { length: 36 }),
  version: integer("version").notNull().default(1),
  createdBy: varchar("created_by", { length: 36 }).references(() => users.id, { onDelete: "set null" }),
  createdAt: now(), updatedAt: upd(), deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  uniqueIndex("invoice_org_supplier_number_date_idx").on(t.orgId, t.supplierName, t.invoiceNumber, t.invoiceDate),
  index("invoices_org_status_date_idx").on(t.orgId, t.status, t.invoiceDate),
  index("invoices_org_supplier_idx").on(t.orgId, t.supplierId),
]).enableRLS();

export const invoiceLines = pgTable("invoice_lines", {
  id: uuid("id").primaryKey(),
  invoiceId: varchar("invoice_id", { length: 36 }).notNull().references(() => invoices.id, { onDelete: "cascade" }),
  description: varchar("description", { length: 500 }).notNull(), qty: money("qty").notNull().default("1"), unit: varchar("unit", { length: 32 }).notNull().default("pcs"),
  rate: money("rate").notNull().default("0"), taxRate: money("tax_rate").notNull().default("18"), amount: money("amount").notNull().default("0"),
  createdAt: now(),
}, (t) => [index("invoice_lines_invoice_idx").on(t.invoiceId)]).enableRLS();

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  invoiceId: varchar("invoice_id", { length: 36 }).references(() => invoices.id, { onDelete: "set null" }),
  fileName: varchar("file_name", { length: 255 }).notNull(), fileType: varchar("file_type", { length: 64 }), sizeBytes: integer("size_bytes").notNull().default(0),
  fileHash: varchar("file_hash", { length: 128 }), status: varchar("status", { length: 32 }).notNull().default("uploaded"), errorMessage: text("error_message"),
  storagePath: varchar("storage_path", { length: 500 }), createdAt: now(), updatedAt: upd(),
}, (t) => [index("documents_org_status_idx").on(t.orgId, t.status), index("documents_hash_idx").on(t.fileHash)]).enableRLS();

export const findings = pgTable("findings", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  invoiceId: varchar("invoice_id", { length: 36 }).notNull().references(() => invoices.id, { onDelete: "cascade" }),
  supplierId: varchar("supplier_id", { length: 36 }).references(() => suppliers.id, { onDelete: "set null" }),
  supplierName: varchar("supplier_name", { length: 255 }),
  type: varchar("type", { length: 64 }).notNull(), fingerprint: varchar("fingerprint", { length: 191 }), severity: varchar("severity", { length: 16 }).notNull().default("medium"),
  title: varchar("title", { length: 500 }).notNull(), description: text("description").notNull(),
  expectedValue: text("expected_value"), actualValue: text("actual_value"),
  amountImpact: money("amount_impact").notNull().default("0"),
  status: varchar("status", { length: 32 }).notNull().default("open"),
  evidence: json("evidence").$type<Record<string, unknown>>(),
  dismissReason: text("dismiss_reason"), comment: text("comment"),
  recoveredAmount: money("recovered_amount").notNull().default("0"),
  version: integer("version").notNull().default(1),
  createdAt: now(), updatedAt: upd(), deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [
  index("findings_org_status_severity_idx").on(t.orgId, t.status, t.severity),
  index("findings_org_type_idx").on(t.orgId, t.type),
  index("findings_invoice_idx").on(t.invoiceId),
  index("findings_org_supplier_idx").on(t.orgId, t.supplierId),
  uniqueIndex("findings_invoice_fingerprint_idx").on(t.invoiceId, t.fingerprint),
]).enableRLS();

export const auditRuns = pgTable("audit_runs", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 32 }).notNull().default("completed"),
  invoicesAudited: integer("invoices_audited").notNull().default(0),
  findingsCreated: integer("findings_created").notNull().default(0),
  triggeredBy: varchar("triggered_by", { length: 36 }).references(() => users.id, { onDelete: "set null" }),
  errorMessage: text("error_message"),
  createdAt: now(), updatedAt: upd(),
}).enableRLS();

export const rules = pgTable("rules", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  ruleKey: varchar("rule_key", { length: 64 }).notNull(), label: varchar("label", { length: 191 }).notNull(),
  enabled: boolean("enabled").notNull().default(true),
  tolerancePercent: money("tolerance_percent").notNull().default("2"),
  thresholdAmount: money("threshold_amount").notNull().default("500"),
  description: text("description"),
  createdAt: now(), updatedAt: upd(),
}, (t) => [uniqueIndex("rules_org_key_idx").on(t.orgId, t.ruleKey)]).enableRLS();

export const activityLog = pgTable("activity_log", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 36 }).references(() => users.id, { onDelete: "set null" }),
  userName: varchar("user_name", { length: 191 }), action: varchar("action", { length: 128 }).notNull(), entity: varchar("entity", { length: 64 }), entityId: varchar("entity_id", { length: 36 }),
  details: json("details").$type<Record<string, unknown>>(),
  createdAt: now(),
}, (t) => [index("activity_org_created_idx").on(t.orgId, t.createdAt)]).enableRLS();

export const findingComments = pgTable("finding_comments", {
  id: uuid("id").primaryKey(),
  findingId: varchar("finding_id", { length: 36 }).notNull().references(() => findings.id, { onDelete: "cascade" }),
  userId: varchar("user_id", { length: 36 }).references(() => users.id, { onDelete: "set null" }),
  userName: varchar("user_name", { length: 191 }), body: text("body").notNull(),
  createdAt: now(),
}).enableRLS();


export const mailSettings = pgTable("mail_settings", {
  id: uuid("id").primaryKey(),
  orgId: varchar("organization_id", { length: 36 }).notNull().references(() => organizations.id, { onDelete: "cascade" }),
  smtpHost: varchar("smtp_host", { length: 255 }),
  smtpPort: integer("smtp_port").notNull().default(587),
  smtpUser: varchar("smtp_user", { length: 255 }),
  smtpPass: text("smtp_pass"),
  smtpSecure: boolean("smtp_secure").notNull().default(false),
  fromName: varchar("from_name", { length: 191 }),
  fromEmail: varchar("from_email", { length: 191 }),
  createdAt: now(), updatedAt: upd(),
}, (t) => [uniqueIndex("mail_settings_org_idx").on(t.orgId)]).enableRLS();
