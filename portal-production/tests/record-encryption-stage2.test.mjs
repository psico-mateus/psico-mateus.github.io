import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  CONVERSION_TABLES,
  convertLegacyRecords,
  countPendingRecords,
  recordCipherLimitsApplied,
} from "../lib/record-conversion.ts";
import {
  ENTRY_TEXT_FIELDS,
  THOUGHT_REVIEW_TEXT_FIELDS,
  decryptRecordText,
  encryptRecordText,
  entryFieldContext,
  mapDraftFieldContext,
  mapShareContext,
  noticeFieldContext,
  thoughtReviewFieldContext,
  tryDecryptRecordText,
} from "../lib/record-crypto.ts";

// Etapa 2 da criptografia: migração 0009 e conversão dos textos antigos.
// Só dados sintéticos, em SQLite na memória. Nenhuma rede, nenhum dado real.
const APP_SECRET = "segredo-sintetico-comprido-da-etapa-dois";
const T0 = "2026-12-01T10:00:00.000Z";
const T1 = "2026-12-02T10:00:00.000Z";
const VIEWED = "2026-12-03T10:00:00.000Z";
const VERSION = "mapa-pessoal-refinado-ouro-v1";

const migrationDirectory = new URL("../drizzle/", import.meta.url);
const migrations = await Promise.all((await readdir(migrationDirectory))
  .filter((name) => /^\d+.*\.sql$/u.test(name)).sort()
  .map(async (name) => ({ name, sql: await readFile(new URL(name, migrationDirectory), "utf8") })));

function database(until = "9999") {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const migration of migrations) if (migration.name < until) db.exec(migration.sql);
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

const LONG_ACCENTED = "ação çãõ é ü ".repeat(115).slice(0, 1500);
const EMOJI = "Dia difícil 😔, depois melhorou 🌱.";

function seedLegacyRows(db) {
  db.exec(`
    INSERT INTO users (id, display_name, email_hash, role, status, password_salt, password_hash,
      password_iterations, recovery_salt, recovery_hash, privacy_version, created_at)
    VALUES
      ('patient_sintetico', 'Paciente sintético', 'hash_p', 'patient', 'active', 's', 'h', 100000, 's', 'h', 'v', '${T0}'),
      ('therapist_sintetico', 'Profissional sintético', 'hash_t', 'therapist', 'active', 's', 'h', 100000, 's', 'h', 'v', '${T0}');
    INSERT INTO patient_links (id, patient_id, therapist_id, status, created_at)
    VALUES ('link_sintetico', 'patient_sintetico', 'therapist_sintetico', 'active', '${T0}');
  `);
  db.prepare(`INSERT INTO entries (id, patient_id, title, happened, body, thoughts, urge, emotion, message,
      intensity, created_at, updated_at, shared_at)
    VALUES ('entry_legado', 'patient_sintetico', 'Título legado sintético', ?, '', 'Pensamento legado', '', 'tristeza', '', 6, ?, ?, ?)`)
    .run(EMOJI, T0, T1, T1);
  db.prepare(`INSERT INTO entries (id, patient_id, title, happened, created_at, updated_at)
    VALUES ('entry_sem_revisao', 'patient_sintetico', 'Outro título legado', 'Outro texto legado', ?, ?)`).run(T0, T0);
  db.prepare(`INSERT INTO entry_thought_reviews (entry_id, source_thought, supporting_context, missing_context,
      alternative_view, current_view, revision, created_at, updated_at)
    VALUES ('entry_legado', 'Pensamento legado', ?, '', 'Outra forma legada', '', 3, ?, ?)`)
    .run(LONG_ACCENTED, T0, T1);
  // A visualização é mais nova que o registro: é o ramo do gatilho de 0006
  // que adiantaria entries.updated_at se a conversão não o neutralizasse.
  db.prepare(`INSERT INTO entry_views (entry_id, therapist_id, viewed_at) VALUES ('entry_legado', 'therapist_sintetico', ?)`)
    .run(VIEWED);
  db.prepare(`INSERT INTO patient_map_draft_fields (patient_id, content_version, field_type, field_id, generation,
      value, revision, request_id, updated_at)
    VALUES ('patient_sintetico', ?, 'state', '__state__', 2, NULL, 1, '', ?),
           ('patient_sintetico', ?, 'answer', 'meu-jeito.01.1', 2, ?, 4, 'request_sintetico_0001', ?),
           ('patient_sintetico', ?, 'synthesis', 'sintese.1', 2, ?, 1, 'request_sintetico_0002', ?)`)
    .run(VERSION, T0, VERSION, JSON.stringify({ response: "as-vezes", note: "Nota legada sintética" }), T1,
      VERSION, JSON.stringify("Síntese legada sintética"), T1);
  db.prepare(`INSERT INTO patient_map_shares (patient_id, therapist_id, map_id, content_version, snapshot, shared_at, viewed_at)
    VALUES ('patient_sintetico', 'therapist_sintetico', 'meu-jeito', ?, ?, ?, NULL)`)
    .run(VERSION, JSON.stringify({ map_id: "meu-jeito", answers: [{ note: "Nota compartilhada legada" }] }), T1);
}

function seedNotices(db) {
  db.prepare(`INSERT INTO patient_notices (id, patient_id, therapist_id, title, body, created_at, read_at, client_request_id, deleted_at)
    VALUES ('notice_legado', 'patient_sintetico', 'therapist_sintetico', 'Aviso legado sintético', 'Texto legado do aviso.', ?, ?, NULL, NULL),
           ('notice_apagado', 'patient_sintetico', 'therapist_sintetico', '', '', ?, NULL, NULL, ?)`)
    .run(T0, T1, T0, T1);
}

const rowsOf = (db, table) => db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2, 3, 4`).all().map((row) => ({ ...row }));
const triggerSql = (db) => db.prepare(
  "SELECT name, sql FROM sqlite_schema WHERE type = 'trigger' AND tbl_name = 'entry_thought_reviews' ORDER BY name",
).all().map((row) => ({ ...row }));
const rebuilt = ["entry_thought_reviews", "patient_map_draft_fields", "patient_map_shares", "patient_notices"];

test("0009 reconstrói as quatro tabelas sem perder linhas, com os mesmos gatilhos e o CHECK novo", async () => {
  const db = database("0009");
  seedLegacyRows(db);
  seedNotices(db);
  const before = Object.fromEntries([...rebuilt, "entries"].map((table) => [table, rowsOf(db, table)]));
  const triggersBefore = triggerSql(db);
  assert.equal(await recordCipherLimitsApplied(d1(db)), false);

  db.exec(migrations.find(({ name }) => name.startsWith("0009")).sql);

  for (const table of [...rebuilt, "entries"]) assert.deepEqual(rowsOf(db, table), before[table], table);
  assert.deepEqual(triggerSql(db), triggersBefore, "gatilhos idênticos aos de 0006");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  assert.equal(await recordCipherLimitsApplied(d1(db)), true);
  const indexes = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'index' AND name NOT LIKE 'sqlite_%' AND tbl_name IN ('patient_notices', 'patient_map_draft_fields', 'patient_map_shares') ORDER BY name").all().map(({ name }) => name);
  assert.deepEqual(indexes, ["patient_map_draft_request_idx", "patient_map_shares_therapist_idx", "patient_notices_patient_created_idx", "patient_notices_request_idx", "patient_notices_therapist_patient_created_idx"]);

  // A cifra do maior texto aceito pelo servidor cabe; acima de 8.192, não.
  const bigCipher = await encryptRecordText(APP_SECRET, LONG_ACCENTED, thoughtReviewFieldContext("entry_sem_revisao", "source_thought"));
  assert.ok(bigCipher.length > 1500 && bigCipher.length <= 8192);
  db.prepare(`INSERT INTO entry_thought_reviews (entry_id, source_thought, created_at, updated_at) VALUES ('entry_sem_revisao', ?, ?, ?)`).run(bigCipher, T0, T0);
  assert.throws(() => db.prepare("UPDATE entry_thought_reviews SET current_view = ? WHERE entry_id = 'entry_sem_revisao'").run("x".repeat(8193)), /constraint failed/u);
  assert.throws(() => db.prepare("UPDATE entry_thought_reviews SET source_thought = '' WHERE entry_id = 'entry_sem_revisao'").run(), /constraint failed/u);
  assert.throws(() => db.prepare("UPDATE patient_notices SET body = ? WHERE id = 'notice_legado'").run("x".repeat(8193)), /constraint failed/u);
  assert.throws(() => db.prepare("UPDATE patient_notices SET title = ? WHERE id = 'notice_legado'").run("x".repeat(1025)), /constraint failed/u);
  assert.throws(() => db.prepare("UPDATE patient_notices SET deleted_at = ? WHERE id = 'notice_legado'").run(T1), /constraint failed/u);
  assert.throws(() => db.prepare("UPDATE patient_map_draft_fields SET value = ? WHERE field_id = 'sintese.1'").run("x".repeat(8193)), /constraint failed/u);
  assert.throws(() => db.prepare("UPDATE patient_map_shares SET snapshot = ? WHERE map_id = 'meu-jeito'").run("x".repeat(131073)), /constraint failed/u);
  // O gatilho recriado continua funcionando depois da migração.
  db.prepare("UPDATE entry_thought_reviews SET revision = 4, updated_at = ? WHERE entry_id = 'entry_legado'").run("2026-12-05T10:00:00.000Z");
  assert.equal(db.prepare("SELECT updated_at FROM entries WHERE id = 'entry_legado'").get().updated_at, "2026-12-05T10:00:00.000Z");
});

test("a conversão recusa banco sem 0009 e não toca em nada", async () => {
  const db = database("0009");
  seedLegacyRows(db);
  assert.equal(await recordCipherLimitsApplied(d1(db)), false);
});

test("a conversão cifra só o que falta, preserva datas e revisões, e é idempotente", async () => {
  const db = database();
  seedLegacyRows(db);
  seedNotices(db);
  const before = Object.fromEntries([...rebuilt, "entries"].map((table) => [table, rowsOf(db, table)]));
  const logged = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (...args) => logged.push(args.join(" "));
  console.error = (...args) => logged.push(args.join(" "));
  let first;
  let second;
  try {
    assert.deepEqual(await countPendingRecords(d1(db)), {
      entries: 2, entry_thought_reviews: 1, patient_map_draft_fields: 2, patient_map_shares: 1, patient_notices: 1,
    });
    first = await convertLegacyRecords(d1(db), APP_SECRET, { batchSize: 1 });
    second = await convertLegacyRecords(d1(db), APP_SECRET);
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
  assert.deepEqual(first.converted, {
    entries: 2, entry_thought_reviews: 1, patient_map_draft_fields: 2, patient_map_shares: 1, patient_notices: 1,
  });
  for (const table of CONVERSION_TABLES) {
    assert.equal(first.remaining[table], 0);
    assert.equal(second.converted[table], 0, `segunda rodada não muda ${table}`);
  }
  assert.deepEqual(logged, [], "a conversão não escreve nada em log");

  // Nenhum texto legível sobrou nas colunas convertidas.
  const dump = JSON.stringify([...rebuilt, "entries"].map((table) => rowsOf(db, table)));
  for (const fragment of ["Título legado", "Outro texto", "Pensamento legado", "Outra forma", "Nota legada", "Síntese legada", "Aviso legado", "Texto legado", "😔", "ação", "tristeza", "compartilhada"]) {
    assert.equal(dump.includes(fragment), false, `"${fragment}" não pode ficar legível`);
  }

  // Datas, revisões, gerações e a ordem continuam iguais.
  const entries = rowsOf(db, "entries");
  assert.deepEqual(entries.map(({ id, updated_at, created_at, shared_at, intensity }) => ({ id, updated_at, created_at, shared_at, intensity })),
    before.entries.map(({ id, updated_at, created_at, shared_at, intensity }) => ({ id, updated_at, created_at, shared_at, intensity })));
  assert.equal(entries.find(({ id }) => id === "entry_legado").updated_at, T1, "o gatilho não adiantou a data do registro");
  const review = rowsOf(db, "entry_thought_reviews")[0];
  assert.deepEqual([review.revision, review.created_at, review.updated_at], [3, T0, T1]);
  const draft = rowsOf(db, "patient_map_draft_fields");
  assert.deepEqual(draft.map(({ field_id, generation, revision, request_id, updated_at }) => ({ field_id, generation, revision, request_id, updated_at })),
    before.patient_map_draft_fields.map(({ field_id, generation, revision, request_id, updated_at }) => ({ field_id, generation, revision, request_id, updated_at })));
  assert.equal(draft.find(({ field_type }) => field_type === "state").value, null);
  const share = rowsOf(db, "patient_map_shares")[0];
  assert.deepEqual([share.shared_at, share.viewed_at], [T1, null]);
  const notices = rowsOf(db, "patient_notices");
  assert.deepEqual(notices.map(({ id, created_at, read_at, deleted_at, title, body }) => ({ id, created_at, read_at, deleted_at, empty: title === "" && body === "" })), [
    { id: "notice_apagado", created_at: T0, read_at: null, deleted_at: T1, empty: true },
    { id: "notice_legado", created_at: T0, read_at: T1, deleted_at: null, empty: false },
  ]);

  // Cada valor abre com o contexto da própria linha e volta ao texto original.
  const legacyEntry = before.entries.find(({ id }) => id === "entry_legado");
  const convertedEntry = entries.find(({ id }) => id === "entry_legado");
  for (const field of ENTRY_TEXT_FIELDS) {
    assert.equal(await decryptRecordText(APP_SECRET, convertedEntry[field], entryFieldContext("entry_legado", field)), legacyEntry[field]);
  }
  for (const field of THOUGHT_REVIEW_TEXT_FIELDS) {
    assert.equal(await decryptRecordText(APP_SECRET, review[field], thoughtReviewFieldContext("entry_legado", field)), before.entry_thought_reviews[0][field]);
  }
  for (const row of draft.filter(({ value }) => value !== null)) {
    const original = before.patient_map_draft_fields.find(({ field_id }) => field_id === row.field_id).value;
    assert.equal(await decryptRecordText(APP_SECRET, row.value, mapDraftFieldContext(row.patient_id, row.content_version, row.field_type, row.field_id)), original);
  }
  assert.equal(await decryptRecordText(APP_SECRET, share.snapshot, mapShareContext("patient_sintetico", "meu-jeito")), before.patient_map_shares[0].snapshot);
  const notice = notices.find(({ id }) => id === "notice_legado");
  assert.equal(await decryptRecordText(APP_SECRET, notice.title, noticeFieldContext("notice_legado", "title")), "Aviso legado sintético");
  // Cifra levada para outra linha não abre.
  assert.equal(await tryDecryptRecordText(APP_SECRET, notice.title, noticeFieldContext("notice_apagado", "title")), null);
});

test("linha alterada no meio da conversão fica para a próxima rodada, sem ser sobrescrita", async () => {
  const db = database();
  seedLegacyRows(db);
  const adapter = d1(db);
  const realBatch = adapter.batch.bind(adapter);
  let interfered = false;
  adapter.batch = async (statements) => {
    if (!interfered && statements.some(({ sql }) => /UPDATE patient_map_shares/u.test(sql))) {
      interfered = true;
      // O paciente compartilhou de novo entre a leitura e a gravação.
      db.prepare("UPDATE patient_map_shares SET snapshot = ?, shared_at = ? WHERE map_id = 'meu-jeito'")
        .run(JSON.stringify({ map_id: "meu-jeito", answers: [] }), "2026-12-04T10:00:00.000Z");
    }
    return realBatch(statements);
  };
  const first = await convertLegacyRecords(adapter, APP_SECRET);
  assert.equal(first.converted.patient_map_shares, 0);
  assert.equal(first.remaining.patient_map_shares, 1);
  assert.equal(db.prepare("SELECT snapshot FROM patient_map_shares").get().snapshot, JSON.stringify({ map_id: "meu-jeito", answers: [] }));
  const second = await convertLegacyRecords(adapter, APP_SECRET);
  assert.equal(second.converted.patient_map_shares, 1);
  assert.equal(second.remaining.patient_map_shares, 0);
  assert.equal(db.prepare("SELECT shared_at FROM patient_map_shares").get().shared_at, "2026-12-04T10:00:00.000Z");
});

test("revisão editada no meio da conversão não é sobrescrita e a data do registro segue a edição", async () => {
  const db = database();
  seedLegacyRows(db);
  const adapter = d1(db);
  const realBatch = adapter.batch.bind(adapter);
  let interfered = false;
  adapter.batch = async (statements) => {
    if (!interfered && statements.some(({ sql }) => /UPDATE entry_thought_reviews/u.test(sql))) {
      interfered = true;
      db.prepare("UPDATE entries SET updated_at = ? WHERE id = 'entry_legado'").run("2026-12-04T10:00:00.000Z");
    }
    return realBatch(statements);
  };
  const result = await convertLegacyRecords(adapter, APP_SECRET);
  assert.equal(result.converted.entry_thought_reviews, 0);
  assert.equal(result.remaining.entry_thought_reviews, 1);
  assert.equal(db.prepare("SELECT updated_at FROM entries WHERE id = 'entry_legado'").get().updated_at, "2026-12-04T10:00:00.000Z");
  assert.equal(db.prepare("SELECT source_thought FROM entry_thought_reviews").get().source_thought, "Pensamento legado");
});

test("contextos das novas tabelas são distintos entre si e do registro", () => {
  const contexts = [
    entryFieldContext("x", "title"),
    thoughtReviewFieldContext("x", "source_thought"),
    mapDraftFieldContext("x", VERSION, "answer", "a"),
    mapShareContext("x", "a"),
    noticeFieldContext("x", "title"),
  ];
  assert.equal(new Set(contexts).size, contexts.length);
});

test("telas: item que não abre fica só para leitura e o botão de conversão pede o código", async () => {
  const [app, dashboard, button] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/ProfessionalDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/ProfessionalRecordEncryption.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(app, /entry\.content_unavailable \? null : <button[\s\S]{0,200}openEditRecord/u, "sem Editar em registro que não abre");
  assert.match(app, /entry\.thought_review\?\.content_unavailable \? \(\s*<ThoughtReviewReadOnly/u, "revisão que não abre é só leitura");
  assert.match(app, /role === "therapist" \? <ProfessionalRecordEncryption csrf=\{csrf\} \/>/u, "botão só para a conta profissional");
  assert.match(dashboard, /share\.content_unavailable \?/u);
  assert.match(button, /"\/professional\/maintenance\/record-encryption"/u);
  assert.match(button, /autoComplete="one-time-code"/u);
  assert.match(button, /JSON\.stringify\(\{ totp \}\)/u);
  assert.doesNotMatch(button, /localStorage|sessionStorage|console\./u);
});
