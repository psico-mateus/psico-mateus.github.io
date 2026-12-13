/**
 * Criptografia do texto clínico dos registros (etapa 1, dezembro de 2026).
 *
 * - Formato gravado: "enc:v1:" + IV + "." + cifra, ambos em base64url (AES-GCM).
 * - Texto sem o prefixo é um registro antigo, gravado legível: passa direto.
 * - A chave deriva do APP_SECRET já existente, com rótulo próprio
 *   ("portal-records:v1:"), diferente do usado no segredo do autenticador.
 * - Cada valor fica vinculado ao registro e ao campo (dado adicional do
 *   AES-GCM): uma cifra copiada para outro registro ou campo não abre.
 *
 * ATENÇÃO: se o APP_SECRET de produção for trocado ou perdido, todo texto
 * gravado com "enc:v1:" fica ilegível para sempre. Não existe procedimento do
 * projeto que troque o APP_SECRET; ver CONTINUIDADE.md antes de qualquer ideia
 * nesse sentido. Nunca registrar em log o texto, a cifra ou a chave.
 *
 * Chave própria dos registros (preparada em 13/12/2026, ainda sem uso no ar):
 * - Segredo opcional `RECORDS_ENCRYPTION_KEY`, gerado por
 *   `scripts/generate-records-key.mjs`, que o Matt guarda fora do sistema.
 * - Com ele configurado, toda gravação nova sai em "enc:v2:", cifrada com uma
 *   chave derivada só dele. Sem ele, nada muda: continua "enc:v1:".
 * - A leitura aceita os dois formatos durante a troca: "enc:v1:" com o
 *   APP_SECRET e "enc:v2:" com a chave própria. A recifragem
 *   (`lib/record-reencryption.ts`) passa o que sobrar para "enc:v2:".
 */
import { base64UrlToBytes, bytesToBase64Url, randomBytes } from "./crypto.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const RECORD_CIPHER_PREFIX = "enc:v1:";
export const RECORD_CIPHER_PREFIX_V2 = "enc:v2:";
const RECORDS_KEY_MIN_BYTES = 32;
export const RECORD_UNAVAILABLE_TITLE = "Registro que não pôde ser aberto";
export const RECORD_UNAVAILABLE_TEXT =
  "Este registro não pôde ser aberto agora. Ele não foi apagado. Não edite nem copie este aviso: fale com Mateus para verificar.";

export const ENTRY_TEXT_FIELDS = [
  "title",
  "happened",
  "body",
  "thoughts",
  "urge",
  "emotion",
  "message",
] as const;
type EntryTextField = (typeof ENTRY_TEXT_FIELDS)[number];

export class RecordDecryptionError extends Error {
  constructor() {
    // Mensagem fixa: nunca inclui texto, cifra ou chave.
    super("Conteúdo cifrado não pôde ser aberto.");
    this.name = "RecordDecryptionError";
  }
}

let cachedKey: { secret: string; key: Promise<CryptoKey> } | null = null;

async function importRecordKey(appSecret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`portal-records:v1:${appSecret}`),
  );
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function recordKey(appSecret: string): Promise<CryptoKey> {
  if (!appSecret) throw new Error("APP_SECRET ausente.");
  if (cachedKey?.secret !== appSecret) {
    cachedKey = { secret: appSecret, key: importRecordKey(appSecret) };
  }
  return cachedKey.key;
}

let recordsKeyState: { material: string; pin: string; key: Promise<CryptoKey> } | null = null;

async function importRecordsKeyV2(material: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`portal-records:v2:${material}`),
  );
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/**
 * Impressão digital da chave própria: 8 caracteres que não revelam a chave e
 * permitem conferir que a chave no servidor é a mesma da cópia do Mateus.
 * Usada no pino `RECORDS_KEY_FINGERPRINT` e em scripts/records-key-fingerprint.mjs.
 */
export async function recordsKeyFingerprint(material: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(`portal-records:fingerprint:v1:${material.trim()}`)),
  );
  const hex = Array.from(digest.slice(0, 4), (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4)}`;
}

function normalizeFingerprint(value: string): string {
  return value.replace(/[^0-9A-Fa-f]/gu, "").toUpperCase();
}

/**
 * Configura a chave própria dos registros a partir do ambiente. Vazia ou
 * ausente: gravações continuam em "enc:v1:". Presente mas inválida: erro
 * imediato, para nunca gravar com uma chave errada. A mensagem não inclui a chave.
 *
 * Com o pino `expectedFingerprint` (RECORDS_KEY_FINGERPRINT), uma chave que não
 * confere nunca é usada: gravar falha e "enc:v2:" aparece como "não pôde ser
 * aberto". Assim, uma chave trocada por engano não mistura textos com duas
 * chaves, e nada é sobrescrito.
 */
export function configureRecordsKey(
  rawMaterial: string | undefined | null,
  expectedFingerprint?: string | null,
): void {
  // `wrangler secret put` por pipe pode trazer quebra de linha no fim.
  const material = rawMaterial?.trim();
  if (!material) {
    recordsKeyState = null;
    return;
  }
  const pin = expectedFingerprint ? normalizeFingerprint(expectedFingerprint) : "";
  if (recordsKeyState?.material === material && recordsKeyState.pin === pin) return;
  let bytes: Uint8Array;
  try {
    bytes = base64UrlToBytes(material);
  } catch {
    throw new Error("RECORDS_ENCRYPTION_KEY inválida: use a chave gerada por scripts/generate-records-key.mjs.");
  }
  if (!/^[A-Za-z0-9_-]+$/u.test(material) || bytes.length < RECORDS_KEY_MIN_BYTES) {
    throw new Error("RECORDS_ENCRYPTION_KEY inválida: use a chave gerada por scripts/generate-records-key.mjs.");
  }
  const key = (async () => {
    if (pin && normalizeFingerprint(await recordsKeyFingerprint(material)) !== pin) {
      throw new Error("RECORDS_ENCRYPTION_KEY não confere com RECORDS_KEY_FINGERPRINT. Nada foi gravado.");
    }
    return importRecordsKeyV2(material);
  })();
  // Evita aviso de promessa sem tratamento; quem usa a chave recebe o erro.
  key.catch(() => {});
  recordsKeyState = { material, pin, key };
}

export function recordsKeyConfigured(): boolean {
  return recordsKeyState !== null;
}

/** Gera uma chave própria nova (32 bytes aleatórios em base64url). */
export function generateRecordsKey(): string {
  return bytesToBase64Url(randomBytes(RECORDS_KEY_MIN_BYTES));
}

export function isEncryptedRecordText(value: unknown): value is string {
  return typeof value === "string" &&
    (value.startsWith(RECORD_CIPHER_PREFIX) || value.startsWith(RECORD_CIPHER_PREFIX_V2));
}

/**
 * Verdadeiro quando, com a chave própria configurada, o valor ainda não está
 * em "enc:v2:" (texto antigo legível ou "enc:v1:"). Vazio nunca precisa.
 */
export function recordTextNeedsReencryption(value: unknown): boolean {
  return recordsKeyState !== null && typeof value === "string" && value !== "" &&
    !value.startsWith(RECORD_CIPHER_PREFIX_V2);
}

export function entryFieldContext(entryId: string, field: EntryTextField): string {
  return `entries:${entryId}:${field}`;
}

/** Cifra um valor. Vazio continua vazio (campos opcionais não preenchidos). */
export async function encryptRecordText(
  appSecret: string,
  value: string,
  context: string,
): Promise<string> {
  if (value === "") return "";
  const iv = randomBytes(12);
  const useV2 = recordsKeyState !== null;
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    useV2 ? await recordsKeyState!.key : await recordKey(appSecret),
    encoder.encode(value),
  );
  const prefix = useV2 ? RECORD_CIPHER_PREFIX_V2 : RECORD_CIPHER_PREFIX;
  return `${prefix}${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(encrypted))}`;
}

/** Lê os dois formatos. Lança RecordDecryptionError se a cifra não abrir. */
export async function decryptRecordText(
  appSecret: string,
  value: string,
  context: string,
): Promise<string> {
  if (!isEncryptedRecordText(value)) return value;
  const isV2 = value.startsWith(RECORD_CIPHER_PREFIX_V2);
  // "enc:v2:" sem a chave própria configurada não abre (aviso honesto).
  if (isV2 && recordsKeyState === null) throw new RecordDecryptionError();
  const parts = value.slice(RECORD_CIPHER_PREFIX.length).split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new RecordDecryptionError();
  try {
    const iv = base64UrlToBytes(parts[0]);
    if (iv.length !== 12) throw new RecordDecryptionError();
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
      isV2 ? await recordsKeyState!.key : await recordKey(appSecret),
      base64UrlToBytes(parts[1]),
    );
    return decoder.decode(decrypted);
  } catch {
    throw new RecordDecryptionError();
  }
}

type EntryTextValues = Record<EntryTextField, string>;

/** Cifra os campos de texto de um registro já validado. */
export async function encryptEntryFields<T extends EntryTextValues>(
  appSecret: string,
  entryId: string,
  values: T,
): Promise<T> {
  const encrypted = { ...values };
  for (const field of ENTRY_TEXT_FIELDS) {
    encrypted[field] = (await encryptRecordText(
      appSecret,
      values[field],
      entryFieldContext(entryId, field),
    )) as T[EntryTextField];
  }
  return encrypted;
}

type EntryRowLike = { id: string } & Partial<Record<EntryTextField, unknown>>;

/** Confere se todos os campos de um registro abrem (antes de sobrescrever). */
export async function entryRowIsReadable(
  appSecret: string,
  row: EntryRowLike,
): Promise<boolean> {
  try {
    for (const field of ENTRY_TEXT_FIELDS) {
      const value = row[field];
      if (typeof value === "string") {
        await decryptRecordText(appSecret, value, entryFieldContext(row.id, field));
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Devolve o registro com os campos legíveis. Se algum campo não abrir, o
 * registro inteiro vira um aviso honesto (`content_unavailable: true`), sem
 * derrubar a lista e sem expor a cifra.
 */
export async function decryptEntryRow<T extends EntryRowLike>(
  appSecret: string,
  row: T,
): Promise<T & { content_unavailable?: true }> {
  const decrypted: Record<string, unknown> = { ...row };
  try {
    for (const field of ENTRY_TEXT_FIELDS) {
      const value = row[field];
      if (typeof value === "string") {
        decrypted[field] = await decryptRecordText(
          appSecret,
          value,
          entryFieldContext(row.id, field),
        );
      }
    }
    return decrypted as T;
  } catch {
    const unavailable: Record<string, unknown> = { ...row, content_unavailable: true };
    for (const field of ENTRY_TEXT_FIELDS) {
      if (field in row) unavailable[field] = "";
    }
    unavailable.title = RECORD_UNAVAILABLE_TITLE;
    unavailable.happened = RECORD_UNAVAILABLE_TEXT;
    return unavailable as T & { content_unavailable: true };
  }
}

export function decryptEntryRows<T extends EntryRowLike>(
  appSecret: string,
  rows: T[],
): Promise<Array<T & { content_unavailable?: true }>> {
  return Promise.all(rows.map((row) => decryptEntryRow(appSecret, row)));
}

/** Lê um valor e devolve `null` se a cifra não abrir (falha por item). */
export async function tryDecryptRecordText(
  appSecret: string,
  value: string,
  context: string,
): Promise<string | null> {
  try {
    return await decryptRecordText(appSecret, value, context);
  } catch {
    return null;
  }
}

// Etapa 2 (dezembro de 2026): revisões, Meu mapa e avisos. Cada contexto
// prende a cifra à linha (chave primária) e ao campo.

export const THOUGHT_REVIEW_TEXT_FIELDS = [
  "source_thought",
  "supporting_context",
  "missing_context",
  "alternative_view",
  "current_view",
] as const;
export type ThoughtReviewTextField = (typeof THOUGHT_REVIEW_TEXT_FIELDS)[number];
export const THOUGHT_REVIEW_UNAVAILABLE_TEXT =
  "Esta revisão não pôde ser aberta agora. Ela não foi apagada. Não edite nem copie este aviso: fale com Mateus para verificar.";

export function thoughtReviewFieldContext(
  entryId: string,
  field: ThoughtReviewTextField,
): string {
  return `entry_thought_reviews:${entryId}:${field}`;
}

export function mapDraftFieldContext(
  patientId: string,
  contentVersion: string,
  fieldType: string,
  fieldId: string,
): string {
  return `patient_map_draft_fields:${patientId}:${contentVersion}:${fieldType}:${fieldId}`;
}

export function mapShareContext(patientId: string, mapId: string): string {
  return `patient_map_shares:${patientId}:${mapId}`;
}

export const NOTICE_TEXT_FIELDS = ["title", "body"] as const;
export type NoticeTextField = (typeof NOTICE_TEXT_FIELDS)[number];
export const NOTICE_UNAVAILABLE_TITLE = "Aviso que não pôde ser aberto";
export const NOTICE_UNAVAILABLE_TEXT =
  "Este aviso não pôde ser aberto agora. Ele não foi apagado. Fale com Mateus para verificar.";

export function noticeFieldContext(noticeId: string, field: NoticeTextField): string {
  return `patient_notices:${noticeId}:${field}`;
}
