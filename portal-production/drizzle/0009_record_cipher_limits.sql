-- Etapa 2 da criptografia (dezembro de 2026).
--
-- O SQLite não altera CHECK no lugar. Estas quatro tabelas são reconstruídas
-- só para que o texto cifrado ("enc:v1:...") caiba nelas. Nenhuma coluna muda
-- de nome ou de tipo, nenhuma linha é alterada, e as linhas antigas (texto
-- legível) continuam válidas.
--
-- O limite de quem digita continua no servidor, antes de cifrar:
-- revisões 1.500 por campo, avisos 100/2.000, campo do Meu mapa 4.096 bytes,
-- cópia compartilhada 65.536 bytes. Aqui o CHECK passa a limitar a cifra, que
-- é maior que o texto (até ~4 vezes para texto acentuado).
--
-- Ordem segura para cada tabela: criar a nova, copiar, apagar a antiga,
-- renomear, recriar índices. Os gatilhos de entry_thought_reviews só são
-- recriados depois da cópia: a cópia não pode mexer em entries.updated_at.
-- Nenhuma outra tabela tem chave estrangeira apontando para estas quatro.

DROP TRIGGER IF EXISTS `entry_thought_reviews_touch_entry_after_insert`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `entry_thought_reviews_touch_entry_after_update`;
--> statement-breakpoint
DROP TRIGGER IF EXISTS `entry_thought_reviews_touch_entry_after_delete`;
--> statement-breakpoint
CREATE TABLE `entry_thought_reviews_new` (
	`entry_id` text PRIMARY KEY NOT NULL,
	`source_thought` text NOT NULL,
	`supporting_context` text DEFAULT '' NOT NULL,
	`missing_context` text DEFAULT '' NOT NULL,
	`alternative_view` text DEFAULT '' NOT NULL,
	`current_view` text DEFAULT '' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`entry_id`) REFERENCES `entries`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "entry_thought_reviews_source_thought_check" CHECK(length("source_thought") BETWEEN 1 AND 8192),
	CONSTRAINT "entry_thought_reviews_supporting_context_check" CHECK(length("supporting_context") <= 8192),
	CONSTRAINT "entry_thought_reviews_missing_context_check" CHECK(length("missing_context") <= 8192),
	CONSTRAINT "entry_thought_reviews_alternative_view_check" CHECK(length("alternative_view") <= 8192),
	CONSTRAINT "entry_thought_reviews_current_view_check" CHECK(length("current_view") <= 8192),
	CONSTRAINT "entry_thought_reviews_revision_check" CHECK("revision" >= 1)
);
--> statement-breakpoint
INSERT INTO `entry_thought_reviews_new`
	(`entry_id`, `source_thought`, `supporting_context`, `missing_context`,
	 `alternative_view`, `current_view`, `revision`, `created_at`, `updated_at`)
SELECT `entry_id`, `source_thought`, `supporting_context`, `missing_context`,
	`alternative_view`, `current_view`, `revision`, `created_at`, `updated_at`
FROM `entry_thought_reviews`;
--> statement-breakpoint
DROP TABLE `entry_thought_reviews`;
--> statement-breakpoint
ALTER TABLE `entry_thought_reviews_new` RENAME TO `entry_thought_reviews`;
--> statement-breakpoint
-- Gatilhos recriados idênticos aos de 0006.
CREATE TRIGGER `entry_thought_reviews_touch_entry_after_insert`
AFTER INSERT ON `entry_thought_reviews`
BEGIN
	UPDATE `entries`
	SET `updated_at` = CASE
		WHEN COALESCE(
			(SELECT MAX(`viewed_at`) FROM `entry_views` WHERE `entry_id` = NEW.`entry_id`),
			''
		) >= MAX(`entries`.`updated_at`, NEW.`updated_at`)
		THEN strftime(
			'%Y-%m-%dT%H:%M:%fZ',
			julianday(
				(SELECT MAX(`viewed_at`) FROM `entry_views` WHERE `entry_id` = NEW.`entry_id`)
			) + (1.0 / 86400000.0)
		)
		ELSE MAX(`entries`.`updated_at`, NEW.`updated_at`)
	END
	WHERE `id` = NEW.`entry_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `entry_thought_reviews_touch_entry_after_update`
AFTER UPDATE ON `entry_thought_reviews`
BEGIN
	UPDATE `entries`
	SET `updated_at` = CASE
		WHEN COALESCE(
			(SELECT MAX(`viewed_at`) FROM `entry_views` WHERE `entry_id` = NEW.`entry_id`),
			''
		) >= MAX(`entries`.`updated_at`, NEW.`updated_at`)
		THEN strftime(
			'%Y-%m-%dT%H:%M:%fZ',
			julianday(
				(SELECT MAX(`viewed_at`) FROM `entry_views` WHERE `entry_id` = NEW.`entry_id`)
			) + (1.0 / 86400000.0)
		)
		ELSE MAX(`entries`.`updated_at`, NEW.`updated_at`)
	END
	WHERE `id` = NEW.`entry_id`;
END;
--> statement-breakpoint
CREATE TRIGGER `entry_thought_reviews_touch_entry_after_delete`
AFTER DELETE ON `entry_thought_reviews`
BEGIN
	UPDATE `entries`
	SET `updated_at` = CASE
		WHEN COALESCE(
			(SELECT MAX(`viewed_at`) FROM `entry_views` WHERE `entry_id` = OLD.`entry_id`),
			''
		) >= MAX(
			`entries`.`updated_at`,
			strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		)
		THEN strftime(
			'%Y-%m-%dT%H:%M:%fZ',
			julianday(
				(SELECT MAX(`viewed_at`) FROM `entry_views` WHERE `entry_id` = OLD.`entry_id`)
			) + (1.0 / 86400000.0)
		)
		ELSE MAX(
			`entries`.`updated_at`,
			strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
		)
	END
	WHERE `id` = OLD.`entry_id`;
END;
--> statement-breakpoint
CREATE TABLE `patient_notices_new` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`therapist_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	`read_at` text,
	`client_request_id` text,
	`deleted_at` text,
	FOREIGN KEY (`patient_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`therapist_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "patient_notices_content_check" CHECK(("deleted_at" IS NULL AND length("title") BETWEEN 1 AND 1024 AND length("body") BETWEEN 1 AND 8192) OR ("deleted_at" IS NOT NULL AND "title" = '' AND "body" = '')),
	CONSTRAINT "patient_notices_request_id_check" CHECK("client_request_id" IS NULL OR length("client_request_id") BETWEEN 16 AND 80)
);
--> statement-breakpoint
INSERT INTO `patient_notices_new`
	(`id`, `patient_id`, `therapist_id`, `title`, `body`, `created_at`,
	 `read_at`, `client_request_id`, `deleted_at`)
SELECT `id`, `patient_id`, `therapist_id`, `title`, `body`, `created_at`,
	`read_at`, `client_request_id`, `deleted_at`
FROM `patient_notices`;
--> statement-breakpoint
DROP TABLE `patient_notices`;
--> statement-breakpoint
ALTER TABLE `patient_notices_new` RENAME TO `patient_notices`;
--> statement-breakpoint
CREATE UNIQUE INDEX `patient_notices_request_idx` ON `patient_notices` (`therapist_id`,`patient_id`,`client_request_id`);
--> statement-breakpoint
CREATE INDEX `patient_notices_patient_created_idx` ON `patient_notices` (`patient_id`,`deleted_at`,`created_at`,`id`);
--> statement-breakpoint
CREATE INDEX `patient_notices_therapist_patient_created_idx` ON `patient_notices` (`therapist_id`,`patient_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `patient_map_draft_fields_new` (
	`patient_id` text NOT NULL,
	`content_version` text NOT NULL,
	`field_type` text NOT NULL,
	`field_id` text NOT NULL,
	`generation` integer NOT NULL,
	`value` text,
	`revision` integer DEFAULT 0 NOT NULL,
	`request_id` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`patient_id`, `content_version`, `field_type`, `field_id`),
	FOREIGN KEY (`patient_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "patient_map_draft_field_type_check" CHECK("field_type" IN ('state', 'answer', 'position', 'synthesis')),
	CONSTRAINT "patient_map_draft_content_version_check" CHECK(length("content_version") BETWEEN 1 AND 80),
	CONSTRAINT "patient_map_draft_field_id_check" CHECK(length("field_id") BETWEEN 1 AND 80),
	CONSTRAINT "patient_map_draft_generation_check" CHECK("generation" >= 1),
	CONSTRAINT "patient_map_draft_value_check" CHECK("value" IS NULL OR length("value") <= 8192),
	CONSTRAINT "patient_map_draft_revision_check" CHECK("revision" >= 0),
	CONSTRAINT "patient_map_draft_request_id_check" CHECK(("field_type" = 'state' AND ("request_id" = '' OR length("request_id") BETWEEN 16 AND 80))
        OR ("field_type" <> 'state' AND length("request_id") BETWEEN 16 AND 80)),
	CONSTRAINT "patient_map_draft_state_shape_check" CHECK(("field_type" = 'state' AND "field_id" = '__state__' AND "value" IS NULL)
        OR ("field_type" <> 'state' AND "field_id" <> '__state__'))
);
--> statement-breakpoint
INSERT INTO `patient_map_draft_fields_new`
	(`patient_id`, `content_version`, `field_type`, `field_id`, `generation`,
	 `value`, `revision`, `request_id`, `updated_at`)
SELECT `patient_id`, `content_version`, `field_type`, `field_id`, `generation`,
	`value`, `revision`, `request_id`, `updated_at`
FROM `patient_map_draft_fields`;
--> statement-breakpoint
DROP TABLE `patient_map_draft_fields`;
--> statement-breakpoint
ALTER TABLE `patient_map_draft_fields_new` RENAME TO `patient_map_draft_fields`;
--> statement-breakpoint
CREATE UNIQUE INDEX `patient_map_draft_request_idx` ON `patient_map_draft_fields` (`patient_id`,`content_version`,`generation`,`request_id`) WHERE "patient_map_draft_fields"."request_id" <> '';
--> statement-breakpoint
CREATE TABLE `patient_map_shares_new` (
	`patient_id` text NOT NULL,
	`therapist_id` text NOT NULL,
	`map_id` text NOT NULL,
	`content_version` text NOT NULL,
	`snapshot` text NOT NULL,
	`shared_at` text NOT NULL,
	`viewed_at` text,
	PRIMARY KEY(`patient_id`, `map_id`),
	FOREIGN KEY (`patient_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`therapist_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "patient_map_shares_map_id_check" CHECK(length("map_id") BETWEEN 1 AND 80),
	CONSTRAINT "patient_map_shares_content_version_check" CHECK(length("content_version") BETWEEN 1 AND 80),
	CONSTRAINT "patient_map_shares_snapshot_check" CHECK(length("snapshot") BETWEEN 2 AND 131072)
);
--> statement-breakpoint
INSERT INTO `patient_map_shares_new`
	(`patient_id`, `therapist_id`, `map_id`, `content_version`, `snapshot`,
	 `shared_at`, `viewed_at`)
SELECT `patient_id`, `therapist_id`, `map_id`, `content_version`, `snapshot`,
	`shared_at`, `viewed_at`
FROM `patient_map_shares`;
--> statement-breakpoint
DROP TABLE `patient_map_shares`;
--> statement-breakpoint
ALTER TABLE `patient_map_shares_new` RENAME TO `patient_map_shares`;
--> statement-breakpoint
CREATE INDEX `patient_map_shares_therapist_idx` ON `patient_map_shares` (`therapist_id`,`shared_at`);
