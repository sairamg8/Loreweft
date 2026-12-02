/**
 * Client-Side E2EE + Google Drive (`appDataFolder`) Cross-Browser Sync Engine.
 *
 * Encrypts vault snapshots/deltas locally via WebCrypto PBKDF2-SHA256 + AES-256-GCM
 * before touching Google Drive REST API v3, ensuring Google never sees plaintext.
 */

const DRIVE_FILES_API = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";
const VAULT_SNAPSHOT_FILENAME = "loreweft-vault-e2ee.enc.json";

export interface EncryptedEnvelope {
  version: 1;
  alg: "AES-256-GCM";
  kdf: "PBKDF2-SHA256";
  iterations: number;
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  updatedAt: number;
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations = 250_000): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptVaultPayload(payload: unknown, passphrase: string): Promise<EncryptedEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 250_000;
  const key = await deriveKey(passphrase, salt, iterations);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);

  return {
    version: 1,
    alg: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iterations,
    saltB64: toBase64(salt),
    ivB64: toBase64(iv),
    ciphertextB64: toBase64(new Uint8Array(cipherBuf)),
    updatedAt: Date.now(),
  };
}

export async function decryptVaultPayload<T>(envelope: EncryptedEnvelope, passphrase: string): Promise<T> {
  const salt = fromBase64(envelope.saltB64);
  const iv = fromBase64(envelope.ivB64);
  const ciphertext = fromBase64(envelope.ciphertextB64);
  const key = await deriveKey(passphrase, salt, envelope.iterations);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return JSON.parse(new TextDecoder().decode(plainBuf)) as T;
}

/**
 * Finds the encrypted vault snapshot file inside the user's private Google Drive `appDataFolder`.
 */
async function findVaultFileId(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${VAULT_SNAPSHOT_FILENAME}' and 'appDataFolder' in parents and trashed=false`);
  const res = await fetch(`${DRIVE_FILES_API}?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive lookup failed (${res.status})`);
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

/**
 * Pushes an E2EE-encrypted vault envelope to Google Drive `appDataFolder`.
 */
export async function pushEncryptedVaultToDrive(
  accessToken: string,
  envelope: EncryptedEnvelope
): Promise<{ fileId: string }> {
  const existingId = await findVaultFileId(accessToken);
  const body = JSON.stringify(envelope);

  if (existingId) {
    const res = await fetch(`${DRIVE_UPLOAD_API}/${existingId}?uploadType=media`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body,
    });
    if (!res.ok) throw new Error(`Drive update failed (${res.status})`);
    return { fileId: existingId };
  }

  const boundary = "loreweft_e2ee_boundary";
  const metadata = JSON.stringify({
    name: VAULT_SNAPSHOT_FILENAME,
    parents: ["appDataFolder"],
  });
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n` +
    `--${boundary}--`;

  const res = await fetch(`${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipart,
  });
  if (!res.ok) throw new Error(`Drive create failed (${res.status})`);
  const created = (await res.json()) as { id: string };
  return { fileId: created.id };
}

/**
 * Pulls and decrypts the vault snapshot from Google Drive `appDataFolder`.
 */
export async function pullEncryptedVaultFromDrive<T>(
  accessToken: string,
  passphrase: string
): Promise<T | null> {
  const fileId = await findVaultFileId(accessToken);
  if (!fileId) return null;
  const res = await fetch(`${DRIVE_FILES_API}/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive download failed (${res.status})`);
  const envelope = (await res.json()) as EncryptedEnvelope;
  return decryptVaultPayload<T>(envelope, passphrase);
}
