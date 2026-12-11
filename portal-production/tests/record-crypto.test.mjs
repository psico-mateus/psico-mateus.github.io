import assert from "node:assert/strict";
import test from "node:test";

import { decrypt, encrypt } from "../lib/crypto.ts";
import {
  ENTRY_TEXT_FIELDS,
  RECORD_CIPHER_PREFIX,
  RECORD_UNAVAILABLE_TITLE,
  decryptEntryRow,
  decryptRecordText,
  encryptEntryFields,
  encryptRecordText,
  entryRowIsReadable,
} from "../lib/record-crypto.ts";

// Somente valores sintéticos. Nenhum segredo ou texto real.
const APP_SECRET = "segredo-sintetico-comprido-para-testar-registros";
const OTHER_SECRET = "outro-segredo-sintetico-comprido-para-testar";
const CONTEXT = "entries:entry_sintetico:happened";

test("ida e volta com prefixo de versão e sem o texto visível", async () => {
  const text = "Situação sintética de teste.";
  const stored = await encryptRecordText(APP_SECRET, text, CONTEXT);
  assert.equal(RECORD_CIPHER_PREFIX, "enc:v1:");
  assert.ok(stored.startsWith("enc:v1:"));
  assert.equal(stored.includes("sintética"), false);
  assert.match(stored, /^enc:v1:[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/u);
  assert.equal(await decryptRecordText(APP_SECRET, stored, CONTEXT), text);
});

test("cada gravação usa um IV novo", async () => {
  const first = await encryptRecordText(APP_SECRET, "Mesmo texto sintético.", CONTEXT);
  const second = await encryptRecordText(APP_SECRET, "Mesmo texto sintético.", CONTEXT);
  assert.notEqual(first, second);
});

test("texto antigo sem prefixo passa direto, e vazio continua vazio", async () => {
  const legacy = "Registro antigo sintético, gravado legível.";
  assert.equal(await decryptRecordText(APP_SECRET, legacy, CONTEXT), legacy);
  assert.equal(await encryptRecordText(APP_SECRET, "", CONTEXT), "");
  assert.equal(await decryptRecordText(APP_SECRET, "", CONTEXT), "");
});

test("adulteração, contexto trocado ou segredo diferente são detectados", async () => {
  const stored = await encryptRecordText(APP_SECRET, "Texto sintético protegido.", CONTEXT);
  const [, payload] = stored.split("enc:v1:");
  const [iv, cipher] = payload.split(".");
  const flipped = `${cipher.slice(0, -2)}${cipher.at(-2) === "A" ? "B" : "A"}${cipher.at(-1)}`;
  await assert.rejects(decryptRecordText(APP_SECRET, `enc:v1:${iv}.${flipped}`, CONTEXT));
  await assert.rejects(decryptRecordText(APP_SECRET, "enc:v1:invalido", CONTEXT));
  await assert.rejects(
    decryptRecordText(APP_SECRET, stored, "entries:outro_registro:happened"),
    "o texto cifrado não pode ser movido para outro registro ou campo",
  );
  await assert.rejects(decryptRecordText(OTHER_SECRET, stored, CONTEXT));
  try {
    await decryptRecordText(APP_SECRET, `enc:v1:${iv}.${flipped}`, CONTEXT);
  } catch (error) {
    assert.equal(String(error?.message ?? error).includes("protegido"), false);
  }
});

test("acentos, emoji e texto longo voltam iguais", async () => {
  const text = `Ação, coração e pão 🙂🌧️ — "aspas" \n\nlinha 2 ${"ç".repeat(2_000)}`;
  const stored = await encryptRecordText(APP_SECRET, text, CONTEXT);
  assert.equal(await decryptRecordText(APP_SECRET, stored, CONTEXT), text);
});

test("a chave dos registros é diferente da chave do autenticador", async () => {
  const text = "Texto sintético para comparar chaves.";
  const recordCipher = await encryptRecordText(APP_SECRET, text, CONTEXT);
  await assert.rejects(decrypt(APP_SECRET, recordCipher.slice("enc:v1:".length)));
  const authenticatorCipher = await encrypt(APP_SECRET, text);
  await assert.rejects(
    decryptRecordText(APP_SECRET, `enc:v1:${authenticatorCipher}`, CONTEXT),
  );
});

test("campos do registro são cifrados com vínculo ao registro e lidos de volta", async () => {
  const values = {
    title: "Título sintético",
    happened: "Aconteceu algo sintético.",
    body: "",
    thoughts: "Pensamento sintético.",
    urge: "Vontade sintética.",
    emotion: "Ansiedade / Alívio",
    intensity: 7,
    message: "Mensagem sintética.",
  };
  const stored = await encryptEntryFields(APP_SECRET, "entry_sintetico", values);
  assert.deepEqual(ENTRY_TEXT_FIELDS, [
    "title", "happened", "body", "thoughts", "urge", "emotion", "message",
  ]);
  assert.equal(stored.intensity, 7);
  assert.equal(stored.body, "");
  for (const field of ENTRY_TEXT_FIELDS) {
    if (!values[field]) continue;
    assert.ok(stored[field].startsWith("enc:v1:"), field);
    assert.equal(stored[field].includes("sintétic"), false, field);
  }
  const row = { id: "entry_sintetico", created_at: "2026-12-11T12:00:00.000Z", ...stored };
  assert.equal(await entryRowIsReadable(APP_SECRET, row), true);
  const read = await decryptEntryRow(APP_SECRET, row);
  assert.deepEqual({ ...read, created_at: undefined, id: undefined }, {
    ...values, created_at: undefined, id: undefined,
  });
  assert.equal("content_unavailable" in read, false);

  const moved = { ...row, id: "entry_de_outra_pessoa" };
  assert.equal(await entryRowIsReadable(APP_SECRET, moved), false);
});

test("registro que não decifra vira aviso honesto, sem derrubar os outros", async () => {
  const good = {
    id: "entry_bom",
    ...(await encryptEntryFields(APP_SECRET, "entry_bom", {
      title: "Bom sintético", happened: "Texto bom sintético.", body: "", thoughts: "",
      urge: "", emotion: "", intensity: 0, message: "",
    })),
  };
  const legacy = {
    id: "entry_antigo", title: "Antigo sintético", happened: "Texto antigo sintético.",
    body: "", thoughts: "", urge: "", emotion: "", intensity: 2, message: "",
  };
  const broken = { ...good, id: "entry_quebrado", happened: "enc:v1:AAAA.BBBB" };
  const rows = await Promise.all(
    [good, legacy, broken].map((row) => decryptEntryRow(APP_SECRET, row)),
  );
  assert.equal(rows[0].happened, "Texto bom sintético.");
  assert.equal(rows[1].happened, "Texto antigo sintético.");
  assert.equal(rows[2].content_unavailable, true);
  assert.equal(rows[2].title, RECORD_UNAVAILABLE_TITLE);
  assert.match(rows[2].happened, /não pôde ser aberto/u);
  for (const field of ["body", "thoughts", "urge", "emotion", "message"]) {
    assert.equal(rows[2][field], "", field);
  }
  assert.doesNotMatch(JSON.stringify(rows[2]), /enc:v1:|Bom sintético/u);
});
