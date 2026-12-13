import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  RECORD_UNAVAILABLE_TITLE,
  RecordDecryptionError,
  configureRecordsKey,
  decryptEntryRow,
  decryptRecordText,
  encryptRecordText,
  generateRecordsKey,
  recordTextNeedsReencryption,
  recordsKeyConfigured,
} from "../lib/record-crypto.ts";

// Somente valores sintéticos. Nenhum segredo ou texto real.
const APP_SECRET = "segredo-sintetico-comprido-para-testar-registros";
const CONTEXT = "entries:entry_sintetico:happened";
const KEY_A = generateRecordsKey();
const KEY_B = generateRecordsKey();

test.afterEach(() => configureRecordsKey(undefined));

test("sem a chave própria, tudo continua em enc:v1", async () => {
  configureRecordsKey(undefined);
  assert.equal(recordsKeyConfigured(), false);
  const stored = await encryptRecordText(APP_SECRET, "Texto sintético.", CONTEXT);
  assert.match(stored, /^enc:v1:/u);
  assert.equal(recordTextNeedsReencryption(stored), false);
  assert.equal(recordTextNeedsReencryption("Texto legível sintético."), false);
});

test("com a chave própria, gravação nova sai em enc:v2 e as duas versões abrem", async () => {
  const v1 = await encryptRecordText(APP_SECRET, "Antigo sintético.", CONTEXT);
  configureRecordsKey(KEY_A);
  assert.equal(recordsKeyConfigured(), true);
  const v2 = await encryptRecordText(APP_SECRET, "Novo sintético.", CONTEXT);
  assert.match(v2, /^enc:v2:[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/u);
  assert.equal(v2.includes("sintético"), false);
  const sameTextV2 = await encryptRecordText(APP_SECRET, "Antigo sintético.", CONTEXT);
  assert.equal(sameTextV2.length, v1.length, "v2 ocupa o mesmo espaço que v1 (cabe nos limites da 0009)");
  assert.equal(await decryptRecordText(APP_SECRET, v1, CONTEXT), "Antigo sintético.");
  assert.equal(await decryptRecordText(APP_SECRET, v2, CONTEXT), "Novo sintético.");
});

test("enc:v2 não depende do APP_SECRET, mas depende da chave própria e do contexto", async () => {
  configureRecordsKey(KEY_A);
  const v2 = await encryptRecordText(APP_SECRET, "Texto sintético.", CONTEXT);
  assert.equal(await decryptRecordText("outro-app-secret-sintetico-bem-comprido", v2, CONTEXT), "Texto sintético.");
  await assert.rejects(decryptRecordText(APP_SECRET, v2, "entries:outro:happened"), RecordDecryptionError);
  configureRecordsKey(KEY_B);
  await assert.rejects(decryptRecordText(APP_SECRET, v2, CONTEXT), RecordDecryptionError);
  configureRecordsKey(undefined);
  await assert.rejects(decryptRecordText(APP_SECRET, v2, CONTEXT), RecordDecryptionError);
});

test("registro em enc:v2 sem a chave vira aviso honesto, sem expor a cifra", async () => {
  configureRecordsKey(KEY_A);
  const row = {
    id: "entry_sintetico",
    title: await encryptRecordText(APP_SECRET, "Título sintético", "entries:entry_sintetico:title"),
    happened: await encryptRecordText(APP_SECRET, "Situação sintética", "entries:entry_sintetico:happened"),
  };
  configureRecordsKey(undefined);
  const shown = await decryptEntryRow(APP_SECRET, row);
  assert.equal(shown.content_unavailable, true);
  assert.equal(shown.title, RECORD_UNAVAILABLE_TITLE);
  assert.equal(JSON.stringify(shown).includes("enc:v2:"), false);
});

test("o que precisa de recifragem: texto legível e enc:v1, nunca enc:v2 nem vazio", async () => {
  const v1 = await encryptRecordText(APP_SECRET, "Antigo sintético.", CONTEXT);
  configureRecordsKey(KEY_A);
  const v2 = await encryptRecordText(APP_SECRET, "Novo sintético.", CONTEXT);
  assert.equal(recordTextNeedsReencryption(v1), true);
  assert.equal(recordTextNeedsReencryption("Legível sintético."), true);
  assert.equal(recordTextNeedsReencryption(v2), false);
  assert.equal(recordTextNeedsReencryption(""), false);
  assert.equal(recordTextNeedsReencryption(null), false);
});

test("chave inválida é recusada sem aparecer na mensagem", () => {
  // Espaço ou quebra de linha só no fim é ignorado (ver o teste do pino).
  for (const bad of ["curta", "a".repeat(20), `${KEY_A.slice(0, 30)}`, `${KEY_A}=`, `${KEY_A.slice(0, 20)} ${KEY_A.slice(20)}`]) {
    assert.throws(() => configureRecordsKey(bad), (error) => {
      assert.match(error.message, /RECORDS_ENCRYPTION_KEY inválida/u);
      assert.equal(error.message.includes(bad.trim() || "\u0000"), false);
      return true;
    });
  }
  assert.equal(generateRecordsKey().length, 43);
  assert.notEqual(generateRecordsKey(), generateRecordsKey());
});

test("o ambiente configura a chave em getPortalEnv e o gerador não grava nada", async () => {
  const runtime = await readFile(new URL("../db/runtime.ts", import.meta.url), "utf8");
  assert.match(runtime, /RECORDS_ENCRYPTION_KEY\?: string/u);
  assert.match(runtime, /configureRecordsKey\(portalEnv\.RECORDS_ENCRYPTION_KEY, portalEnv\.RECORDS_KEY_FINGERPRINT\)/u);
  const fingerprint = await readFile(new URL("../scripts/records-key-fingerprint.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(fingerprint, /writeFile|appendFile|fetch\(|console\.log/u);
  const script = await readFile(new URL("../scripts/generate-records-key.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(script, /writeFile|appendFile|fetch\(|console\.log/u);
});

test("tela: o botão da troca só aparece com a chave configurada e algo por passar", async () => {
  const component = await readFile(new URL("../app/ProfessionalRecordReencryption.tsx", import.meta.url), "utf8");
  assert.match(component, /if \(!feedback && \(!status\?\.configured \|\| status\.remaining === 0\)\) return null;/u);
  assert.match(component, /autoComplete="one-time-code"/u);
  assert.match(component, /"\/professional\/maintenance\/record-reencryption",\n\s+\{ method: "POST", body: JSON\.stringify\(\{ totp \}\) \},\n\s+csrf,/u);
  const app = await readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8");
  assert.match(app, /role === "therapist" \? <ProfessionalRecordReencryption csrf=\{csrf\} \/> : null/u);
  const route = await readFile(new URL("../app/api/portal/[...segments]/route.ts", import.meta.url), "utf8");
  const post = route.slice(route.indexOf('if (path === "/professional/maintenance/record-reencryption") {\n    // Troca'));
  for (const guard of [/requireSession\(request, "therapist"\)/u, /requireCsrf\(request, session\)/u,
    /consumeActiveTherapistTotpCounter/u, /if \(!recordsKeyConfigured\(\)\)/u]) {
    assert.match(post.slice(0, 2000), guard);
  }
});

test("pino da impressão digital: só a chave que confere é usada", async () => {
  const { recordsKeyFingerprint } = await import("../lib/record-crypto.ts");
  const pinA = await recordsKeyFingerprint(KEY_A);
  assert.match(pinA, /^[0-9A-F]{4}-[0-9A-F]{4}$/u);
  assert.equal(pinA.includes(KEY_A.slice(0, 4)), false);

  // Chave certa com o pino: grava em enc:v2 e abre. Quebra de linha no fim é ignorada.
  configureRecordsKey(`${KEY_A}\n`, pinA.toLowerCase());
  const stored = await encryptRecordText(APP_SECRET, "Texto sintético.", CONTEXT);
  assert.match(stored, /^enc:v2:/u);
  assert.equal(await decryptRecordText(APP_SECRET, stored, CONTEXT), "Texto sintético.");

  // Chave trocada por engano: gravar falha (nada é gravado com ela) e o que
  // está em enc:v2 aparece como "não pôde ser aberto", sem ser apagado.
  configureRecordsKey(KEY_B, pinA);
  assert.equal(recordsKeyConfigured(), true);
  await assert.rejects(
    encryptRecordText(APP_SECRET, "Outro texto sintético.", CONTEXT),
    (error) => /não confere/u.test(error.message) && !error.message.includes(KEY_B),
  );
  await assert.rejects(decryptRecordText(APP_SECRET, stored, CONTEXT), RecordDecryptionError);

  // Voltando à chave certa, o texto abre de novo.
  configureRecordsKey(KEY_A, pinA);
  assert.equal(await decryptRecordText(APP_SECRET, stored, CONTEXT), "Texto sintético.");
});
