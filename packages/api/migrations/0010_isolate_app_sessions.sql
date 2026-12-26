CREATE TABLE `app_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`redirect_uri` text NOT NULL,
	`state` text NOT NULL,
	`challenge` text NOT NULL,
	`parent_id` text,
	`code_id` text,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `grant_challenge_idx` ON `app_grants` (`challenge`);--> statement-breakpoint
CREATE UNIQUE INDEX `grant_code_idx` ON `app_grants` (`code_id`);--> statement-breakpoint
CREATE INDEX `grant_parent_idx` ON `app_grants` (`parent_id`);--> statement-breakpoint
CREATE INDEX `grant_expiry_idx` ON `app_grants` (`expires_at`);--> statement-breakpoint
CREATE TABLE `app_sessions` (
	`challenge` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`parent_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `app_challenge_idx` ON `app_sessions` (`challenge`);--> statement-breakpoint
CREATE UNIQUE INDEX `app_parent_client_idx` ON `app_sessions` (`parent_id`,`client_id`);--> statement-breakpoint
CREATE INDEX `app_expiry_idx` ON `app_sessions` (`expires_at`);--> statement-breakpoint
ALTER TABLE `sessions` ADD `kind` text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `legacy_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_legacy_idx` ON `sessions` (`legacy_id`);