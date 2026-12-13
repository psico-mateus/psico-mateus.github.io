-- Novo registro sem duplicar quando a resposta se perde (preparada em
-- 13/12/2026; aplicar em janeiro, com o "sim" do Mateus, junto com a 0010 e
-- ANTES de publicar o código que usa esta coluna).
-- Uma coluna opcional em `entries` e um índice único por paciente. Nenhuma
-- linha existente muda: registros antigos ficam com NULL, e NULL não conflita.
ALTER TABLE `entries` ADD `client_request_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `entries_request_idx` ON `entries` (`patient_id`,`client_request_id`);