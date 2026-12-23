CREATE TABLE `movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`material_id` integer NOT NULL,
	`employee_id` integer NOT NULL,
	`type` text NOT NULL,
	`quantity` integer NOT NULL,
	`comment` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "movements_type_check" CHECK("movements"."type" IN ('receipt', 'withdrawal')),
	CONSTRAINT "movements_quantity_check" CHECK("movements"."quantity" > 0)
);
--> statement-breakpoint
CREATE INDEX `movements_material_id_index` ON `movements` (`material_id`);