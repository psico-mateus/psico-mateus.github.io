// Gera a chave própria dos registros (RECORDS_ENCRYPTION_KEY).
//
// Uso, só no dia da troca e com o Matt presente:
//   node scripts/generate-records-key.mjs
//
// A chave aparece uma única vez nesta tela. O Matt guarda uma cópia fora do
// sistema (no app Senhas do iPhone, por exemplo) ANTES de ela ir ao
// Cloudflare como segredo. Não colar em chat, arquivo, commit ou log.
import { randomBytes } from "node:crypto";

const key = randomBytes(32).toString("base64url");
process.stdout.write(`${key}\n`);
