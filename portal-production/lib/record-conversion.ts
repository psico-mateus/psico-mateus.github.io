/**
 * Conversão única dos textos antigos para o formato cifrado (etapa 2,
 * dezembro de 2026).
 *
 * - Roda dentro do Worker legado (`registros`), o único com o APP_SECRET.
 *   Nada sai do Worker: nem texto legível, nem segredo.
 * - Idempotente: só toca valores sem o prefixo "enc:v1:". Rodar de novo
 *   não muda nada que já foi convertido.
 * - Lotes pequenos. Cada linha é regravada com compare-and-set: se o
 *   paciente mudou a linha depois da leitura, ela fica para a próxima rodada.
 * - Não muda `updated_at`, `revision`, `generation`, `shared_at`, `read_at`
 *   nem a ordem de nada. Em `entry_thought_reviews`, o gatilho de 0006 é
 *   neutralizado na mesma transação: `entries.updated_at` volta ao valor lido.
 * - Só devolve e registra contagens. Nunca texto, cifra ou chave.
 *
 * Depois de usada (todas as contagens "restantes" em zero), a rota que chama
 * este módulo pode ser removida numa publicação seguinte. Ver CONTINUIDADE.md.
 */
import type { PortalEnv } from "@/db/runtime";
import {
  ENTRY_TEXT_FIELDS,
  NOTICE_TEXT_FIELDS,
  RECORD_CIPHER_PREFIX,
  THOUGHT_REVIEW_TEXT_FIELDS,
  encryptRecordText,
  entryFieldContext,
  isEncryptedRecordText,
  mapDraftFieldContext,
  mapShareContext,
  noticeFieldContext,
  thoughtReviewFieldContext,
} from "./record-crypto.ts";

type ConversionDatabase = PortalEnv["DB"];
type Statement = ReturnType<ConversionDatabase["prepare"]>;

export const CONVERSION_TABLES = [
  "entries",
  "entry_thought_reviews",
  "patient_map_draft_fields",
  "patient_map_shares",
  "patient_notices",
] as const;
export type ConversionTable = (typeof CONVERSION_TABLES)[number];
export type ConversionCounts = Record<ConversionTable, number>;

export const CONVERSION_BATCH_SIZE = 25;
export const CONVERSION_MAX_ROWS_PER_TABLE = 400;

/** Condição SQL "este valor ainda é texto legível (e não vazio)". */
function plain(column: string): string {
  return `(${column} IS NOT NULL AND ${column} <> '' AND substr(${column}, 1, ${RECORD_CIPHER_PREFIX.length}) <> '${RECORD_CIPHER_PREFIX}')`;
}

const pendingWhere: Record<ConversionTable, string> = {
  entries: `(${ENTRY_TEXT_FIELDS.map(plain).join(" OR ")})`,
  entry_thought_reviews: `(${THOUGHT_REVIEW_TEXT_FIELDS.map(plain).join(" OR ")})`,
  patient_map_draft_fields: `field_type <> 'state' AND ${plain("value")}`,
  patient_map_shares: plain("snapshot"),
  patient_notices: `deleted_at IS NULL AND (${NOTICE_TEXT_FIELDS.map(plain).join(" OR ")})`,
};

function emptyCounts(): ConversionCounts {
  return {
    entries: 0,
    entry_thought_reviews: 0,
    patient_map_draft_fields: 0,
    patient_map_shares: 0,
    patient_notices: 0,
  };
}

async function encryptIfPlain(appSecret: string, value: string, context: string) {
  return isEncryptedRecordText(value) ? value : encryptRecordText(appSecret, value, context);
}

/**
 * A migração 0009 alarga os CHECK para caber a cifra. Sem ela, a conversão
 * falharia no meio. Confere pelo texto da tabela, sem ler nenhuma linha.
 */
export async function recordCipherLimitsApplied(database: ConversionDatabase): Promise<boolean> {
  const rows = await database
    .prepare(
      `SELECT name, sql FROM sqlite_schema
       WHERE type = 'table'
         AND name IN ('entry_thought_reviews', 'patient_notices', 'patient_map_draft_fields', 'patient_map_shares')`,
    )
    .all<{ name: string; sql: string }>();
  const expected: Record<string, string> = {
    entry_thought_reviews: "BETWEEN 1 AND 8192",
    patient_notices: "BETWEEN 1 AND 8192",
    patient_map_draft_fields: "<= 8192",
    patient_map_shares: "BETWEEN 2 AND 131072",
  };
  return (
    rows.results.length === 4 &&
    rows.results.every((row) => row.sql.includes(expected[row.name] ?? "\u0000"))
  );
}

export async function countPendingRecords(database: ConversionDatabase): Promise<ConversionCounts> {
  const results = await database.batch(
    CONVERSION_TABLES.map((table) =>
      database.prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE ${pendingWhere[table]}`),
    ),
  );
  const counts = emptyCounts();
  CONVERSION_TABLES.forEach((table, index) => {
    counts[table] = Number((results[index].results[0] as { total: number }).total);
  });
  return counts;
}

type EntryRow = { id: string } & Record<(typeof ENTRY_TEXT_FIELDS)[number], string>;
type ReviewRow = { entry_id: string; revision: number; entry_updated_at: string } & Record<
  (typeof THOUGHT_REVIEW_TEXT_FIELDS)[number],
  string
>;
type DraftRow = {
  patient_id: string;
  content_version: string;
  field_type: string;
  field_id: string;
  generation: number;
  revision: number;
  value: string;
};
type ShareRow = { patient_id: string; map_id: string; shared_at: string; snapshot: string };
type NoticeRow = { id: string; title: string; body: string };

async function entryStatements(database: ConversionDatabase, appSecret: string, rows: EntryRow[]) {
  const statements: Statement[] = [];
  for (const row of rows) {
    const values: string[] = [];
    for (const field of ENTRY_TEXT_FIELDS) {
      values.push(await encryptIfPlain(appSecret, row[field], entryFieldContext(row.id, field)));
    }
    // Só regrava se nada mudou desde a leitura. `updated_at` fica intacto.
    statements.push(
      database
        .prepare(
          `UPDATE entries SET ${ENTRY_TEXT_FIELDS.map((field) => `${field} = ?`).join(", ")}
           WHERE id = ? AND ${ENTRY_TEXT_FIELDS.map((field) => `${field} = ?`).join(" AND ")}`,
        )
        .bind(...values, row.id, ...ENTRY_TEXT_FIELDS.map((field) => row[field])),
    );
  }
  return statements;
}

async function reviewStatements(database: ConversionDatabase, appSecret: string, rows: ReviewRow[]) {
  const statements: Statement[] = [];
  for (const row of rows) {
    const values: string[] = [];
    for (const field of THOUGHT_REVIEW_TEXT_FIELDS) {
      values.push(
        await encryptIfPlain(appSecret, row[field], thoughtReviewFieldContext(row.entry_id, field)),
      );
    }
    statements.push(
      database
        .prepare(
          `UPDATE entry_thought_reviews
           SET ${THOUGHT_REVIEW_TEXT_FIELDS.map((field) => `${field} = ?`).join(", ")}
           WHERE entry_id = ? AND revision = ?
             AND ${THOUGHT_REVIEW_TEXT_FIELDS.map((field) => `${field} = ?`).join(" AND ")}
             AND (SELECT updated_at FROM entries WHERE entries.id = entry_thought_reviews.entry_id) = ?`,
        )
        .bind(
          ...values,
          row.entry_id,
          row.revision,
          ...THOUGHT_REVIEW_TEXT_FIELDS.map((field) => row[field]),
          row.entry_updated_at,
        ),
      // O gatilho AFTER UPDATE de 0006 pode ter adiantado entries.updated_at.
      // Na mesma transação, e só se a linha acima mudou, volta ao valor lido.
      database
        .prepare(`UPDATE entries SET updated_at = ? WHERE id = ? AND changes() = 1`)
        .bind(row.entry_updated_at, row.entry_id),
    );
  }
  return statements;
}

async function draftStatements(database: ConversionDatabase, appSecret: string, rows: DraftRow[]) {
  const statements: Statement[] = [];
  for (const row of rows) {
    const value = await encryptRecordText(
      appSecret,
      row.value,
      mapDraftFieldContext(row.patient_id, row.content_version, row.field_type, row.field_id),
    );
    statements.push(
      database
        .prepare(
          `UPDATE patient_map_draft_fields SET value = ?
           WHERE patient_id = ? AND content_version = ? AND field_type = ? AND field_id = ?
             AND generation = ? AND revision = ? AND value = ?`,
        )
        .bind(
          value,
          row.patient_id,
          row.content_version,
          row.field_type,
          row.field_id,
          row.generation,
          row.revision,
          row.value,
        ),
    );
  }
  return statements;
}

async function shareStatements(database: ConversionDatabase, appSecret: string, rows: ShareRow[]) {
  const statements: Statement[] = [];
  for (const row of rows) {
    const snapshot = await encryptRecordText(
      appSecret,
      row.snapshot,
      mapShareContext(row.patient_id, row.map_id),
    );
    statements.push(
      database
        .prepare(
          `UPDATE patient_map_shares SET snapshot = ?
           WHERE patient_id = ? AND map_id = ? AND shared_at = ? AND snapshot = ?`,
        )
        .bind(snapshot, row.patient_id, row.map_id, row.shared_at, row.snapshot),
    );
  }
  return statements;
}

async function noticeStatements(database: ConversionDatabase, appSecret: string, rows: NoticeRow[]) {
  const statements: Statement[] = [];
  for (const row of rows) {
    const title = await encryptIfPlain(appSecret, row.title, noticeFieldContext(row.id, "title"));
    const body = await encryptIfPlain(appSecret, row.body, noticeFieldContext(row.id, "body"));
    statements.push(
      database
        .prepare(
          `UPDATE patient_notices SET title = ?, body = ?
           WHERE id = ? AND deleted_at IS NULL AND title = ? AND body = ?`,
        )
        .bind(title, body, row.id, row.title, row.body),
    );
  }
  return statements;
}

const selectPending: Record<ConversionTable, string> = {
  entries: `SELECT id, ${ENTRY_TEXT_FIELDS.join(", ")} FROM entries WHERE ${pendingWhere.entries} ORDER BY id LIMIT ?`,
  entry_thought_reviews: `SELECT entry_thought_reviews.entry_id, entry_thought_reviews.revision,
      ${THOUGHT_REVIEW_TEXT_FIELDS.map((field) => `entry_thought_reviews.${field}`).join(", ")},
      entries.updated_at AS entry_updated_at
    FROM entry_thought_reviews JOIN entries ON entries.id = entry_thought_reviews.entry_id
    WHERE ${THOUGHT_REVIEW_TEXT_FIELDS.map((field) => plain(`entry_thought_reviews.${field}`)).join(" OR ")}
    ORDER BY entry_thought_reviews.entry_id LIMIT ?`,
  patient_map_draft_fields: `SELECT patient_id, content_version, field_type, field_id, generation, revision, value
    FROM patient_map_draft_fields WHERE ${pendingWhere.patient_map_draft_fields}
    ORDER BY patient_id, content_version, field_type, field_id LIMIT ?`,
  patient_map_shares: `SELECT patient_id, map_id, shared_at, snapshot FROM patient_map_shares
    WHERE ${pendingWhere.patient_map_shares} ORDER BY patient_id, map_id LIMIT ?`,
  patient_notices: `SELECT id, title, body FROM patient_notices
    WHERE ${pendingWhere.patient_notices} ORDER BY id LIMIT ?`,
};

async function statementsFor(
  table: ConversionTable,
  database: ConversionDatabase,
  appSecret: string,
  rows: unknown[],
): Promise<Statement[]> {
  if (table === "entries") return entryStatements(database, appSecret, rows as EntryRow[]);
  if (table === "entry_thought_reviews") return reviewStatements(database, appSecret, rows as ReviewRow[]);
  if (table === "patient_map_draft_fields") return draftStatements(database, appSecret, rows as DraftRow[]);
  if (table === "patient_map_shares") return shareStatements(database, appSecret, rows as ShareRow[]);
  return noticeStatements(database, appSecret, rows as NoticeRow[]);
}

/**
 * Converte até `maxRowsPerTable` linhas de cada tabela, em lotes de
 * `batchSize`. Para uma tabela assim que uma rodada não converte nada
 * (linhas alteradas no meio ficam para a próxima chamada).
 */
export async function convertLegacyRecords(
  database: ConversionDatabase,
  appSecret: string,
  {
    batchSize = CONVERSION_BATCH_SIZE,
    maxRowsPerTable = CONVERSION_MAX_ROWS_PER_TABLE,
  }: { batchSize?: number; maxRowsPerTable?: number } = {},
): Promise<{ converted: ConversionCounts; remaining: ConversionCounts }> {
  const converted = emptyCounts();
  for (const table of CONVERSION_TABLES) {
    while (converted[table] < maxRowsPerTable) {
      const limit = Math.min(batchSize, maxRowsPerTable - converted[table]);
      const { results } = await database.prepare(selectPending[table]).bind(limit).all();
      if (results.length === 0) break;
      const statements = await statementsFor(table, database, appSecret, results);
      const outcome = await database.batch(statements);
      // Nas revisões, cada linha tem dois comandos: conta só o primeiro.
      const step = table === "entry_thought_reviews" ? 2 : 1;
      let changed = 0;
      for (let index = 0; index < outcome.length; index += step) {
        changed += outcome[index].meta.changes ? 1 : 0;
      }
      converted[table] += changed;
      if (changed === 0) break;
    }
  }
  return { converted, remaining: await countPendingRecords(database) };
}
