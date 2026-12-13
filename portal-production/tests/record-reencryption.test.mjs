import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  ENTRY_TEXT_FIELDS,
  THOUGHT_REVIEW_TEXT_FIELDS,
  configureRecordsKey,
  decryptRecordText,
  encryptRecordText,
  entryFieldContext,
  generateRecordsKey,
  mapDraftFieldContext,
  mapShareContext,
  noticeFieldContext,
  thoughtReviewFieldContext,
} from "../lib/record-crypto.ts";
import { CONVERSION_TABLES, countPendingRecords, reencryptRecords } from "../lib/record-reencryption.ts";

// Ensaio local da troca de chave, só com dados inventados e banco em memória
// com todas as migrações do projeto. Nenhum dado real, nenhum banco do ar.
const APP_SECRET = "segredo-sintetico-comprido-para-ensaiar-a-troca";
const OTHER_SECRET = "outro-segredo-sintetico-que-nao-abre-nada-aqui";
const KEY = generateRecordsKey();
const T0 = "2026-12-01T10:00:00.000Z";
const T1 = "2026-12-02T10:00:00.000Z";
const VIEWED = "2026-12-03T10:00:00.000Z";
const VERSION = "mapa-pessoal-refinado-ouro-v1";

const migrationDirectory = new URL("../drizzle/", import.meta.url);
const migrations = await Promise.all((await readdir(migrationDirectory))
  .filter((name) => /^\d+.*\.sql$/u.test(name)).sort()
  .map(async (name) => ({ name, sql: await readFile(new URL(name, migrationDirectory), "utf8") })));

function database() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const migration of migrations) db.exec(migration.sql);
  return db;
}

/** Adaptador mínimo com a mesma forma do D1 (batch atômico). */
function d1(db) {
  return {
    prepare(sql) {
      return {
        sql, values: [],
        bind(...values) { return { ...this, values }; },
        async first() { return db.prepare(sql).get(...this.values) ?? null; },
        async all() { return { results: db.prepare(sql).all(...this.values) }; },
        async run() { return { meta: { changes: Number(db.prepare(sql).run(...this.values).changes) } }; },
      };
    },
    async batch(statements) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map(({ sql, values }) => /^\s*SELECT\b/iu.test(sql)
          ? { results: db.prepare(sql).all(...values), meta: { changes: 0 } }
          : { results: [], meta: { changes: Number(db.prepare(sql).run(...values).changes) } });
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

const EMOJI = "Dia difícil 😔, depois melhorou 🌱.";
const LONG_ACCENTED = "ação çãõ é ü ".repeat(115).slice(0, 1500);
const plain = {
  entry: { title: "Título sintético", happened: EMOJI, body: "", thoughts: "Pensamento sintético", urge: "", emotion: "tristeza", message: "" },
  review: { source_thought: "Pensamento sintético", supporting_context: LONG_ACCENTED, missing_context: "", alternative_view: "Outra forma sintética", current_view: "" },
  answer: JSON.stringify({ response: "as-vezes", note: "Nota sintética" }),
  synthesis: JSON.stringify("Síntese sintética"),
  share: JSON.stringify({ map_id: "meu-jeito", answers: [{ note: "Nota compartilhada sintética" }] }),
  notice: { title: "Aviso sintético", body: "Texto sintético do aviso." },
};
const v1 = (value, context, secret = APP_SECRET) => encryptRecordText(secret, value, context);

/** Banco como estará em janeiro: tudo em enc:v1, mais um legível e um que não abre. */
async function seed(db) {
  configureRecordsKey(undefined);
  db.exec(`
    INSERT INTO users (id, display_name, email_hash, role, status, password_salt, password_hash,
      password_iterations, recovery_salt, recovery_hash, privacy_version, created_at)
    VALUES
      ('patient_sintetico', 'Paciente sintético', 'hash_p', 'patient', 'active', 's', 'h', 100000, 's', 'h', 'v', '${T0}'),
      ('therapist_sintetico', 'Profissional sintético', 'hash_t', 'therapist', 'active', 's', 'h', 100000, 's', 'h', 'v', '${T0}');
    INSERT INTO patient_links (id, patient_id, therapist_id, status, created_at)
    VALUES ('link_sintetico', 'patient_sintetico', 'therapist_sintetico', 'active', '${T0}');
  `);
  const e = {};
  for (const field of ENTRY_TEXT_FIELDS) e[field] = await v1(plain.entry[field], entryFieldContext("entry_v1", field));
  db.prepare(`INSERT INTO entries (id, patient_id, title, happened, body, thoughts, urge, emotion, message,
      intensity, created_at, updated_at, shared_at) VALUES ('entry_v1', 'patient_sintetico', ?, ?, ?, ?, ?, ?, ?, 6, ?, ?, ?)`)
    .run(...ENTRY_TEXT_FIELDS.map((field) => e[field]), T0, T1, T1);
  db.prepare(`INSERT INTO entries (id, patient_id, title, happened, created_at, updated_at)
    VALUES ('entry_legivel', 'patient_sintetico', 'Título legível sintético', 'Texto legível sintético', ?, ?)`).run(T0, T0);
  db.prepare(`INSERT INTO entries (id, patient_id, title, happened, created_at, updated_at)
    VALUES ('entry_nao_abre', 'patient_sintetico', ?, ?, ?, ?)`)
    .run(await v1("Não abre", entryFieldContext("entry_nao_abre", "title"), OTHER_SECRET),
      await v1("Não abre", entryFieldContext("entry_nao_abre", "happened"), OTHER_SECRET), T0, T0);
  const r = {};
  for (const field of THOUGHT_REVIEW_TEXT_FIELDS) r[field] = await v1(plain.review[field], thoughtReviewFieldContext("entry_v1", field));
  db.prepare(`INSERT INTO entry_thought_reviews (entry_id, source_thought, supporting_context, missing_context,
      alternative_view, current_view, revision, created_at, updated_at) VALUES ('entry_v1', ?, ?, ?, ?, ?, 3, ?, ?)`)
    .run(...THOUGHT_REVIEW_TEXT_FIELDS.map((field) => r[field]), T0, T1);
  // O gatilho de 0006 adiantaria entries.updated_at; volta ao valor do cenário.
  db.prepare("UPDATE entries SET updated_at = ? WHERE id = 'entry_v1'").run(T1);
  db.prepare(`INSERT INTO entry_views (entry_id, therapist_id, viewed_at) VALUES ('entry_v1', 'therapist_sintetico', ?)`).run(VIEWED);
  db.prepare(`INSERT INTO patient_map_draft_fields (patient_id, content_version, field_type, field_id, generation,
      value, revision, request_id, updated_at)
    VALUES ('patient_sintetico', ?, 'state', '__state__', 2, NULL, 1, '', ?),
           ('patient_sintetico', ?, 'answer', 'meu-jeito.01.1', 2, ?, 4, 'request_sintetico_0001', ?),
           ('patient_sintetico', ?, 'synthesis', 'sintese.1', 2, ?, 1, 'request_sintetico_0002', ?)`)
    .run(VERSION, T0,
      VERSION, await v1(plain.answer, mapDraftFieldContext("patient_sintetico", VERSION, "answer", "meu-jeito.01.1")), T1,
      VERSION, await v1(plain.synthesis, mapDraftFieldContext("patient_sintetico", VERSION, "synthesis", "sintese.1")), T1);
  db.prepare(`INSERT INTO patient_map_shares (patient_id, therapist_id, map_id, content_version, snapshot, shared_at, viewed_at)
    VALUES ('patient_sintetico', 'therapist_sintetico', 'meu-jeito', ?, ?, ?, NULL)`)
    .run(VERSION, await v1(plain.share, mapShareContext("patient_sintetico", "meu-jeito")), T1);
  db.prepare(`INSERT INTO patient_notices (id, patient_id, therapist_id, title, body, created_at, read_at, client_request_id, deleted_at)
    VALUES ('notice_v1', 'patient_sintetico', 'therapist_sintetico', ?, ?, ?, ?, NULL, NULL),
           ('notice_apagado', 'patient_sintetico', 'therapist_sintetico', '', '', ?, NULL, NULL, ?)`)
    .run(await v1(plain.notice.title, noticeFieldContext("notice_v1", "title")),
      await v1(plain.notice.body, noticeFieldContext("notice_v1", "body")), T0, T1, T0, T1);
}

const rowsOf = (db, table) => db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2, 3, 4`).all().map((row) => ({ ...row }));
const dates = (rows) => rows.map(({ updated_at, created_at, shared_at, read_at, viewed_at, revision, generation }) =>
  ({ updated_at, created_at, shared_at, read_at, viewed_at, revision, generation }));

test.afterEach(() => configureRecordsKey(undefined));

test("sem a chave própria configurada, a recifragem recusa e não toca em nada", async () => {
  const db = database();
  await seed(db);
  const before = CONVERSION_TABLES.map((table) => rowsOf(db, table));
  await assert.rejects(reencryptRecords(d1(db), APP_SECRET), /RECORDS_ENCRYPTION_KEY não configurada/u);
  assert.deepEqual(CONVERSION_TABLES.map((table) => rowsOf(db, table)), before);
});

test("ensaio completo: tudo passa para enc:v2, com datas intactas, sem log, e é idempotente", async () => {
  const db = database();
  await seed(db);
  const before = Object.fromEntries(CONVERSION_TABLES.map((table) => [table, rowsOf(db, table)]));
  configureRecordsKey(KEY);
  assert.deepEqual(await countPendingRecords(d1(db)), {
    entries: 3, entry_thought_reviews: 1, patient_map_draft_fields: 2, patient_map_shares: 1, patient_notices: 1,
  });
  const logged = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (...args) => logged.push(args.join(" "));
  console.error = (...args) => logged.push(args.join(" "));
  let first;
  let second;
  try {
    first = await reencryptRecords(d1(db), APP_SECRET, { batchSize: 1 });
    second = await reencryptRecords(d1(db), APP_SECRET);
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
  assert.deepEqual(logged, [], "a recifragem não escreve nada em log");
  assert.deepEqual(first.converted, {
    entries: 2, entry_thought_reviews: 1, patient_map_draft_fields: 2, patient_map_shares: 1, patient_notices: 1,
  });
  // O registro que já não abria fica como está, contado em "restantes".
  assert.deepEqual(first.remaining, {
    entries: 1, entry_thought_reviews: 0, patient_map_draft_fields: 0, patient_map_shares: 0, patient_notices: 0,
  });
  assert.ok(Object.values(second.converted).every((count) => count === 0), "segunda rodada não muda nada");
  assert.deepEqual(rowsOf(db, "entries").find(({ id }) => id === "entry_nao_abre"),
    before.entries.find(({ id }) => id === "entry_nao_abre"));

  for (const table of CONVERSION_TABLES) {
    assert.deepEqual(dates(rowsOf(db, table)), dates(before[table]), `datas e revisões de ${table}`);
  }
  // Nada legível nem enc:v1 sobrou, exceto o registro que não abre.
  const dump = JSON.stringify(CONVERSION_TABLES.map((table) => rowsOf(db, table)
    .filter((row) => row.id !== "entry_nao_abre")));
  for (const text of ["sintétic", "Nota", "Aviso", "😔", "enc:v1:"]) {
    assert.equal(dump.includes(text), false, `sobrou ${text}`);
  }

  // Tudo abre só com a chave própria: um APP_SECRET diferente não importa.
  const entry = rowsOf(db, "entries").find(({ id }) => id === "entry_v1");
  for (const field of ENTRY_TEXT_FIELDS) {
    if (plain.entry[field] === "") assert.equal(entry[field], "");
    else assert.equal(await decryptRecordText(OTHER_SECRET, entry[field], entryFieldContext("entry_v1", field)), plain.entry[field]);
  }
  const legible = rowsOf(db, "entries").find(({ id }) => id === "entry_legivel");
  assert.equal(await decryptRecordText(OTHER_SECRET, legible.title, entryFieldContext("entry_legivel", "title")), "Título legível sintético");
  const review = rowsOf(db, "entry_thought_reviews")[0];
  for (const field of THOUGHT_REVIEW_TEXT_FIELDS) {
    if (plain.review[field] === "") assert.equal(review[field], "");
    else assert.equal(await decryptRecordText(OTHER_SECRET, review[field], thoughtReviewFieldContext("entry_v1", field)), plain.review[field]);
  }
  const drafts = rowsOf(db, "patient_map_draft_fields");
  assert.equal(drafts.find(({ field_type }) => field_type === "state").value, null);
  const answer = drafts.find(({ field_type }) => field_type === "answer");
  assert.equal(await decryptRecordText(OTHER_SECRET, answer.value,
    mapDraftFieldContext("patient_sintetico", VERSION, "answer", "meu-jeito.01.1")), plain.answer);
  const share = rowsOf(db, "patient_map_shares")[0];
  assert.equal(await decryptRecordText(OTHER_SECRET, share.snapshot, mapShareContext("patient_sintetico", "meu-jeito")), plain.share);
  const notice = rowsOf(db, "patient_notices").find(({ id }) => id === "notice_v1");
  assert.equal(await decryptRecordText(OTHER_SECRET, notice.body, noticeFieldContext("notice_v1", "body")), plain.notice.body);
  const deleted = rowsOf(db, "patient_notices").find(({ id }) => id === "notice_apagado");
  assert.deepEqual([deleted.title, deleted.body], ["", ""]);
});

test("linha alterada no meio da recifragem fica para a próxima rodada, sem ser sobrescrita", async () => {
  const db = database();
  await seed(db);
  configureRecordsKey(KEY);
  const adapter = d1(db);
  const realBatch = adapter.batch.bind(adapter);
  let interfered = false;
  const newer = await encryptRecordText(APP_SECRET, JSON.stringify({ map_id: "meu-jeito", answers: [] }),
    mapShareContext("patient_sintetico", "meu-jeito"));
  adapter.batch = async (statements) => {
    if (!interfered && statements.some(({ sql }) => /UPDATE patient_map_shares/u.test(sql))) {
      interfered = true;
      db.prepare("UPDATE patient_map_shares SET snapshot = ?, shared_at = ? WHERE map_id = 'meu-jeito'")
        .run(newer, "2026-12-04T10:00:00.000Z");
    }
    return realBatch(statements);
  };
  const first = await reencryptRecords(adapter, APP_SECRET);
  assert.equal(first.converted.patient_map_shares, 0);
  assert.equal(db.prepare("SELECT snapshot FROM patient_map_shares").get().snapshot, newer);
  const second = await reencryptRecords(adapter, APP_SECRET);
  assert.equal(second.remaining.patient_map_shares, 0);
  assert.equal(db.prepare("SELECT shared_at FROM patient_map_shares").get().shared_at, "2026-12-04T10:00:00.000Z");
});

test("revisão editada no meio não é sobrescrita e a data do registro segue a edição", async () => {
  const db = database();
  await seed(db);
  configureRecordsKey(KEY);
  const adapter = d1(db);
  const realBatch = adapter.batch.bind(adapter);
  let interfered = false;
  adapter.batch = async (statements) => {
    if (!interfered && statements.some(({ sql }) => /UPDATE entry_thought_reviews/u.test(sql))) {
      interfered = true;
      db.prepare("UPDATE entries SET updated_at = ? WHERE id = 'entry_v1'").run("2026-12-04T10:00:00.000Z");
    }
    return realBatch(statements);
  };
  const result = await reencryptRecords(adapter, APP_SECRET);
  assert.equal(result.converted.entry_thought_reviews, 0);
  assert.equal(result.remaining.entry_thought_reviews, 1);
  assert.equal(db.prepare("SELECT updated_at FROM entries WHERE id = 'entry_v1'").get().updated_at, "2026-12-04T10:00:00.000Z");
});
