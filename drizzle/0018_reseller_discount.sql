ALTER TABLE `customer_accounts` ADD `discountPercent` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `originalTotalCents` int;--> statement-breakpoint
ALTER TABLE `orders` ADD `discountPercent` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `discountCents` int DEFAULT 0 NOT NULL;
