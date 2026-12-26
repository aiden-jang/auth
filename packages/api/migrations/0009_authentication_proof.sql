CREATE TABLE `google_transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`purpose` text NOT NULL,
	`user_id` text,
	`session_id` text,
	`nonce` text NOT NULL,
	`destination` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `google_expiry_idx` ON `google_transactions` (`expires_at`);--> statement-breakpoint
ALTER TABLE `sessions` ADD `proof_method` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `user_verified` integer;--> statement-breakpoint
ALTER TABLE `webauthn_challenges` ADD `purpose` text;--> statement-breakpoint
ALTER TABLE `webauthn_challenges` ADD `session_id` text;