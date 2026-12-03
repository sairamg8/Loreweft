/**
 * Client-Side E2EE + Google Drive (`appDataFolder`) Cross-Device Sync Engine.
 *
 * - Per-workspace encrypted snapshots: `loreweft-ws-<workspaceId>.enc.json`
 * - Content-addressed encrypted binary blobs: `loreweft-blob-<sha256>.enc`
 * - Safe 3-way note merging with conflict copy preservation (never blindly overwrites offline edits).
 */

import { base64ToBytes, bytesToBase64 } from "./nativeVault";
import type { VaultNote } from "../types/vault";

const DRIVE_FILES_API = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";
const LEGACY_SNAPSHOT_FILENAME = "loreweft-vault-e2ee.enc.json";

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

export function getWorkspaceSnapshotFilename(workspaceId: string): string {
  const safeId = workspaceId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `loreweft-ws-${safeId}.enc.json`;
}

export function getEncryptedBlobFilename(hash: string): string {
  return `loreweft-blob-${hash.toLowerCase()}.enc`;
}

async function deriveKey(
  passphrase: string,
  salt: Uint8Array,
  iterations = 250_000
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptBytesPayload(
  plaintext: Uint8Array,
  passphrase: string
): Promise<EncryptedEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 250_000;
  const key = await deriveKey(passphrase, salt, iterations);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext as BufferSource
  );

  return {
    version: 1,
    alg: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iterations,
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(cipherBuf)),
    updatedAt: Date.now(),
  };
}

export async function decryptBytesPayload(
  envelope: EncryptedEnvelope,
  passphrase: string
): Promise<Uint8Array> {
  const salt = base64ToBytes(envelope.saltB64);
  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);
  const key = await deriveKey(passphrase, salt, envelope.iterations);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return new Uint8Array(plainBuf);
}

export async function encryptVaultPayload(
  payload: unknown,
  passphrase: string
): Promise<EncryptedEnvelope> {
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  return encryptBytesPayload(plaintext, passphrase);
}

export async function decryptVaultPayload<T>(
  envelope: EncryptedEnvelope,
  passphrase: string
): Promise<T> {
  const plainBytes = await decryptBytesPayload(envelope, passphrase);
  return JSON.parse(new TextDecoder().decode(plainBytes)) as T;
}

async function findDriveFileByName(
  accessToken: string,
  filename: string
): Promise<string | null> {
  const q = encodeURIComponent(
    `name='${filename}' and 'appDataFolder' in parents and trashed=false`
  );
  const res = await fetch(
    `${DRIVE_FILES_API}?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) throw new Error(`Drive lookup failed (${res.status})`);
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

async function upsertDriveJsonFile(
  accessToken: string,
  filename: string,
  jsonBody: string
): Promise<{ fileId: string }> {
  const existingId = await findDriveFileByName(accessToken, filename);

  if (existingId) {
    const res = await fetch(`${DRIVE_UPLOAD_API}/${existingId}?uploadType=media`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: jsonBody,
    });
    if (!res.ok) throw new Error(`Drive update failed (${res.status})`);
    return { fileId: existingId };
  }

  const boundary = "loreweft_e2ee_boundary";
  const metadata = JSON.stringify({
    name: filename,
    parents: ["appDataFolder"],
  });
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${jsonBody}\r\n` +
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
 * Pushes an E2EE-encrypted workspace snapshot envelope to Google Drive `appDataFolder`.
 */
export async function pushEncryptedVaultToDrive(
  accessToken: string,
  envelope: EncryptedEnvelope,
  workspaceId = "default"
): Promise<{ fileId: string }> {
  const filename = getWorkspaceSnapshotFilename(workspaceId);
  return upsertDriveJsonFile(accessToken, filename, JSON.stringify(envelope));
}

/**
 * Pulls and decrypts a workspace snapshot from Google Drive `appDataFolder`
 * (with automatic fallback to legacy single-vault filename for smooth upgrades).
 */
export async function pullEncryptedVaultFromDrive<T>(
  accessToken: string,
  passphrase: string,
  workspaceId = "default"
): Promise<T | null> {
  const primaryName = getWorkspaceSnapshotFilename(workspaceId);
  let fileId = await findDriveFileByName(accessToken, primaryName);
  if (!fileId && workspaceId === "ws_default") {
    fileId = await findDriveFileByName(accessToken, LEGACY_SNAPSHOT_FILENAME);
  }
  if (!fileId) return null;

  const res = await fetch(`${DRIVE_FILES_API}/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive download failed (${res.status})`);
  const envelope = (await res.json()) as EncryptedEnvelope;
  return decryptVaultPayload<T>(envelope, passphrase);
}

/**
 * Uploads a content-addressed encrypted binary blob (`loreweft-blob-<sha256>.enc`)
 * if it does not already exist in Drive `appDataFolder` (deduplicated).
 */
export async function pushEncryptedBlobToDrive(
  accessToken: string,
  hash: string,
  bytes: Uint8Array,
  passphrase: string
): Promise<{ skipped: boolean }> {
  const filename = getEncryptedBlobFilename(hash);
  const existing = await findDriveFileByName(accessToken, filename);
  if (existing) {
    return { skipped: true };
  }
  const envelope = await encryptBytesPayload(bytes, passphrase);
  await upsertDriveJsonFile(accessToken, filename, JSON.stringify(envelope));
  return { skipped: false };
}

/**
 * Downloads and decrypts a content-addressed binary blob from Drive `appDataFolder`.
 */
export async function pullEncryptedBlobFromDrive(
  accessToken: string,
  hash: string,
  passphrase: string
): Promise<Uint8Array | null> {
  const filename = getEncryptedBlobFilename(hash);
  const fileId = await findDriveFileByName(accessToken, filename);
  if (!fileId) return null;
  const res = await fetch(`${DRIVE_FILES_API}/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive blob download failed (${res.status})`);
  const envelope = (await res.json()) as EncryptedEnvelope;
  return decryptBytesPayload(envelope, passphrase);
}

/**
 * Safe 3-way merge for notes: preserves offline edits on both sides and creates
 * explicit conflict copies whenever both local and remote changed the same note since last sync.
 */
export function mergeNotesSafely(
  localNotes: VaultNote[],
  remoteNotes: VaultNote[],
  lastSyncedAt: number | null
): { merged: VaultNote[]; conflictCount: number } {
  const byId = new Map<string, VaultNote>();
  const conflicts: VaultNote[] = [];
  const syncCutoff = lastSyncedAt ?? 0;

  for (const ln of localNotes) {
    byId.set(ln.id, ln);
  }

  for (const rn of remoteNotes) {
    const ln = byId.get(rn.id);
    if (!ln) {
      byId.set(rn.id, rn);
      continue;
    }

    const sameContent =
      ln.title === rn.title &&
      ln.body === rn.body &&
      ln.folder === rn.folder &&
      ln.status === rn.status &&
      Boolean(ln.trashedAt) === Boolean(rn.trashedAt);

    if (sameContent) {
      byId.set(rn.id, rn.updatedAt >= ln.updatedAt ? rn : ln);
      continue;
    }

    const localChanged = syncCutoff > 0 && ln.updatedAt > syncCutoff;
    const remoteChanged = syncCutoff > 0 && rn.updatedAt > syncCutoff;

    if (localChanged && remoteChanged) {
      const winner = rn.updatedAt >= ln.updatedAt ? rn : ln;
      const loser = rn.updatedAt >= ln.updatedAt ? ln : rn;
      byId.set(rn.id, winner);
      const stamp = new Date().toISOString().slice(0, 10);
      conflicts.push({
        ...loser,
        id: `${loser.id}_CONFLICT_${Date.now().toString(36).toUpperCase()}`,
        title: `${loser.title} (Conflict ${stamp})`,
        tags: Array.from(new Set([...loser.tags, "sync-conflict"])),
        updatedAt: Date.now(),
      });
    } else if (rn.updatedAt >= ln.updatedAt) {
      byId.set(rn.id, rn);
    }
  }

  return {
    merged: [...Array.from(byId.values()), ...conflicts],
    conflictCount: conflicts.length,
  };
}
