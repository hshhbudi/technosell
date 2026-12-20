CREATE TABLE IF NOT EXISTS `balance_card_batches` (
  `id` int AUTO_INCREMENT NOT NULL,
  `label` varchar(120) NOT NULL,
  `amountCents` int NOT NULL,
  `quantity` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `balance_card_batches_pk` PRIMARY KEY (`id`)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `balance_cards` (
  `id` int AUTO_INCREMENT NOT NULL,
  `codeHash` varchar(64) NOT NULL,
  `last4` varchar(4) NOT NULL,
  `amountCents` int NOT NULL,
  `status` enum('active','redeemed','cancelled') NOT NULL DEFAULT 'active',
  `batchId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `redeemedByCustomerId` int NULL,
  `redeemedAt` timestamp NULL,
  `cancelledAt` timestamp NULL,
  CONSTRAINT `balance_cards_pk` PRIMARY KEY (`id`),
  CONSTRAINT `balance_cards_codeHash_unique` UNIQUE (`codeHash`),
  KEY `balance_cards_status_idx` (`status`),
  KEY `balance_cards_batch_idx` (`batchId`),
  KEY `balance_cards_last4_idx` (`last4`)
);
