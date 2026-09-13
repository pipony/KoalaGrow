CREATE TABLE `timers` (
	`id` integer PRIMARY KEY NOT NULL,
	`task_id` integer NOT NULL,
	`started_at` text NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade
);
