import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

// Troca de nome (preparada em 13/12/2026): a migração 0010 só acrescenta duas
// colunas opcionais, e o código tolera o banco ainda sem ela.
const migrationDirectory = new URL("../drizzle/", import.meta.url);
const migrations = await Promise.all((await readdir(migrationDirectory))
  .filter((name) => /^\d+.*\.sql$/u.test(name)).sort()
  .map(async (name) => ({ name, sql: await readFile(new URL(name, migrationDirectory), "utf8") })));

test("0010 só acrescenta duas colunas opcionais em users e não muda nenhuma linha", async () => {
  const migration = migrations.find(({ name }) => name === "0010_display_name_change.sql");
  assert.ok(migration);
  const statements = migration.sql.split("--> statement-breakpoint")
    .map((part) => part.split("\n").filter((line) => !line.startsWith("--")).join("\n").trim())
    .filter(Boolean);
  assert.deepEqual(statements, [
    "ALTER TABLE `users` ADD `previous_display_name` text;",
    "ALTER TABLE `users` ADD `display_name_changed_at` text;",
  ]);
  const db = new DatabaseSync(":memory:");
  for (const { name, sql } of migrations) if (name < "0010") db.exec(sql);
  db.exec(`INSERT INTO users (id, display_name, email_hash, role, status, password_salt, password_hash,
    password_iterations, recovery_salt, recovery_hash, privacy_version, created_at)
    VALUES ('patient_sintetico', 'Paciente sintético', 'hash_p', 'patient', 'active', 's', 'h', 100000, 's', 'h', 'v', '2026-12-01')`);
  const before = db.prepare("SELECT * FROM users").all().map((row) => ({ ...row }));
  // Sem a 0010, a consulta falha com "no such column": é o caso que a rota tolera.
  assert.throws(() => db.prepare("SELECT previous_display_name FROM users").all(), /no such column/iu);
  db.exec(migration.sql);
  const after = db.prepare("SELECT * FROM users").all().map((row) => ({ ...row }));
  assert.deepEqual(after, before.map((row) => ({ ...row, previous_display_name: null, display_name_changed_at: null })));
});

test("a rota: lista de trocas tolera banco sem a 0010; mudanças exigem papel e CSRF", async () => {
  const route = await readFile(new URL("../app/api/portal/[...segments]/route.ts", import.meta.url), "utf8");
  assert.match(route, /if \(error instanceof Error && \/no such column\/iu\.test\(error\.message\)\) return \{ results: \[\] \};/u);
  const own = route.slice(route.indexOf('if (path === "/account/name") {'));
  assert.match(own.slice(0, 600), /requireSession\(request, "patient"\);\n\s+requireCsrf\(request, session\);/u);
  for (const marker of ['const patientName = path.match(', 'if (nameChangeSeen) {']) {
    const block = route.slice(route.indexOf(marker));
    assert.match(block.slice(0, 600), /requireSession\(request, "therapist"\);\n\s+requireCsrf\(request, session\);/u);
    assert.match(block.slice(0, 900), /linkedPatientForTherapist\(session\.userId,/u);
  }
});
