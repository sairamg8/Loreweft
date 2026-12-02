export type ThemeMode = "light" | "warm-light" | "dark" | "comfort-dark";

export type FontPreset = "humanist" | "editorial" | "geometric" | "mono";

export type WorkspaceMode = "page" | "source" | "canvas" | "collections" | "graph";

export type NoteStatus = "backlog" | "in-progress" | "done";

export interface VaultNote {
  id: string;
  folder: string;
  title: string;
  status: NoteStatus;
  tags: string[];
  body: string;
  updatedAt: number;
  createdAt: number;
}

export interface NoteCheckpoint {
  id: string;
  noteId: string;
  label: string;
  title: string;
  body: string;
  createdAt: number;
}

export interface CanvasNode {
  id: string;
  type: "note" | "sticky";
  noteId?: string;
  title?: string;
  text?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CanvasEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface TypographySettings {
  fontPreset: FontPreset;
  fontSize: number;
  lineHeight: number;
  measure: "62ch" | "70ch" | "100%";
}

export interface SyncState {
  offline: boolean;
  status: "local" | "synced" | "syncing" | "offline" | "error";
  pendingDeltas: number;
  lastSyncedAt: number | null;
  googleConnected: boolean;
  passphraseConfigured: boolean;
  lastError?: string;
}
