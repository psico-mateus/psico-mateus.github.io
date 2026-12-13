// Mostra a impressão digital de uma chave própria dos registros, para
// conferir que a cópia guardada pelo Mateus é a mesma configurada no servidor.
//
// Uso: node scripts/records-key-fingerprint.mjs
// e cole a chave quando pedido (ela não fica no histórico do terminal).
// Só a impressão digital aparece. Não colar a chave em chat, arquivo ou log.
import { createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";

const reader = createInterface({ input: process.stdin, output: process.stderr });
const key = (await reader.question("Cole a chave e tecle Enter: ")).trim();
reader.close();
const hex = createHash("sha256")
  .update(`portal-records:fingerprint:v1:${key}`)
  .digest("hex")
  .slice(0, 8)
  .toUpperCase();
process.stdout.write(`Impressão digital: ${hex.slice(0, 4)}-${hex.slice(4)}\n`);
