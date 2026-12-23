CREATE TABLE `materials` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sku` text NOT NULL,
	`name` text NOT NULL,
	`unit` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "materials_unit_check" CHECK("materials"."unit" IN ('pcs', 'kg', 'g', 'l', 'ml', 'm', 'cm'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `materials_sku_unique` ON `materials` (`sku`);