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

async function ensureDriveSyncFolderId(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(
    "name='Loreweft Sync' and mimeType='application/vnd.google-apps.folder' and trashed=false"
  );
  const res = await fetch(`${DRIVE_FILES_API}?spaces=drive&q=${q}&fields=files(id)`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 403 || res.status === 401) return null;
  if (!res.ok) throw new Error(`Drive folder lookup failed (${res.status})`);
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  if (data.files?.[0]?.id) return data.files[0].id;

  const createRes = await fetch(`${DRIVE_FILES_API}?fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: "Loreweft Sync",
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  if (!createRes.ok) return null;
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

async function findDriveFileLocation(
  accessToken: string,
  filename: string
): Promise<{ fileId: string | null; useAppData: boolean; parentFolderId: string | null }> {
  const qDrive = encodeURIComponent(`name='${filename}' and trashed=false`);
  const driveRes = await fetch(
    `${DRIVE_FILES_API}?spaces=drive&q=${qDrive}&orderBy=modifiedTime desc&fields=files(id,modifiedTime)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (driveRes.ok) {
    const data = (await driveRes.json()) as { files?: Array<{ id: string }> };
    if (data.files?.[0]?.id) {
      return { fileId: data.files[0].id, useAppData: false, parentFolderId: null };
    }
    // Check legacy appDataFolder in case an earlier Desktop snapshot exists there
    const qApp = encodeURIComponent(
      `name='${filename}' and 'appDataFolder' in parents and trashed=false`
    );
    const appRes = await fetch(
      `${DRIVE_FILES_API}?spaces=appDataFolder&q=${qApp}&fields=files(id,modifiedTime)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (appRes.ok) {
      const appData = (await appRes.json()) as { files?: Array<{ id: string }> };
      if (appData.files?.[0]?.id) {
        return { fileId: appData.files[0].id, useAppData: true, parentFolderId: "appDataFolder" };
      }
    }
    const folderId = await ensureDriveSyncFolderId(accessToken);
    return { fileId: null, useAppData: !folderId, parentFolderId: folderId };
  }

  // Fallback to appDataFolder if token only carries drive.appdata
  const qApp = encodeURIComponent(
    `name='${filename}' and 'appDataFolder' in parents and trashed=false`
  );
  const appRes = await fetch(
    `${DRIVE_FILES_API}?spaces=appDataFolder&q=${qApp}&fields=files(id,modifiedTime)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!appRes.ok) throw new Error(`Drive lookup failed (${appRes.status})`);
  const appData = (await appRes.json()) as { files?: Array<{ id: string }> };
  return {
    fileId: appData.files?.[0]?.id ?? null,
    useAppData: true,
    parentFolderId: "appDataFolder",
  };
}

async function upsertDriveJsonFile(
  accessToken: string,
  filename: string,
  jsonBody: string
): Promise<{ fileId: string }> {
  const loc = await findDriveFileLocation(accessToken, filename);

  if (loc.fileId) {
    const res = await fetch(`${DRIVE_UPLOAD_API}/${loc.fileId}?uploadType=media`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: jsonBody,
    });
    if (!res.ok) throw new Error(`Drive update failed (${res.status})`);
    return { fileId: loc.fileId };
  }

  const boundary = "loreweft_e2ee_boundary";
  const parents = loc.useAppData
    ? ["appDataFolder"]
    : loc.parentFolderId
    ? [loc.parentFolderId]
    : undefined;
  const metadata = JSON.stringify({
    name: filename,
    ...(parents ? { parents } : {}),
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
 * Pushes an E2EE-encrypted workspace snapshot envelope to Google Drive.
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
 * Pulls and decrypts a workspace snapshot from Google Drive
 * (with automatic fallback to legacy single-vault filename for smooth upgrades).
 */
export async function pullEncryptedVaultFromDrive<T>(
  accessToken: string,
  passphrase: string,
  workspaceId = "default"
): Promise<T | null> {
  const primaryName = getWorkspaceSnapshotFilename(workspaceId);
  let loc = await findDriveFileLocation(accessToken, primaryName);
  if (!loc.fileId && workspaceId === "ws_default") {
    loc = await findDriveFileLocation(accessToken, LEGACY_SNAPSHOT_FILENAME);
  }
  if (!loc.fileId) return null;

  const res = await fetch(`${DRIVE_FILES_API}/${loc.fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Drive download failed (${res.status})`);
  const envelope = (await res.json()) as EncryptedEnvelope;
  return decryptVaultPayload<T>(envelope, passphrase);
}

/**
 * Uploads a content-addressed encrypted binary blob (`loreweft-blob-<sha256>.enc`)
 * if it does not already exist in Google Drive (deduplicated).
 */
export async function pushEncryptedBlobToDrive(
  accessToken: string,
  hash: string,
  bytes: Uint8Array,
  passphrase: string
): Promise<{ skipped: boolean }> {
  const filename = getEncryptedBlobFilename(hash);
  const existing = await findDriveFileLocation(accessToken, filename);
  if (existing.fileId) {
    return { skipped: true };
  }
  const envelope = await encryptBytesPayload(bytes, passphrase);
  await upsertDriveJsonFile(accessToken, filename, JSON.stringify(envelope));
  return { skipped: false };
}

/**
 * Downloads and decrypts a content-addressed binary blob from Google Drive.
 */
export async function pullEncryptedBlobFromDrive(
  accessToken: string,
  hash: string,
  passphrase: string
): Promise<Uint8Array | null> {
  const filename = getEncryptedBlobFilename(hash);
  const loc = await findDriveFileLocation(accessToken, filename);
  if (!loc.fileId) return null;
  const res = await fetch(`${DRIVE_FILES_API}/${loc.fileId}?alt=media`, {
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
