SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `customer_accounts` ADD COLUMN `referralCode` varchar(24) NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customer_accounts' AND column_name = 'referralCode');--> statement-breakpoint
PREPARE stmt FROM @sql;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `customer_accounts` ADD COLUMN `referredByCustomerId` int NULL', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customer_accounts' AND column_name = 'referredByCustomerId');--> statement-breakpoint
PREPARE stmt FROM @sql;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `customer_accounts` ADD COLUMN `lifetimeTopupCents` int NOT NULL DEFAULT 0', 'SELECT 1') FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customer_accounts' AND column_name = 'lifetimeTopupCents');--> statement-breakpoint
PREPARE stmt FROM @sql;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;--> statement-breakpoint
UPDATE `customer_accounts` SET `referralCode` = CONCAT('R', UPPER(SUBSTRING(REPLACE(UUID(), '-', ''), 1, 12))) WHERE `referralCode` IS NULL;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `referral_rewards` (
  `id` int AUTO_INCREMENT NOT NULL,
  `referrerCustomerId` int NOT NULL,
  `referredCustomerId` int NOT NULL,
  `qualifyingOrderId` int NOT NULL,
  `rewardCents` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `referral_rewards_pk` PRIMARY KEY (`id`),
  CONSTRAINT `referral_rewards_referred_unique` UNIQUE (`referredCustomerId`),
  CONSTRAINT `referral_rewards_order_unique` UNIQUE (`qualifyingOrderId`)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `wheel_spins` (
  `id` int AUTO_INCREMENT NOT NULL,
  `customerId` int NOT NULL,
  `triggerOrderId` int NOT NULL,
  `thresholdNumber` int NOT NULL,
  `discountPercent` int NULL,
  `discountCategory` varchar(24) NULL,
  `status` enum('available','used') NOT NULL DEFAULT 'available',
  `usedOrderId` int NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `spunAt` timestamp NULL,
  CONSTRAINT `wheel_spins_pk` PRIMARY KEY (`id`),
  CONSTRAINT `wheel_customer_threshold_unique` UNIQUE (`customerId`, `thresholdNumber`)
);--> statement-breakpoint
SET @sql = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `customer_accounts` ADD UNIQUE INDEX `customer_accounts_referralCode_unique` (`referralCode`)', 'SELECT 1') FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'customer_accounts' AND index_name = 'customer_accounts_referralCode_unique');--> statement-breakpoint
PREPARE stmt FROM @sql;--> statement-breakpoint
EXECUTE stmt;--> statement-breakpoint
DEALLOCATE PREPARE stmt;
