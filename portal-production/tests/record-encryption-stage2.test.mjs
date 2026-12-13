import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  encryptRecordText,
  entryFieldContext,
  mapDraftFieldContext,
  mapShareContext,
  noticeFieldContext,
  thoughtReviewFieldContext,
} from "../lib/record-crypto.ts";

// Etapa 2 da criptografia: migração 0009. A conversão única dos textos antigos
// rodou em produção em 11/12/2026 (nada sobrou) e foi retirada em 12/12/2026.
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

/** A 0009 está aplicada quando as quatro tabelas têm os limites novos. */
function cipherLimitsApplied(db) {
  const expected = {
    entry_thought_reviews: "BETWEEN 1 AND 8192",
    patient_notices: "BETWEEN 1 AND 8192",
    patient_map_draft_fields: "<= 8192",
    patient_map_shares: "BETWEEN 2 AND 131072",
  };
  const rows = db.prepare(`SELECT name, sql FROM sqlite_schema WHERE type = 'table' AND name IN (${Object.keys(expected).map(() => "?").join(", ")})`)
    .all(...Object.keys(expected));
  return rows.length === 4 && rows.every((row) => row.sql.includes(expected[row.name]));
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
  // A visualização é mais nova que o registro: exercita o ramo do gatilho de
  // 0006 que mexe em entries.updated_at, recriado pela 0009.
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
  assert.equal(cipherLimitsApplied(db), false);

  db.exec(migrations.find(({ name }) => name.startsWith("0009")).sql);

  for (const table of [...rebuilt, "entries"]) assert.deepEqual(rowsOf(db, table), before[table], table);
  assert.deepEqual(triggerSql(db), triggersBefore, "gatilhos idênticos aos de 0006");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  assert.equal(cipherLimitsApplied(db), true);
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

test("telas: item que não abre fica só para leitura; botão e rota de conversão retirados", async () => {
  const [app, dashboard, route] = await Promise.all([
    readFile(new URL("../app/PortalApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/ProfessionalDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/portal/[...segments]/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(app, /entry\.content_unavailable \? null : <button[\s\S]{0,200}openEditRecord/u, "sem Editar em registro que não abre");
  assert.match(app, /entry\.thought_review\?\.content_unavailable \? \(\s*<ThoughtReviewReadOnly/u, "revisão que não abre é só leitura");
  assert.match(dashboard, /share\.content_unavailable \?/u);
  // Rascunho de revisão de um registro (ou revisão) que não abre aparece em
  // "Texto não salvo recuperado", em vez de ficar escondido na aba.
  assert.match(app, /function entryOpensForThoughtReview\(entry: Entry\)[\s\S]{0,160}content_unavailable[\s\S]{0,120}thought_review\?\.content_unavailable/u);
  assert.match(app, /thoughtReviews=\{Object\.entries\(thoughtReviewSnapshots\)\.filter\(\(\[id\]\) => !entries\.some\(entry => entry\.id === id && entryOpensForThoughtReview\(entry\)\)\)/u);
  assert.match(app, /entries\.filter\(entryOpensForThoughtReview\)\.map\(entry => entry\.id\)/u);
  // A conversão já foi feita: nem o botão nem a rota existem mais.
  assert.doesNotMatch(app, /ProfessionalRecordEncryption|Proteger textos antigos/u);
  assert.doesNotMatch(route, /maintenance\/record-encryption|convertLegacyRecords|record-conversion/u);
  await assert.rejects(readFile(new URL("../app/ProfessionalRecordEncryption.tsx", import.meta.url)), { code: "ENOENT" });
  await assert.rejects(readFile(new URL("../lib/record-conversion.ts", import.meta.url)), { code: "ENOENT" });
});
