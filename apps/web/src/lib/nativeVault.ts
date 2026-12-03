import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { sanitizeFilename } from "./markdown";
import type { CanvasEdge, CanvasNode, NoteStatus, VaultNote } from "../types/vault";

export interface DiskNoteDto {
  id: string;
  title: string;
  folder: string;
  relPath: string;
  status: string;
  tags: string[];
  body: string;
  updatedAt: number;
}

export interface VaultSnapshotDto {
  vaultPath: string;
  notes: DiskNoteDto[];
  canvasJson: string | null;
}

export function isDesktopRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function computeNoteRelPath(folder: string, title: string): string {
  const cleanFolder = folder
    .split("/")
    .map((seg) => sanitizeFilename(seg))
    .filter(Boolean)
    .join("/");
  const file = `${sanitizeFilename(title)}.md`;
  return cleanFolder ? `${cleanFolder}/${file}` : file;
}

export async function getDefaultVaultPath(): Promise<string> {
  return invoke<string>("default_vault_path");
}

export async function pickVaultFolder(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Select Loreweft Markdown Vault Folder",
  });
  return typeof selected === "string" ? selected : null;
}

export async function openDiskVault(vaultPath: string): Promise<VaultSnapshotDto> {
  return invoke<VaultSnapshotDto>("vault_open", { vaultPath });
}

export async function saveDiskNote(
  vaultPath: string,
  note: VaultNote,
  previousRelPath?: string
): Promise<string> {
  const nextRelPath = computeNoteRelPath(note.folder, note.title);
  await invoke("vault_save_note", {
    vaultPath,
    relPath: nextRelPath,
    note: {
      id: note.id,
      title: note.title,
      status: note.status,
      tags: note.tags,
      body: note.body,
    },
  });
  if (previousRelPath && previousRelPath !== nextRelPath) {
    await invoke("vault_delete_note", { vaultPath, relPath: previousRelPath }).catch(() => {});
  }
  return nextRelPath;
}

export async function deleteDiskNote(vaultPath: string, relPath: string): Promise<void> {
  await invoke("vault_delete_note", { vaultPath, relPath });
}

export async function saveDiskCanvas(
  vaultPath: string,
  canvasNodes: CanvasNode[],
  canvasEdges: CanvasEdge[]
): Promise<void> {
  await invoke("vault_save_canvas", {
    vaultPath,
    canvasJson: JSON.stringify({ nodes: canvasNodes, edges: canvasEdges }, null, 2),
  });
}

export interface GoogleOAuthStatusDto {
  configured: boolean;
  connected: boolean;
  configSource: string | null;
  clientIdHint: string | null;
  expiresAtMs: number | null;
}

export async function getDesktopGoogleOAuthStatus(): Promise<GoogleOAuthStatusDto> {
  return invoke<GoogleOAuthStatusDto>("oauth_google_status");
}

export async function saveDesktopGoogleOAuthConfig(
  clientId: string,
  clientSecret: string
): Promise<void> {
  await invoke("oauth_google_save_config", { clientId, clientSecret });
}

export async function signInDesktopGoogleDrive(): Promise<string> {
  return invoke<string>("oauth_google_sign_in");
}

export async function getDesktopGoogleAccessToken(): Promise<string> {
  return invoke<string>("oauth_google_access_token");
}

export async function disconnectDesktopGoogleDrive(): Promise<void> {
  await invoke("oauth_google_disconnect");
}

export function dtoToVaultNote(dto: DiskNoteDto): VaultNote {
  const status: NoteStatus =
    dto.status === "in-progress" || dto.status === "done" ? dto.status : "backlog";
  return {
    id: dto.id,
    title: dto.title,
    folder: dto.folder || "Inbox",
    status,
    tags: dto.tags,
    body: dto.body,
    createdAt: dto.updatedAt || Date.now(),
    updatedAt: dto.updatedAt || Date.now(),
  };
}
