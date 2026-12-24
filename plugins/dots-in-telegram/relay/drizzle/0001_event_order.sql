DROP INDEX `event_context`;--> statement-breakpoint
ALTER TABLE `events` ADD `edit_time` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `events` ADD `update_no` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `event_context` ON `events` (`scope`,`chat`,`topic`,`msg`,`edit_time`,`update_no`,`seq`);