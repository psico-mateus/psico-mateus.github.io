// Gera a chave própria dos registros (RECORDS_ENCRYPTION_KEY).
//
// Uso, só no dia da troca e com o Matt presente:
//   node scripts/generate-records-key.mjs
//
// A chave aparece uma única vez nesta tela. O Matt guarda uma cópia fora do
// sistema (no app Senhas do iPhone, por exemplo) ANTES de ela ir ao
// Cloudflare como segredo. Não colar em chat, arquivo, commit ou log.
//
// A segunda linha é a impressão digital (não é segredo): ela vai para
// RECORDS_KEY_FINGERPRINT em wrangler.legacy.jsonc e serve para conferir a
// cópia guardada com scripts/records-key-fingerprint.mjs.
import { createHash, randomBytes } from "node:crypto";

const key = randomBytes(32).toString("base64url");
const hex = createHash("sha256")
  .update(`portal-records:fingerprint:v1:${key}`)
  .digest("hex")
  .slice(0, 8)
  .toUpperCase();
process.stdout.write(`${key}\nImpressão digital: ${hex.slice(0, 4)}-${hex.slice(4)}\n`);
