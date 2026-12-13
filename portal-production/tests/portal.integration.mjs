import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const baseUrl = process.env.PORTAL_TEST_BASE_URL;
const setupSecret = process.env.PORTAL_TEST_SETUP_SECRET;
const databasePath = process.env.PORTAL_TEST_DB_PATH;

if (!baseUrl || !setupSecret || !databasePath) {
  throw new Error(
    "Defina PORTAL_TEST_BASE_URL, PORTAL_TEST_SETUP_SECRET e PORTAL_TEST_DB_PATH para executar a integração.",
  );
}

const testUrl = new URL(baseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(testUrl.hostname)) {
  throw new Error("A suíte de integração aceita somente um servidor local isolado.");
}

{
  // Política de scripts: cada página HTML traz um nonce novo, e só scripts com
  // esse nonce rodam. Nenhum 'unsafe-inline' em script-src.
  const nonces = [];
  for (const pagePath of ["/", "/privacidade"]) {
    const page = await fetch(new URL(pagePath, baseUrl), { redirect: "manual" });
    assert.equal(page.status, 200, `página ${pagePath}`);
    assert.match(page.headers.get("content-type") ?? "", /text\/html/u);
    const policy = page.headers.get("content-security-policy") ?? "";
    const scriptSource = policy.split(";").map((part) => part.trim()).find((part) => part.startsWith("script-src ")) ?? "";
    assert.doesNotMatch(scriptSource, /unsafe-inline/u, `script-src sem unsafe-inline em ${pagePath}`);
    const nonce = scriptSource.match(/'nonce-([A-Za-z0-9+/=]{16,})'/u)?.[1];
    assert.ok(nonce, `script-src com nonce em ${pagePath}`);
    nonces.push(nonce);
    const html = await page.text();
    const scripts = html.match(/<script\b[^>]*>/giu) ?? [];
    assert.ok(scripts.length > 0, `a página ${pagePath} tem scripts`);
    for (const tag of scripts) {
      assert.ok(tag.includes(` nonce="${nonce}"`), `todo script de ${pagePath} leva o nonce`);
    }
  }
  assert.notEqual(nonces[0], nonces[1], "cada resposta tem um nonce novo");
  const apiPolicy = (await fetch(new URL("/api/portal/config", baseUrl))).headers.get("content-security-policy") ?? "";
  assert.doesNotMatch(apiPolicy, /script-src[^;]*unsafe-inline/u, "respostas da API também sem unsafe-inline em script-src");
}

const synthetic = {
  therapistEmail: "profissional-integracao@example.test",
  therapistPassword: "SenhaProfissional123",
  patientEmailA: "paciente-a@example.test",
  patientEmailB: "paciente-b@example.test",
  patientPasswordA: "SenhaPacienteA123",
  patientPasswordB: "SenhaPacienteB123",
  sharedName: "Pessoa de Teste",
};

function base32Decode(value) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = value.toUpperCase().replace(/[^A-Z2-7]/gu, "");
  let bits = 0;
  let buffer = 0;
  const output = [];
  for (const character of clean) {
    buffer = (buffer << 5) | alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      output.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function totp(secret, timestamp = Date.now()) {
  const counter = Math.floor(timestamp / 30_000);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const signature = createHmac("sha1", base32Decode(secret)).update(message).digest();
  const offset = signature[signature.length - 1] & 15;
  const binary =
    ((signature[offset] & 127) << 24) |
    ((signature[offset + 1] & 255) << 16) |
    ((signature[offset + 2] & 255) << 8) |
    (signature[offset + 3] & 255);
  return String(binary % 1_000_000).padStart(6, "0");
}

function session() {
  return { cookie: "", csrf: "", user: null };
}

async function api(
  path,
  {
    method = "GET",
    body,
    auth,
    includeCsrf = true,
    includeOrigin = true,
    contentType = "application/json",
    clientIp,
  } = {},
) {
  const headers = new Headers();
  if (body !== undefined) headers.set("content-type", contentType);
  if (includeOrigin) headers.set("origin", testUrl.origin);
  if (clientIp) headers.set("cf-connecting-ip", clientIp);
  if (auth?.cookie) headers.set("cookie", auth.cookie);
  if (auth?.csrf && includeCsrf && method !== "GET") {
    headers.set("x-csrf-token", auth.csrf);
  }
  const response = await fetch(new URL(`/api/portal${path}`, testUrl), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const setCookie = response.headers.get("set-cookie");
  if (setCookie && auth) auth.cookie = setCookie.split(";")[0];
  const payload =
    response.status === 204
      ? null
      : await response.json().catch(() => ({ error: "Resposta inválida." }));
  if (auth && payload?.csrf) auth.csrf = payload.csrf;
  if (auth && payload?.user) auth.user = payload.user;
  return { response, payload };
}

function expectStatus(result, status, context) {
  assert.equal(
    result.response.status,
    status,
    `${context}: esperado ${status}, recebido ${result.response.status}`,
  );
}

async function createInvitation(therapist) {
  const result = await api("/invitations", {
    method: "POST",
    body: { valid_days: 7 },
    auth: therapist,
  });
  expectStatus(result, 201, "criação de convite");
  assert.match(result.payload.code, /^[A-Z2-9]{4}(?:-[A-Z2-9]{4}){3}$/u);
  return result.payload;
}

async function expireInvitation(invitationId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  try {
    const result = database
      .prepare("UPDATE invitations SET expires_at = ? WHERE id = ?")
      .run(new Date(Date.now() - 1_000).toISOString(), invitationId);
    assert.equal(result.changes, 1, "o convite sintético deve existir no banco local");
  } finally {
    database.close();
  }
}

async function setAssistedRecoveryExpiration(patientId, expiresAt) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  try {
    const result = database
      .prepare("UPDATE assisted_recovery_grants SET expires_at = ? WHERE user_id = ?")
      .run(expiresAt, patientId);
    assert.equal(result.changes, 1, "a recuperação assistida deve existir no banco local");
  } finally {
    database.close();
  }
}

async function registrationState(invitationId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const count = (query) => database.prepare(query).get().value;
    const invitation = database
      .prepare("SELECT used_at, patient_id FROM invitations WHERE id = ?")
      .get(invitationId);
    return {
      patients: count("SELECT COUNT(*) AS value FROM users WHERE role = 'patient'"),
      links: count("SELECT COUNT(*) AS value FROM patient_links"),
      patientSessions: count(
        `SELECT COUNT(*) AS value
         FROM sessions
         JOIN users ON users.id = sessions.user_id
         WHERE users.role = 'patient'`,
      ),
      registrationAudits: count(
        "SELECT COUNT(*) AS value FROM access_logs WHERE action = 'register'",
      ),
      invitationUsedAt: invitation.used_at,
      invitationPatientId: invitation.patient_id,
    };
  } finally {
    database.close();
  }
}

async function sessionRowCount() {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database.prepare("SELECT COUNT(*) AS total FROM sessions").get().total;
  } finally {
    database.close();
  }
}

async function authWindowKeys() {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare("SELECT key FROM auth_windows ORDER BY key")
      .all()
      .map((row) => row.key);
  } finally {
    database.close();
  }
}

async function accountSecurityState(userId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare(
        `SELECT status, password_salt, password_hash, recovery_salt, recovery_hash,
           (SELECT COUNT(*) FROM sessions WHERE sessions.user_id = users.id) AS session_count
         FROM users WHERE id = ?`,
      )
      .get(userId);
  } finally {
    database.close();
  }
}

async function accountAuditCount(userId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare("SELECT COUNT(*) AS total FROM access_logs WHERE user_id = ?")
      .get(userId).total;
  } finally {
    database.close();
  }
}

async function storedPrivacyVersion(userId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare("SELECT privacy_version FROM users WHERE id = ?")
      .get(userId)?.privacy_version;
  } finally {
    database.close();
  }
}

async function patientMapDraftRowCount(patientId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare(
        "SELECT COUNT(*) AS total FROM patient_map_draft_fields WHERE patient_id = ?",
      )
      .get(patientId).total;
  } finally {
    database.close();
  }
}

async function patientMapDraftRows(patientId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare(
        `SELECT content_version, field_type, field_id, generation, value,
                revision, request_id
         FROM patient_map_draft_fields
         WHERE patient_id = ?
         ORDER BY content_version, field_type, field_id`,
      )
      .all(patientId)
      .map((row) => ({ ...row }));
  } finally {
    database.close();
  }
}

async function insertSyntheticStaleMapField(patientId, contentVersion) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  try {
    database
      .prepare(
        `INSERT INTO patient_map_draft_fields
          (patient_id, content_version, field_type, field_id, generation, value,
           revision, request_id, updated_at)
         VALUES (?, ?, 'synthesis', 'want-more', 1, ?, 1, ?, ?)`,
      )
      .run(
        patientId,
        contentVersion,
        JSON.stringify("Conteúdo sintético que uma limpeza antiga deveria ter removido."),
        "request-map-stale-retained-01",
        "2026-08-13T12:00:00.000Z",
      );
  } finally {
    database.close();
  }
}

async function patientMapShareRowCount(patientId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare("SELECT COUNT(*) AS total FROM patient_map_shares WHERE patient_id = ?")
      .get(patientId).total;
  } finally {
    database.close();
  }
}

async function entryThoughtReviewRowCount(entryId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare(
        "SELECT COUNT(*) AS total FROM entry_thought_reviews WHERE entry_id = ?",
      )
      .get(entryId).total;
  } finally {
    database.close();
  }
}

const ENTRY_TEXT_COLUMNS = ["title", "happened", "body", "thoughts", "urge", "emotion", "message"];

async function storedEntryRow(entryId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database.prepare("SELECT * FROM entries WHERE id = ?").get(entryId);
  } finally {
    database.close();
  }
}

function assertStoredEntryEncrypted(row, plainValues, label) {
  assert.ok(row, `${label}: o registro sintético deve existir no banco local`);
  for (const column of ENTRY_TEXT_COLUMNS) {
    const plain = plainValues[column] ?? "";
    if (!plain) {
      assert.equal(row[column], "", `${label}: campo vazio continua vazio (${column})`);
      continue;
    }
    assert.ok(
      String(row[column]).startsWith("enc:v1:"),
      `${label}: ${column} deve ser gravado cifrado`,
    );
    assert.equal(
      String(row[column]).includes(plain.slice(0, 12)),
      false,
      `${label}: ${column} não pode conter o texto legível`,
    );
  }
}

async function insertLegacyPlainEntry(patientId, entryId, values) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  try {
    const timestamp = new Date().toISOString();
    database.prepare(
      `INSERT INTO entries
        (id, patient_id, title, happened, body, thoughts, urge, emotion, intensity,
         message, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      entryId, patientId, values.title, values.happened, values.body, values.thoughts,
      values.urge, values.emotion, values.intensity, values.message, timestamp, timestamp,
    );
  } finally {
    database.close();
  }
}

async function overwriteStoredEntryColumn(entryId, column, value) {
  assert.ok(ENTRY_TEXT_COLUMNS.includes(column));
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  try {
    const result = database.prepare(`UPDATE entries SET ${column} = ? WHERE id = ?`).run(value, entryId);
    assert.equal(result.changes, 1);
  } finally {
    database.close();
  }
}

// Etapa 2: leitura e escrita direta no banco local sintético, só para
// conferir o que fica gravado e simular linhas antigas ou cifra quebrada.
async function readStoredRow(sql, ...params) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database.prepare(sql).get(...params);
  } finally {
    database.close();
  }
}

async function writeStoredRow(sql, ...params) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  try {
    assert.equal(database.prepare(sql).run(...params).changes, 1);
  } finally {
    database.close();
  }
}

const BROKEN_CIPHER = "enc:v1:AAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAA";

async function serializedAccessLogs() {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return JSON.stringify(database.prepare("SELECT * FROM access_logs").all());
  } finally {
    database.close();
  }
}

async function setProfessionalTotpCounter(userId, counter) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  try {
    const result = database
      .prepare(
        "UPDATE users SET last_totp_counter = ? WHERE id = ? AND role = 'therapist'",
      )
      .run(counter, userId);
    assert.equal(result.changes, 1, "o profissional sintético deve existir");
  } finally {
    database.close();
  }
}

async function professionalMfaRecoveryState(userId) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const account = database
      .prepare(
        `SELECT totp_secret, last_totp_counter, mfa_recovery_set_id,
                password_hash
         FROM users WHERE id = ? AND role = 'therapist'`,
      )
      .get(userId);
    const codes = database
      .prepare(
        `SELECT id, set_id, position, code_hash, created_at, used_at,
                invalidated_at, consumption_nonce
         FROM professional_mfa_recovery_codes
         WHERE user_id = ?
         ORDER BY created_at, set_id, position`,
      )
      .all(userId);
    const sessionCount = database
      .prepare("SELECT COUNT(*) AS total FROM sessions WHERE user_id = ?")
      .get(userId).total;
    return { account, codes, sessionCount };
  } finally {
    database.close();
  }
}

async function clearSyntheticAuthWindows() {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  try {
    database.prepare("DELETE FROM auth_windows").run();
  } finally {
    database.close();
  }
}

async function clinicalTableCounts() {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const tables = [
      "entries",
      "entry_thought_reviews",
      "invitations",
      "patient_links",
      "patient_map_draft_fields",
      "patient_map_shares",
      "users",
    ];
    return Object.fromEntries(
      tables.map((table) => [
        table,
        database.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total,
      ]),
    );
  } finally {
    database.close();
  }
}

async function patientMapAuditCount() {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    return database
      .prepare(
        `SELECT COUNT(*) AS total
         FROM access_logs
         WHERE action LIKE '%map%' OR resource_type LIKE '%map%'`,
      )
      .get().total;
  } finally {
    database.close();
  }
}

async function setSyntheticRegistrationFailure(target, enabled) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(databasePath);
  const triggers = {
    batch: {
      name: "synthetic_registration_batch_failure",
      sql: `CREATE TRIGGER synthetic_registration_batch_failure
        BEFORE INSERT ON patient_links
        WHEN NEW.patient_id LIKE 'patient_%'
        BEGIN
          SELECT RAISE(ABORT, 'synthetic batch failure');
        END`,
    },
    session: {
      name: "synthetic_registration_session_failure",
      sql: `CREATE TRIGGER synthetic_registration_session_failure
        BEFORE INSERT ON sessions
        WHEN NEW.user_id LIKE 'patient_%'
        BEGIN
          SELECT RAISE(ABORT, 'synthetic session failure');
        END`,
    },
    audit: {
      name: "synthetic_registration_audit_failure",
      sql: `CREATE TRIGGER synthetic_registration_audit_failure
        BEFORE INSERT ON access_logs
        WHEN NEW.action = 'register'
        BEGIN
          SELECT RAISE(ABORT, 'synthetic audit failure');
        END`,
    },
  };
  const trigger = triggers[target];
  assert.ok(trigger, "a falha sintética precisa usar um alvo conhecido");
  try {
    database.exec(`DROP TRIGGER IF EXISTS ${trigger.name}`);
    if (enabled) database.exec(trigger.sql);
  } finally {
    database.close();
  }
}

async function registerPatient({
  invitationCode,
  email,
  password,
  adult = true,
  privacy = true,
  clientIp,
}) {
  const patient = session();
  const result = await api("/register", {
    method: "POST",
    body: {
      invitation_code: invitationCode,
      name: synthetic.sharedName,
      email,
      password,
      adult_confirmation: adult,
      privacy_confirmation: privacy,
    },
    auth: patient,
    clientIp,
  });
  return { patient, result };
}

async function createEntry(patient, values) {
  const result = await api("/entries", {
    method: "POST",
    body: values,
    auth: patient,
  });
  expectStatus(result, 201, "criação de registro");
  return result.payload.id;
}

const therapist = session();
const corruptedCookieSession = session();
corruptedCookieSession.cookie = "portal_session=%E0%A4%A";
const sessionWithCorruptedCookie = await api("/session", {
  auth: corruptedCookieSession,
});
expectStatus(
  sessionWithCorruptedCookie,
  200,
  "cookie de sessão corrompido tratado como acesso desconectado",
);
assert.equal(sessionWithCorruptedCookie.payload.user, null);

const untrustedOrigin = await api("/login", {
  method: "POST",
  body: {
    email: "origem-nao-confiavel@example.test",
    password: "SenhaDeOrigem123",
  },
  includeOrigin: false,
});
expectStatus(untrustedOrigin, 403, "ação mutável sem origem");

const unexpectedContentType = await api("/login", {
  method: "POST",
  body: {
    email: "formato-incorreto@example.test",
    password: "SenhaDeFormato123",
  },
  contentType: "text/plain",
});
expectStatus(unexpectedContentType, 415, "corpo mutável fora do formato JSON");

const oversizedBody = await api("/login", {
  method: "POST",
  body: {
    email: "corpo-grande@example.test",
    password: "x".repeat(65_000),
  },
});
expectStatus(oversizedBody, 413, "corpo maior que o limite");

const setup = await api("/setup", {
  method: "POST",
  body: {
    setup_secret: setupSecret,
    name: "Profissional de Integração",
    email: synthetic.therapistEmail,
    password: synthetic.therapistPassword,
  },
});
expectStatus(setup, 201, "configuração profissional");
assert.ok(setup.payload.totp_secret);
assert.ok(setup.payload.recovery_code);

const setupConfirmation = await api("/setup/confirm", {
  method: "POST",
  body: {
    setup_secret: setupSecret,
    email: synthetic.therapistEmail,
    totp: totp(setup.payload.totp_secret, Date.now() - 30_000),
  },
  auth: therapist,
});
expectStatus(setupConfirmation, 200, "confirmação de MFA");
assert.equal(therapist.user.role, "therapist");
const professionalSessionCookie =
  setupConfirmation.response.headers.get("set-cookie") ?? "";
assert.match(professionalSessionCookie, /^portal_session=[^;]+/u);
assert.match(professionalSessionCookie, /;\s*HttpOnly(?:;|$)/u);
assert.match(professionalSessionCookie, /;\s*SameSite=Strict(?:;|$)/u);
assert.match(professionalSessionCookie, /;\s*Path=\/(?:;|$)/u);
assert.match(professionalSessionCookie, /;\s*Max-Age=28800(?:;|$)/u);
assert.doesNotMatch(
  professionalSessionCookie,
  /;\s*Secure(?:;|$)/u,
  "o cookie local HTTP não deve simular o atributo Secure de produção HTTPS",
);

const sessionsBeforeUnknownLogin = await sessionRowCount();
const unknownAccountLogin = await api("/login", {
  method: "POST",
  body: {
    email: "conta-inexistente-integracao@example.test",
    password: "SenhaInexistente123",
  },
});
expectStatus(unknownAccountLogin, 401, "login de conta inexistente");
assert.equal(
  unknownAccountLogin.payload.error,
  "E-mail, senha ou código inválidos.",
);
assert.equal(unknownAccountLogin.response.headers.get("set-cookie"), null);
assert.equal(
  await sessionRowCount(),
  sessionsBeforeUnknownLogin,
  "login inexistente não pode criar sessão",
);

const professionalLoginWithoutMfa = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.therapistEmail,
    password: synthetic.therapistPassword,
    totp: "",
  },
});
expectStatus(professionalLoginWithoutMfa, 401, "login profissional sem MFA");

const professionalLogout = await api("/logout", {
  method: "POST",
  auth: therapist,
});
expectStatus(professionalLogout, 204, "saída da conta profissional");
const professionalSessionAfterLogout = await api("/professional/patients", {
  auth: therapist,
});
expectStatus(
  professionalSessionAfterLogout,
  401,
  "sessão profissional encerrada após sair",
);
const simultaneousProfessionalSessionA = session();
const simultaneousProfessionalSessionB = session();
const simultaneousProfessionalCode = totp(setup.payload.totp_secret);
const simultaneousProfessionalLogins = await Promise.all([
  api("/login", {
    method: "POST",
    body: {
      email: synthetic.therapistEmail,
      password: synthetic.therapistPassword,
      totp: simultaneousProfessionalCode,
    },
    auth: simultaneousProfessionalSessionA,
  }),
  api("/login", {
    method: "POST",
    body: {
      email: synthetic.therapistEmail,
      password: synthetic.therapistPassword,
      totp: simultaneousProfessionalCode,
    },
    auth: simultaneousProfessionalSessionB,
  }),
]);
assert.deepEqual(
  simultaneousProfessionalLogins
    .map(({ response }) => response.status)
    .sort((left, right) => left - right),
  [200, 401],
  "duas tentativas simultâneas não podem reutilizar o mesmo código MFA",
);
const successfulProfessionalSession =
  simultaneousProfessionalLogins[0].response.status === 200
    ? simultaneousProfessionalSessionA
    : simultaneousProfessionalSessionB;
Object.assign(therapist, successfulProfessionalSession);
assert.equal(therapist.user.role, "therapist");

const concurrentUnknownLogins = await Promise.all(
  Array.from({ length: 68 }, (_, index) =>
    api("/login", {
      method: "POST",
      body: {
        email: `conta-rotativa-${index}@example.test`,
        password: "SenhaInexistente123",
      },
      clientIp: "198.51.100.60",
    }),
  ),
);
assert.deepEqual(
  concurrentUnknownLogins
    .map(({ response }) => response.status)
    .sort((left, right) => left - right),
  [...Array(60).fill(401), ...Array(8).fill(429)],
  "o teto por IP deve permanecer exato com e-mails variados e requisições simultâneas",
);
const blockedConcurrentLogin = concurrentUnknownLogins.find(
  ({ response }) => response.status === 429,
);
assert.ok(blockedConcurrentLogin);
assert.equal(
  blockedConcurrentLogin.payload.error,
  "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
);
assert.equal(blockedConcurrentLogin.response.headers.get("set-cookie"), null);
const independentLoginIp = await api("/login", {
  method: "POST",
  body: {
    email: "conta-outra-origem@example.test",
    password: "SenhaInexistente123",
  },
  clientIp: "198.51.100.61",
});
expectStatus(independentLoginIp, 401, "login de outra origem após saturar um IP");
const sameAccountLogins = await Promise.all(
  Array.from({ length: 10 }, () =>
    api("/login", {
      method: "POST",
      body: {
        email: "conta-repetida@example.test",
        password: "SenhaInexistente123",
      },
      clientIp: "198.51.100.66",
    }),
  ),
);
assert.deepEqual(
  sameAccountLogins
    .map(({ response }) => response.status)
    .sort((left, right) => left - right),
  [...Array(8).fill(401), ...Array(2).fill(429)],
  "o limite anterior de oito tentativas por identidade deve ser preservado",
);

const concurrentRegistrations = await Promise.all(
  Array.from({ length: 34 }, (_, index) =>
    registerPatient({
      invitationCode: "CODIGO-INVALIDO",
      email: `cadastro-rotativo-${index}@example.test`,
      password: "SenhaCadastroRotativo123",
      clientIp: "198.51.100.62",
    }).then(({ result }) => result),
  ),
);
assert.deepEqual(
  concurrentRegistrations
    .map(({ response }) => response.status)
    .sort((left, right) => left - right),
  [...Array(30).fill(400), ...Array(4).fill(429)],
  "o cadastro deve limitar uma origem mesmo quando ela varia o e-mail",
);
const registrationOtherIp = await registerPatient({
  invitationCode: "CODIGO-INVALIDO",
  email: "cadastro-outra-origem@example.test",
  password: "SenhaCadastroOutraOrigem123",
  clientIp: "198.51.100.64",
});
expectStatus(
  registrationOtherIp.result,
  400,
  "cadastro de outra origem após saturar um IP",
);
const loginFromRegistrationIp = await api("/login", {
  method: "POST",
  body: {
    email: "login-escopo-independente@example.test",
    password: "SenhaInexistente123",
  },
  clientIp: "198.51.100.62",
});
expectStatus(
  loginFromRegistrationIp,
  401,
  "saturar cadastro não pode bloquear o escopo de login",
);

const sessionsBeforeUnknownRecoveries = await sessionRowCount();
const concurrentRecoveries = await Promise.all(
  Array.from({ length: 34 }, (_, index) =>
    api("/recover", {
      method: "POST",
      body: {
        email: `recuperacao-rotativa-${index}@example.test`,
        recovery_code: "CODIGO-INVALIDO",
        new_password: "SenhaRecuperacaoRotativa123",
      },
      clientIp: "198.51.100.63",
    }),
  ),
);
assert.deepEqual(
  concurrentRecoveries
    .map(({ response }) => response.status)
    .sort((left, right) => left - right),
  [...Array(30).fill(400), ...Array(4).fill(429)],
  "a recuperação deve limitar uma origem mesmo quando ela varia o e-mail",
);
const genericUnknownRecovery = concurrentRecoveries.find(
  ({ response }) => response.status === 400,
);
assert.ok(genericUnknownRecovery);
assert.deepEqual(genericUnknownRecovery.payload, {
  error: "Não foi possível confirmar o código de recuperação.",
});
assert.equal(genericUnknownRecovery.response.headers.get("set-cookie"), null);
assert.equal(
  await sessionRowCount(),
  sessionsBeforeUnknownRecoveries,
  "recuperações de contas inexistentes não podem alterar sessões",
);
const recoveryOtherIp = await api("/recover", {
  method: "POST",
  body: {
    email: "recuperacao-outra-origem@example.test",
    recovery_code: "CODIGO-INVALIDO",
    new_password: "SenhaRecuperacaoOutraOrigem123",
  },
  clientIp: "198.51.100.65",
});
expectStatus(recoveryOtherIp, 400, "recuperação de outra origem após saturar um IP");
const sameAccountRecoveries = await Promise.all(
  Array.from({ length: 7 }, () =>
    api("/recover", {
      method: "POST",
      body: {
        email: "recuperacao-repetida@example.test",
        recovery_code: "CODIGO-INVALIDO",
        new_password: "SenhaRecuperacaoRepetida123",
      },
      clientIp: "198.51.100.67",
    }),
  ),
);
assert.deepEqual(
  sameAccountRecoveries
    .map(({ response }) => response.status)
    .sort((left, right) => left - right),
  [...Array(5).fill(400), ...Array(2).fill(429)],
  "o limite anterior de cinco tentativas por identidade deve ser preservado",
);
const recoveryFromRegistrationIp = await api("/recover", {
  method: "POST",
  body: {
    email: "recuperacao-escopo-independente@example.test",
    recovery_code: "CODIGO-INVALIDO",
    new_password: "SenhaRecuperacaoIndependente123",
  },
  clientIp: "198.51.100.62",
});
expectStatus(
  recoveryFromRegistrationIp,
  400,
  "saturar cadastro não pode bloquear o escopo de recuperação",
);

const storedRateKeys = await authWindowKeys();
assert.ok(storedRateKeys.length > 0);
assert.ok(
  storedRateKeys.every((key) => /^[A-Za-z0-9_-]{43}$/u.test(key)),
  "janelas de autenticação devem armazenar apenas chaves HMAC",
);
assert.doesNotMatch(
  storedRateKeys.join("\n"),
  /example\.test|198\.51\.100|conta|cadastro|recuperacao/iu,
  "e-mails e endereços não podem aparecer nas chaves persistidas",
);

const invitationA = await createInvitation(therapist);
const invitationB = await createInvitation(therapist);
const invitationToRevoke = await createInvitation(therapist);
const invitationForAgeCheck = await createInvitation(therapist);
const invitationToExpire = await createInvitation(therapist);
const invitationForDuplicateEmail = await createInvitation(therapist);

const invitationBeforeValidationErrors = await registrationState(
  invitationForAgeCheck.id,
);
const underageAttempt = await registerPatient({
  invitationCode: invitationForAgeCheck.code,
  email: "sem-confirmacao@example.test",
  password: "SenhaSemConfirmacao123",
  adult: false,
});
expectStatus(underageAttempt.result, 400, "cadastro sem confirmação de maioridade");
const privacyAttempt = await registerPatient({
  invitationCode: invitationForAgeCheck.code,
  email: "sem-privacidade@example.test",
  password: "SenhaSemPrivacidade123",
  privacy: false,
});
expectStatus(privacyAttempt.result, 400, "cadastro sem aceite da privacidade");
const weakPasswordAttempt = await registerPatient({
  invitationCode: invitationForAgeCheck.code,
  email: "senha-invalida@example.test",
  password: "curta1",
});
expectStatus(weakPasswordAttempt.result, 400, "cadastro com senha inválida");
const invalidInvitation = await registerPatient({
  invitationCode: "CODIGO-INVALIDO",
  email: "convite-invalido@example.test",
  password: "SenhaConviteInvalido123",
});
expectStatus(invalidInvitation.result, 400, "cadastro com convite inválido");
assert.deepEqual(
  await registrationState(invitationForAgeCheck.id),
  invitationBeforeValidationErrors,
  "erros de validação não podem consumir o convite",
);

for (let attempt = 1; attempt <= 7; attempt += 1) {
  const limited = await registerPatient({
    invitationCode: "CODIGO-INVALIDO",
    email: "limite-cadastro@example.test",
    password: "SenhaLimiteCadastro123",
  });
  expectStatus(
    limited.result,
    attempt === 7 ? 429 : 400,
    `limite de cadastro na tentativa ${attempt}`,
  );
}

const registeredA = await registerPatient({
  invitationCode: invitationA.code.replaceAll("-", " "),
  email: synthetic.patientEmailA,
  password: synthetic.patientPasswordA,
});
expectStatus(registeredA.result, 201, "cadastro do paciente A");
const patientA = registeredA.patient;
const recoveryA = registeredA.result.payload.recovery_code;
assert.equal(
  await storedPrivacyVersion(patientA.user.id),
  "2026-12-13",
  "novo cadastro deve registrar a versão atual do aviso de privacidade",
);
assert.equal(
  registeredA.result.payload.user.privacy_notice_pending,
  false,
  "cadastro novo não tem mudança de aviso pendente",
);
const privacySession = await api("/session", { auth: patientA });
expectStatus(privacySession, 200, "sessão informa o estado do aviso");
assert.equal(privacySession.payload.user.privacy_notice_pending, false);
expectStatus(
  await api("/account/privacy-notice", { method: "POST", body: {} }),
  401,
  "ciência do aviso sem sessão",
);
expectStatus(
  await api("/account/privacy-notice", {
    method: "POST", body: {}, auth: patientA, includeCsrf: false,
  }),
  403,
  "ciência do aviso sem CSRF",
);
const privacyAcknowledged = await api("/account/privacy-notice", {
  method: "POST", body: {}, auth: patientA,
});
expectStatus(privacyAcknowledged, 200, "ciência do aviso de privacidade");
assert.equal(privacyAcknowledged.payload.privacy_notice_pending, false);
assert.equal(await storedPrivacyVersion(patientA.user.id), "2026-12-13");

const duplicateEmail = await registerPatient({
  invitationCode: invitationForDuplicateEmail.code,
  email: synthetic.patientEmailA,
  password: "OutraSenhaPaciente123",
});
expectStatus(duplicateEmail.result, 400, "cadastro com e-mail duplicado");
assert.equal(
  duplicateEmail.result.payload.error,
  "Não foi possível criar a conta. Confira o convite e o e-mail ou tente entrar se você já tiver uma conta.",
  "cadastro duplicado deve responder sem confirmar a existência da conta",
);
assert.equal(
  (await registrationState(invitationForDuplicateEmail.id)).invitationUsedAt,
  null,
  "e-mail duplicado não pode consumir o convite",
);

const invitationReuse = await registerPatient({
  invitationCode: invitationA.code,
  email: "reuso@example.test",
  password: "SenhaReusoTeste123",
});
expectStatus(invitationReuse.result, 400, "reutilização do convite");

const registeredB = await registerPatient({
  invitationCode: invitationB.code,
  email: synthetic.patientEmailB,
  password: synthetic.patientPasswordB,
});
expectStatus(registeredB.result, 201, "cadastro do paciente B");
const patientB = registeredB.patient;

const reauthenticationInvitation = await createInvitation(therapist);
const reauthenticationPassword = "SenhaReautenticacao123";
const reauthenticationRegistration = await registerPatient({
  invitationCode: reauthenticationInvitation.code,
  email: "paciente-reauth@example.test",
  password: reauthenticationPassword,
});
expectStatus(
  reauthenticationRegistration.result,
  201,
  "cadastro isolado para limitar reautenticação",
);
const reauthenticationSession = reauthenticationRegistration.patient;
const reauthenticationSecondSession = session();
expectStatus(
  await api("/login", {
    method: "POST",
    body: {
      email: "paciente-reauth@example.test",
      password: reauthenticationPassword,
    },
    auth: reauthenticationSecondSession,
  }),
  200,
  "segunda sessão isolada para limitar reautenticação",
);

const reauthenticationActions = [
  {
    path: "/account/recovery-code",
    method: "POST",
    body: { current_password: "SenhaIncorreta123" },
  },
  {
    path: "/account/password",
    method: "PATCH",
    body: {
      current_password: "SenhaIncorreta123",
      new_password: "OutraSenhaReautenticacao123",
    },
  },
  {
    path: "/account/sessions",
    method: "DELETE",
    body: { current_password: "SenhaIncorreta123" },
  },
  {
    path: "/account",
    method: "DELETE",
    body: { current_password: "SenhaIncorreta123" },
  },
];

const rateKeysBeforeRejectedCsrf = await authWindowKeys();
for (let attempt = 0; attempt < 8; attempt += 1) {
  const action = reauthenticationActions[attempt % reauthenticationActions.length];
  const result = await api(action.path, {
    method: action.method,
    body: action.body,
    auth: reauthenticationSession,
    includeCsrf: false,
    clientIp: attempt % 2 === 0 ? "203.0.113.81" : "203.0.113.82",
  });
  expectStatus(
    result,
    403,
    `reautenticação sem CSRF na tentativa ${attempt + 1}`,
  );
  assert.equal(result.response.headers.get("set-cookie"), null);
}
assert.deepEqual(
  await authWindowKeys(),
  rateKeysBeforeRejectedCsrf,
  "oito requisições rejeitadas pelo CSRF não devem abrir janela de reautenticação",
);

for (let attempt = 0; attempt < 8; attempt += 1) {
  const action = reauthenticationActions[attempt % reauthenticationActions.length];
  const result = await api(action.path, {
    method: action.method,
    body: action.body,
    auth: reauthenticationSession,
    clientIp: attempt % 2 === 0 ? "203.0.113.81" : "203.0.113.82",
  });
  expectStatus(result, 400, `reautenticação compartilhada na tentativa ${attempt + 1}`);
  assert.equal(result.payload.error, "A senha atual não confere.");
  assert.equal(result.response.headers.get("set-cookie"), null);
}

const securityStateBeforeReauthenticationLimit = await accountSecurityState(
  reauthenticationSession.user.id,
);
const auditsBeforeReauthenticationLimit = await accountAuditCount(
  reauthenticationSession.user.id,
);
const cookieBeforeReauthenticationLimit = reauthenticationSession.cookie;
const blockedReauthentication = await api("/account/password", {
  method: "PATCH",
  body: {
    current_password: reauthenticationPassword,
    new_password: "SenhaQueNaoPodeSerAplicada123",
  },
  auth: reauthenticationSession,
  clientIp: "203.0.113.83",
});
expectStatus(
  blockedReauthentication,
  429,
  "limite compartilhado entre ações e endereços de reautenticação",
);
assert.deepEqual(blockedReauthentication.payload, {
  error: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
});
assert.equal(blockedReauthentication.response.headers.get("set-cookie"), null);
assert.equal(reauthenticationSession.cookie, cookieBeforeReauthenticationLimit);
assert.deepEqual(
  await accountSecurityState(reauthenticationSession.user.id),
  securityStateBeforeReauthenticationLimit,
  "o bloqueio não pode alterar credenciais nem sessões",
);
assert.equal(
  await accountAuditCount(reauthenticationSession.user.id),
  auditsBeforeReauthenticationLimit,
  "o bloqueio não pode registrar uma ação que não ocorreu",
);

const reauthenticationKeys = (await authWindowKeys()).filter(
  (key) => !rateKeysBeforeRejectedCsrf.includes(key),
);
assert.equal(
  reauthenticationKeys.length,
  1,
  "os quatro endpoints devem compartilhar uma única janela por sessão",
);
assert.match(reauthenticationKeys[0], /^[A-Za-z0-9_-]{43}$/u);
assert.doesNotMatch(
  reauthenticationKeys[0],
  /patient|session|reauth|203\.0\.113|paciente-reauth/iu,
  "a janela de reautenticação deve persistir somente uma chave HMAC opaca",
);

const independentSecondSession = await api("/account/recovery-code", {
  method: "POST",
  body: { current_password: "SenhaIncorreta123" },
  auth: reauthenticationSecondSession,
  clientIp: "203.0.113.83",
});
expectStatus(
  independentSecondSession,
  400,
  "uma segunda sessão não é bloqueada pela primeira",
);
assert.equal(independentSecondSession.payload.error, "A senha atual não confere.");
assert.equal(
  (await authWindowKeys()).filter(
    (key) => !rateKeysBeforeRejectedCsrf.includes(key),
  ).length,
  2,
  "cada sessão deve manter sua própria janela opaca",
);

expectStatus(
  await api("/account", {
    method: "DELETE",
    body: { current_password: reauthenticationPassword },
    auth: reauthenticationSecondSession,
  }),
  204,
  "limpeza da conta sintética de reautenticação pela segunda sessão",
);

const mapContentVersion = "mapa-pessoal-refinado-ouro-v1";
const mapItemId = "meu-jeito.01.1";
const initialMapA = await api("/map-draft", { auth: patientA });
expectStatus(initialMapA, 200, "Meu mapa vazio do paciente");
assert.deepEqual(initialMapA.payload, {
  content_version: mapContentVersion,
  generation: 1,
  fields: [],
});
expectStatus(
  await api("/map-draft", { auth: therapist }),
  403,
  "profissional tentando consultar rascunho do Meu mapa",
);
expectStatus(
  await api("/map-draft"),
  401,
  "consulta do Meu mapa sem sessão",
);

const mapPatchWithoutCsrf = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: "request-map-no-csrf-0001",
    field: {
      type: "answer",
      id: mapItemId,
      value: { response: "curious", note: "Somente um teste sintético." },
    },
  },
  auth: patientA,
  includeCsrf: false,
});
expectStatus(mapPatchWithoutCsrf, 403, "salvamento do Meu mapa sem CSRF");

const invalidMapField = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: "request-map-invalid-field-01",
    field: {
      type: "answer",
      id: "item.que-nao-existe",
      value: { response: "curious", note: "" },
    },
  },
  auth: patientA,
});
expectStatus(invalidMapField, 400, "campo fora do catálogo do Meu mapa");

const unexpectedMapProperty = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: "request-map-extra-property-1",
    field: { type: "answer", id: mapItemId, value: null },
    patient_id: patientB.user.id,
  },
  auth: patientA,
});
expectStatus(unexpectedMapProperty, 400, "propriedade inesperada no Meu mapa");

const mapAnswerRequestId = "request-map-answer-a-0001";
const firstMapAnswer = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: mapAnswerRequestId,
    field: {
      type: "answer",
      id: mapItemId,
      value: {
        response: "curious",
        note: "Observação inteiramente sintética e privada.",
      },
    },
  },
  auth: patientA,
});
expectStatus(firstMapAnswer, 200, "primeiro campo do Meu mapa");
{
  const storedMapField = await readStoredRow(
    `SELECT value FROM patient_map_draft_fields
     WHERE patient_id = ? AND field_type = 'answer' AND field_id = ?`,
    patientA.user.id,
    mapItemId,
  );
  assert.ok(String(storedMapField.value).startsWith("enc:v1:"), "campo do Meu mapa gravado cifrado");
  assert.equal(String(storedMapField.value).includes("Observação inteiramente"), false);
  assert.equal(firstMapAnswer.payload.field.value.note, "Observação inteiramente sintética e privada.");
}
assert.equal(firstMapAnswer.payload.field.revision, 1);
assert.equal(firstMapAnswer.payload.idempotent, false);

const idempotentMapRetry = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: mapAnswerRequestId,
    field: {
      type: "answer",
      id: mapItemId,
      value: {
        response: "curious",
        note: "Observação inteiramente sintética e privada.",
      },
    },
  },
  auth: patientA,
});
expectStatus(idempotentMapRetry, 200, "repetição idempotente do Meu mapa");
assert.equal(idempotentMapRetry.payload.field.revision, 1);
assert.equal(idempotentMapRetry.payload.idempotent, true);

const reusedMapRequest = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 1,
    request_id: mapAnswerRequestId,
    field: {
      type: "answer",
      id: mapItemId,
      value: { response: "not_fit", note: "Outro valor sintético." },
    },
  },
  auth: patientA,
});
expectStatus(reusedMapRequest, 409, "request_id reutilizado com outro conteúdo");
assert.equal(reusedMapRequest.payload.code, "map_draft_request_reused");

const mapPosition = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: "request-map-position-a-0001",
    field: {
      type: "position",
      id: "meu-jeito",
      value: { sectionIndex: 0, itemIndex: 1 },
    },
  },
  auth: patientA,
});
expectStatus(mapPosition, 200, "posição válida do Meu mapa");

const longSyntheticSynthesis = '"'.repeat(1_000);
const mapSynthesis = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: "request-map-synthesis-a-001",
    field: {
      type: "synthesis",
      id: "already-fits",
      value: longSyntheticSynthesis,
    },
  },
  auth: patientA,
});
expectStatus(mapSynthesis, 200, "síntese de 1000 caracteres escapados");

const oversizedMapSynthesis = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: "request-map-synthesis-too-long",
    field: {
      type: "synthesis",
      id: "want-more",
      value: "x".repeat(1_001),
    },
  },
  auth: patientA,
});
expectStatus(oversizedMapSynthesis, 400, "síntese além do limite");

const patientBMapAnswer = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: "request-map-answer-b-0001",
    field: {
      type: "answer",
      id: mapItemId,
      value: { response: "fits", note: "Outro paciente sintético." },
    },
  },
  auth: patientB,
});
expectStatus(patientBMapAnswer, 200, "campo isolado do paciente B");
const patientBMap = await api("/map-draft", { auth: patientB });
assert.equal(patientBMap.payload.fields.length, 1);
assert.equal(patientBMap.payload.fields[0].value.response, "fits");
const persistedMapA = await api("/map-draft", { auth: patientA });
assert.equal(persistedMapA.payload.fields.length, 3);
assert.equal(
  persistedMapA.payload.fields.find((field) => field.type === "answer").value.response,
  "curious",
);
assert.equal(
  persistedMapA.payload.fields.find((field) => field.type === "synthesis").value,
  longSyntheticSynthesis,
);
assert.equal(await patientMapAuditCount(), 0, "Meu mapa não deve gerar auditoria de conteúdo");

const revoked = await api(`/invitations/${invitationToRevoke.id}`, {
  method: "DELETE",
  auth: therapist,
});
expectStatus(revoked, 204, "revogação de convite");
const revokedReuse = await registerPatient({
  invitationCode: invitationToRevoke.code,
  email: "revogado@example.test",
  password: "SenhaRevogada123",
});
expectStatus(revokedReuse.result, 400, "uso de convite revogado");

await expireInvitation(invitationToExpire.id);
const expiredReuse = await registerPatient({
  invitationCode: invitationToExpire.code,
  email: "expirado@example.test",
  password: "SenhaExpirada123",
});
expectStatus(expiredReuse.result, 400, "uso de convite expirado");

const privateEntryA = await createEntry(patientA, {
  title: "Registro privado sintético",
  happened: "Conteúdo privado de teste.",
  body: "",
  thoughts: "",
  urge: "",
  emotion: "",
  intensity: 0,
  message: "",
});
const sharedEntryA = await createEntry(patientA, {
  title: "Título sintético muito longo ".repeat(4).trim(),
  happened:
    "Primeiro parágrafo sintético.\n\nSegundo parágrafo com https://example.test/caminho/muito-longo-sem-dados-reais e <script>texto</script>.",
  body: "Tensão sintética.",
  thoughts: "Pensamento sintético.",
  urge: "Ação sintética.",
  emotion: "Ansiedade / Alívio",
  intensity: 10,
  message: "Conteúdo sintético para retomar.",
});
const sharedEntryB = await createEntry(patientB, {
  title: "Outro registro sintético",
  happened: "Situação inteiramente fictícia.",
  body: "",
  thoughts: "",
  urge: "",
  emotion: "Alegria",
  intensity: 0,
  message: "",
});

// Etapa 1 da criptografia: texto novo gravado cifrado; texto antigo segue legível.
assertStoredEntryEncrypted(
  await storedEntryRow(sharedEntryA),
  {
    title: "Título sintético muito longo ".repeat(4).trim(),
    happened: "Primeiro parágrafo sintético.",
    body: "Tensão sintética.",
    thoughts: "Pensamento sintético.",
    urge: "Ação sintética.",
    emotion: "Ansiedade / Alívio",
    message: "Conteúdo sintético para retomar.",
  },
  "registro novo",
);
const legacyEntryId = "entry_legado_sintetico_texto_legivel";
const legacyValues = {
  title: "Registro antigo sintético",
  happened: "Texto antigo sintético gravado legível.",
  body: "",
  thoughts: "Pensamento antigo sintético.",
  urge: "",
  emotion: "Saudade",
  intensity: 3,
  message: "",
};
await insertLegacyPlainEntry(patientA.user.id, legacyEntryId, legacyValues);
const entriesWithLegacy = await api("/entries", { auth: patientA });
expectStatus(entriesWithLegacy, 200, "lista com registro antigo legível");
const legacyRead = entriesWithLegacy.payload.entries.find((entry) => entry.id === legacyEntryId);
assert.equal(legacyRead?.title, legacyValues.title);
assert.equal(legacyRead?.happened, legacyValues.happened);
assert.equal(legacyRead?.thoughts, legacyValues.thoughts);
assert.equal(legacyRead?.content_unavailable, undefined);
const newRead = entriesWithLegacy.payload.entries.find((entry) => entry.id === sharedEntryA);
assert.equal(newRead?.emotion, "Ansiedade / Alívio");
assert.equal(newRead?.body, "Tensão sintética.");
assert.match(newRead?.happened ?? "", /^Primeiro parágrafo sintético\./u);
const exportWithLegacy = await api("/export", { auth: patientA });
expectStatus(exportWithLegacy, 200, "exportação com registros dos dois formatos");
assert.equal(
  exportWithLegacy.payload.entries.find((entry) => entry.id === legacyEntryId)?.happened,
  legacyValues.happened,
);
assert.equal(
  exportWithLegacy.payload.entries.find((entry) => entry.id === sharedEntryA)?.message,
  "Conteúdo sintético para retomar.",
);
assert.doesNotMatch(JSON.stringify(exportWithLegacy.payload), /enc:v1:/u);
const legacyUpdatedAt = legacyRead.updated_at;
expectStatus(
  await api(`/entries/${legacyEntryId}`, {
    method: "PATCH",
    body: { ...legacyValues, happened: "Texto antigo sintético editado.", expected_updated_at: legacyUpdatedAt },
    auth: patientA,
  }),
  200,
  "edição de registro antigo",
);
assertStoredEntryEncrypted(
  await storedEntryRow(legacyEntryId),
  { ...legacyValues, happened: "Texto antigo sintético editado." },
  "registro antigo depois de editado",
);
await overwriteStoredEntryColumn(legacyEntryId, "happened", "enc:v1:AAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBBBB");
const entriesWithBroken = await api("/entries", { auth: patientA });
expectStatus(entriesWithBroken, 200, "lista não cai com um registro ilegível");
const brokenRead = entriesWithBroken.payload.entries.find((entry) => entry.id === legacyEntryId);
assert.equal(brokenRead?.content_unavailable, true);
assert.match(brokenRead?.happened ?? "", /não pôde ser aberto/u);
assert.equal(
  entriesWithBroken.payload.entries.find((entry) => entry.id === sharedEntryA)?.emotion,
  "Ansiedade / Alívio",
  "os outros registros continuam legíveis",
);
assert.doesNotMatch(JSON.stringify(entriesWithBroken.payload), /enc:v1:/u);
const brokenStoredBefore = await storedEntryRow(legacyEntryId);
expectStatus(
  await api(`/entries/${legacyEntryId}`, {
    method: "PATCH",
    body: { ...legacyValues, expected_updated_at: brokenStoredBefore.updated_at },
    auth: patientA,
  }),
  409,
  "registro ilegível não pode ser sobrescrito por engano",
);
assert.deepEqual(await storedEntryRow(legacyEntryId), brokenStoredBefore);
expectStatus(
  await api(`/entries/${legacyEntryId}`, { method: "DELETE", auth: patientA }),
  204,
  "exclusão do registro sintético de compatibilidade",
);
assert.equal(await storedEntryRow(legacyEntryId), undefined);
const recordLogs = await serializedAccessLogs();
for (const plain of ["Texto antigo sintético", "Tensão sintética", "Pensamento sintético"]) {
  assert.equal(recordLogs.includes(plain), false, "auditoria não pode conter texto de registro");
}

const initialEntriesWithReviewShape = await api("/entries", { auth: patientA });
expectStatus(
  initialEntriesWithReviewShape,
  200,
  "forma inicial da revisão de pensamento",
);
assert.ok(
  initialEntriesWithReviewShape.payload.entries.every(
    (entry) => entry.thought_review === null,
  ),
  "cada registro sem revisão deve expor thought_review nulo",
);

const thoughtReviewBody = {
  source_thought: "  Pensamento sintético.\r\n  ",
  supporting_context: "Um contexto sintético faz a interpretação parecer possível.",
  missing_context: "",
  alternative_view: "",
  current_view: "",
  expected_revision: 0,
};
expectStatus(
  await api(`/entries/${sharedEntryA}/thought-review`, {
    method: "PATCH",
    body: thoughtReviewBody,
  }),
  401,
  "revisão sem sessão",
);
expectStatus(
  await api(`/entries/${sharedEntryA}/thought-review`, {
    method: "PATCH",
    body: thoughtReviewBody,
    auth: therapist,
  }),
  403,
  "profissional alterando revisão",
);
expectStatus(
  await api(`/entries/${sharedEntryA}/thought-review`, {
    method: "PATCH",
    body: thoughtReviewBody,
    auth: patientB,
  }),
  404,
  "paciente B alterando revisão do paciente A",
);
expectStatus(
  await api(`/entries/${sharedEntryA}/thought-review`, {
    method: "PATCH",
    body: thoughtReviewBody,
    auth: patientA,
    includeCsrf: false,
  }),
  403,
  "revisão sem CSRF",
);
expectStatus(
  await api(`/entries/${sharedEntryA}/thought-review`, {
    method: "PATCH",
    body: { ...thoughtReviewBody, patient_id: patientB.user.id },
    auth: patientA,
  }),
  400,
  "revisão com propriedade inesperada",
);
expectStatus(
  await api(`/entries/${sharedEntryA}/thought-review`, {
    method: "PATCH",
    body: { ...thoughtReviewBody, source_thought: "x".repeat(1_501) },
    auth: patientA,
  }),
  400,
  "revisão acima do limite",
);

const createdThoughtReview = await api(
  `/entries/${sharedEntryA}/thought-review`,
  {
    method: "PATCH",
    body: thoughtReviewBody,
    auth: patientA,
  },
);
expectStatus(createdThoughtReview, 200, "criação da revisão de pensamento");
assert.equal(createdThoughtReview.payload.thought_review.revision, 1);
assert.equal(
  createdThoughtReview.payload.thought_review.source_thought,
  "Pensamento sintético.",
);
assert.equal(
  createdThoughtReview.payload.thought_review.missing_context,
  "",
  "as respostas complementares continuam opcionais",
);
{
  const storedReview = await readStoredRow(
    "SELECT * FROM entry_thought_reviews WHERE entry_id = ?",
    sharedEntryA,
  );
  assert.ok(String(storedReview.source_thought).startsWith("enc:v1:"), "revisão gravada cifrada");
  assert.equal(String(storedReview.source_thought).includes("Pensamento sint"), false);
  assert.equal(storedReview.missing_context, "", "campo vazio da revisão continua vazio");

  // Revisão antiga, gravada legível antes da etapa 2, continua aparecendo.
  await writeStoredRow(
    "UPDATE entry_thought_reviews SET source_thought = ? WHERE entry_id = ?",
    "Pensamento antigo sintético legível.",
    sharedEntryA,
  );
  const legacyReviewEntry = (await api("/entries", { auth: patientA })).payload.entries
    .find((entry) => entry.id === sharedEntryA);
  assert.equal(legacyReviewEntry.thought_review.source_thought, "Pensamento antigo sintético legível.");

  // Cifra quebrada: a lista abre, a revisão vira aviso e não pode ser sobrescrita.
  await writeStoredRow(
    "UPDATE entry_thought_reviews SET supporting_context = ? WHERE entry_id = ?",
    BROKEN_CIPHER,
    sharedEntryA,
  );
  const brokenReviewList = await api("/entries", { auth: patientA });
  expectStatus(brokenReviewList, 200, "lista com revisão que não abre");
  const brokenReviewEntry = brokenReviewList.payload.entries.find((entry) => entry.id === sharedEntryA);
  assert.equal(brokenReviewEntry.thought_review.content_unavailable, true);
  assert.equal(JSON.stringify(brokenReviewList.payload).includes("enc:v1:"), false);
  expectStatus(
    await api(`/entries/${sharedEntryA}/thought-review`, {
      method: "PATCH",
      body: { ...thoughtReviewBody, expected_revision: 1 },
      auth: patientA,
    }),
    409,
    "revisão que não abre não pode ser sobrescrita",
  );
  assert.equal(
    (await readStoredRow("SELECT supporting_context FROM entry_thought_reviews WHERE entry_id = ?", sharedEntryA))
      .supporting_context,
    BROKEN_CIPHER,
  );
  // Volta a linha cifrada original para os testes seguintes.
  await writeStoredRow(
    `UPDATE entry_thought_reviews SET source_thought = ?, supporting_context = ?, missing_context = ?,
       alternative_view = ?, current_view = ? WHERE entry_id = ?`,
    storedReview.source_thought, storedReview.supporting_context, storedReview.missing_context,
    storedReview.alternative_view, storedReview.current_view, sharedEntryA,
  );
}

const entryBeforeCreateConflict = (
  await api("/entries", { auth: patientA })
).payload.entries.find((entry) => entry.id === sharedEntryA);
const duplicateCreateReview = await api(
  `/entries/${sharedEntryA}/thought-review`,
  {
    method: "PATCH",
    body: thoughtReviewBody,
    auth: patientA,
  },
);
expectStatus(duplicateCreateReview, 409, "criação concorrente da revisão");
assert.equal(
  duplicateCreateReview.payload.code,
  "entry_thought_review_conflict",
);
assert.equal(duplicateCreateReview.payload.current_review.revision, 1);
const entryAfterCreateConflict = (
  await api("/entries", { auth: patientA })
).payload.entries.find((entry) => entry.id === sharedEntryA);
assert.equal(
  entryAfterCreateConflict.updated_at,
  entryBeforeCreateConflict.updated_at,
  "um conflito não pode marcar o registro como alterado",
);

const concurrentReviewBodies = [
  {
    ...thoughtReviewBody,
    supporting_context: "Atualização sintética da primeira aba.",
    expected_revision: 1,
  },
  {
    ...thoughtReviewBody,
    supporting_context: "Atualização sintética da segunda aba.",
    expected_revision: 1,
  },
];
const concurrentReviewResults = await Promise.all(
  concurrentReviewBodies.map((body) =>
    api(`/entries/${sharedEntryA}/thought-review`, {
      method: "PATCH",
      body,
      auth: patientA,
    }),
  ),
);
assert.deepEqual(
  concurrentReviewResults.map((result) => result.response.status).sort(),
  [200, 409],
  "somente uma aba pode vencer a mesma revisão",
);
const winningThoughtReview = concurrentReviewResults.find(
  (result) => result.response.status === 200,
).payload.thought_review;
const losingThoughtReview = concurrentReviewResults.find(
  (result) => result.response.status === 409,
);
assert.equal(winningThoughtReview.revision, 2);
assert.equal(
  losingThoughtReview.payload.code,
  "entry_thought_review_conflict",
);
assert.deepEqual(
  losingThoughtReview.payload.current_review,
  winningThoughtReview,
  "a aba perdedora recebe a versão realmente salva",
);

const staleDeleteReview = await api(
  `/entries/${sharedEntryA}/thought-review`,
  {
    method: "DELETE",
    body: { expected_revision: 1 },
    auth: patientA,
  },
);
expectStatus(staleDeleteReview, 409, "exclusão com revisão antiga");
assert.equal(staleDeleteReview.payload.code, "entry_thought_review_conflict");
assert.equal(staleDeleteReview.payload.current_review.revision, 2);

const temporaryPrivateReview = await api(
  `/entries/${privateEntryA}/thought-review`,
  {
    method: "PATCH",
    body: {
      ...thoughtReviewBody,
      source_thought: "Pensamento privado sintético.",
    },
    auth: patientA,
  },
);
expectStatus(temporaryPrivateReview, 200, "revisão de registro privado");
expectStatus(
  await api(`/entries/${privateEntryA}/thought-review`, {
    method: "DELETE",
    body: {
      expected_revision: temporaryPrivateReview.payload.thought_review.revision,
      shared: true,
    },
    auth: patientA,
  }),
  400,
  "exclusão de revisão com propriedade inesperada",
);
expectStatus(
  await api(`/entries/${privateEntryA}/thought-review`, {
    method: "DELETE",
    body: {
      expected_revision: temporaryPrivateReview.payload.thought_review.revision,
    },
    auth: patientA,
    includeCsrf: false,
  }),
  403,
  "exclusão de revisão sem CSRF",
);
expectStatus(
  await api(`/entries/${privateEntryA}/thought-review`, {
    method: "DELETE",
    body: {
      expected_revision: temporaryPrivateReview.payload.thought_review.revision,
    },
    auth: patientA,
    includeOrigin: false,
  }),
  403,
  "exclusão de revisão sem origem confiável",
);
const deletedPrivateReview = await api(
  `/entries/${privateEntryA}/thought-review`,
  {
    method: "DELETE",
    body: {
      expected_revision: temporaryPrivateReview.payload.thought_review.revision,
    },
    auth: patientA,
  },
);
expectStatus(deletedPrivateReview, 200, "exclusão somente da revisão");
assert.ok(deletedPrivateReview.payload.updated_at);
assert.equal(await entryThoughtReviewRowCount(privateEntryA), 0);
const entriesAfterPrivateReviewDeletion = await api("/entries", {
  auth: patientA,
});
assert.equal(
  entriesAfterPrivateReviewDeletion.payload.entries.find(
    (entry) => entry.id === privateEntryA,
  ).thought_review,
  null,
);
const persistentPrivateReview = await api(
  `/entries/${privateEntryA}/thought-review`,
  {
    method: "PATCH",
    body: {
      ...thoughtReviewBody,
      source_thought: "Revisão que deve continuar inteiramente privada.",
      supporting_context: "Conteúdo privado sintético e invisível ao profissional.",
    },
    auth: patientA,
  },
);
expectStatus(
  persistentPrivateReview,
  200,
  "revisão que permanece em registro privado",
);

// Editing must protect the version a new client actually opened. These
// requests use only the disposable patient account and its private entry.
const beforeConcurrentEdit = await api("/entries", { auth: patientA });
const entryBeforeEdit = beforeConcurrentEdit.payload.entries.find((entry) => entry.id === privateEntryA);
const editBody = Object.fromEntries(
  ["title", "happened", "body", "thoughts", "urge", "emotion", "intensity", "message"]
    .map((field) => [field, entryBeforeEdit[field]]),
);
const versionedEdit = {
  ...editBody,
  expected_updated_at: entryBeforeEdit.updated_at,
};
const concurrentEdits = await Promise.all([
  api(`/entries/${privateEntryA}`, { method: "PATCH", body: versionedEdit, auth: patientA }),
  api(`/entries/${privateEntryA}`, { method: "PATCH", body: versionedEdit, auth: patientA }),
]);
assert.deepEqual(concurrentEdits.map((result) => result.response.status).sort(), [200, 409],
  "two edits opened at the same version must not both overwrite the entry");
const afterConcurrentEdit = await api("/entries", { auth: patientA });
const entryAfterEdit = afterConcurrentEdit.payload.entries.find((entry) => entry.id === privateEntryA);
assert.ok(entryAfterEdit.updated_at > entryBeforeEdit.updated_at, "every accepted save must advance its version");
assert.equal(entryAfterEdit.shared_at, entryBeforeEdit.shared_at, "editing must not change sharing");
for (const [field, value] of Object.entries(editBody)) assert.equal(entryAfterEdit[field], value);
const staleEdit = await api(`/entries/${privateEntryA}`, {
  method: "PATCH", auth: patientA,
  body: { ...versionedEdit, happened: "Synthetic stale overwrite that must be rejected." },
});
expectStatus(staleEdit, 409, "stale entry edit rejected without overwriting current text");
assert.match(staleEdit.payload.error, /outra aba ou aparelho/u);
const invalidVersionEdit = await api(`/entries/${privateEntryA}`, {
  method: "PATCH", auth: patientA, body: { ...editBody, expected_updated_at: null },
});
expectStatus(invalidVersionEdit, 400, "invalid explicit entry version rejected");
const wrongOwnerEdit = await api(`/entries/${privateEntryA}`, {
  method: "PATCH", auth: patientB, body: { ...editBody, expected_updated_at: entryAfterEdit.updated_at },
});
expectStatus(wrongOwnerEdit, 404, "another patient's version does not grant editing access");
const editWithoutCsrf = await api(`/entries/${privateEntryA}`, {
  method: "PATCH", auth: patientA, includeCsrf: false,
  body: { ...editBody, expected_updated_at: entryAfterEdit.updated_at },
});
expectStatus(editWithoutCsrf, 403, "versioned edit still requires CSRF");
const legacyCompatibleEdit = await api(`/entries/${privateEntryA}`, {
  method: "PATCH", auth: patientA, body: editBody,
});
expectStatus(legacyCompatibleEdit, 200, "already installed clients remain compatible without the new version field");
const afterStaleEdit = await api("/entries", { auth: patientA });
assert.equal(afterStaleEdit.payload.entries.find((entry) => entry.id === privateEntryA).happened, editBody.happened);

const missingCsrf = await api(`/entries/${privateEntryA}/sharing`, {
  method: "PATCH",
  body: { shared: true },
  auth: patientA,
  includeCsrf: false,
});
expectStatus(missingCsrf, 403, "compartilhamento sem CSRF");

for (const [patient, entryId] of [
  [patientA, sharedEntryA],
  [patientB, sharedEntryB],
]) {
  const sharing = await api(`/entries/${entryId}/sharing`, {
    method: "PATCH",
    body: { shared: true },
    auth: patient,
  });
  expectStatus(sharing, 200, "compartilhamento explícito");
}

const patientLogout = await api("/logout", {
  method: "POST",
  auth: patientA,
});
expectStatus(patientLogout, 204, "saída da conta do paciente");
const patientSessionAfterLogout = await api("/entries", { auth: patientA });
expectStatus(
  patientSessionAfterLogout,
  401,
  "sessão do paciente encerrada após sair",
);
const patientRelogin = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    password: synthetic.patientPasswordA,
  },
  auth: patientA,
});
expectStatus(patientRelogin, 200, "novo login do paciente");
const persistedEntriesAfterRelogin = await api("/entries", { auth: patientA });
expectStatus(
  persistedEntriesAfterRelogin,
  200,
  "registros preservados após sair e entrar novamente",
);
assert.deepEqual(
  new Set(persistedEntriesAfterRelogin.payload.entries.map((entry) => entry.id)),
  new Set([privateEntryA, sharedEntryA]),
);

const patientASecondSession = session();
const patientASecondLogin = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    password: synthetic.patientPasswordA,
  },
  auth: patientASecondSession,
});
expectStatus(patientASecondLogin, 200, "segunda sessão do paciente");

const mapAfterRelogin = await api("/map-draft", { auth: patientA });
expectStatus(mapAfterRelogin, 200, "Meu mapa preservado depois de novo login");
assert.equal(mapAfterRelogin.payload.fields.length, 3);

const firstTabMapUpdate = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 1,
    request_id: "request-map-first-tab-0002",
    field: {
      type: "answer",
      id: mapItemId,
      value: { response: "contextual", note: "Alteração da primeira aba." },
    },
  },
  auth: patientA,
});
expectStatus(firstTabMapUpdate, 200, "alteração do Meu mapa na primeira aba");
assert.equal(firstTabMapUpdate.payload.field.revision, 2);

const staleSecondTabMapUpdate = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 1,
    request_id: "request-map-stale-tab-0001",
    field: {
      type: "answer",
      id: mapItemId,
      value: { response: "tolerate", note: "Alteração concorrente sintética." },
    },
  },
  auth: patientASecondSession,
});
expectStatus(staleSecondTabMapUpdate, 409, "conflito entre duas abas do Meu mapa");
assert.equal(staleSecondTabMapUpdate.payload.code, "map_draft_field_conflict");
assert.equal(staleSecondTabMapUpdate.payload.field.revision, 2);
assert.equal(staleSecondTabMapUpdate.payload.field.value.response, "contextual");

const resolvedSecondTabMapUpdate = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 2,
    request_id: "request-map-resolved-tab-001",
    field: {
      type: "answer",
      id: mapItemId,
      value: { response: "tolerate", note: "Conflito resolvido de forma sintética." },
    },
  },
  auth: patientASecondSession,
});
expectStatus(resolvedSecondTabMapUpdate, 200, "conflito do Meu mapa resolvido");
assert.equal(resolvedSecondTabMapUpdate.payload.field.revision, 3);

const mapTombstone = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 3,
    request_id: "request-map-tombstone-a-001",
    field: { type: "answer", id: mapItemId, value: null },
  },
  auth: patientA,
});
expectStatus(mapTombstone, 200, "tombstone de campo do Meu mapa");
assert.equal(mapTombstone.payload.field.value, null);
assert.equal(mapTombstone.payload.field.revision, 4);
const mapWithTombstone = await api("/map-draft", { auth: patientA });
assert.equal(
  mapWithTombstone.payload.fields.find((field) => field.type === "answer").value,
  null,
);

const mapClearWithoutCsrf = await api("/map-draft", {
  method: "DELETE",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    request_id: "request-map-clear-no-csrf-1",
  },
  auth: patientA,
  includeCsrf: false,
});
expectStatus(mapClearWithoutCsrf, 403, "limpeza do Meu mapa sem CSRF");

const mapClearWithExtraProperty = await api("/map-draft", {
  method: "DELETE",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    request_id: "request-map-clear-extra-0001",
    patient_id: patientB.user.id,
  },
  auth: patientA,
});
expectStatus(mapClearWithExtraProperty, 400, "limpeza do Meu mapa com dado inesperado");

const mapClearRequestId = "request-map-clear-a-0001";
const clearedMap = await api("/map-draft", {
  method: "DELETE",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    request_id: mapClearRequestId,
  },
  auth: patientA,
});
expectStatus(clearedMap, 200, "limpeza integral do Meu mapa");
assert.equal(clearedMap.payload.generation, 2);
assert.equal(clearedMap.payload.idempotent, false);
await insertSyntheticStaleMapField(patientA.user.id, mapContentVersion);
assert.equal(
  (await patientMapDraftRows(patientA.user.id)).length,
  2,
  "o cenário de regressão deve conter uma linha residual de geração antiga",
);
const idempotentMapClear = await api("/map-draft", {
  method: "DELETE",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    request_id: mapClearRequestId,
  },
  auth: patientA,
});
expectStatus(idempotentMapClear, 200, "repetição idempotente da limpeza do Meu mapa");
assert.equal(idempotentMapClear.payload.generation, 2);
assert.equal(idempotentMapClear.payload.idempotent, true);
assert.deepEqual((await api("/map-draft", { auth: patientA })).payload.fields, []);
assert.deepEqual(
  await patientMapDraftRows(patientA.user.id),
  [
    {
      content_version: mapContentVersion,
      field_type: "state",
      field_id: "__state__",
      generation: 2,
      value: null,
      revision: 1,
      request_id: mapClearRequestId,
    },
  ],
  "limpar deve remover fisicamente respostas, sínteses, posições e tombstones antigos",
);
assert.equal(
  (await patientMapDraftRows(patientB.user.id)).length,
  2,
  "limpar o mapa de um paciente não pode remover o conteúdo de outro",
);

const staleGenerationMapPatch = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 4,
    request_id: "request-map-stale-generation",
    field: { type: "answer", id: mapItemId, value: null },
  },
  auth: patientASecondSession,
});
expectStatus(staleGenerationMapPatch, 409, "aba antiga depois de limpar o Meu mapa");
assert.equal(staleGenerationMapPatch.payload.code, "map_draft_generation_conflict");
assert.equal(staleGenerationMapPatch.payload.generation, 2);
assert.equal(
  (await patientMapDraftRows(patientA.user.id)).length,
  1,
  "uma aba antiga não pode ressuscitar conteúdo apagado",
);

const mapAfterGenerationReset = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 2,
    base_revision: 0,
    request_id: "request-map-new-generation-01",
    field: {
      type: "answer",
      id: mapItemId,
      value: { response: "unknown", note: "Resposta da nova geração." },
    },
  },
  auth: patientA,
});
expectStatus(mapAfterGenerationReset, 200, "campo recriado depois da limpeza");
assert.equal(mapAfterGenerationReset.payload.field.revision, 1);
assert.equal((await api("/map-draft", { auth: patientA })).payload.fields.length, 1);
const oldClearAfterNewContent = await api("/map-draft", {
  method: "DELETE",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    request_id: mapClearRequestId,
  },
  auth: patientASecondSession,
});
expectStatus(
  oldClearAfterNewContent,
  200,
  "repetição da limpeza depois de novo conteúdo",
);
assert.equal(oldClearAfterNewContent.payload.idempotent, true);
assert.equal(
  (await api("/map-draft", { auth: patientA })).payload.fields.length,
  1,
  "repetir uma limpeza antiga não pode apagar conteúdo da geração atual",
);

const therapistMapPatch = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 1,
    base_revision: 0,
    request_id: "request-map-professional-0001",
    field: { type: "answer", id: mapItemId, value: null },
  },
  auth: therapist,
});
expectStatus(therapistMapPatch, 403, "profissional tentando alterar o Meu mapa");

expectStatus(
  await api("/map-sharing", { auth: therapist }),
  403,
  "profissional tentando consultar estado privado de compartilhamento",
);
const mapShareWithoutCsrf = await api("/map-sharing/meu-jeito", {
  method: "PATCH",
  body: { shared: true },
  auth: patientA,
  includeCsrf: false,
});
expectStatus(mapShareWithoutCsrf, 403, "compartilhamento do mapa sem CSRF");
expectStatus(
  await api("/map-sharing/mapa-inexistente", {
    method: "PATCH",
    body: { shared: true },
    auth: patientA,
  }),
  404,
  "compartilhamento de parte inexistente",
);
const shareMapA = await api("/map-sharing/meu-jeito", {
  method: "PATCH",
  body: { shared: true },
  auth: patientA,
});
expectStatus(shareMapA, 200, "compartilhamento explícito do mapa A");
assert.equal(shareMapA.payload.share.map_id, "meu-jeito");
const shareMapB = await api("/map-sharing/meu-jeito", {
  method: "PATCH",
  body: { shared: true },
  auth: patientB,
});
expectStatus(shareMapB, 200, "compartilhamento explícito do mapa B");

const patientShareState = await api("/map-sharing", { auth: patientA });
expectStatus(patientShareState, 200, "paciente consulta compartilhamentos do mapa");
assert.equal(patientShareState.payload.shares.length, 1);
assert.equal(patientShareState.payload.shares[0].viewed_at, null);
const patientCannotReadProfessionalMap = await api(
  `/professional/patients/${patientB.user.id}/map-shares`,
  { auth: patientA },
);
expectStatus(patientCannotReadProfessionalMap, 403, "paciente acessando mapa de outro paciente");

const professionalMapA = await api(
  `/professional/patients/${patientA.user.id}/map-shares`,
  { auth: therapist },
);
expectStatus(professionalMapA, 200, "profissional consulta mapa compartilhado");
assert.equal(professionalMapA.payload.shares.length, 1);
assert.equal(professionalMapA.payload.shares[0].map_id, "meu-jeito");
assert.equal(professionalMapA.payload.shares[0].answers.length, 1);
assert.equal(professionalMapA.payload.shares[0].answers[0].response_label, "Ainda não sei");
assert.equal(professionalMapA.payload.shares[0].is_unread, 1);
assert.doesNotMatch(JSON.stringify(professionalMapA.payload), /already-fits|síntese/iu);

const mapViewedWithoutCsrf = await api(
  `/professional/patients/${patientA.user.id}/map-shares/meu-jeito/viewed`,
  { method: "POST", body: {}, auth: therapist, includeCsrf: false },
);
expectStatus(mapViewedWithoutCsrf, 403, "visualização do mapa sem CSRF");
const markMapViewed = await api(
  `/professional/patients/${patientA.user.id}/map-shares/meu-jeito/viewed`,
  { method: "POST", body: {}, auth: therapist },
);
expectStatus(markMapViewed, 200, "mapa marcado como visualizado");
assert.equal(
  (await api("/map-sharing", { auth: patientA })).payload.shares[0].viewed_at,
  markMapViewed.payload.viewed_at,
);
{
  const sharedAnswers = professionalMapA.payload.shares[0].answers;
  const storedShare = await readStoredRow(
    "SELECT snapshot FROM patient_map_shares WHERE patient_id = ? AND map_id = 'meu-jeito'",
    patientA.user.id,
  );
  assert.ok(String(storedShare.snapshot).startsWith("enc:v1:"), "cópia do mapa gravada cifrada");
  assert.equal(String(storedShare.snapshot).includes("Ainda não sei"), false);
  assert.equal(JSON.stringify(professionalMapA.payload).includes("enc:v1:"), false);

  // Cópia antiga, gravada legível, continua aparecendo igual para o profissional.
  const share = professionalMapA.payload.shares[0];
  await writeStoredRow(
    "UPDATE patient_map_shares SET snapshot = ? WHERE patient_id = ? AND map_id = 'meu-jeito'",
    JSON.stringify({
      content_version: mapContentVersion,
      map_id: share.map_id,
      map_title: share.map_title,
      map_description: share.map_description,
      answers: sharedAnswers,
    }),
    patientA.user.id,
  );
  const legacyShareView = await api(`/professional/patients/${patientA.user.id}/map-shares`, { auth: therapist });
  expectStatus(legacyShareView, 200, "cópia antiga legível do mapa");
  assert.deepEqual(legacyShareView.payload.shares[0].answers, sharedAnswers);

  // Cópia com cifra quebrada: aparece sem respostas, sem derrubar a lista.
  await writeStoredRow(
    "UPDATE patient_map_shares SET snapshot = ? WHERE patient_id = ? AND map_id = 'meu-jeito'",
    BROKEN_CIPHER,
    patientA.user.id,
  );
  const brokenShareView = await api(`/professional/patients/${patientA.user.id}/map-shares`, { auth: therapist });
  expectStatus(brokenShareView, 200, "cópia do mapa que não abre");
  assert.equal(brokenShareView.payload.shares[0].content_unavailable, true);
  assert.deepEqual(brokenShareView.payload.shares[0].answers, []);
  const exportWithBrokenShare = await api("/export", { auth: patientA });
  expectStatus(exportWithBrokenShare, 200, "exportação com cópia que não abre");
  assert.equal(JSON.stringify(exportWithBrokenShare.payload).includes("enc:v1:"), false);

  // Campo do rascunho: antigo legível continua; cifra quebrada some da tela
  // e não pode ser sobrescrita.
  const draftBefore = await api("/map-draft", { auth: patientA });
  const answerField = draftBefore.payload.fields.find((field) => field.type === "answer" && field.id === mapItemId);
  const storedAnswer = await readStoredRow(
    "SELECT value FROM patient_map_draft_fields WHERE patient_id = ? AND field_type = 'answer' AND field_id = ?",
    patientA.user.id,
    mapItemId,
  );
  await writeStoredRow(
    "UPDATE patient_map_draft_fields SET value = ? WHERE patient_id = ? AND field_type = 'answer' AND field_id = ?",
    JSON.stringify(answerField.value),
    patientA.user.id,
    mapItemId,
  );
  const legacyDraft = await api("/map-draft", { auth: patientA });
  expectStatus(legacyDraft, 200, "rascunho com campo antigo legível");
  assert.deepEqual(
    legacyDraft.payload.fields.find((field) => field.type === "answer" && field.id === mapItemId).value,
    answerField.value,
  );
  await writeStoredRow(
    "UPDATE patient_map_draft_fields SET value = ? WHERE patient_id = ? AND field_type = 'answer' AND field_id = ?",
    BROKEN_CIPHER,
    patientA.user.id,
    mapItemId,
  );
  const brokenDraft = await api("/map-draft", { auth: patientA });
  expectStatus(brokenDraft, 200, "rascunho com campo que não abre");
  assert.equal(brokenDraft.payload.fields.some((field) => field.type === "answer" && field.id === mapItemId), false);
  expectStatus(
    await api("/map-draft", {
      method: "PATCH",
      body: {
        content_version: mapContentVersion,
        generation: brokenDraft.payload.generation,
        base_revision: answerField.revision,
        request_id: "map-request-sintetico-quebrado-0001",
        field: { type: "answer", id: mapItemId, value: { response: "curious", note: "" } },
      },
      auth: patientA,
    }),
    409,
    "campo do mapa que não abre não pode ser sobrescrito",
  );
  await writeStoredRow(
    "UPDATE patient_map_draft_fields SET value = ? WHERE patient_id = ? AND field_type = 'answer' AND field_id = ?",
    storedAnswer.value,
    patientA.user.id,
    mapItemId,
  );
  assert.equal(JSON.stringify(await serializedAccessLogs()).includes("Observação"), false);
}

const revokeMapShare = await api("/map-sharing/meu-jeito", {
  method: "PATCH",
  body: { shared: false },
  auth: patientA,
});
expectStatus(revokeMapShare, 200, "retirada do compartilhamento do mapa");
assert.equal(await patientMapShareRowCount(patientA.user.id), 0);
assert.deepEqual(
  (
    await api(`/professional/patients/${patientA.user.id}/map-shares`, {
      auth: therapist,
    })
  ).payload.shares,
  [],
);
expectStatus(
  await api("/map-sharing/meu-jeito", {
    method: "PATCH",
    body: { shared: true },
    auth: patientA,
  }),
  200,
  "novo compartilhamento do mapa para testar encerramento de acesso",
);
const clearMapWithShare = await api("/map-draft", {
  method: "DELETE",
  body: {
    content_version: mapContentVersion,
    generation: 2,
    request_id: "request-map-clear-shared-0001",
  },
  auth: patientA,
});
expectStatus(clearMapWithShare, 200, "limpeza de mapa com cópia compartilhada");
assert.deepEqual(
  await patientMapDraftRows(patientA.user.id),
  [
    {
      content_version: mapContentVersion,
      field_type: "state",
      field_id: "__state__",
      generation: 3,
      value: null,
      revision: 2,
      request_id: "request-map-clear-shared-0001",
    },
  ],
  "uma nova limpeza também deve preservar somente o estado mínimo",
);
assert.equal(
  await patientMapShareRowCount(patientA.user.id),
  0,
  "limpar o mapa deve apagar também suas cópias compartilhadas",
);
expectStatus(
  await api("/map-draft", {
    method: "PATCH",
    body: {
      content_version: mapContentVersion,
      generation: 3,
      base_revision: 0,
      request_id: "request-map-after-shared-clear",
      field: {
        type: "answer",
        id: mapItemId,
        value: { response: "fits", note: "Nova resposta sintética." },
      },
    },
    auth: patientA,
  }),
  200,
  "novo campo após limpar mapa compartilhado",
);
expectStatus(
  await api("/map-sharing/meu-jeito", {
    method: "PATCH",
    body: { shared: true },
    auth: patientA,
  }),
  200,
  "compartilhamento recriado para testar encerramento de acesso",
);
const delayedOldClearAfterNewShare = await api("/map-draft", {
  method: "DELETE",
  body: {
    content_version: mapContentVersion,
    generation: 2,
    request_id: "request-map-clear-shared-0001",
  },
  auth: patientA,
});
expectStatus(
  delayedOldClearAfterNewShare,
  200,
  "repetição antiga da limpeza depois de um novo compartilhamento",
);
assert.equal(delayedOldClearAfterNewShare.payload.idempotent, true);
assert.equal(
  await patientMapShareRowCount(patientA.user.id),
  1,
  "repetir uma limpeza antiga não pode revogar um compartilhamento novo",
);
assert.equal(
  (await api("/map-draft", { auth: patientA })).payload.fields.length,
  1,
  "repetir uma limpeza antiga não pode remover conteúdo da geração atual",
);

const revokeSessionsWithoutCsrf = await api("/account/sessions", {
  method: "DELETE",
  body: { current_password: synthetic.patientPasswordA },
  auth: patientA,
  includeCsrf: false,
});
expectStatus(revokeSessionsWithoutCsrf, 403, "revogação de sessões sem CSRF");

const revokeSessionsWithoutPassword = await api("/account/sessions", {
  method: "DELETE",
  body: {},
  auth: patientA,
});
expectStatus(
  revokeSessionsWithoutPassword,
  400,
  "revogação de sessões sem informar a senha atual",
);

const revokeSessionsWrongPassword = await api("/account/sessions", {
  method: "DELETE",
  body: { current_password: "SenhaPacienteIncorreta123" },
  auth: patientA,
});
expectStatus(
  revokeSessionsWrongPassword,
  400,
  "revogação de sessões com a senha atual incorreta",
);
expectStatus(
  await api("/entries", { auth: patientASecondSession }),
  200,
  "segunda sessão preservada após confirmação inválida",
);

const revokePatientSessions = await api("/account/sessions", {
  method: "DELETE",
  body: { current_password: synthetic.patientPasswordA },
  auth: patientA,
});
expectStatus(revokePatientSessions, 204, "revogação de todas as sessões do paciente");
expectStatus(
  await api("/entries", { auth: patientA }),
  401,
  "sessão atual encerrada pela revogação global",
);
expectStatus(
  await api("/entries", { auth: patientASecondSession }),
  401,
  "segunda sessão encerrada pela revogação global",
);

const patientReloginAfterSessionRevocation = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    password: synthetic.patientPasswordA,
  },
  auth: patientA,
});
expectStatus(
  patientReloginAfterSessionRevocation,
  200,
  "novo login depois de encerrar todos os dispositivos",
);
expectStatus(
  await api("/entries", { auth: patientA }),
  200,
  "registros preservados após encerrar todas as sessões",
);

const patientCannotListProfessional = await api("/professional/patients", {
  auth: patientA,
});
expectStatus(patientCannotListProfessional, 403, "paciente no endpoint profissional");
const patientCannotListAccesses = await api("/professional/accesses", {
  auth: patientA,
});
expectStatus(patientCannotListAccesses, 403, "paciente listando acessos");
const patientCannotCreateInvite = await api("/invitations", {
  method: "POST",
  body: { valid_days: 7 },
  auth: patientA,
});
expectStatus(patientCannotCreateInvite, 403, "paciente criando convite");

const summaries = await api("/professional/patients", { auth: therapist });
expectStatus(summaries, 200, "lista profissional por paciente");
assert.equal(summaries.payload.patients.length, 2);
assert.equal(new Set(summaries.payload.patients.map((item) => item.patient_id)).size, 2);
assert.ok(summaries.payload.patients.every((item) => item.patient_name === synthetic.sharedName));
assert.ok(summaries.payload.patients.every((item) => item.shared_count === 1));
assert.ok(summaries.payload.patients.every((item) => item.unread_count === 1));
assert.ok(summaries.payload.patients.every((item) => item.shared_map_count === 1));
assert.ok(summaries.payload.patients.every((item) => item.unread_map_count === 1));
assert.deepEqual(summaries.payload.activity, {
  total_count: 3,
  shared_count: 2,
  private_count: 1,
});
assert.equal(
  summaries.payload.patients.find(
    (patient) => patient.patient_id === patientA.user.id,
  ).private_count,
  1,
);
assert.equal(
  summaries.payload.patients.find(
    (patient) => patient.patient_id === patientB.user.id,
  ).private_count,
  0,
);
assert.doesNotMatch(JSON.stringify(summaries.payload), /example\.test|password|recovery|totp/iu);

const entriesForA = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
expectStatus(entriesForA, 200, "registros compartilhados do paciente A");
assert.deepEqual(entriesForA.payload.entries.map((entry) => entry.id), [sharedEntryA]);
assert.equal(entriesForA.payload.entries[0].emotion, "Ansiedade / Alívio");
assert.match(entriesForA.payload.entries[0].happened, /<script>texto<\/script>/u);
assert.equal(entriesForA.payload.entries[0].is_unread, 1);
assert.equal(entriesForA.payload.entries[0].viewed_at, null);
assert.deepEqual(
  entriesForA.payload.entries[0].thought_review,
  winningThoughtReview,
  "o profissional recebe a revisão somente junto do registro compartilhado",
);
assert.ok(!entriesForA.payload.entries.some((entry) => entry.id === privateEntryA));
assert.doesNotMatch(
  JSON.stringify(entriesForA.payload),
  /inteiramente privada|Conteúdo privado sintético e invisível/iu,
  "o acesso profissional não pode receber a revisão de um registro privado",
);

const entriesForB = await api(
  `/professional/patients/${patientB.user.id}/entries`,
  { auth: therapist },
);
expectStatus(entriesForB, 200, "registros compartilhados do paciente B");
assert.deepEqual(entriesForB.payload.entries.map((entry) => entry.id), [sharedEntryB]);
assert.equal(entriesForB.payload.entries[0].is_unread, 1);
assert.equal(entriesForB.payload.entries[0].thought_review, null);

const patientCannotMarkViewed = await api(
  `/professional/entries/${sharedEntryB}/viewed`,
  {
    method: "POST",
    body: {},
    auth: patientA,
  },
);
expectStatus(
  patientCannotMarkViewed,
  403,
  "paciente marcando registro como visto",
);
const viewedWithoutCsrf = await api(
  `/professional/entries/${sharedEntryA}/viewed`,
  {
    method: "POST",
    body: {},
    auth: therapist,
    includeCsrf: false,
  },
);
expectStatus(viewedWithoutCsrf, 403, "leitura profissional sem CSRF");
const unknownEntryViewed = await api(
  "/professional/entries/entry_inexistente/viewed",
  {
    method: "POST",
    body: {},
    auth: therapist,
  },
);
expectStatus(unknownEntryViewed, 404, "leitura de registro sem acesso");
const markEntryAViewed = await api(
  `/professional/entries/${sharedEntryA}/viewed`,
  {
    method: "POST",
    body: {},
    auth: therapist,
  },
);
expectStatus(markEntryAViewed, 200, "registro marcado como visto");
assert.ok(new Date(markEntryAViewed.payload.viewed_at).getTime() <= Date.now());
const entriesAfterViewed = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
expectStatus(entriesAfterViewed, 200, "lista após leitura profissional");
assert.equal(entriesAfterViewed.payload.entries[0].is_unread, 0);
assert.equal(
  entriesAfterViewed.payload.entries[0].viewed_at,
  markEntryAViewed.payload.viewed_at,
);
const summariesAfterViewed = await api("/professional/patients", {
  auth: therapist,
});
expectStatus(summariesAfterViewed, 200, "contadores após leitura profissional");
assert.equal(
  summariesAfterViewed.payload.patients.find(
    (patient) => patient.patient_id === patientA.user.id,
  ).unread_count,
  0,
);
const patientEntriesAfterViewed = await api("/entries", { auth: patientA });
expectStatus(
  patientEntriesAfterViewed,
  200,
  "paciente consulta a situação de visualização",
);
assert.equal(
  patientEntriesAfterViewed.payload.entries.find(
    (entry) => entry.id === sharedEntryA,
  ).viewed_at,
  markEntryAViewed.payload.viewed_at,
);
assert.equal(
  summariesAfterViewed.payload.patients.find(
    (patient) => patient.patient_id === patientB.user.id,
  ).unread_count,
  1,
);

const initialAccesses = await api("/professional/accesses", { auth: therapist });
expectStatus(initialAccesses, 200, "lista profissional de acessos");
assert.equal(initialAccesses.payload.patients.length, 2);
assert.ok(
  initialAccesses.payload.patients.every(
    (patient) => patient.access_status === "active",
  ),
);
assert.doesNotMatch(
  JSON.stringify(initialAccesses.payload),
  /email|password|recovery|totp/iu,
);

const patientCannotRevokeAccess = await api(
  `/professional/patients/${patientB.user.id}/access`,
  {
    method: "PATCH",
    body: { active: false },
    auth: patientA,
  },
);
expectStatus(patientCannotRevokeAccess, 403, "paciente revogando outro acesso");

const unknownPatientAccess = await api(
  "/professional/patients/patient_inexistente/access",
  {
    method: "PATCH",
    body: { active: false },
    auth: therapist,
  },
);
expectStatus(unknownPatientAccess, 404, "revogação sem vínculo");

const revokePatientA = await api(
  `/professional/patients/${patientA.user.id}/access`,
  {
    method: "PATCH",
    body: { active: false },
    auth: therapist,
  },
);
expectStatus(revokePatientA, 200, "revogação de acesso do paciente");
assert.equal(revokePatientA.payload.access_status, "revoked");

const revokedPatientSession = await api("/entries", { auth: patientA });
expectStatus(revokedPatientSession, 401, "sessão encerrada após revogação");

const revokedPatientWrongPassword = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    password: "SenhaIncorreta123",
  },
});
expectStatus(
  revokedPatientWrongPassword,
  401,
  "login revogado com senha incorreta",
);
assert.equal(
  revokedPatientWrongPassword.payload.error,
  unknownAccountLogin.payload.error,
);
assert.equal(revokedPatientWrongPassword.response.headers.get("set-cookie"), null);

const revokedPatientLogin = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    password: synthetic.patientPasswordA,
  },
});
expectStatus(revokedPatientLogin, 403, "login após revogação");
assert.equal(
  revokedPatientLogin.payload.error,
  "Seu acesso à Área do paciente foi encerrado porque este recurso é exclusivo para pacientes em acompanhamento atual. Se acredita que houve um engano, fale com Mateus.",
);
assert.equal(
  revokedPatientLogin.response.headers.get("set-cookie"),
  null,
  "login revogado não deve criar sessão",
);

const disabledRecoveryState = await accountSecurityState(patientA.user.id);
const disabledPatientRecovery = await api("/recover", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    recovery_code: recoveryA,
    new_password: "SenhaPacienteDesativado123",
  },
  clientIp: "198.51.100.68",
});
expectStatus(disabledPatientRecovery, 400, "recuperação de paciente sem acesso ativo");
assert.deepEqual(disabledPatientRecovery.payload, {
  error: "Não foi possível confirmar o código de recuperação.",
});
assert.equal(disabledPatientRecovery.response.headers.get("set-cookie"), null);
assert.deepEqual(
  await accountSecurityState(patientA.user.id),
  disabledRecoveryState,
  "recuperação recusada não pode alterar credenciais nem sessões",
);

const accessesAfterRevocation = await api("/professional/accesses", {
  auth: therapist,
});
assert.equal(
  accessesAfterRevocation.payload.patients.find(
    (patient) => patient.patient_id === patientA.user.id,
  ).access_status,
  "revoked",
);
const professionalAfterPatientRevocation = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
assert.deepEqual(professionalAfterPatientRevocation.payload.entries, []);
assert.equal(
  await patientMapShareRowCount(patientA.user.id),
  0,
  "encerrar o acesso deve apagar as cópias compartilhadas do mapa",
);

const restorePatientA = await api(
  `/professional/patients/${patientA.user.id}/access`,
  {
    method: "PATCH",
    body: { active: true },
    auth: therapist,
  },
);
expectStatus(restorePatientA, 200, "restauração de acesso do paciente");
assert.equal(restorePatientA.payload.access_status, "active");
const restoredPatientLogin = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    password: synthetic.patientPasswordA,
  },
  auth: patientA,
});
expectStatus(restoredPatientLogin, 200, "login após restauração");
const patientReviewsAfterAccessRestore = await api("/entries", {
  auth: patientA,
});
expectStatus(
  patientReviewsAfterAccessRestore,
  200,
  "revisões preservadas durante o acesso encerrado",
);
assert.equal(
  patientReviewsAfterAccessRestore.payload.entries.find(
    (entry) => entry.id === sharedEntryA,
  ).thought_review.revision,
  2,
);
assert.equal(
  patientReviewsAfterAccessRestore.payload.entries.find(
    (entry) => entry.id === privateEntryA,
  ).thought_review.source_thought,
  "Revisão que deve continuar inteiramente privada.",
);
const professionalAfterRestore = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
assert.deepEqual(professionalAfterRestore.payload.entries.map((entry) => entry.id), [
  sharedEntryA,
]);

const unknownPatient = await api("/professional/patients/patient_inexistente/entries", {
  auth: therapist,
});
expectStatus(unknownPatient, 200, "identificador de paciente sem vínculo");
assert.deepEqual(unknownPatient.payload.entries, []);

const patientAEditsB = await api(`/entries/${sharedEntryB}`, {
  method: "PATCH",
  body: {
    title: "Tentativa sintética",
    happened: "Não deve alterar.",
    body: "",
    thoughts: "",
    urge: "",
    emotion: "",
    intensity: 5,
    message: "",
  },
  auth: patientA,
});
expectStatus(patientAEditsB, 404, "paciente A editando registro de B");
const patientADeletesB = await api(`/entries/${sharedEntryB}`, {
  method: "DELETE",
  auth: patientA,
});
expectStatus(patientADeletesB, 404, "paciente A excluindo registro de B");

const professionalEditsEntry = await api(`/entries/${sharedEntryB}`, {
  method: "PATCH",
  body: {
    title: "Tentativa profissional",
    happened: "Não deve alterar.",
    body: "",
    thoughts: "",
    urge: "",
    emotion: "",
    intensity: 5,
    message: "",
  },
  auth: therapist,
});
expectStatus(professionalEditsEntry, 403, "profissional editando registro");

const updatedText = "Texto sintético atualizado enquanto compartilhado.";
const patientUpdate = await api(`/entries/${sharedEntryA}`, {
  method: "PATCH",
  body: {
    title: "Registro sintético atualizado",
    happened: updatedText,
    body: "",
    thoughts: "",
    urge: "",
    emotion: "Calma / Curiosidade",
    intensity: 0,
    message: "",
  },
  auth: patientA,
});
expectStatus(patientUpdate, 200, "edição pelo proprietário");
assertStoredEntryEncrypted(
  await storedEntryRow(sharedEntryA),
  { title: "Registro sintético atualizado", happened: updatedText, emotion: "Calma / Curiosidade" },
  "registro compartilhado depois de editado",
);
const updatedProfessionalView = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
assert.equal(updatedProfessionalView.payload.entries[0].happened, updatedText);
assert.equal(updatedProfessionalView.payload.entries[0].is_unread, 1);
assert.equal(
  updatedProfessionalView.payload.entries[0].thought_review.source_thought,
  "Pensamento sintético.",
  "editar o pensamento original não pode apagar nem sobrescrever a revisão",
);

const sharingRevoked = await api(`/entries/${sharedEntryA}/sharing`, {
  method: "PATCH",
  body: { shared: false },
  auth: patientA,
});
expectStatus(sharingRevoked, 200, "retirada do compartilhamento");
const afterRevocation = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
assert.deepEqual(afterRevocation.payload.entries, []);
const activityAfterRevocation = await api("/professional/patients", {
  auth: therapist,
});
const patientAActivity = activityAfterRevocation.payload.patients.find(
  (patient) => patient.patient_id === patientA.user.id,
);
assert.equal(patientAActivity.shared_count, 0);
assert.equal(patientAActivity.private_count, 2);

const sharedAgain = await api(`/entries/${sharedEntryA}/sharing`, {
  method: "PATCH",
  body: { shared: true },
  auth: patientA,
});
expectStatus(sharedAgain, 200, "novo compartilhamento");
const afterSharingAgain = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
assert.deepEqual(afterSharingAgain.payload.entries.map((entry) => entry.id), [sharedEntryA]);
assert.equal(afterSharingAgain.payload.entries[0].is_unread, 1);

const viewedBeforeThoughtReviewEdit = await api(
  `/professional/entries/${sharedEntryA}/viewed`,
  {
    method: "POST",
    body: {},
    auth: therapist,
  },
);
expectStatus(
  viewedBeforeThoughtReviewEdit,
  200,
  "visualização antes de editar a revisão",
);
const editedThoughtReview = await api(
  `/entries/${sharedEntryA}/thought-review`,
  {
    method: "PATCH",
    body: {
      source_thought: winningThoughtReview.source_thought,
      supporting_context: winningThoughtReview.supporting_context,
      missing_context: "Uma informação sintética que não combina totalmente.",
      alternative_view: "Uma leitura alternativa sintética e não otimista.",
      current_view: "A interpretação ficou um pouco mais incerta.",
      expected_revision: winningThoughtReview.revision,
    },
    auth: patientA,
  },
);
expectStatus(editedThoughtReview, 200, "edição da revisão compartilhada");
assert.equal(editedThoughtReview.payload.thought_review.revision, 3);
const professionalAfterThoughtReviewEdit = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
expectStatus(
  professionalAfterThoughtReviewEdit,
  200,
  "leitura profissional após editar a revisão",
);
assert.equal(
  professionalAfterThoughtReviewEdit.payload.entries[0].is_unread,
  1,
  "editar a revisão deve tornar o registro compartilhado não lido",
);
assert.equal(
  professionalAfterThoughtReviewEdit.payload.entries[0].thought_review.current_view,
  "A interpretação ficou um pouco mais incerta.",
);
const patientAfterThoughtReviewEdit = await api("/entries", { auth: patientA });
assert.equal(
  patientAfterThoughtReviewEdit.payload.entries.find(
    (entry) => entry.id === sharedEntryA,
  ).thought_review.revision,
  3,
);
const finalEntryView = await api(
  `/professional/entries/${sharedEntryA}/viewed`,
  {
    method: "POST",
    body: {},
    auth: therapist,
  },
);
expectStatus(finalEntryView, 200, "visualização final da revisão");

const exportDeletedAnswer = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 3,
    base_revision: 0,
    request_id: "request-export-answer-create",
    field: {
      type: "answer",
      id: "meu-jeito.01.2",
      value: { response: "curious", note: "Será apagada antes da cópia." },
    },
  },
  auth: patientA,
});
expectStatus(exportDeletedAnswer, 200, "resposta temporária antes da exportação");
expectStatus(
  await api("/map-draft", {
    method: "PATCH",
    body: {
      content_version: mapContentVersion,
      generation: 3,
      base_revision: exportDeletedAnswer.payload.field.revision,
      request_id: "request-export-answer-delete",
      field: { type: "answer", id: "meu-jeito.01.2", value: null },
    },
    auth: patientA,
  }),
  200,
  "resposta apagada antes da exportação",
);
const exportDeletedSynthesis = await api("/map-draft", {
  method: "PATCH",
  body: {
    content_version: mapContentVersion,
    generation: 3,
    base_revision: 0,
    request_id: "request-export-synth-create",
    field: {
      type: "synthesis",
      id: "want-more",
      value: "Síntese temporária que será apagada.",
    },
  },
  auth: patientA,
});
expectStatus(exportDeletedSynthesis, 200, "síntese temporária antes da exportação");
expectStatus(
  await api("/map-draft", {
    method: "PATCH",
    body: {
      content_version: mapContentVersion,
      generation: 3,
      base_revision: exportDeletedSynthesis.payload.field.revision,
      request_id: "request-export-synth-delete",
      field: { type: "synthesis", id: "want-more", value: null },
    },
    auth: patientA,
  }),
  200,
  "síntese apagada antes da exportação",
);

const mapSharedForExport = await api("/map-sharing/meu-jeito", {
  method: "PATCH",
  body: { shared: true },
  auth: patientA,
});
expectStatus(mapSharedForExport, 200, "mapa compartilhado para exportação");
const mapViewedForExport = await api(
  `/professional/patients/${patientA.user.id}/map-shares/meu-jeito/viewed`,
  { method: "POST", body: {}, auth: therapist },
);
expectStatus(mapViewedForExport, 200, "visualização do mapa antes da exportação");
expectStatus(
  await api("/export"),
  401,
  "exportação sem sessão",
);
expectStatus(
  await api("/export", { auth: therapist }),
  403,
  "exportação com sessão profissional",
);

const noticeComposePath = `/professional/patients/${patientA.user.id}/notices`;
const noticeInput = {
  title: "Aviso sintético de integração",
  body: "Texto exclusivamente sintético para verificar o fluxo HTTP de avisos.",
  client_request_id: "request-http-notice-synthetic-01",
};
expectStatus(await api("/notices"), 401, "avisos sem sessão");
expectStatus(await api("/notices", { auth: therapist }), 403, "profissional na lista exclusiva do paciente");
expectStatus(await api(noticeComposePath, { method: "POST", body: noticeInput, auth: patientA }), 403, "paciente tentando enviar aviso profissional");
expectStatus(await api(noticeComposePath, { method: "POST", body: noticeInput, auth: therapist, includeCsrf: false }), 403, "aviso sem CSRF");
expectStatus(await api(noticeComposePath, { method: "POST", body: noticeInput, auth: therapist, includeOrigin: false }), 403, "aviso sem origem confiável");
const createdNotice = await api(noticeComposePath, { method: "POST", body: noticeInput, auth: therapist });
expectStatus(createdNotice, 201, "criação HTTP de aviso");
assert.equal(createdNotice.payload.idempotent, false);
assert.deepEqual(Object.keys(createdNotice.payload.notice).sort(), ["body", "created_at", "id", "read_at", "title"]);
assert.equal(createdNotice.payload.notice.read_at, null);
assert.match(createdNotice.response.headers.get("cache-control") ?? "", /no-store/iu);
const repeatedNotice = await api(noticeComposePath, { method: "POST", body: noticeInput, auth: therapist });
expectStatus(repeatedNotice, 200, "repetição idempotente do aviso");
assert.deepEqual(repeatedNotice.payload, { notice: createdNotice.payload.notice, idempotent: true });
const patientNotices = await api("/notices", { auth: patientA });
expectStatus(patientNotices, 200, "lista HTTP de avisos do paciente");
assert.deepEqual(patientNotices.payload, { notices: [createdNotice.payload.notice], unread_count: 1, next_cursor: null });
const noticeReadPath = `/notices/${createdNotice.payload.notice.id}/read`;
expectStatus(await api(noticeReadPath, { method: "POST", body: {}, auth: patientB }), 404, "outro paciente não pode ler aviso");
const readNotice = await api(noticeReadPath, { method: "POST", body: {}, auth: patientA });
expectStatus(readNotice, 200, "marcação HTTP de aviso lido");
assert.ok(Date.parse(readNotice.payload.notice.read_at));
const repeatedReadNotice = await api(noticeReadPath, { method: "POST", body: {}, auth: patientA });
expectStatus(repeatedReadNotice, 200, "leitura repetida preserva data original");
assert.equal(repeatedReadNotice.payload.notice.read_at, readNotice.payload.notice.read_at);
const professionalNotices = await api(noticeComposePath, { auth: therapist });
expectStatus(professionalNotices, 200, "histórico HTTP de avisos do profissional");
assert.deepEqual(professionalNotices.payload, { notices: [readNotice.payload.notice], unread_count: 0, next_cursor: null });

const exportResult = await api("/export", { auth: patientA });
expectStatus(exportResult, 200, "exportação do paciente");
assert.match(
  exportResult.response.headers.get("content-disposition") ?? "",
  /meus-dados-area-do-paciente\.json/u,
);
assert.equal(exportResult.payload.format, "area-do-paciente-export");
assert.equal(exportResult.payload.format_version, 4);
assert.deepEqual(exportResult.payload.notices, [readNotice.payload.notice]);
assert.equal(exportResult.payload.account.display_name, synthetic.sharedName);
assert.equal(exportResult.payload.account.account_type, "patient");
assert.equal(exportResult.payload.account.account_status, "active");
assert.equal(exportResult.payload.account.care_access.status, "active");
assert.ok(
  exportResult.payload.entries.some((entry) => entry.id === sharedEntryA),
  "entries deve continuar no nível principal por compatibilidade",
);
const exportedSharedEntry = exportResult.payload.entries.find(
  (entry) => entry.id === sharedEntryA,
);
const exportedPrivateEntry = exportResult.payload.entries.find(
  (entry) => entry.id === privateEntryA,
);
assert.equal(exportedPrivateEntry.sharing.status, "private");
assert.equal(
  exportedPrivateEntry.thought_review.source_thought,
  "Revisão que deve continuar inteiramente privada.",
  "a cópia do titular inclui a própria revisão privada",
);
assert.equal(exportedSharedEntry.sharing.status, "shared");
assert.equal(
  exportedSharedEntry.sharing.viewed_at,
  finalEntryView.payload.viewed_at,
);
assert.equal(
  exportedSharedEntry.thought_review.current_view,
  "A interpretação ficou um pouco mais incerta.",
);
assert.equal(
  "revision" in exportedSharedEntry.thought_review,
  false,
  "a cópia do titular não deve expor metadado técnico de concorrência",
);
assert.match(exportedSharedEntry.sharing.viewed_at_meaning, /não significa resposta/iu);
assert.equal(exportResult.payload.patient_map.draft.content_version, mapContentVersion);
assert.equal(exportResult.payload.patient_map.draft.answers.length, 1);
assert.equal(
  exportResult.payload.patient_map.draft.answers[0].note,
  "Nova resposta sintética.",
);
assert.equal(exportResult.payload.patient_map.draft.synthesis.length, 0);
assert.equal(
  exportResult.payload.patient_map.draft.answers.some(
    (answer) => answer.item_id === "meu-jeito.01.2",
  ),
  false,
  "conteúdo apagado do mapa não pode entrar na exportação",
);
assert.equal(exportResult.payload.patient_map.sharing.active_copies.length, 1);
assert.equal(
  exportResult.payload.patient_map.sharing.active_copies[0].viewed_at,
  mapViewedForExport.payload.viewed_at,
);
assert.match(
  exportResult.payload.patient_map.sharing.active_copies[0].viewed_at_meaning,
  /não significa resposta/iu,
);

const exportedKeys = new Set();
function collectExportedKeys(value) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach(collectExportedKeys);
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    exportedKeys.add(key);
    collectExportedKeys(child);
  }
}
collectExportedKeys(exportResult.payload);
for (const forbiddenKey of [
  "email_hash",
  "password_salt",
  "password_hash",
  "password_iterations",
  "recovery_salt",
  "recovery_hash",
  "totp_secret",
  "totp_enabled",
  "last_totp_counter",
  "therapist_id",
  "patient_id",
  "token_hash",
  "csrf_token",
  "request_id",
  "client_request_id",
  "generation",
  "revision",
  "snapshot",
  "access_logs",
  "sessions",
]) {
  assert.equal(
    exportedKeys.has(forbiddenKey),
    false,
    `a exportação não pode conter ${forbiddenKey}`,
  );
}

const noticeRemovalPath = `${noticeComposePath}/${createdNotice.payload.notice.id}`;
expectStatus(await api(noticeRemovalPath, { method: "DELETE", auth: patientA }), 403, "paciente não pode excluir aviso profissional");
expectStatus(await api(noticeRemovalPath, { method: "DELETE", auth: therapist }), 204, "exclusão HTTP de aviso");
expectStatus(await api(noticeReadPath, { method: "POST", body: {}, auth: patientA }), 404, "aviso removido não pode ser lido");
expectStatus(await api(noticeComposePath, { method: "POST", body: noticeInput, auth: therapist }), 409, "repetição tardia não ressuscita aviso removido");
const exportAfterNoticeDeletion = await api("/export", { auth: patientA });
expectStatus(exportAfterNoticeDeletion, 200, "exportação depois da remoção do aviso");
assert.deepEqual(exportAfterNoticeDeletion.payload.notices, []);
const noticeAudit = await serializedAccessLogs();
for (const secretValue of [noticeInput.title, noticeInput.body, noticeInput.client_request_id]) {
  assert.equal(noticeAudit.includes(secretValue), false, "auditoria HTTP não pode conter texto ou chave de envio de aviso");
}

const invitations = await api("/invitations", { auth: therapist });
expectStatus(invitations, 200, "lista de convites");
assert.ok(
  invitations.payload.invitations.some(
    (invitation) => invitation.id === invitationToRevoke.id && invitation.status === "revoked",
  ),
);
assert.ok(
  invitations.payload.invitations.some(
    (invitation) => invitation.id === invitationA.id && invitation.status === "used",
  ),
);
assert.ok(
  invitations.payload.invitations.some(
    (invitation) =>
      invitation.id === invitationForAgeCheck.id && invitation.status === "active",
  ),
);
assert.ok(
  invitations.payload.invitations.some(
    (invitation) =>
      invitation.id === invitationToExpire.id && invitation.status === "expired",
  ),
);
assert.ok(invitations.payload.invitations.every((invitation) => !("code" in invitation)));

const deletedSharedEntry = await api(`/entries/${sharedEntryA}`, {
  method: "DELETE",
  auth: patientA,
});
expectStatus(deletedSharedEntry, 204, "exclusão de registro pelo proprietário");
assert.equal(
  await entryThoughtReviewRowCount(sharedEntryA),
  0,
  "excluir o registro deve excluir a revisão anexada em cascata",
);
const afterEntryDeletion = await api(
  `/professional/patients/${patientA.user.id}/entries`,
  { auth: therapist },
);
assert.deepEqual(afterEntryDeletion.payload.entries, []);

const patientCannotIssueRecovery = await api(
  `/professional/patients/${patientB.user.id}/recovery-code`,
  {
    method: "POST",
    body: {
      current_password: synthetic.therapistPassword,
      totp: "000000",
    },
    auth: patientA,
  },
);
expectStatus(
  patientCannotIssueRecovery,
  403,
  "paciente tentando gerar recuperação de outra conta",
);

const assistedRecoveryWithoutCsrf = await api(
  `/professional/patients/${patientA.user.id}/recovery-code`,
  {
    method: "POST",
    body: {
      current_password: synthetic.therapistPassword,
      totp: "000000",
    },
    auth: therapist,
    includeCsrf: false,
  },
);
expectStatus(
  assistedRecoveryWithoutCsrf,
  403,
  "recuperação assistida sem CSRF",
);

const assistedRecoveryWithoutPassword = await api(
  `/professional/patients/${patientA.user.id}/recovery-code`,
  {
    method: "POST",
    body: {
      current_password: "SenhaProfissionalIncorreta123",
      totp: "000000",
    },
    auth: therapist,
  },
);
expectStatus(
  assistedRecoveryWithoutPassword,
  400,
  "recuperação assistida sem senha profissional válida",
);

const assistedRecoveryWithoutMfa = await api(
  `/professional/patients/${patientA.user.id}/recovery-code`,
  {
    method: "POST",
    body: {
      current_password: synthetic.therapistPassword,
      totp: "000000",
    },
    auth: therapist,
  },
);
expectStatus(
  assistedRecoveryWithoutMfa,
  400,
  "recuperação assistida sem MFA válido",
);

const assistedRecovery = await api(
  `/professional/patients/${patientA.user.id}/recovery-code`,
  {
    method: "POST",
    body: {
      current_password: synthetic.therapistPassword,
      totp: totp(setup.payload.totp_secret, Date.now() + 30_000),
    },
    auth: therapist,
  },
);
expectStatus(assistedRecovery, 201, "recuperação assistida pelo profissional");
assert.match(
  assistedRecovery.payload.recovery_code,
  /^[A-Z2-9]{5}(?:-[A-Z2-9]{5}){3}$/u,
);
assert.ok(new Date(assistedRecovery.payload.expires_at).getTime() > Date.now());
const patientSessionAfterAssistedRecovery = await api("/entries", { auth: patientA });
expectStatus(
  patientSessionAfterAssistedRecovery,
  401,
  "sessão encerrada após recuperação assistida",
);

const revokeAfterAssistedRecovery = await api(
  `/professional/patients/${patientA.user.id}/access`,
  {
    method: "PATCH",
    body: { active: false },
    auth: therapist,
  },
);
expectStatus(
  revokeAfterAssistedRecovery,
  200,
  "revogação após recuperação assistida",
);
const restoreAfterAssistedRecovery = await api(
  `/professional/patients/${patientA.user.id}/access`,
  {
    method: "PATCH",
    body: { active: true },
    auth: therapist,
  },
);
expectStatus(
  restoreAfterAssistedRecovery,
  200,
  "restauração após recuperação assistida",
);
const invalidatedByAccessChange = await api("/recover", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    recovery_code: assistedRecovery.payload.recovery_code,
    new_password: "SenhaPacienteNova123",
  },
});
expectStatus(
  invalidatedByAccessChange,
  400,
  "código assistido após mudança de acesso",
);

const invalidRecoveryState = await accountSecurityState(patientA.user.id);
const previousRecoveryCode = await api("/recover", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    recovery_code: recoveryA,
    new_password: "SenhaPacienteNova123",
  },
});
expectStatus(previousRecoveryCode, 400, "código anterior após recuperação assistida");
assert.deepEqual(previousRecoveryCode.payload, {
  error: "Não foi possível confirmar o código de recuperação.",
});
assert.equal(previousRecoveryCode.response.headers.get("set-cookie"), null);
assert.deepEqual(
  await accountSecurityState(patientA.user.id),
  invalidRecoveryState,
  "código incorreto não pode alterar credenciais nem sessões",
);

await setAssistedRecoveryExpiration(
  patientA.user.id,
  new Date(Date.now() - 1_000).toISOString(),
);
const expiredAssistedRecovery = await api("/recover", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    recovery_code: assistedRecovery.payload.recovery_code,
    new_password: "SenhaPacienteNova123",
  },
});
expectStatus(expiredAssistedRecovery, 400, "recuperação assistida vencida");

await setAssistedRecoveryExpiration(
  patientA.user.id,
  new Date(Date.now() + 60_000).toISOString(),
);
const recovery = await api("/recover", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    recovery_code: assistedRecovery.payload.recovery_code,
    new_password: "SenhaPacienteNova123",
  },
});
expectStatus(recovery, 200, "uso único da recuperação assistida");
const oldSessionAfterRecovery = await api("/entries", { auth: patientA });
expectStatus(oldSessionAfterRecovery, 401, "sessão anterior após recuperação");
const reusedAssistedRecovery = await api("/recover", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    recovery_code: assistedRecovery.payload.recovery_code,
    new_password: "OutraSenhaPaciente123",
  },
});
expectStatus(reusedAssistedRecovery, 400, "reutilização da recuperação assistida");

const patientBReviewBeforeAccountDeletion = await api(
  `/entries/${sharedEntryB}/thought-review`,
  {
    method: "PATCH",
    body: {
      source_thought: "Pensamento sintético do paciente B.",
      supporting_context: "",
      missing_context: "",
      alternative_view: "",
      current_view: "",
      expected_revision: 0,
    },
    auth: patientB,
  },
);
expectStatus(
  patientBReviewBeforeAccountDeletion,
  200,
  "revisão antes de excluir a conta",
);
assert.equal(await entryThoughtReviewRowCount(sharedEntryB), 1);

assert.ok(
  (await patientMapDraftRowCount(patientB.user.id)) > 0,
  "o paciente B deve ter rascunho sintético antes de excluir a conta",
);
assert.equal(
  await patientMapShareRowCount(patientB.user.id),
  1,
  "o paciente B deve ter uma cópia compartilhada antes de excluir a conta",
);
const deleteAccountB = await api("/account", {
  method: "DELETE",
  body: { current_password: synthetic.patientPasswordB },
  auth: patientB,
});
expectStatus(deleteAccountB, 204, "exclusão da conta do paciente B");
assert.equal(
  await patientMapDraftRowCount(patientB.user.id),
  0,
  "a exclusão da conta deve remover o Meu mapa em cascata",
);
assert.equal(
  await patientMapShareRowCount(patientB.user.id),
  0,
  "a exclusão da conta deve remover compartilhamentos do mapa em cascata",
);
assert.equal(
  await entryThoughtReviewRowCount(sharedEntryB),
  0,
  "a exclusão da conta deve remover revisões de pensamento em cascata",
);
assert.doesNotMatch(
  await serializedAccessLogs(),
  /Atualização sintética da (?:primeira|segunda) aba|interpretação ficou um pouco mais incerta/iu,
  "a auditoria não pode conter o texto da revisão",
);
const afterAccountDeletion = await api("/professional/patients", { auth: therapist });
expectStatus(afterAccountDeletion, 200, "lista após exclusão de conta");
assert.equal(afterAccountDeletion.payload.patients.length, 1);
assert.equal(afterAccountDeletion.payload.patients[0].patient_id, patientA.user.id);
assert.equal(afterAccountDeletion.payload.patients[0].shared_count, 0);
assert.equal(afterAccountDeletion.payload.patients[0].private_count, 1);

for (const [target, suffix] of [
  ["batch", "lote"],
  ["session", "sessao"],
  ["audit", "auditoria"],
]) {
  const invitation = await createInvitation(therapist);
  const beforeFailure = await registrationState(invitation.id);
  await setSyntheticRegistrationFailure(target, true);
  let failedRegistration;
  try {
    failedRegistration = await registerPatient({
      invitationCode: invitation.code,
      email: `falha-${suffix}@example.test`,
      password: `SenhaFalha${suffix}123`,
    });
  } finally {
    await setSyntheticRegistrationFailure(target, false);
  }
  expectStatus(
    failedRegistration.result,
    500,
    `falha sintética durante ${target}`,
  );
  assert.deepEqual(
    await registrationState(invitation.id),
    beforeFailure,
    `a falha em ${target} não pode deixar cadastro parcial`,
  );

  const retry = await registerPatient({
    invitationCode: invitation.code,
    email: `falha-${suffix}@example.test`,
    password: `SenhaFalha${suffix}123`,
  });
  expectStatus(retry.result, 201, `nova tentativa após falha em ${target}`);
  const retrySession = await api("/session", { auth: retry.patient });
  expectStatus(retrySession, 200, `sessão após nova tentativa em ${target}`);
  assert.equal(retrySession.payload.user.role, "patient");
  const invitationReuseAfterRetry = await registerPatient({
    invitationCode: invitation.code,
    email: `reuso-${suffix}@example.test`,
    password: `SenhaReuso${suffix}123`,
  });
  expectStatus(
    invitationReuseAfterRetry.result,
    400,
    `uso único depois da nova tentativa em ${target}`,
  );
  const cleanupPatient = await api("/account", {
    method: "DELETE",
    body: { current_password: `SenhaFalha${suffix}123` },
    auth: retry.patient,
  });
  expectStatus(cleanupPatient, 204, `limpeza do paciente sintético de ${target}`);
}

await clearSyntheticAuthWindows();
{
  // A conversão única dos textos antigos rodou em produção em 11/12/2026 e foi
  // retirada em 12/12/2026: a rota não existe mais, nem para a conta profissional.
  expectStatus(
    await api("/professional/maintenance/record-encryption", {
      method: "POST",
      body: { totp: "000000" },
      auth: therapist,
    }),
    404,
    "rota de conversão retirada",
  );
}

await clearSyntheticAuthWindows();
{
  // Troca para a chave própria dos registros (preparada em 13/12/2026). Neste
  // ambiente a chave não está configurada: a rota existe, é só da conta
  // profissional e recusa sem mudar nada. A recifragem em si tem ensaio em
  // tests/record-reencryption.test.mjs.
  const path = "/professional/maintenance/record-reencryption";
  const reencryptionPatient = session();
  expectStatus(
    await api("/login", {
      method: "POST",
      body: { email: synthetic.patientEmailA, password: "SenhaPacienteNova123" },
      auth: reencryptionPatient,
      clientIp: "203.0.113.96",
    }),
    200,
    "sessão de paciente para a troca de chave",
  );
  expectStatus(await api(path, { auth: reencryptionPatient }), 403, "paciente não vê a troca de chave");
  const status = await api(path, { auth: therapist });
  expectStatus(status, 200, "estado da troca de chave");
  assert.deepEqual(status.payload, { configured: false, remaining: 0 });
  expectStatus(
    await api(path, { method: "POST", body: { totp: "000000" }, auth: reencryptionPatient }),
    403,
    "paciente não pode rodar a troca de chave",
  );
  expectStatus(
    await api(path, { method: "POST", body: { totp: "000000" }, auth: therapist, includeCsrf: false }),
    403,
    "troca de chave sem CSRF",
  );
  expectStatus(
    await api(path, { method: "POST", body: { totp: "000000" }, auth: therapist }),
    400,
    "troca de chave com código errado",
  );
  await clearSyntheticAuthWindows();
  const reencryptionTime = Date.now();
  await setProfessionalTotpCounter(therapist.user.id, Math.floor(reencryptionTime / 30_000) - 2);
  const refused = await api(path, {
    method: "POST",
    body: { totp: totp(setup.payload.totp_secret, reencryptionTime) },
    auth: therapist,
  });
  expectStatus(refused, 409, "troca de chave sem a chave configurada");
  assert.match(refused.payload.error, /ainda não foi configurada\. Nada foi alterado\./u);
  assert.equal((await serializedAccessLogs()).includes("reencrypt_records"), false, "nada rodou");
}

await clearSyntheticAuthWindows();
{
  // Troca de nome (preparada em 13/12/2026; depende da migração 0010).
  const namePatient = session();
  expectStatus(
    await api("/login", {
      method: "POST",
      body: { email: synthetic.patientEmailA, password: "SenhaPacienteNova123" },
      auth: namePatient,
      clientIp: "203.0.113.97",
    }),
    200,
    "sessão de paciente para a troca de nome",
  );
  const patientId = namePatient.user.id;
  const originalName = namePatient.user.name;
  const nameChangesFor = async () => {
    const list = await api("/professional/patients", { auth: therapist });
    expectStatus(list, 200, "lista de pacientes com trocas de nome");
    return list.payload.name_changes.filter((change) => change.patient_id === patientId);
  };
  assert.deepEqual(await nameChangesFor(), [], "sem troca, sem aviso");

  expectStatus(
    await api("/account/name", { method: "PATCH", body: { name: "Nome Novo Sintético" }, auth: namePatient, includeCsrf: false }),
    403,
    "troca de nome sem CSRF",
  );
  expectStatus(
    await api("/account/name", { method: "PATCH", body: { name: "Nome Novo Sintético" }, auth: therapist }),
    403,
    "a conta profissional não usa a troca de nome do paciente",
  );
  expectStatus(
    await api("/account/name", { method: "PATCH", body: { name: " a " }, auth: namePatient }),
    400,
    "nome curto demais",
  );
  const changed = await api("/account/name", {
    method: "PATCH",
    body: { name: "  Nome   Novo Sintético " },
    auth: namePatient,
  });
  expectStatus(changed, 200, "paciente troca o próprio nome");
  assert.equal(changed.payload.user.name, "Nome Novo Sintético");
  assert.equal((await api("/session", { auth: namePatient })).payload.user.name, "Nome Novo Sintético");
  const [notice] = await nameChangesFor();
  assert.equal(notice.patient_name, "Nome Novo Sintético");
  assert.equal(notice.previous_patient_name, originalName);
  assert.ok(notice.name_changed_at);
  // A cópia de dados do paciente mostra o nome anterior ainda não visto.
  const exportAfterChange = await api("/export", { auth: namePatient });
  expectStatus(exportAfterChange, 200, "cópia de dados depois da troca de nome");
  assert.equal(exportAfterChange.payload.account.display_name, "Nome Novo Sintético");
  assert.equal(exportAfterChange.payload.account.previous_display_name, originalName);
  assert.equal(exportAfterChange.payload.account.display_name_changed_at, notice.name_changed_at);

  // Trocou de novo antes de Mateus ver: o nome anterior continua o que ele conhecia.
  expectStatus(
    await api("/account/name", { method: "PATCH", body: { name: "Outro Nome Sintético" }, auth: namePatient }),
    200,
    "segunda troca de nome",
  );
  assert.equal((await nameChangesFor())[0].previous_patient_name, originalName);
  // Voltou ao nome que Mateus conhecia: o aviso some.
  expectStatus(
    await api("/account/name", { method: "PATCH", body: { name: originalName }, auth: namePatient }),
    200,
    "volta ao nome original",
  );
  assert.deepEqual(await nameChangesFor(), [], "voltar ao nome conhecido apaga o aviso");
  expectStatus(
    await api("/account/name", { method: "PATCH", body: { name: "Nome Novo Sintético" }, auth: namePatient }),
    200,
    "terceira troca de nome",
  );
  assert.equal((await nameChangesFor()).length, 1);

  const seenPath = `/professional/patients/${patientId}/name-change/seen`;
  const [shown] = await nameChangesFor();
  const seenBody = (change) => ({ patient_name: change.patient_name, name_changed_at: change.name_changed_at });
  expectStatus(await api(seenPath, { method: "POST", body: seenBody(shown), auth: namePatient }), 403, "paciente não marca o aviso");
  expectStatus(
    await api(seenPath, { method: "POST", body: seenBody(shown), auth: therapist, includeCsrf: false }),
    403,
    "marcar aviso de nome sem CSRF",
  );
  expectStatus(
    await api("/professional/patients/patient_inexistente_sintetico/name-change/seen", {
      method: "POST", body: seenBody(shown), auth: therapist,
    }),
    404,
    "aviso de nome de paciente sem vínculo",
  );
  expectStatus(await api(seenPath, { method: "POST", body: {}, auth: therapist }), 400, "aviso sem dizer qual troca foi vista");
  // O paciente troca de novo depois que a lista de Mateus abriu: "Entendi" na
  // troca antiga não pode apagar o aviso do nome novo, que ele ainda não viu.
  expectStatus(
    await api("/account/name", { method: "PATCH", body: { name: "Quarto Nome Sintético" }, auth: namePatient }),
    200,
    "troca de nome depois que a lista abriu",
  );
  const stale = await api(seenPath, { method: "POST", body: seenBody(shown), auth: therapist });
  expectStatus(stale, 409, "Entendi numa troca que já mudou");
  const [fresh] = await nameChangesFor();
  assert.equal(fresh?.patient_name, "Quarto Nome Sintético", "o aviso do nome novo continua");
  assert.equal(fresh.previous_patient_name, originalName);
  expectStatus(await api(seenPath, { method: "POST", body: seenBody(fresh), auth: therapist }), 200, "Mateus marca que viu a troca");
  assert.deepEqual(await nameChangesFor(), [], "aviso visto some da lista");
  expectStatus(
    await api(seenPath, { method: "POST", body: seenBody(fresh), auth: therapist }),
    200,
    "marcar de novo um aviso já visto (outra aba)",
  );

  const namePath = `/professional/patients/${patientId}/name`;
  expectStatus(
    await api(namePath, { method: "PATCH", body: { name: "Nome Corrigido Sintético" }, auth: namePatient }),
    403,
    "paciente não usa a rota profissional de nome",
  );
  expectStatus(
    await api(namePath, { method: "PATCH", body: { name: "Nome Corrigido Sintético" }, auth: therapist, includeCsrf: false }),
    403,
    "troca de nome pelo profissional sem CSRF",
  );
  expectStatus(
    await api("/professional/patients/patient_inexistente_sintetico/name", {
      method: "PATCH", body: { name: "Nome Corrigido Sintético" }, auth: therapist,
    }),
    404,
    "troca de nome de paciente sem vínculo",
  );
  expectStatus(
    await api(namePath, { method: "PATCH", body: { name: "x" }, auth: therapist }),
    400,
    "nome curto demais pelo profissional",
  );
  const corrected = await api(namePath, { method: "PATCH", body: { name: "Nome Corrigido Sintético" }, auth: therapist });
  expectStatus(corrected, 200, "Mateus corrige o nome do paciente");
  assert.equal(corrected.payload.patient_name, "Nome Corrigido Sintético");
  assert.equal((await api("/session", { auth: namePatient })).payload.user.name, "Nome Corrigido Sintético");
  assert.deepEqual(await nameChangesFor(), [], "troca feita por Mateus não gera aviso");
  const accesses = await api("/professional/accesses", { auth: therapist });
  assert.equal(accesses.payload.patients.find((patient) => patient.patient_id === patientId).patient_name, "Nome Corrigido Sintético");

  const logs = await serializedAccessLogs();
  for (const action of ["change_display_name", "acknowledge_patient_name_change", "change_patient_name"]) {
    assert.match(logs, new RegExp(action, "u"));
  }
  for (const name of ["Nome Novo Sintético", "Outro Nome Sintético", "Nome Corrigido Sintético"]) {
    assert.equal(logs.includes(name), false, "nenhum nome nos registros de acesso");
  }
  // Devolve o nome original para o resto da suíte.
  expectStatus(
    await api(namePath, { method: "PATCH", body: { name: originalName }, auth: therapist }),
    200,
    "nome original de volta",
  );
}

await clearSyntheticAuthWindows();
{
  // Novo registro sem duplicar quando a resposta se perde (depende da 0011).
  const retryPatient = session();
  expectStatus(
    await api("/login", {
      method: "POST",
      body: { email: synthetic.patientEmailA, password: "SenhaPacienteNova123" },
      auth: retryPatient,
      clientIp: "203.0.113.98",
    }),
    200,
    "sessão de paciente para o envio repetido",
  );
  const draft = { title: "Envio repetido sintético", happened: "Texto sintético de teste.", body: "", thoughts: "", urge: "", emotion: "", intensity: 0, message: "" };
  const countEntries = async () => (await api("/entries", { auth: retryPatient })).payload.entries.length;
  const before = await countEntries();
  const requestId = "envio_sintetico_0001";
  const first = await api("/entries", { method: "POST", body: { ...draft, client_request_id: requestId }, auth: retryPatient });
  expectStatus(first, 201, "primeiro envio do registro");
  const repeated = await api("/entries", { method: "POST", body: { ...draft, client_request_id: requestId }, auth: retryPatient });
  expectStatus(repeated, 200, "mesmo envio repetido depois de a resposta se perder");
  assert.equal(repeated.payload.id, first.payload.id, "o envio repetido devolve o mesmo registro");
  assert.equal(await countEntries(), before + 1, "o envio repetido não cria outro registro");
  const other = await api("/entries", { method: "POST", body: { ...draft, client_request_id: "envio_sintetico_0002" }, auth: retryPatient });
  expectStatus(other, 201, "envio novo, com outro identificador");
  assert.notEqual(other.payload.id, first.payload.id);
  const legacy = await api("/entries", { method: "POST", body: draft, auth: retryPatient });
  expectStatus(legacy, 201, "envio sem identificador continua aceito");
  assert.equal(await countEntries(), before + 3);
  for (const bad of ["curto", "tem espaço no meio 123", 42]) {
    expectStatus(
      await api("/entries", { method: "POST", body: { ...draft, client_request_id: bad }, auth: retryPatient }),
      400,
      "identificador de envio inválido",
    );
  }
  assert.equal(await countEntries(), before + 3, "envio inválido não grava nada");
  for (const entry of [first, other, legacy]) {
    expectStatus(
      await api(`/entries/${entry.payload.id}`, { method: "DELETE", auth: retryPatient }),
      204,
      "limpa o registro sintético do envio repetido",
    );
  }
  assert.equal(await countEntries(), before);
}

await clearSyntheticAuthWindows();
const anonymousMfaTransfer = await api("/account/mfa-transfer", {
  method: "POST",
  body: { current_password: synthetic.therapistPassword, totp: "000000" },
});
expectStatus(anonymousMfaTransfer, 401, "preparação do MFA sem sessão");
assert.equal(anonymousMfaTransfer.response.headers.get("set-cookie"), null);

const mfaTransferWithoutCsrf = await api("/account/mfa-transfer", {
  method: "POST",
  body: { current_password: synthetic.therapistPassword, totp: "000000" },
  auth: therapist,
  includeCsrf: false,
});
expectStatus(mfaTransferWithoutCsrf, 403, "preparação do MFA sem CSRF");

const activePatientForMfa = session();
const activePatientForMfaLogin = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.patientEmailA,
    password: "SenhaPacienteNova123",
  },
  auth: activePatientForMfa,
  clientIp: "203.0.113.90",
});
expectStatus(activePatientForMfaLogin, 200, "sessão de paciente para negar preparação profissional");
const patientMfaTransfer = await api("/account/mfa-transfer", {
  method: "POST",
  body: { current_password: "SenhaPacienteA123", totp: "000000" },
  auth: activePatientForMfa,
});
expectStatus(patientMfaTransfer, 403, "paciente tentando preparar MFA profissional");
assert.equal("totp_secret" in patientMfaTransfer.payload, false);

const transferPreparationTime = Date.now();
const transferCounter = Math.floor(transferPreparationTime / 30_000);
await setProfessionalTotpCounter(therapist.user.id, transferCounter - 2);
const secondProfessionalSession = session();
const secondProfessionalLogin = await api("/login", {
  method: "POST",
  body: {
    email: synthetic.therapistEmail,
    password: synthetic.therapistPassword,
    totp: totp(setup.payload.totp_secret, transferPreparationTime - 30_000),
  },
  auth: secondProfessionalSession,
  clientIp: "203.0.113.91",
});
expectStatus(secondProfessionalLogin, 200, "segunda sessão profissional para vínculo do ticket");
const clinicalCountsBeforeMfaTransfer = await clinicalTableCounts();
const wrongPasswordMfaTransfer = await api("/account/mfa-transfer", {
  method: "POST",
  body: {
    current_password: "SenhaProfissionalIncorreta123",
    totp: totp(setup.payload.totp_secret, transferPreparationTime),
  },
  auth: therapist,
});
expectStatus(wrongPasswordMfaTransfer, 400, "preparação do MFA com senha incorreta");
assert.equal("totp_secret" in wrongPasswordMfaTransfer.payload, false);

const preparedMfaTransfer = await api("/account/mfa-transfer", {
  method: "POST",
  body: {
    current_password: synthetic.therapistPassword,
    totp: totp(setup.payload.totp_secret, transferPreparationTime),
  },
  auth: therapist,
});
expectStatus(preparedMfaTransfer, 200, "preparação autenticada do MFA");
assert.equal(preparedMfaTransfer.payload.totp_secret, setup.payload.totp_secret);
assert.ok(preparedMfaTransfer.payload.ticket.length >= 80);
assert.equal(
  preparedMfaTransfer.payload.ticket.includes(setup.payload.totp_secret),
  false,
  "a chave TOTP não pode aparecer dentro do ticket cifrado",
);
assert.ok(Date.parse(preparedMfaTransfer.payload.expires_at) > Date.now());
assert.match(
  preparedMfaTransfer.response.headers.get("cache-control") ?? "",
  /no-store/iu,
);
assert.equal(preparedMfaTransfer.response.headers.get("set-cookie"), null);

const mfaTicketTamperIndex = Math.floor(preparedMfaTransfer.payload.ticket.length / 2);
const mfaTicketTamperedCharacter =
  preparedMfaTransfer.payload.ticket[mfaTicketTamperIndex] === "A" ? "B" : "A";
const tamperedMfaTicket = `${preparedMfaTransfer.payload.ticket.slice(0, mfaTicketTamperIndex)}${mfaTicketTamperedCharacter}${preparedMfaTransfer.payload.ticket.slice(mfaTicketTamperIndex + 1)}`;
const macConfirmationCode = totp(setup.payload.totp_secret, Date.now() + 30_000);
const rejectedOtherSessionMfaTransfer = await api("/account/mfa-transfer/confirm", {
  method: "POST",
  body: {
    ticket: preparedMfaTransfer.payload.ticket,
    totp: macConfirmationCode,
  },
  auth: secondProfessionalSession,
});
expectStatus(
  rejectedOtherSessionMfaTransfer,
  400,
  "ticket de MFA usado por outra sessão profissional",
);
assert.equal(
  rejectedOtherSessionMfaTransfer.payload.error,
  "A preparação expirou. Comece novamente.",
);

const rejectedTamperedMfaTransfer = await api("/account/mfa-transfer/confirm", {
  method: "POST",
  body: {
    ticket: tamperedMfaTicket,
    totp: macConfirmationCode,
  },
  auth: therapist,
});
expectStatus(rejectedTamperedMfaTransfer, 400, "ticket de MFA adulterado");
assert.equal(
  rejectedTamperedMfaTransfer.payload.error,
  "A preparação expirou. Comece novamente.",
);

const confirmedMfaTransfer = await api("/account/mfa-transfer/confirm", {
  method: "POST",
  body: {
    ticket: preparedMfaTransfer.payload.ticket,
    totp: macConfirmationCode,
  },
  auth: therapist,
});
expectStatus(confirmedMfaTransfer, 200, "confirmação do código copiado para o Mac");
assert.deepEqual(confirmedMfaTransfer.payload, { ok: true });
assert.equal(confirmedMfaTransfer.response.headers.get("set-cookie"), null);

const replayedMfaConfirmation = await api("/account/mfa-transfer/confirm", {
  method: "POST",
  body: {
    ticket: preparedMfaTransfer.payload.ticket,
    totp: macConfirmationCode,
  },
  auth: therapist,
});
expectStatus(replayedMfaConfirmation, 400, "reutilização do código confirmado no Mac");
assert.deepEqual(
  await clinicalTableCounts(),
  clinicalCountsBeforeMfaTransfer,
  "preparar e confirmar o MFA não pode alterar dados clínicos ou identidades",
);
const logsAfterMfaTransfer = await serializedAccessLogs();
for (const secretValue of [
  setup.payload.totp_secret,
  preparedMfaTransfer.payload.ticket,
  macConfirmationCode,
]) {
  assert.equal(
    logsAfterMfaTransfer.includes(secretValue),
    false,
    "auditoria não pode conter chave, ticket ou código MFA",
  );
}
const sessionAfterMfaTransfer = await api("/session", { auth: therapist });
expectStatus(sessionAfterMfaTransfer, 200, "sessão preservada depois da preparação do Mac");
assert.equal(sessionAfterMfaTransfer.payload.user.role, "therapist");

await clearSyntheticAuthWindows();
const anonymousMfaRecoveryStatus = await api("/account/mfa-recovery-codes");
expectStatus(
  anonymousMfaRecoveryStatus,
  401,
  "estado dos códigos MFA sem sessão",
);
expectStatus(
  await api("/account/mfa-recovery-codes", { auth: activePatientForMfa }),
  403,
  "paciente consultando códigos MFA profissionais",
);
const initialMfaRecoveryStatus = await api("/account/mfa-recovery-codes", {
  auth: therapist,
});
expectStatus(initialMfaRecoveryStatus, 200, "estado inicial dos códigos MFA");
assert.deepEqual(initialMfaRecoveryStatus.payload, {
  remaining: 0,
  total: 0,
  generated_at: null,
});

expectStatus(
  await api("/account/mfa-recovery-codes", {
    method: "POST",
    body: {
      current_password: synthetic.therapistPassword,
      totp: "000000",
    },
    auth: therapist,
    includeCsrf: false,
  }),
  403,
  "geração de códigos MFA sem CSRF",
);
const recoveryGenerationTime = Date.now();
await setProfessionalTotpCounter(
  therapist.user.id,
  Math.floor(recoveryGenerationTime / 30_000) - 2,
);
const recoveryGenerationTotp = totp(
  setup.payload.totp_secret,
  recoveryGenerationTime,
);
const wrongPasswordMfaRecoveryGeneration = await api(
  "/account/mfa-recovery-codes",
  {
    method: "POST",
    body: {
      current_password: "SenhaProfissionalIncorreta123",
      totp: recoveryGenerationTotp,
    },
    auth: therapist,
  },
);
expectStatus(
  wrongPasswordMfaRecoveryGeneration,
  400,
  "geração de códigos MFA com senha errada",
);
assert.equal("recovery_codes" in wrongPasswordMfaRecoveryGeneration.payload, false);

const firstMfaRecoveryGeneration = await api(
  "/account/mfa-recovery-codes",
  {
    method: "POST",
    body: {
      current_password: synthetic.therapistPassword,
      totp: recoveryGenerationTotp,
    },
    auth: therapist,
  },
);
expectStatus(firstMfaRecoveryGeneration, 200, "geração dos códigos MFA");
assert.equal(firstMfaRecoveryGeneration.payload.recovery_codes.length, 8);
assert.equal(
  new Set(firstMfaRecoveryGeneration.payload.recovery_codes).size,
  8,
);
for (const code of firstMfaRecoveryGeneration.payload.recovery_codes) {
  assert.match(code, /^[A-Z2-7]{4}(?:-[A-Z2-7]{4}){3}$/u);
}
assert.match(
  firstMfaRecoveryGeneration.response.headers.get("cache-control") ?? "",
  /no-store/iu,
);
const firstStoredRecoveryState = await professionalMfaRecoveryState(
  therapist.user.id,
);
assert.equal(firstStoredRecoveryState.codes.length, 8);
assert.equal(
  firstStoredRecoveryState.codes.filter(
    (code) => code.used_at === null && code.invalidated_at === null,
  ).length,
  8,
);
assert.doesNotMatch(
  JSON.stringify(firstStoredRecoveryState),
  new RegExp(
    firstMfaRecoveryGeneration.payload.recovery_codes
      .map((code) => code.replaceAll("-", ""))
      .join("|"),
    "u",
  ),
  "o banco deve guardar somente HMAC dos códigos MFA",
);

const secondMfaRecoveryGeneration = await api(
  "/account/mfa-recovery-codes",
  {
    method: "POST",
    body: {
      current_password: synthetic.therapistPassword,
      totp: totp(setup.payload.totp_secret, recoveryGenerationTime + 30_000),
    },
    auth: therapist,
  },
);
expectStatus(
  secondMfaRecoveryGeneration,
  200,
  "substituição integral dos códigos MFA",
);
const secondMfaRecoveryCodes = secondMfaRecoveryGeneration.payload.recovery_codes;
assert.equal(secondMfaRecoveryCodes.length, 8);
const replacedRecoveryState = await professionalMfaRecoveryState(
  therapist.user.id,
);
assert.equal(replacedRecoveryState.codes.length, 16);
assert.equal(
  replacedRecoveryState.codes.filter(
    (code) => code.used_at === null && code.invalidated_at === null,
  ).length,
  8,
  "somente o conjunto mais novo pode permanecer ativo",
);
const currentMfaRecoveryStatus = await api("/account/mfa-recovery-codes", {
  auth: therapist,
});
assert.deepEqual(currentMfaRecoveryStatus.payload, {
  remaining: 8,
  total: 8,
  generated_at: secondMfaRecoveryGeneration.payload.generated_at,
});

const rejectedOldEmergencyCode = await api("/recover/mfa/start", {
  method: "POST",
  body: {
    email: synthetic.therapistEmail,
    password: synthetic.therapistPassword,
    recovery_code: firstMfaRecoveryGeneration.payload.recovery_codes[0],
  },
  clientIp: "203.0.113.120",
});
expectStatus(rejectedOldEmergencyCode, 400, "código MFA de conjunto substituído");
assert.deepEqual(rejectedOldEmergencyCode.payload, {
  error: "Não foi possível recuperar o acesso profissional.",
});
assert.equal("totp_secret" in rejectedOldEmergencyCode.payload, false);

const professionalStateBeforeRecovery = await professionalMfaRecoveryState(
  therapist.user.id,
);
const clinicalCountsBeforeProfessionalRecovery = await clinicalTableCounts();
const startedProfessionalMfaRecovery = await api("/recover/mfa/start", {
  method: "POST",
  body: {
    email: synthetic.therapistEmail,
    password: synthetic.therapistPassword,
    recovery_code: secondMfaRecoveryCodes[0].toLowerCase().replaceAll("-", " "),
  },
  clientIp: "203.0.113.121",
});
expectStatus(startedProfessionalMfaRecovery, 200, "início da recuperação do MFA");
assert.ok(startedProfessionalMfaRecovery.payload.ticket.length >= 200);
assert.match(
  startedProfessionalMfaRecovery.payload.totp_secret,
  /^[A-Z2-7]{32}$/u,
);
assert.ok(Date.parse(startedProfessionalMfaRecovery.payload.expires_at) > Date.now());
assert.equal(startedProfessionalMfaRecovery.response.headers.get("set-cookie"), null);
assert.match(
  startedProfessionalMfaRecovery.response.headers.get("cache-control") ?? "",
  /no-store/iu,
);
assert.deepEqual(
  await professionalMfaRecoveryState(therapist.user.id),
  professionalStateBeforeRecovery,
  "a primeira etapa não pode trocar MFA, consumir código ou revogar sessões",
);

const rejectedNewMfaTotp = await api("/recover/mfa/confirm", {
  method: "POST",
  body: {
    ticket: startedProfessionalMfaRecovery.payload.ticket,
    totp: "000000",
  },
  clientIp: "203.0.113.121",
});
expectStatus(rejectedNewMfaTotp, 400, "confirmação com novo MFA incorreto");
assert.deepEqual(rejectedNewMfaTotp.payload, {
  error: "Não foi possível recuperar o acesso profissional.",
});
assert.equal(rejectedNewMfaTotp.response.headers.get("set-cookie"), null);
assert.deepEqual(
  await professionalMfaRecoveryState(therapist.user.id),
  professionalStateBeforeRecovery,
  "erro na confirmação não pode alterar o acesso",
);

const newMfaConfirmationCode = totp(
  startedProfessionalMfaRecovery.payload.totp_secret,
);
const recoveredSessionA = session();
const recoveredSessionB = session();
const concurrentMfaRecoveries = await Promise.all([
  api("/recover/mfa/confirm", {
    method: "POST",
    body: {
      ticket: startedProfessionalMfaRecovery.payload.ticket,
      totp: newMfaConfirmationCode,
    },
    auth: recoveredSessionA,
    clientIp: "203.0.113.122",
  }),
  api("/recover/mfa/confirm", {
    method: "POST",
    body: {
      ticket: startedProfessionalMfaRecovery.payload.ticket,
      totp: newMfaConfirmationCode,
    },
    auth: recoveredSessionB,
    clientIp: "203.0.113.123",
  }),
]);
assert.deepEqual(
  concurrentMfaRecoveries
    .map(({ response }) => response.status)
    .sort((left, right) => left - right),
  [200, 400],
  "o mesmo código emergencial deve concluir a recuperação uma única vez",
);
const successfulMfaRecoveryIndex = concurrentMfaRecoveries.findIndex(
  ({ response }) => response.status === 200,
);
const successfulMfaRecovery = concurrentMfaRecoveries[successfulMfaRecoveryIndex];
const recoveredProfessionalSession =
  successfulMfaRecoveryIndex === 0 ? recoveredSessionA : recoveredSessionB;
assert.equal(successfulMfaRecovery.payload.user.role, "therapist");
assert.equal(successfulMfaRecovery.payload.recovery_codes.length, 8);
assert.match(
  successfulMfaRecovery.response.headers.get("set-cookie") ?? "",
  /^portal_session=[^;]+/u,
);
const professionalStateAfterRecovery = await professionalMfaRecoveryState(
  therapist.user.id,
);
assert.notEqual(
  professionalStateAfterRecovery.account.totp_secret,
  professionalStateBeforeRecovery.account.totp_secret,
);
assert.equal(professionalStateAfterRecovery.sessionCount, 1);
assert.equal(
  professionalStateAfterRecovery.codes.filter(
    (code) => code.used_at === null && code.invalidated_at === null,
  ).length,
  8,
);
assert.equal(
  professionalStateAfterRecovery.codes.filter(
    (code) => code.consumption_nonce !== null,
  ).length,
  1,
  "um único código antigo deve registrar o consumo CAS",
);
assert.deepEqual(
  await clinicalTableCounts(),
  clinicalCountsBeforeProfessionalRecovery,
  "recuperar MFA não pode alterar dados clínicos ou identidades",
);

const oldProfessionalSessionAfterRecovery = await api("/session", {
  auth: therapist,
});
assert.equal(oldProfessionalSessionAfterRecovery.payload.user, null);
const secondOldProfessionalSessionAfterRecovery = await api("/session", {
  auth: secondProfessionalSession,
});
assert.equal(secondOldProfessionalSessionAfterRecovery.payload.user, null);
const completeRecoveredSession = await api("/session", {
  auth: recoveredProfessionalSession,
});
expectStatus(completeRecoveredSession, 200, "nova sessão depois de recuperar MFA");
assert.equal(completeRecoveredSession.payload.user.role, "therapist");

const replayedProfessionalMfaRecovery = await api("/recover/mfa/confirm", {
  method: "POST",
  body: {
    ticket: startedProfessionalMfaRecovery.payload.ticket,
    totp: newMfaConfirmationCode,
  },
  clientIp: "203.0.113.124",
});
expectStatus(replayedProfessionalMfaRecovery, 400, "reutilização do ticket MFA");
const reusedOldEmergencyCode = await api("/recover/mfa/start", {
  method: "POST",
  body: {
    email: synthetic.therapistEmail,
    password: synthetic.therapistPassword,
    recovery_code: secondMfaRecoveryCodes[0],
  },
  clientIp: "203.0.113.125",
});
expectStatus(reusedOldEmergencyCode, 400, "reutilização do código emergencial");

const logsAfterProfessionalMfaRecovery = await serializedAccessLogs();
for (const secretValue of [
  startedProfessionalMfaRecovery.payload.ticket,
  startedProfessionalMfaRecovery.payload.totp_secret,
  newMfaConfirmationCode,
  ...secondMfaRecoveryCodes,
  ...successfulMfaRecovery.payload.recovery_codes,
]) {
  assert.equal(
    logsAfterProfessionalMfaRecovery.includes(secretValue),
    false,
    "auditoria não pode conter ticket, chave TOTP ou código emergencial",
  );
}

console.log(
  JSON.stringify({
    ok: true,
    checks: 345,
    data: "synthetic-only",
    production_requests: 0,
  }),
);
