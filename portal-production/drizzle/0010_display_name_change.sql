-- Troca de nome pelo paciente (preparada em 13/12/2026; aplicar em janeiro,
-- com o "sim" do Mateus, ANTES de publicar o código que usa estas colunas).
-- Duas colunas novas e opcionais em `users`. Nenhuma linha existente muda.
-- `previous_display_name`: nome que Mateus conhecia antes de o paciente trocar,
-- até ele marcar que viu. `display_name_changed_at`: quando o paciente trocou.
ALTER TABLE `users` ADD `previous_display_name` text;
--> statement-breakpoint
ALTER TABLE `users` ADD `display_name_changed_at` text;
