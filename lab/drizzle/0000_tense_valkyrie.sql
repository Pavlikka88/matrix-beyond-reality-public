CREATE TABLE `timeline` (
	`rev` integer PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`t` integer NOT NULL,
	`utc` integer NOT NULL,
	`body` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `universe` (
	`id` integer PRIMARY KEY NOT NULL,
	`rev` integer NOT NULL,
	`body` text NOT NULL
);
