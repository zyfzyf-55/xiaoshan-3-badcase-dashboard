CREATE TABLE `activities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`issue_id` integer NOT NULL,
	`author` text NOT NULL,
	`action` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`issue_id` integer NOT NULL,
	`author` text NOT NULL,
	`content` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `issues` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`project` text NOT NULL,
	`priority` text NOT NULL,
	`submitter` text NOT NULL,
	`submitted_at` text NOT NULL,
	`assignees` text DEFAULT '[]' NOT NULL,
	`ddl` text,
	`status` text DEFAULT '待认领' NOT NULL,
	`progress` integer DEFAULT 0 NOT NULL,
	`progress_text` text DEFAULT '' NOT NULL,
	`attachments` text DEFAULT '[]' NOT NULL,
	`updated_at` text NOT NULL
);
