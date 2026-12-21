CREATE TABLE IF NOT EXISTS `api_keys` (
  `id` int AUTO_INCREMENT NOT NULL,
  `customerId` int NOT NULL,
  `name` varchar(120) NOT NULL,
  `keyHash` varchar(64) NOT NULL,
  `last4` varchar(4) NOT NULL,
  `status` enum('active','revoked') NOT NULL DEFAULT 'active',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `lastUsedAt` timestamp NULL,
  `revokedAt` timestamp NULL,
  CONSTRAINT `api_keys_pk` PRIMARY KEY (`id`),
  CONSTRAINT `api_keys_keyHash_unique` UNIQUE (`keyHash`),
  KEY `api_keys_customer_idx` (`customerId`),
  KEY `api_keys_status_idx` (`status`)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `api_idempotency_keys` (
  `id` int AUTO_INCREMENT NOT NULL,
  `apiKeyId` int NOT NULL,
  `idempotencyKey` varchar(128) NOT NULL,
  `requestHash` varchar(64) NOT NULL,
  `orderId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `api_idempotency_keys_pk` PRIMARY KEY (`id`),
  CONSTRAINT `api_idem_key_unique` UNIQUE (`apiKeyId`,`idempotencyKey`)
);
