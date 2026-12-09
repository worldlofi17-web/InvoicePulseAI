CREATE TABLE `activity_log` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`user_name` varchar(191),
	`action` varchar(128) NOT NULL,
	`entity` varchar(64),
	`entity_id` varchar(36),
	`details` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `activity_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_runs` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'completed',
	`invoices_audited` int NOT NULL DEFAULT 0,
	`findings_created` int NOT NULL DEFAULT 0,
	`triggered_by` varchar(36),
	`error_message` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `audit_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `contract_rates` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`supplier_id` varchar(36) NOT NULL,
	`item_id` varchar(36),
	`item_name` varchar(255) NOT NULL,
	`agreed_rate` decimal(14,2) NOT NULL,
	`valid_from` date,
	`valid_to` date,
	`gst_rate` decimal(14,2),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contract_rates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `contracts` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`supplier_id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`starts_on` date,
	`ends_on` date,
	`status` varchar(32) NOT NULL DEFAULT 'active',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contracts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `documents` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`invoice_id` varchar(36),
	`file_name` varchar(255) NOT NULL,
	`file_type` varchar(64),
	`size_bytes` int NOT NULL DEFAULT 0,
	`file_hash` varchar(128),
	`status` varchar(32) NOT NULL DEFAULT 'uploaded',
	`error_message` text,
	`storage_path` varchar(500),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `documents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `finding_comments` (
	`id` varchar(36) NOT NULL,
	`finding_id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`user_name` varchar(191),
	`body` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `finding_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `findings` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`invoice_id` varchar(36) NOT NULL,
	`supplier_id` varchar(36),
	`supplier_name` varchar(255),
	`type` varchar(64) NOT NULL,
	`severity` varchar(16) NOT NULL DEFAULT 'medium',
	`title` varchar(500) NOT NULL,
	`description` text NOT NULL,
	`expected_value` text,
	`actual_value` text,
	`amount_impact` decimal(14,2) NOT NULL DEFAULT '0',
	`status` varchar(32) NOT NULL DEFAULT 'open',
	`evidence` json,
	`dismiss_reason` text,
	`comment` text,
	`recovered_amount` decimal(14,2) NOT NULL DEFAULT '0',
	`version` int NOT NULL DEFAULT 1,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	CONSTRAINT `findings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `invoice_lines` (
	`id` varchar(36) NOT NULL,
	`invoice_id` varchar(36) NOT NULL,
	`description` varchar(500) NOT NULL,
	`qty` decimal(14,2) NOT NULL DEFAULT '1',
	`unit` varchar(32) NOT NULL DEFAULT 'pcs',
	`rate` decimal(14,2) NOT NULL DEFAULT '0',
	`tax_rate` decimal(14,2) NOT NULL DEFAULT '18',
	`amount` decimal(14,2) NOT NULL DEFAULT '0',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `invoice_lines_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`supplier_id` varchar(36),
	`supplier_name` varchar(255) NOT NULL,
	`supplier_gstin` varchar(32),
	`invoice_number` varchar(128) NOT NULL,
	`invoice_date` date,
	`po_number` varchar(128),
	`subtotal` decimal(14,2) NOT NULL DEFAULT '0',
	`tax_total` decimal(14,2) NOT NULL DEFAULT '0',
	`grand_total` decimal(14,2) NOT NULL DEFAULT '0',
	`status` varchar(32) NOT NULL DEFAULT 'extracted',
	`source` varchar(32) NOT NULL DEFAULT 'upload',
	`confidence` json,
	`tax_type` varchar(32) DEFAULT 'CGST+SGST',
	`is_credit_note` boolean NOT NULL DEFAULT false,
	`supersedes_id` varchar(36),
	`version` int NOT NULL DEFAULT 1,
	`created_by` varchar(36),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	CONSTRAINT `invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `invoice_org_supplier_number_date_idx` UNIQUE(`organization_id`,`supplier_name`,`invoice_number`,`invoice_date`)
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`sku` varchar(64),
	`unit` varchar(32) NOT NULL DEFAULT 'pcs',
	`category` varchar(64),
	`gst_rate` decimal(14,2) NOT NULL DEFAULT '18',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `memberships` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`role` varchar(32) NOT NULL DEFAULT 'viewer',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `memberships_id` PRIMARY KEY(`id`),
	CONSTRAINT `memberships_org_user_idx` UNIQUE(`organization_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` varchar(36) NOT NULL,
	`name` text NOT NULL,
	`slug` varchar(191) NOT NULL,
	`gstin` varchar(32),
	`email` varchar(191),
	`phone` varchar(32),
	`city` varchar(128),
	`industry` varchar(128),
	`currency` varchar(8) NOT NULL DEFAULT 'INR',
	`plan` varchar(64) NOT NULL DEFAULT 'Free Pilot',
	`pilot_limit` int NOT NULL DEFAULT 100,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	CONSTRAINT `organizations_id` PRIMARY KEY(`id`),
	CONSTRAINT `organizations_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `po_lines` (
	`id` varchar(36) NOT NULL,
	`po_id` varchar(36) NOT NULL,
	`item_name` varchar(255) NOT NULL,
	`qty` decimal(14,2) NOT NULL,
	`unit` varchar(32) NOT NULL DEFAULT 'pcs',
	`rate` decimal(14,2) NOT NULL,
	`amount` decimal(14,2),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `po_lines_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `purchase_orders` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`supplier_id` varchar(36),
	`supplier_name` varchar(255),
	`po_number` varchar(128) NOT NULL,
	`po_date` date,
	`status` varchar(32) NOT NULL DEFAULT 'received',
	`total_amount` decimal(14,2),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	CONSTRAINT `purchase_orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `po_org_number_idx` UNIQUE(`organization_id`,`po_number`)
);
--> statement-breakpoint
CREATE TABLE `rules` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`rule_key` varchar(64) NOT NULL,
	`label` varchar(191) NOT NULL,
	`enabled` boolean NOT NULL DEFAULT true,
	`tolerance_percent` decimal(14,2) NOT NULL DEFAULT '2',
	`threshold_amount` decimal(14,2) NOT NULL DEFAULT '500',
	`description` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `rules_id` PRIMARY KEY(`id`),
	CONSTRAINT `rules_org_key_idx` UNIQUE(`organization_id`,`rule_key`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `suppliers` (
	`id` varchar(36) NOT NULL,
	`organization_id` varchar(36) NOT NULL,
	`name` varchar(255) NOT NULL,
	`gstin` varchar(32),
	`email` varchar(191),
	`contact_person` varchar(191),
	`phone` varchar(32),
	`category` varchar(64),
	`city` varchar(128),
	`notes` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	CONSTRAINT `suppliers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`email` varchar(191) NOT NULL,
	`name` varchar(191) NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
ALTER TABLE `activity_log` ADD CONSTRAINT `activity_log_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `activity_log` ADD CONSTRAINT `activity_log_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `audit_runs_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `audit_runs_triggered_by_users_id_fk` FOREIGN KEY (`triggered_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `contract_rates` ADD CONSTRAINT `contract_rates_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `contract_rates` ADD CONSTRAINT `contract_rates_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `contract_rates` ADD CONSTRAINT `contract_rates_item_id_items_id_fk` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `contracts` ADD CONSTRAINT `contracts_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `contracts` ADD CONSTRAINT `contracts_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `documents` ADD CONSTRAINT `documents_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `documents` ADD CONSTRAINT `documents_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `finding_comments` ADD CONSTRAINT `finding_comments_finding_id_findings_id_fk` FOREIGN KEY (`finding_id`) REFERENCES `findings`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `finding_comments` ADD CONSTRAINT `finding_comments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `findings` ADD CONSTRAINT `findings_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `findings` ADD CONSTRAINT `findings_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `findings` ADD CONSTRAINT `findings_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoice_lines` ADD CONSTRAINT `invoice_lines_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `items_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `po_lines` ADD CONSTRAINT `po_lines_po_id_purchase_orders_id_fk` FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_supplier_id_suppliers_id_fk` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rules` ADD CONSTRAINT `rules_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `suppliers` ADD CONSTRAINT `suppliers_organization_id_organizations_id_fk` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `activity_org_created_idx` ON `activity_log` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `contract_rates_org_supplier_idx` ON `contract_rates` (`organization_id`,`supplier_id`);--> statement-breakpoint
CREATE INDEX `contract_rates_item_idx` ON `contract_rates` (`item_name`);--> statement-breakpoint
CREATE INDEX `contracts_org_supplier_idx` ON `contracts` (`organization_id`,`supplier_id`);--> statement-breakpoint
CREATE INDEX `documents_org_status_idx` ON `documents` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `documents_hash_idx` ON `documents` (`file_hash`);--> statement-breakpoint
CREATE INDEX `findings_org_status_severity_idx` ON `findings` (`organization_id`,`status`,`severity`);--> statement-breakpoint
CREATE INDEX `findings_org_type_idx` ON `findings` (`organization_id`,`type`);--> statement-breakpoint
CREATE INDEX `findings_invoice_idx` ON `findings` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `findings_org_supplier_idx` ON `findings` (`organization_id`,`supplier_id`);--> statement-breakpoint
CREATE INDEX `invoice_lines_invoice_idx` ON `invoice_lines` (`invoice_id`);--> statement-breakpoint
CREATE INDEX `invoices_org_status_date_idx` ON `invoices` (`organization_id`,`status`,`invoice_date`);--> statement-breakpoint
CREATE INDEX `invoices_org_supplier_idx` ON `invoices` (`organization_id`,`supplier_id`);--> statement-breakpoint
CREATE INDEX `suppliers_org_idx` ON `suppliers` (`organization_id`);