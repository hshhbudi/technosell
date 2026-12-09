ALTER TABLE `customer_accounts` ADD COLUMN `referralCode` varchar(24) NULL;
ALTER TABLE `customer_accounts` ADD COLUMN `referredByCustomerId` int NULL;
ALTER TABLE `customer_accounts` ADD COLUMN `lifetimeTopupCents` int NOT NULL DEFAULT 0;
UPDATE `customer_accounts` SET `referralCode` = CONCAT('R', UPPER(SUBSTRING(REPLACE(UUID(), '-', ''), 1, 12))) WHERE `referralCode` IS NULL;
ALTER TABLE `customer_accounts` ADD UNIQUE INDEX `customer_accounts_referralCode_unique` (`referralCode`);

CREATE TABLE `referral_rewards` (
  `id` int AUTO_INCREMENT NOT NULL,
  `referrerCustomerId` int NOT NULL,
  `referredCustomerId` int NOT NULL,
  `qualifyingOrderId` int NOT NULL,
  `rewardCents` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `referral_rewards_pk` PRIMARY KEY (`id`),
  CONSTRAINT `referral_rewards_referred_unique` UNIQUE (`referredCustomerId`),
  CONSTRAINT `referral_rewards_order_unique` UNIQUE (`qualifyingOrderId`)
);

CREATE TABLE `wheel_spins` (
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
);
