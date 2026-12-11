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
 */
import { base64UrlToBytes, bytesToBase64Url, randomBytes } from "./crypto.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const RECORD_CIPHER_PREFIX = "enc:v1:";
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

export function isEncryptedRecordText(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(RECORD_CIPHER_PREFIX);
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
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    await recordKey(appSecret),
    encoder.encode(value),
  );
  return `${RECORD_CIPHER_PREFIX}${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(encrypted))}`;
}

/** Lê os dois formatos. Lança RecordDecryptionError se a cifra não abrir. */
export async function decryptRecordText(
  appSecret: string,
  value: string,
  context: string,
): Promise<string> {
  if (!isEncryptedRecordText(value)) return value;
  const parts = value.slice(RECORD_CIPHER_PREFIX.length).split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new RecordDecryptionError();
  try {
    const iv = base64UrlToBytes(parts[0]);
    if (iv.length !== 12) throw new RecordDecryptionError();
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
      await recordKey(appSecret),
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
