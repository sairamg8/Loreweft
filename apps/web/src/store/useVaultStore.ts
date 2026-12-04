import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  registerCachedBlobUrl,
  revokeAssetUrl,
  revokeWorkspaceObjectUrls,
} from "../lib/assetResolver";
import {
  addDaysToDateStr,
  computePendingCarryForwards,
  formatLocalDate,
  mergeCarryForwardsIntoBody,
} from "../lib/dailyTasks";
import {
  decryptVaultPayload,
  encryptVaultPayload,
  mergeNotesSafely,
  pullEncryptedBlobFromDrive,
  pullEncryptedVaultFromDrive,
  pushEncryptedBlobToDrive,
  pushEncryptedVaultToDrive,
  type EncryptedEnvelope,
} from "../lib/gdriveSync";
import {
  idbDeleteAttachment,
  idbDeleteWorkspaceRecord,
  idbGetAttachmentBlob,
  idbGetWorkspace,
  idbListAttachments,
  idbListWorkspaceRecords,
  idbPutWorkspace,
  idbPutWorkspaceRecord,
  idbSaveAttachment,
  idbSaveAttachmentAtExactPath,
} from "../lib/indexedDbStorage";
import {
  computeNoteRelPath,
  createDiskFolder,
  createSandboxWorkspacePath,
  deleteDiskAttachment,
  deleteDiskFolder,
  deleteDiskNote,
  dtoToVaultNote,
  getDefaultVaultPath,
  getDesktopGoogleAccessToken,
  getDesktopGoogleOAuthStatus,
  importDiskAttachmentFile,
  isAndroidTauriRuntime,
  isDesktopRuntime,
  listDesktopWorkspaces,
  listDiskAttachments,
  openDiskAttachmentExternal,
  openDiskVault,
  pickFilesForUpload,
  pickVaultFolder,
  readDiskAttachmentBytes,
  removeDesktopWorkspace,
  renameDiskFolder,
  revealPathInOs,
  saveDiskAttachmentBytes,
  saveDiskBoards,
  saveDiskCanvas,
  saveDiskCollections,
  saveDiskNote,
  saveDiskWorkspaceMeta,
  upsertDesktopWorkspace,
} from "../lib/nativeVault";
import type {
  CanvasBoard,
  CanvasEdge,
  CanvasNode,
  ConnectorMarker,
  ConnectorRouting,
  FontPreset,
  NoteCheckpoint,
  NoteStatus,
  SavedCollection,
  SyncState,
  ThemeMode,
  TypographySettings,
  VaultAttachment,
  VaultNote,
  WorkspaceMode,
  WorkspaceRecord,
  WorkspaceSnapshotData,
  WorkspaceStorageKind,
} from "../types/vault";

// ── Pending write queues (flushed cleanly before every workspace switch) ──
const diskSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingDiskNotes = new Map<string, { vaultPath: string; note: VaultNote }>();
const noteDiskPathMap = new Map<string, string>();
let diskBoardsTimer: ReturnType<typeof setTimeout> | null = null;
let pendingBoardsSave: { vaultPath: string; boards: CanvasBoard[]; activeBoardId: string } | null = null;
let diskCollectionsTimer: ReturnType<typeof setTimeout> | null = null;
let pendingCollectionsSave: { vaultPath: string; collections: SavedCollection[] } | null = null;
let idbSaveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingIdbSnapshot: WorkspaceSnapshotData | null = null;

function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}${Date.now().toString(36).toUpperCase()}${rand}`;
}

export function selectLiveNotes(notes: VaultNote[]): VaultNote[] {
  return notes.filter((n) => !n.trashedAt);
}

const now = Date.now();

const SEED_NOTES: VaultNote[] = [
  {
    id: "01JE5X9K2M",
    folder: "Projects",
    title: "Loreweft Architecture",
    status: "in-progress",
    tags: ["architecture", "local-first"],
    createdAt: now - 86_400_000,
    updatedAt: now - 120_000,
    body: `## Vision
Loreweft fuses Obsidian's portable Markdown files with AFFiNE's spatial canvas and structured collections — working 100% offline across Desktop, Web, and Android.

## Core Pillars
- **Multi-Workspace Vaults:** Switch effortlessly between local folder vaults and browser workspaces with full isolation.
- **Attachments & Media:** Drag-and-drop images, PDFs, audio, or files directly into notes or onto the Infinite Canvas.
- **Cross-Browser Google Drive Sync:** Encrypted deltas and content-addressed blobs sync safely through [[Google Drive E2EE Sync]] — zero vendor lock-in.
- **Eye-Comfort Themes & Smooth Fonts:** Switch between Light, Warm Light, Dark, and Comfort Dark. See [[Typography & Reading Comfort]].

> [!tip] Hybrid Workflow
> Type \`/\` anywhere for slash commands (including \`/image\`, \`/pdf\`, \`/file\`), paste screenshots with \`Ctrl/Cmd + V\`, or click any [[Google Drive E2EE Sync]] wikilink to jump.`,
  },
  {
    id: "01JE5X9K3P",
    folder: "Projects",
    title: "Google Drive E2EE Sync",
    status: "in-progress",
    tags: ["sync", "security"],
    createdAt: now - 80_000_000,
    updatedAt: now - 600_000,
    body: `## Zero-Knowledge Cross-Device Sync
Loreweft uses **Google Drive (\`appDataFolder\`)** as an encrypted transport layer so each workspace syncs independently across Desktop, Web, and Android without a paid proprietary cloud.

## Security Model
- **Client-Side Encryption:** Notes, boards, and deduplicated attachments are encrypted locally with \`PBKDF2-SHA256 + AES-256-GCM\` before upload.
- **Safe 3-Way Merge:** Concurrent offline edits are merged cleanly with automatic conflict copies so nothing is silently overwritten.
- **Encrypted Backups:** Export or import a zero-knowledge \`.loreweft.enc\` snapshot anytime from the Sync modal.

Related: [[Loreweft Architecture]] and [[Local-First Software]].`,
  },
  {
    id: "01JE5X9K4R",
    folder: "Knowledge",
    title: "Typography & Reading Comfort",
    status: "done",
    tags: ["design", "reading"],
    createdAt: now - 120_000_000,
    updatedAt: now - 3_600_000,
    body: `## Designed for Hours of Deep Focus
Harsh \`#000000\` backgrounds and cramped \`1.35\` line heights cause eye fatigue within an hour.

## Loreweft's 4 Dedicated Themes
- **Light:** Clean daylight studio off-white with crisp slate ink.
- **Warm Light:** Paper/sepia tint for relaxed daytime reading.
- **Dark:** Neutral modern studio dark without pure-black glare.
- **Comfort Dark:** Warm low-blue-light charcoal with cream ink and soft amber accents for late-night sessions.

Back to [[Loreweft Architecture]].`,
  },
  {
    id: "01JE5X9K5T",
    folder: "Knowledge",
    title: "Local-First Software",
    status: "done",
    tags: ["local-first", "architecture"],
    createdAt: now - 172_800_000,
    updatedAt: now - 40_000_000,
    body: `## Principles
1. Instant response — your device is the primary database.
2. Offline is a normal operating state, not an error.
3. Sync is layered cleanly on top via [[Google Drive E2EE Sync]].
4. You own your plain-text Markdown, attachments, and Canvas files forever.

Referenced by [[Loreweft Architecture]].`,
  },
  {
    id: "01JE5X9K6V",
    folder: "Daily",
    title: "2026-12-03",
    status: "backlog",
    tags: ["daily"],
    createdAt: now - 18_000_000,
    updatedAt: now - 300_000,
    body: `## Today's Focus
- [x] Ship multi-workspace vaults (Desktop + Web IndexedDB parity)
- [x] Add drag-and-drop, clipboard paste & slash file uploads for notes and canvas
- [x] Build Attachment Manager with usage backlinks & orphan cleanup
- [ ] Connect Google Drive OAuth token in [[Google Drive E2EE Sync]]

## Notes
Testing Comfort Dark + Newsreader serif — zero eye strain.`,
  },
];

const SEED_CANVAS_NODES: CanvasNode[] = [
  { id: "c1", type: "note", noteId: "01JE5X9K2M", x: 70, y: 80, w: 310, h: 190 },
  { id: "c2", type: "note", noteId: "01JE5X9K3P", x: 470, y: 60, w: 310, h: 185 },
  { id: "c3", type: "note", noteId: "01JE5X9K4R", x: 470, y: 295, w: 310, h: 170 },
  {
    id: "c4",
    type: "sticky",
    title: "Workspaces + Media",
    text: "Drag images or PDFs right onto this canvas or into any note. Everything saves cleanly inside your workspace.",
    x: 80,
    y: 320,
    w: 290,
    h: 135,
  },
];

const SEED_CANVAS_EDGES: CanvasEdge[] = [
  { id: "e1", from: "c1", to: "c2", label: "E2EE sync" },
  { id: "e2", from: "c1", to: "c3", label: "4 themes" },
  { id: "e3", from: "c4", to: "c1", label: "local-first" },
];

function makeDefaultCollections(): SavedCollection[] {
  return [
    { id: "col_all", name: "All Notes", filterStatus: "all", viewMode: "table" },
    { id: "col_active", name: "In Progress", filterStatus: "in-progress", viewMode: "kanban" },
    { id: "col_fav", name: "Favorites", onlyFavorites: true, viewMode: "table" },
  ];
}

function makeDefaultBoard(seed = false): CanvasBoard {
  return {
    id: seed ? "board_arch" : uid("BRD"),
    name: seed ? "Architecture" : "Main Canvas",
    nodes: seed ? SEED_CANVAS_NODES : [],
    edges: seed ? SEED_CANVAS_EDGES : [],
    updatedAt: Date.now(),
  };
}

function makeWelcomeNote(workspaceName: string): VaultNote {
  const ts = Date.now();
  return {
    id: uid("01LW"),
    folder: "Inbox",
    title: `Welcome to ${workspaceName}`,
    status: "in-progress",
    tags: ["welcome"],
    createdAt: ts,
    updatedAt: ts,
    icon: "✨",
    body: `## ${workspaceName}\nThis is a fresh, isolated Loreweft workspace.\n\n- Type \`/\` to insert headings, callouts, images, PDFs, or files.\n- Paste screenshots directly with \`Ctrl/Cmd + V\`.\n- Drop files onto the **Infinite Canvas** or manage everything in **Files**.`,
  };
}

const DEFAULT_WORKSPACE: WorkspaceRecord = {
  id: "ws_default",
  name: "Personal Lore",
  icon: "🧭",
  accentColor: "#d49b54",
  storageKind: isDesktopRuntime() ? "local-folder" : "browser-local",
  path: null,
  attachmentsDir: "Assets",
  pinned: true,
  createdAt: now,
  lastOpenedAt: now,
};

export const WORKSPACE_ACCENT_COLORS = [
  "#d49b54",
  "#4aa38b",
  "#5b8def",
  "#a371f7",
  "#e06c75",
  "#e5a93c",
  "#3fb950",
];

export const WORKSPACE_ICONS = ["🧭", "📚", "🚀", "🧠", "🔬", "🎨", "💼", "🌿", "⚡", "🏛️"];

interface SyncPayload {
  workspaceId?: string;
  notes: VaultNote[];
  canvasBoards?: CanvasBoard[];
  activeCanvasBoardId?: string;
  canvasNodes: CanvasNode[];
  canvasEdges: CanvasEdge[];
  savedCollections?: SavedCollection[];
  attachments?: VaultAttachment[];
  exportedAt: number;
}

function scheduleDiskNoteSave(vaultPath: string | null, note: VaultNote) {
  if (!vaultPath || !isDesktopRuntime()) return;
  pendingDiskNotes.set(note.id, { vaultPath, note });
  const existing = diskSaveTimers.get(note.id);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    diskSaveTimers.delete(note.id);
    const entry = pendingDiskNotes.get(note.id);
    pendingDiskNotes.delete(note.id);
    if (!entry) return;
    const prevRel = noteDiskPathMap.get(entry.note.id);
    saveDiskNote(entry.vaultPath, entry.note, prevRel)
      .then((nextRel) => {
        noteDiskPathMap.set(entry.note.id, nextRel);
      })
      .catch(() => {});
  }, 250);
  diskSaveTimers.set(note.id, timer);
}

function scheduleDiskBoardsSave(
  vaultPath: string | null,
  boards: CanvasBoard[],
  activeBoardId: string
) {
  if (!vaultPath || !isDesktopRuntime()) return;
  pendingBoardsSave = { vaultPath, boards, activeBoardId };
  if (diskBoardsTimer) clearTimeout(diskBoardsTimer);
  diskBoardsTimer = setTimeout(() => {
    diskBoardsTimer = null;
    const pending = pendingBoardsSave;
    pendingBoardsSave = null;
    if (!pending) return;
    const active = pending.boards.find((b) => b.id === pending.activeBoardId) ?? pending.boards[0];
    saveDiskBoards(pending.vaultPath, pending.boards).catch(() => {});
    if (active) {
      saveDiskCanvas(pending.vaultPath, active.nodes, active.edges).catch(() => {});
    }
  }, 350);
}

function scheduleDiskCollectionsSave(vaultPath: string | null, collections: SavedCollection[]) {
  if (!vaultPath || !isDesktopRuntime()) return;
  pendingCollectionsSave = { vaultPath, collections };
  if (diskCollectionsTimer) clearTimeout(diskCollectionsTimer);
  diskCollectionsTimer = setTimeout(() => {
    diskCollectionsTimer = null;
    const pending = pendingCollectionsSave;
    pendingCollectionsSave = null;
    if (!pending) return;
    saveDiskCollections(pending.vaultPath, pending.collections).catch(() => {});
  }, 300);
}

function scheduleIdbWorkspaceSave(snapshot: WorkspaceSnapshotData) {
  pendingIdbSnapshot = snapshot;
  if (idbSaveTimer) clearTimeout(idbSaveTimer);
  idbSaveTimer = setTimeout(() => {
    idbSaveTimer = null;
    const snap = pendingIdbSnapshot;
    pendingIdbSnapshot = null;
    if (!snap) return;
    idbPutWorkspace(snap).catch(() => {});
  }, 250);
}

async function flushAllPendingWrites(): Promise<void> {
  // 1. Flush notes to disk
  const notePromises: Promise<void>[] = [];
  for (const [noteId, timer] of diskSaveTimers.entries()) {
    clearTimeout(timer);
    diskSaveTimers.delete(noteId);
  }
  for (const [noteId, entry] of pendingDiskNotes.entries()) {
    pendingDiskNotes.delete(noteId);
    const prevRel = noteDiskPathMap.get(noteId);
    notePromises.push(
      saveDiskNote(entry.vaultPath, entry.note, prevRel)
        .then((nextRel) => {
          noteDiskPathMap.set(noteId, nextRel);
        })
        .catch(() => {})
    );
  }

  // 2. Flush boards
  if (diskBoardsTimer) {
    clearTimeout(diskBoardsTimer);
    diskBoardsTimer = null;
  }
  if (pendingBoardsSave) {
    const p = pendingBoardsSave;
    pendingBoardsSave = null;
    const active = p.boards.find((b) => b.id === p.activeBoardId) ?? p.boards[0];
    notePromises.push(saveDiskBoards(p.vaultPath, p.boards).catch(() => {}));
    if (active) {
      notePromises.push(saveDiskCanvas(p.vaultPath, active.nodes, active.edges).catch(() => {}));
    }
  }

  // 3. Flush collections
  if (diskCollectionsTimer) {
    clearTimeout(diskCollectionsTimer);
    diskCollectionsTimer = null;
  }
  if (pendingCollectionsSave) {
    const p = pendingCollectionsSave;
    pendingCollectionsSave = null;
    notePromises.push(saveDiskCollections(p.vaultPath, p.collections).catch(() => {}));
  }

  // 4. Flush IndexedDB snapshot
  if (idbSaveTimer) {
    clearTimeout(idbSaveTimer);
    idbSaveTimer = null;
  }
  if (pendingIdbSnapshot) {
    const snap = pendingIdbSnapshot;
    pendingIdbSnapshot = null;
    notePromises.push(idbPutWorkspace(snap).catch(() => {}));
  }

  await Promise.all(notePromises);
}

export const MAX_FOLDER_DEPTH = 8;

export function normalizeFolderPath(raw: string): string {
  return raw
    .split(/[\\/]+/)
    .map((seg) =>
      seg
        .replace(/[<>:"|?*]/g, "-")
        .trim()
        .replace(/^\.+|\.+$/g, "")
    )
    .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..")
    .slice(0, MAX_FOLDER_DEPTH)
    .join("/");
}

function expandFolderAncestors(folderList: string[]): string[] {
  const set = new Set<string>();
  for (const raw of folderList) {
    const clean = normalizeFolderPath(raw);
    if (!clean) continue;
    const parts = clean.split("/");
    let acc = "";
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      set.add(acc);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export const DEMO_NOTE_IDS = new Set([
  "01JE5X9K2M",
  "01JE5X9K3P",
  "01JE5X9K4R",
  "01JE5X9K5T",
  "01JE5X9K6V",
]);

const DEMO_NOTE_KEYS = new Set([
  "Projects::Loreweft Architecture",
  "Projects::Google Drive E2EE Sync",
  "Knowledge::Typography & Reading Comfort",
  "Knowledge::Local-First Software",
  "Daily::2026-12-03",
  "Daily::2026-12-02",
]);

export const DEMO_CANVAS_NODE_IDS = new Set(["c1", "c2", "c3", "c4"]);
export const DEMO_CANVAS_EDGE_IDS = new Set(["e1", "e2", "e3"]);

export function isDemoNoteItem(note: VaultNote): boolean {
  return DEMO_NOTE_IDS.has(note.id) || DEMO_NOTE_KEYS.has(`${note.folder}::${note.title}`);
}

function makeBlankNote(title = "Quick Note", folder = "Inbox"): VaultNote {
  const ts = Date.now();
  return {
    id: uid("01LW"),
    folder,
    title,
    status: "backlog",
    tags: [],
    createdAt: ts,
    updatedAt: ts,
    body: "",
  };
}

interface CreateWorkspaceInput {
  name: string;
  icon?: string;
  accentColor?: string;
  storageKind: WorkspaceStorageKind;
  folderPath?: string | null;
  attachmentsDir?: string;
  seedStarter?: boolean;
}

interface VaultStore {
  // Multi-workspace registry
  workspaces: WorkspaceRecord[];
  activeWorkspaceId: string;
  workspacesReady: boolean;
  demoDataCleared: boolean;

  // Active workspace data
  notes: VaultNote[];
  folders: string[];
  checkpoints: NoteCheckpoint[];
  attachments: VaultAttachment[];
  activeNoteId: string;
  activeMode: WorkspaceMode;
  theme: ThemeMode;
  typography: TypographySettings;
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  activeTagFilter: string | null;
  canvasNodes: CanvasNode[];
  canvasEdges: CanvasEdge[];
  canvasBoards: CanvasBoard[];
  activeCanvasBoardId: string;
  canvasHistoryPast: Array<{ nodes: CanvasNode[]; edges: CanvasEdge[] }>;
  canvasHistoryFuture: Array<{ nodes: CanvasNode[]; edges: CanvasEdge[] }>;
  savedCollections: SavedCollection[];
  sync: SyncState;
  diskVaultPath: string | null;
  // Kept in memory only (never persisted to localStorage) for security
  gdriveAccessToken: string;
  vaultPassphrase: string;

  // Workspace lifecycle actions
  initWorkspaces: () => Promise<void>;
  initDesktopVault: () => Promise<void>;
  createWorkspace: (input: CreateWorkspaceInput) => Promise<{ ok: boolean; message: string; workspaceId?: string }>;
  openLocalFolderWorkspace: (explicitPath?: string) => Promise<{ ok: boolean; message: string }>;
  openLocalVault: (explicitPath?: string) => Promise<{ ok: boolean; message: string }>;
  switchWorkspace: (workspaceId: string) => Promise<{ ok: boolean; message: string }>;
  updateWorkspaceMeta: (workspaceId: string, patch: Partial<WorkspaceRecord>) => Promise<void>;
  removeWorkspaceFromList: (workspaceId: string) => Promise<void>;
  revealActiveWorkspaceInOs: () => Promise<void>;

  // Attachments & File Upload actions
  uploadAttachmentFile: (file: File) => Promise<VaultAttachment>;
  uploadAttachmentBytes: (fileName: string, bytes: Uint8Array, mimeType?: string) => Promise<VaultAttachment>;
  importDesktopAttachments: (acceptKind?: "all" | "image" | "pdf" | "audio") => Promise<VaultAttachment[]>;
  deleteAttachment: (relPath: string) => Promise<void>;
  openAttachmentExternal: (relPath: string) => Promise<void>;
  refreshAttachments: () => Promise<void>;

  // Core UI & Note actions
  setTheme: (theme: ThemeMode) => void;
  setMode: (mode: WorkspaceMode) => void;
  setActiveNote: (id: string, switchToPage?: boolean) => void;
  setTypography: (patch: Partial<TypographySettings>) => void;
  resetTypography: () => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleInspector: () => void;
  setInspectorOpen: (open: boolean) => void;
  setTagFilter: (tag: string | null) => void;

  createNote: (folder?: string, title?: string, switchToNew?: boolean, status?: NoteStatus) => string;
  updateNote: (id: string, patch: Partial<VaultNote>) => void;
  deleteNote: (id: string) => void;
  openDailyNote: () => void;
  openTomorrowNote: () => void;
  createFolder: (folderPath: string) => Promise<{ ok: boolean; message?: string }>;
  renameFolder: (oldPath: string, newPath: string) => Promise<{ ok: boolean; message?: string }>;
  deleteFolder: (folderPath: string, mode?: "move-to-inbox" | "trash-notes") => Promise<void>;
  moveNoteToFolder: (noteId: string, targetFolder: string) => void;

  saveCheckpoint: (noteId: string, label?: string) => void;
  restoreCheckpoint: (checkpointId: string) => void;

  moveCanvasNode: (id: string, x: number, y: number) => void;
  addStickyNode: (pos?: { x: number; y: number }) => string;
  addNoteCard: (noteId: string, pos?: { x: number; y: number }) => string;
  addCanvasNode: (node: Omit<CanvasNode, "id">) => string;
  updateCanvasNodes: (
    updater: (nodes: CanvasNode[]) => CanvasNode[],
    recordHistory?: boolean,
    persistNow?: boolean
  ) => void;
  updateCanvasEdges: (updater: (edges: CanvasEdge[]) => CanvasEdge[], recordHistory?: boolean) => void;
  commitCanvasSave: () => void;
  pushCanvasHistory: () => void;
  undoCanvas: () => void;
  redoCanvas: () => void;
  updateStickyNode: (id: string, text: string) => void;
  updateStickyTitle: (id: string, title: string) => void;
  deleteCanvasNode: (id: string) => void;
  deleteCanvasSelection: (nodeIds: string[], edgeIds?: string[]) => void;
  duplicateCanvasNodes: (nodeIds: string[]) => string[];
  promoteStickyToNote: (nodeId: string) => void;
  addCanvasEdge: (
    from: string,
    to: string,
    label?: string,
    opts?: { routing?: ConnectorRouting; startMarker?: ConnectorMarker; endMarker?: ConnectorMarker }
  ) => string | null;
  createCanvasBoard: (name: string) => string;
  switchCanvasBoard: (boardId: string) => void;
  renameCanvasBoard: (boardId: string, name: string) => void;
  deleteCanvasBoard: (boardId: string) => void;
  toggleFavoriteNote: (id: string) => void;
  restoreTrashedNote: (id: string) => void;
  permanentlyDeleteNote: (id: string) => void;
  addSavedCollection: (col: Omit<SavedCollection, "id">) => void;
  deleteSavedCollection: (id: string) => void;

  setOffline: (offline: boolean) => void;
  configureSyncCredentials: (token: string, passphrase: string) => void;
  pushToGoogleDrive: () => Promise<{ ok: boolean; message: string }>;
  pullFromGoogleDrive: () => Promise<{ ok: boolean; message: string }>;
  exportEncryptedBackup: (passphrase: string) => Promise<EncryptedEnvelope>;
  importEncryptedBackup: (envelope: EncryptedEnvelope, passphrase: string) => Promise<void>;
  deleteAllDemoData: () => Promise<{ removedNotes: number; removedCanvasItems: number }>;
  resetActiveWorkspaceToBlank: () => Promise<void>;
  markDirty: () => void;
}

const DEFAULT_TYPOGRAPHY: TypographySettings = {
  fontPreset: "humanist",
  fontSize: 16,
  lineHeight: 1.74,
  measure: "70ch",
};

function buildSnapshotFromState(s: VaultStore): WorkspaceSnapshotData {
  return {
    workspaceId: s.activeWorkspaceId,
    notes: s.notes,
    folders: s.folders,
    checkpoints: s.checkpoints,
    activeNoteId: s.activeNoteId,
    canvasBoards: s.canvasBoards,
    activeCanvasBoardId: s.activeCanvasBoardId,
    savedCollections: s.savedCollections,
    attachments: s.attachments,
    updatedAt: Date.now(),
  };
}

function persistActiveWorkspaceSnapshot(s: VaultStore): void {
  const activeWs = s.workspaces.find((w) => w.id === s.activeWorkspaceId);
  if (activeWs?.storageKind === "browser-local" || !isDesktopRuntime() || !s.diskVaultPath) {
    scheduleIdbWorkspaceSave(buildSnapshotFromState(s));
  }
}

function parseBoardsFromDisk(
  boardsJson: string | null,
  legacyCanvasJson: string | null
): CanvasBoard[] {
  if (boardsJson) {
    try {
      const parsed = JSON.parse(boardsJson) as CanvasBoard[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch {
      // Fallback
    }
  }
  if (legacyCanvasJson) {
    try {
      const legacy = JSON.parse(legacyCanvasJson) as { nodes?: CanvasNode[]; edges?: CanvasEdge[] };
      if (Array.isArray(legacy.nodes) || Array.isArray(legacy.edges)) {
        return [
          {
            id: "board_main",
            name: "Main Canvas",
            nodes: legacy.nodes ?? [],
            edges: legacy.edges ?? [],
            updatedAt: Date.now(),
          },
        ];
      }
    } catch {
      // Fallback
    }
  }
  return [makeDefaultBoard(false)];
}

function parseCollectionsFromDisk(collectionsJson: string | null): SavedCollection[] {
  if (collectionsJson) {
    try {
      const parsed = JSON.parse(collectionsJson) as SavedCollection[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // Fallback
    }
  }
  return makeDefaultCollections();
}

export const useVaultStore = create<VaultStore>()(
  persist(
    (set, get) => ({
      workspaces: [DEFAULT_WORKSPACE],
      activeWorkspaceId: DEFAULT_WORKSPACE.id,
      workspacesReady: false,
      demoDataCleared: false,

      notes: SEED_NOTES,
      folders: expandFolderAncestors(SEED_NOTES.map((n) => n.folder)),
      checkpoints: [],
      attachments: [],
      activeNoteId: SEED_NOTES[0].id,
      activeMode: "page",
      theme: "comfort-dark",
      typography: DEFAULT_TYPOGRAPHY,
      sidebarOpen: typeof window !== "undefined" ? window.innerWidth > 900 : true,
      inspectorOpen: typeof window !== "undefined" ? window.innerWidth > 1100 : true,
      activeTagFilter: null,
      canvasNodes: SEED_CANVAS_NODES,
      canvasEdges: SEED_CANVAS_EDGES,
      canvasBoards: [makeDefaultBoard(true)],
      activeCanvasBoardId: "board_arch",
      canvasHistoryPast: [],
      canvasHistoryFuture: [],
      savedCollections: makeDefaultCollections(),
      diskVaultPath: null,
      gdriveAccessToken: "",
      vaultPassphrase: "",
      sync: {
        offline: false,
        status: "local",
        pendingDeltas: 0,
        lastSyncedAt: null,
        googleConnected: false,
        passphraseConfigured: false,
      },

      initWorkspaces: async () => {
        if (isDesktopRuntime()) {
          try {
            const diskRegistry = await listDesktopWorkspaces();
            const defaultPath = get().diskVaultPath ?? (await getDefaultVaultPath());

            let registry = diskRegistry;
            if (registry.length === 0) {
              const rawName = defaultPath.split(/[\\/]/).filter(Boolean).pop() || "Personal Lore";
              const initial: WorkspaceRecord = {
                ...DEFAULT_WORKSPACE,
                storageKind: "local-folder",
                path: defaultPath,
                name: rawName.toLowerCase() === "default" ? "Personal Lore" : rawName,
              };
              registry = await upsertDesktopWorkspace(initial);
            }

            const preferredId = get().activeWorkspaceId;
            const target =
              registry.find((w) => w.id === preferredId) ?? registry[0];

            set({ workspaces: registry, activeWorkspaceId: target.id });
            await get().switchWorkspace(target.id);
          } catch {
            // Keep graceful fallback
          }

          try {
            const status = await getDesktopGoogleOAuthStatus();
            if (status.connected) {
              set((s) => ({ sync: { ...s.sync, googleConnected: true } }));
            }
          } catch {
            // Ignore OAuth probe errors
          }
          set({ workspacesReady: true });
          return;
        }

        // Web / Browser runtime: load registry + snapshots from IndexedDB (migrating legacy localStorage if present)
        try {
          let registry = await idbListWorkspaceRecords();
          if (registry.length === 0) {
            // One-time migration from legacy v1 localStorage if present
            let legacyNotes = SEED_NOTES;
            let legacyBoards = [makeDefaultBoard(true)];
            let legacyBoardId = "board_arch";
            let legacyCollections = makeDefaultCollections();
            let legacyCheckpoints: NoteCheckpoint[] = [];
            let legacyActiveNoteId = SEED_NOTES[0].id;

            try {
              const rawLegacy = localStorage.getItem("loreweft-local-vault-v1");
              if (rawLegacy) {
                const parsed = JSON.parse(rawLegacy) as { state?: Partial<VaultStore> };
                if (parsed.state?.notes && parsed.state.notes.length > 0) {
                  legacyNotes = parsed.state.notes;
                  legacyActiveNoteId = parsed.state.activeNoteId ?? legacyNotes[0].id;
                }
                if (parsed.state?.canvasBoards && parsed.state.canvasBoards.length > 0) {
                  legacyBoards = parsed.state.canvasBoards;
                  legacyBoardId = parsed.state.activeCanvasBoardId ?? legacyBoards[0].id;
                }
                if (parsed.state?.savedCollections && parsed.state.savedCollections.length > 0) {
                  legacyCollections = parsed.state.savedCollections;
                }
                if (parsed.state?.checkpoints) {
                  legacyCheckpoints = parsed.state.checkpoints;
                }
              }
            } catch {
              // Ignore malformed legacy storage
            }

            const webDefault: WorkspaceRecord = {
              ...DEFAULT_WORKSPACE,
              storageKind: "browser-local",
              path: null,
            };
            await idbPutWorkspaceRecord(webDefault);
            await idbPutWorkspace({
              workspaceId: webDefault.id,
              notes: legacyNotes,
              checkpoints: legacyCheckpoints,
              activeNoteId: legacyActiveNoteId,
              canvasBoards: legacyBoards,
              activeCanvasBoardId: legacyBoardId,
              savedCollections: legacyCollections,
              attachments: [],
              updatedAt: Date.now(),
            });
            registry = [webDefault];
          }

          const preferredId = get().activeWorkspaceId;
          const target = registry.find((w) => w.id === preferredId) ?? registry[0];
          set({ workspaces: registry, activeWorkspaceId: target.id });
          await get().switchWorkspace(target.id);
        } catch {
          // Fallback to in-memory seed
        }
        set({ workspacesReady: true });
      },

      initDesktopVault: async () => {
        await get().initWorkspaces();
      },

      createWorkspace: async (input) => {
        await flushAllPendingWrites();
        const prevWsId = get().activeWorkspaceId;
        const cleanName = input.name.trim() || "New Workspace";
        const wsId = uid("WS_");
        const ts = Date.now();
        const attachmentsDir = (input.attachmentsDir || "Assets").trim() || "Assets";

        let targetPath: string | null = null;
        if (input.storageKind === "local-folder") {
          if (!isDesktopRuntime()) {
            return { ok: false, message: "Local folder workspaces require the Loreweft Desktop or Android app." };
          }
          if (isAndroidTauriRuntime()) {
            targetPath = input.folderPath ?? (await createSandboxWorkspacePath(wsId));
          } else {
            targetPath = input.folderPath ?? (await pickVaultFolder(`Choose folder for "${cleanName}"`));
          }
          if (!targetPath) {
            return { ok: false, message: "Folder selection cancelled." };
          }
        }

        const record: WorkspaceRecord = {
          id: wsId,
          name: cleanName,
          icon: input.icon || "📚",
          accentColor: input.accentColor || "#4aa38b",
          storageKind: input.storageKind,
          path: targetPath,
          attachmentsDir,
          pinned: false,
          createdAt: ts,
          lastOpenedAt: ts,
        };

        const starterNotes = input.seedStarter
          ? SEED_NOTES.map((n) => ({ ...n, id: uid("01LW") }))
          : [makeWelcomeNote(cleanName)];
        const starterBoard = makeDefaultBoard(false);
        const starterCollections = makeDefaultCollections();

        try {
          if (record.storageKind === "local-folder" && record.path) {
            const snap = await openDiskVault(record.path, record.attachmentsDir);
            await saveDiskWorkspaceMeta(record.path, record);

            // Only seed if folder has zero markdown notes! Never copy previous workspace's notes!
            if (snap.notes.length === 0) {
              for (const n of starterNotes) {
                await saveDiskNote(record.path, n);
              }
              await saveDiskBoards(record.path, [starterBoard]);
              await saveDiskCollections(record.path, starterCollections);
            }

            const updatedReg = await upsertDesktopWorkspace(record);
            set({ workspaces: updatedReg });
          } else {
            await idbPutWorkspaceRecord(record);
            await idbPutWorkspace({
              workspaceId: record.id,
              notes: starterNotes,
              checkpoints: [],
              activeNoteId: starterNotes[0].id,
              canvasBoards: [starterBoard],
              activeCanvasBoardId: starterBoard.id,
              savedCollections: starterCollections,
              attachments: [],
              updatedAt: ts,
            });
            const updatedReg = await idbListWorkspaceRecords();
            set({ workspaces: updatedReg });
          }

          revokeWorkspaceObjectUrls(prevWsId);
          await get().switchWorkspace(record.id);
          return { ok: true, message: `Created workspace "${cleanName}"`, workspaceId: record.id };
        } catch (err) {
          return {
            ok: false,
            message: err instanceof Error ? err.message : "Failed to create workspace.",
          };
        }
      },

      openLocalFolderWorkspace: async (explicitPath) => {
        if (!isDesktopRuntime()) {
          return { ok: false, message: "Local folder vaults require the Loreweft Desktop app." };
        }
        try {
          const chosen = explicitPath ?? (await pickVaultFolder("Open Existing Markdown Folder / Obsidian Vault"));
          if (!chosen) return { ok: false, message: "Folder selection cancelled." };

          await flushAllPendingWrites();

          // Reuse existing registry entry if already known
          const existing = get().workspaces.find(
            (w) => w.storageKind === "local-folder" && w.path === chosen
          );
          if (existing) {
            return await get().switchWorkspace(existing.id);
          }

          const snap = await openDiskVault(chosen, "Assets");
          let record: WorkspaceRecord | null = null;
          if (snap.manifestJson) {
            try {
              const parsed = JSON.parse(snap.manifestJson) as Partial<WorkspaceRecord>;
              if (parsed.id && parsed.name) {
                record = {
                  id: parsed.id,
                  name: parsed.name,
                  icon: parsed.icon || "📁",
                  accentColor: parsed.accentColor || "#4aa38b",
                  storageKind: "local-folder",
                  path: chosen,
                  attachmentsDir: parsed.attachmentsDir || "Assets",
                  pinned: Boolean(parsed.pinned),
                  createdAt: parsed.createdAt || Date.now(),
                  lastOpenedAt: Date.now(),
                };
              }
            } catch {
              // Ignore malformed manifest
            }
          }

          if (!record) {
            const folderName = chosen.split(/[\\/]/).filter(Boolean).pop() || "Local Vault";
            record = {
              id: uid("WS_"),
              name: folderName,
              icon: "📁",
              accentColor: "#5b8def",
              storageKind: "local-folder",
              path: chosen,
              attachmentsDir: "Assets",
              pinned: false,
              createdAt: Date.now(),
              lastOpenedAt: Date.now(),
            };
            await saveDiskWorkspaceMeta(chosen, record);
          }

          const updatedReg = await upsertDesktopWorkspace(record);
          set({ workspaces: updatedReg });
          return await get().switchWorkspace(record.id);
        } catch (err) {
          return {
            ok: false,
            message: err instanceof Error ? err.message : "Failed to open local workspace.",
          };
        }
      },

      openLocalVault: async (explicitPath) => {
        return get().openLocalFolderWorkspace(explicitPath);
      },

      switchWorkspace: async (workspaceId) => {
        const target = get().workspaces.find((w) => w.id === workspaceId);
        if (!target) {
          return { ok: false, message: "Workspace not found." };
        }

        const prevWsId = get().activeWorkspaceId;
        await flushAllPendingWrites();
        if (prevWsId !== workspaceId) {
          revokeWorkspaceObjectUrls(prevWsId);
        }
        noteDiskPathMap.clear();

        const updatedRecord: WorkspaceRecord = {
          ...target,
          lastOpenedAt: Date.now(),
        };

        try {
          if (target.storageKind === "local-folder" && target.path && isDesktopRuntime()) {
            const snap = await openDiskVault(target.path, target.attachmentsDir || "Assets");

            let loadedNotes: VaultNote[] = snap.notes.map((dto) => {
              noteDiskPathMap.set(dto.id, dto.relPath);
              return dtoToVaultNote(dto);
            });

            // Brand-new empty folder: seed a clean Welcome note (or starter pack only if demo data wasn't cleared)
            if (loadedNotes.length === 0) {
              const seed =
                target.id === "ws_default" && !get().demoDataCleared
                  ? SEED_NOTES
                  : get().demoDataCleared
                  ? [makeBlankNote()]
                  : [makeWelcomeNote(target.name)];
              for (const n of seed) {
                const rel = await saveDiskNote(target.path, n);
                noteDiskPathMap.set(n.id, rel);
              }
              loadedNotes = seed;
            }

            const boards = parseBoardsFromDisk(snap.boardsJson, snap.canvasJson);
            const activeBoard = boards[0];
            const collections = parseCollectionsFromDisk(snap.collectionsJson);

            await saveDiskWorkspaceMeta(target.path, updatedRecord).catch(() => {});
            const updatedReg = await upsertDesktopWorkspace(updatedRecord);

            const firstLive = selectLiveNotes(loadedNotes)[0] ?? loadedNotes[0];

            set((s) => ({
              workspaces: updatedReg,
              activeWorkspaceId: updatedRecord.id,
              diskVaultPath: target.path,
              notes: loadedNotes,
              folders: expandFolderAncestors([
                ...(snap.folders ?? []),
                ...loadedNotes.map((n) => n.folder),
              ]),
              activeNoteId: firstLive?.id ?? "",
              checkpoints: [],
              attachments: snap.attachments,
              canvasBoards: boards,
              activeCanvasBoardId: activeBoard.id,
              canvasNodes: activeBoard.nodes,
              canvasEdges: activeBoard.edges,
              canvasHistoryPast: [],
              canvasHistoryFuture: [],
              savedCollections: collections,
              activeTagFilter: null,
              sync: {
                ...s.sync,
                pendingDeltas: 0,
                lastSyncedAt: null,
                status: s.sync.offline ? "offline" : "local",
                lastError: undefined,
              },
            }));

            return { ok: true, message: `Switched to workspace "${updatedRecord.name}"` };
          }

          // Browser-local IndexedDB workspace
          const snap = await idbGetWorkspace(target.id);
          const attachments = await idbListAttachments(target.id);
          await idbPutWorkspaceRecord(updatedRecord);
          const updatedReg = await idbListWorkspaceRecords();

          const loadedNotes =
            snap && snap.notes.length > 0 ? snap.notes : [makeWelcomeNote(target.name)];
          const boards =
            snap && snap.canvasBoards.length > 0
              ? snap.canvasBoards
              : [makeDefaultBoard(false)];
          const activeBoard =
            boards.find((b) => b.id === snap?.activeCanvasBoardId) ?? boards[0];
          const collections =
            snap && snap.savedCollections.length > 0
              ? snap.savedCollections
              : makeDefaultCollections();
          const firstLive =
            loadedNotes.find((n) => n.id === snap?.activeNoteId && !n.trashedAt) ??
            selectLiveNotes(loadedNotes)[0] ??
            loadedNotes[0];

          set((s) => ({
            workspaces: updatedReg.length > 0 ? updatedReg : s.workspaces,
            activeWorkspaceId: updatedRecord.id,
            diskVaultPath: null,
            notes: loadedNotes,
            folders: expandFolderAncestors([
              ...(snap?.folders ?? []),
              ...loadedNotes.map((n) => n.folder),
            ]),
            activeNoteId: firstLive?.id ?? "",
            checkpoints: snap?.checkpoints ?? [],
            attachments,
            canvasBoards: boards,
            activeCanvasBoardId: activeBoard.id,
            canvasNodes: activeBoard.nodes,
            canvasEdges: activeBoard.edges,
            canvasHistoryPast: [],
            canvasHistoryFuture: [],
            savedCollections: collections,
            activeTagFilter: null,
            sync: {
              ...s.sync,
              pendingDeltas: 0,
              lastSyncedAt: null,
              status: s.sync.offline ? "offline" : "local",
              lastError: undefined,
            },
          }));

          return { ok: true, message: `Switched to workspace "${updatedRecord.name}"` };
        } catch (err) {
          return {
            ok: false,
            message: err instanceof Error ? err.message : "Failed to switch workspace.",
          };
        }
      },

      updateWorkspaceMeta: async (workspaceId, patch) => {
        const current = get().workspaces.find((w) => w.id === workspaceId);
        if (!current) return;
        const updated: WorkspaceRecord = { ...current, ...patch };

        if (isDesktopRuntime()) {
          if (updated.storageKind === "local-folder" && updated.path) {
            await saveDiskWorkspaceMeta(updated.path, updated).catch(() => {});
          }
          const reg = await upsertDesktopWorkspace(updated);
          set({ workspaces: reg });
        } else {
          await idbPutWorkspaceRecord(updated);
          const reg = await idbListWorkspaceRecords();
          set({ workspaces: reg });
        }
      },

      removeWorkspaceFromList: async (workspaceId) => {
        const all = get().workspaces;
        if (all.length <= 1) return;
        const target = all.find((w) => w.id === workspaceId);
        if (!target) return;

        let nextList: WorkspaceRecord[];
        if (isDesktopRuntime()) {
          nextList = await removeDesktopWorkspace(workspaceId);
        } else {
          await idbDeleteWorkspaceRecord(workspaceId);
          nextList = await idbListWorkspaceRecords();
        }
        revokeWorkspaceObjectUrls(workspaceId);
        set({ workspaces: nextList });

        if (get().activeWorkspaceId === workspaceId && nextList[0]) {
          await get().switchWorkspace(nextList[0].id);
        }
      },

      revealActiveWorkspaceInOs: async () => {
        const path = get().diskVaultPath;
        if (!path || !isDesktopRuntime()) return;
        await revealPathInOs(path).catch(() => {});
      },

      // ── Attachments & File Uploads ──
      uploadAttachmentBytes: async (fileName, bytes, mimeType) => {
        const state = get();
        const activeWs = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
        const attachmentsDir = activeWs?.attachmentsDir || "Assets";

        let meta: VaultAttachment;
        if (isDesktopRuntime() && state.diskVaultPath && activeWs?.storageKind === "local-folder") {
          meta = await saveDiskAttachmentBytes(state.diskVaultPath, attachmentsDir, fileName, bytes);
        } else {
          meta = await idbSaveAttachment(
            state.activeWorkspaceId,
            attachmentsDir,
            fileName,
            bytes,
            mimeType
          );
          registerCachedBlobUrl(
            state.activeWorkspaceId,
            meta.relPath,
            new Blob([bytes as BlobPart], { type: meta.mimeType })
          );
        }

        set((s) => {
          const exists = s.attachments.some((a) => a.relPath === meta.relPath);
          const next = exists ? s.attachments : [meta, ...s.attachments];
          return { attachments: next };
        });
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
        return meta;
      },

      uploadAttachmentFile: async (file) => {
        const buf = await file.arrayBuffer();
        return get().uploadAttachmentBytes(file.name, new Uint8Array(buf), file.type);
      },

      importDesktopAttachments: async (acceptKind = "all") => {
        const state = get();
        if (!isDesktopRuntime() || !state.diskVaultPath) return [];
        const activeWs = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
        const attachmentsDir = activeWs?.attachmentsDir || "Assets";
        const paths = await pickFilesForUpload(acceptKind);
        if (paths.length === 0) return [];

        const imported: VaultAttachment[] = [];
        for (const src of paths) {
          const meta = await importDiskAttachmentFile(state.diskVaultPath, attachmentsDir, src);
          imported.push(meta);
        }

        set((s) => {
          const byPath = new Map(s.attachments.map((a) => [a.relPath, a]));
          for (const item of imported) byPath.set(item.relPath, item);
          return {
            attachments: Array.from(byPath.values()).sort((a, b) => b.createdAt - a.createdAt),
          };
        });
        get().markDirty();
        return imported;
      },

      deleteAttachment: async (relPath) => {
        const state = get();
        const activeWs = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
        if (isDesktopRuntime() && state.diskVaultPath && activeWs?.storageKind === "local-folder") {
          await deleteDiskAttachment(state.diskVaultPath, relPath);
        } else {
          await idbDeleteAttachment(state.activeWorkspaceId, relPath);
          revokeAssetUrl(state.activeWorkspaceId, relPath);
        }
        set((s) => ({
          attachments: s.attachments.filter((a) => a.relPath !== relPath),
        }));
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      openAttachmentExternal: async (relPath) => {
        const state = get();
        const activeWs = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
        if (isDesktopRuntime() && state.diskVaultPath && activeWs?.storageKind === "local-folder") {
          await openDiskAttachmentExternal(state.diskVaultPath, relPath);
          return;
        }
        const blob = await idbGetAttachmentBlob(state.activeWorkspaceId, relPath);
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank", "noopener,noreferrer");
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },

      refreshAttachments: async () => {
        const state = get();
        const activeWs = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
        const dir = activeWs?.attachmentsDir || "Assets";
        if (isDesktopRuntime() && state.diskVaultPath && activeWs?.storageKind === "local-folder") {
          const list = await listDiskAttachments(state.diskVaultPath, dir);
          set({ attachments: list });
        } else {
          const list = await idbListAttachments(state.activeWorkspaceId);
          set({ attachments: list });
        }
      },

      // ── Core UI & Note Actions ──
      setTheme: (theme) => set({ theme }),
      setMode: (activeMode) => set({ activeMode }),
      setActiveNote: (id, switchToPage = false) =>
        set((s) => ({
          activeNoteId: id,
          activeMode: switchToPage ? "page" : s.activeMode,
        })),
      setTypography: (patch) =>
        set((s) => ({ typography: { ...s.typography, ...patch } })),
      resetTypography: () => set({ typography: DEFAULT_TYPOGRAPHY }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),
      setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
      setTagFilter: (activeTagFilter) => set({ activeTagFilter }),

      createNote: (folder = "Projects", title = "Untitled Note", switchToNew = true, status = "backlog") => {
        const id = uid("01LW");
        const ts = Date.now();
        const note: VaultNote = {
          id,
          folder,
          title,
          status,
          tags: ["draft"],
          body: "## Notes\nStart writing here. Type `/` for commands, `[[` to link a note, or paste/drop files.",
          createdAt: ts,
          updatedAt: ts,
        };
        set((s) => ({
          notes: [note, ...s.notes],
          folders: expandFolderAncestors([...s.folders, folder]),
          activeNoteId: switchToNew ? id : s.activeNoteId,
          activeMode: switchToNew ? "page" : s.activeMode,
        }));
        scheduleDiskNoteSave(get().diskVaultPath, note);
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
        return id;
      },

      updateNote: (id, patch) => {
        let updated: VaultNote | null = null;
        set((s) => ({
          notes: s.notes.map((n) => {
            if (n.id === id) {
              updated = { ...n, ...patch, updatedAt: Date.now() };
              return updated;
            }
            return n;
          }),
          ...(patch.folder
            ? { folders: expandFolderAncestors([...s.folders, patch.folder]) }
            : {}),
        }));
        if (updated) {
          scheduleDiskNoteSave(get().diskVaultPath, updated);
        }
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      deleteNote: (id) => {
        let trashedNote: VaultNote | null = null;
        set((s) => {
          const activeNonTrashed = s.notes.filter((n) => !n.trashedAt && n.id !== id);
          return {
            notes: s.notes.map((n) => {
              if (n.id === id) {
                trashedNote = { ...n, trashedAt: Date.now(), updatedAt: Date.now() };
                return trashedNote;
              }
              return n;
            }),
            activeNoteId:
              s.activeNoteId === id
                ? activeNonTrashed[0]?.id ?? s.activeNoteId
                : s.activeNoteId,
          };
        });
        if (trashedNote) {
          scheduleDiskNoteSave(get().diskVaultPath, trashedNote);
        }
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      toggleFavoriteNote: (id) => {
        let updated: VaultNote | null = null;
        set((s) => ({
          notes: s.notes.map((n) => {
            if (n.id === id) {
              updated = { ...n, favorite: !n.favorite, updatedAt: Date.now() };
              return updated;
            }
            return n;
          }),
        }));
        if (updated) {
          scheduleDiskNoteSave(get().diskVaultPath, updated);
        }
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      restoreTrashedNote: (id) => {
        let restored: VaultNote | null = null;
        set((s) => ({
          notes: s.notes.map((n) => {
            if (n.id === id) {
              restored = { ...n, trashedAt: null, updatedAt: Date.now() };
              return restored;
            }
            return n;
          }),
          activeNoteId: id,
          activeMode: "page",
        }));
        if (restored) {
          scheduleDiskNoteSave(get().diskVaultPath, restored);
        }
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      permanentlyDeleteNote: (id) => {
        const target = get().notes.find((n) => n.id === id);
        const vaultPath = get().diskVaultPath;
        set((s) => {
          const remaining = s.notes.filter((n) => n.id !== id);
          if (remaining.length === 0) return s;
          const removedNodeIds = new Set(
            s.canvasNodes.filter((cn) => cn.type === "note" && cn.noteId === id).map((cn) => cn.id)
          );
          const nextNodes = s.canvasNodes.filter((cn) => !removedNodeIds.has(cn.id));
          const nextEdges = s.canvasEdges.filter(
            (ce) => !removedNodeIds.has(ce.from) && !removedNodeIds.has(ce.to)
          );
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === s.activeCanvasBoardId ? { ...b, nodes: nextNodes, edges: nextEdges } : b
          );
          return {
            notes: remaining,
            activeNoteId: s.activeNoteId === id ? remaining[0].id : s.activeNoteId,
            canvasNodes: nextNodes,
            canvasEdges: nextEdges,
            canvasBoards: nextBoards,
            checkpoints: s.checkpoints.filter((cp) => cp.noteId !== id),
          };
        });
        if (target && vaultPath && isDesktopRuntime()) {
          const rel = noteDiskPathMap.get(id) ?? computeNoteRelPath(target.folder, target.title);
          noteDiskPathMap.delete(id);
          deleteDiskNote(vaultPath, rel).catch(() => {});
          scheduleDiskBoardsSave(vaultPath, get().canvasBoards, get().activeCanvasBoardId);
        }
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      addSavedCollection: (col) => {
        set((s) => {
          const next = [...s.savedCollections, { ...col, id: uid("COL") }];
          scheduleDiskCollectionsSave(s.diskVaultPath, next);
          return { savedCollections: next };
        });
        persistActiveWorkspaceSnapshot(get());
      },

      deleteSavedCollection: (id) => {
        set((s) => {
          const next = s.savedCollections.filter((c) => c.id !== id);
          scheduleDiskCollectionsSave(s.diskVaultPath, next);
          return { savedCollections: next };
        });
        persistActiveWorkspaceSnapshot(get());
      },

      openDailyNote: () => {
        const today = formatLocalDate();
        const state = get();
        const rollovers = computePendingCarryForwards(state.notes, today);
        const existing = state.notes.find(
          (n) => !n.trashedAt && n.folder === "Daily" && n.title === today
        );
        if (existing) {
          if (rollovers.length > 0) {
            const mergedBody = mergeCarryForwardsIntoBody(existing.body, rollovers);
            get().updateNote(existing.id, { body: mergedBody });
          }
          set({ activeNoteId: existing.id, activeMode: "page" });
          return;
        }
        const activeWs = state.workspaces.find((w) => w.id === state.activeWorkspaceId);
        const id = get().createNote("Daily", today, true, "in-progress");
        const baseBody = `## ${today} — ${activeWs?.name ?? "Daily"} Focus\n- [ ] Capture today's priorities\n\n## Scratchpad\n`;
        const finalBody =
          rollovers.length > 0 ? mergeCarryForwardsIntoBody(baseBody, rollovers) : baseBody;
        get().updateNote(id, {
          tags: ["daily"],
          body: finalBody,
        });
      },

      openTomorrowNote: () => {
        const tomorrow = addDaysToDateStr(formatLocalDate(), 1);
        const existing = get().notes.find(
          (n) => !n.trashedAt && n.folder === "Daily" && n.title === tomorrow
        );
        if (existing) {
          set({ activeNoteId: existing.id, activeMode: "page" });
          return;
        }
        const id = get().createNote("Daily", tomorrow, true, "backlog");
        get().updateNote(id, {
          tags: ["daily"],
          body: `## ${tomorrow} — Plan Ahead\n- [ ] Key task for tomorrow 📅${tomorrow}\n\n## Notes\n`,
        });
      },

      createFolder: async (rawPath) => {
        const rawParts = rawPath.split(/[\\/]+/).filter(Boolean);
        if (rawParts.length > MAX_FOLDER_DEPTH) {
          return { ok: false, message: `Maximum nesting depth is ${MAX_FOLDER_DEPTH} levels.` };
        }
        const clean = normalizeFolderPath(rawPath);
        if (!clean) {
          return { ok: false, message: "Please enter a valid folder name." };
        }
        const exists = get().folders.some((f) => f.toLowerCase() === clean.toLowerCase());
        if (exists) {
          return { ok: false, message: `Folder "${clean}" already exists.` };
        }
        const vaultPath = get().diskVaultPath;
        if (vaultPath && isDesktopRuntime()) {
          try {
            await createDiskFolder(vaultPath, clean);
          } catch (err) {
            return {
              ok: false,
              message: err instanceof Error ? err.message : "Failed to create folder on disk.",
            };
          }
        }
        set((s) => ({
          folders: expandFolderAncestors([...s.folders, clean]),
        }));
        persistActiveWorkspaceSnapshot(get());
        return { ok: true };
      },

      renameFolder: async (oldRaw, newRaw) => {
        const oldPath = normalizeFolderPath(oldRaw);
        const newPath = normalizeFolderPath(newRaw);
        if (!oldPath || !newPath || oldPath === newPath) {
          return { ok: false, message: "Invalid folder name." };
        }
        const newParts = newPath.split("/");
        if (newParts.length > MAX_FOLDER_DEPTH) {
          return { ok: false, message: `Maximum nesting depth is ${MAX_FOLDER_DEPTH} levels.` };
        }
        if (newPath.toLowerCase().startsWith(`${oldPath.toLowerCase()}/`)) {
          return { ok: false, message: "Cannot move a folder inside itself." };
        }
        const collision = get().folders.some(
          (f) => f.toLowerCase() === newPath.toLowerCase() && f.toLowerCase() !== oldPath.toLowerCase()
        );
        if (collision) {
          return { ok: false, message: `Folder "${newPath}" already exists.` };
        }

        const vaultPath = get().diskVaultPath;
        if (vaultPath && isDesktopRuntime()) {
          await flushAllPendingWrites();
          try {
            await renameDiskFolder(vaultPath, oldPath, newPath);
          } catch (err) {
            return {
              ok: false,
              message: err instanceof Error ? err.message : "Failed to rename folder on disk.",
            };
          }
        }

        const prefix = `${oldPath}/`;
        const remap = (p: string) =>
          p === oldPath ? newPath : p.startsWith(prefix) ? `${newPath}/${p.slice(prefix.length)}` : p;

        // Update cached disk path map so future note saves target the moved files cleanly
        for (const [noteId, rel] of noteDiskPathMap.entries()) {
          if (rel.startsWith(prefix)) {
            noteDiskPathMap.set(noteId, `${newPath}/${rel.slice(prefix.length)}`);
          }
        }

        set((s) => ({
          folders: expandFolderAncestors(s.folders.map(remap)),
          notes: s.notes.map((n) => {
            const nextFolder = remap(n.folder);
            return nextFolder === n.folder ? n : { ...n, folder: nextFolder, updatedAt: Date.now() };
          }),
        }));
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
        return { ok: true };
      },

      deleteFolder: async (rawPath, mode = "move-to-inbox") => {
        const target = normalizeFolderPath(rawPath);
        if (!target) return;
        const prefix = `${target}/`;
        const inFolder = (f: string) => f === target || f.startsWith(prefix);
        const affectedNotes = get().notes.filter((n) => !n.trashedAt && inFolder(n.folder));

        if (mode === "move-to-inbox") {
          for (const n of affectedNotes) {
            get().updateNote(n.id, { folder: "Inbox" });
          }
        } else {
          for (const n of affectedNotes) {
            get().deleteNote(n.id);
          }
        }

        await flushAllPendingWrites();
        const vaultPath = get().diskVaultPath;
        if (vaultPath && isDesktopRuntime()) {
          await deleteDiskFolder(vaultPath, target, mode === "trash-notes").catch(() => {});
        }

        set((s) => ({
          folders: expandFolderAncestors([
            ...s.folders.filter((f) => !inFolder(f)),
            ...(mode === "move-to-inbox" && affectedNotes.length > 0 ? ["Inbox"] : []),
          ]),
        }));
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      moveNoteToFolder: (noteId, rawTarget) => {
        const clean = normalizeFolderPath(rawTarget) || "Inbox";
        const note = get().notes.find((n) => n.id === noteId);
        if (!note || note.folder === clean) return;
        set((s) => ({
          folders: expandFolderAncestors([...s.folders, clean]),
        }));
        get().updateNote(noteId, { folder: clean });
      },

      saveCheckpoint: (noteId, label) => {
        const note = get().notes.find((n) => n.id === noteId);
        if (!note) return;
        const cp: NoteCheckpoint = {
          id: uid("CP"),
          noteId,
          label: label || `Snapshot #${get().checkpoints.filter((c) => c.noteId === noteId).length + 1}`,
          title: note.title,
          body: note.body,
          createdAt: Date.now(),
        };
        set((s) => ({ checkpoints: [cp, ...s.checkpoints].slice(0, 50) }));
        persistActiveWorkspaceSnapshot(get());
      },

      restoreCheckpoint: (checkpointId) => {
        const cp = get().checkpoints.find((c) => c.id === checkpointId);
        if (!cp) return;
        get().updateNote(cp.noteId, { title: cp.title, body: cp.body });
      },

      pushCanvasHistory: () => {
        set((s) => ({
          canvasHistoryPast: [
            ...s.canvasHistoryPast.slice(-59),
            { nodes: s.canvasNodes, edges: s.canvasEdges },
          ],
          canvasHistoryFuture: [],
        }));
      },

      commitCanvasSave: () => {
        const s = get();
        scheduleDiskBoardsSave(s.diskVaultPath, s.canvasBoards, s.activeCanvasBoardId);
        persistActiveWorkspaceSnapshot(s);
        get().markDirty();
      },

      undoCanvas: () => {
        const { canvasHistoryPast, canvasNodes, canvasEdges, activeCanvasBoardId, diskVaultPath } = get();
        if (canvasHistoryPast.length === 0) return;
        const previous = canvasHistoryPast[canvasHistoryPast.length - 1];
        set((s) => {
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === activeCanvasBoardId
              ? { ...b, nodes: previous.nodes, edges: previous.edges, updatedAt: Date.now() }
              : b
          );
          scheduleDiskBoardsSave(diskVaultPath, nextBoards, activeCanvasBoardId);
          return {
            canvasNodes: previous.nodes,
            canvasEdges: previous.edges,
            canvasBoards: nextBoards,
            canvasHistoryPast: s.canvasHistoryPast.slice(0, -1),
            canvasHistoryFuture: [
              { nodes: canvasNodes, edges: canvasEdges },
              ...s.canvasHistoryFuture.slice(0, 59),
            ],
          };
        });
        persistActiveWorkspaceSnapshot(get());
      },

      redoCanvas: () => {
        const { canvasHistoryFuture, canvasNodes, canvasEdges, activeCanvasBoardId, diskVaultPath } = get();
        if (canvasHistoryFuture.length === 0) return;
        const next = canvasHistoryFuture[0];
        set((s) => {
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === activeCanvasBoardId
              ? { ...b, nodes: next.nodes, edges: next.edges, updatedAt: Date.now() }
              : b
          );
          scheduleDiskBoardsSave(diskVaultPath, nextBoards, activeCanvasBoardId);
          return {
            canvasNodes: next.nodes,
            canvasEdges: next.edges,
            canvasBoards: nextBoards,
            canvasHistoryPast: [
              ...s.canvasHistoryPast.slice(-59),
              { nodes: canvasNodes, edges: canvasEdges },
            ],
            canvasHistoryFuture: s.canvasHistoryFuture.slice(1),
          };
        });
        persistActiveWorkspaceSnapshot(get());
      },

      moveCanvasNode: (id, x, y) => {
        set((s) => {
          const nextNodes = s.canvasNodes.map((n) => (n.id === id ? { ...n, x, y } : n));
          return {
            canvasNodes: nextNodes,
            canvasBoards: s.canvasBoards.map((b) =>
              b.id === s.activeCanvasBoardId ? { ...b, nodes: nextNodes, updatedAt: Date.now() } : b
            ),
          };
        });
      },

      addCanvasNode: (nodeInput) => {
        get().pushCanvasHistory();
        const id = uid("CN");
        const maxZ = get().canvasNodes.reduce((m, n) => Math.max(m, n.zIndex ?? 0), 0);
        const created: CanvasNode = {
          ...nodeInput,
          id,
          zIndex: nodeInput.zIndex ?? (nodeInput.type === "frame" ? -1 : maxZ + 1),
        };
        set((s) => {
          const nextNodes = [...s.canvasNodes, created];
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === s.activeCanvasBoardId ? { ...b, nodes: nextNodes, updatedAt: Date.now() } : b
          );
          scheduleDiskBoardsSave(s.diskVaultPath, nextBoards, s.activeCanvasBoardId);
          return {
            canvasNodes: nextNodes,
            canvasBoards: nextBoards,
          };
        });
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
        return id;
      },

      updateCanvasNodes: (updater, recordHistory = false, persistNow = true) => {
        if (recordHistory) get().pushCanvasHistory();
        set((s) => {
          const nextNodes = updater(s.canvasNodes);
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === s.activeCanvasBoardId ? { ...b, nodes: nextNodes, updatedAt: Date.now() } : b
          );
          if (persistNow) {
            scheduleDiskBoardsSave(s.diskVaultPath, nextBoards, s.activeCanvasBoardId);
          }
          return {
            canvasNodes: nextNodes,
            canvasBoards: nextBoards,
          };
        });
        if (persistNow) {
          persistActiveWorkspaceSnapshot(get());
          get().markDirty();
        }
      },

      updateCanvasEdges: (updater, recordHistory = false) => {
        if (recordHistory) get().pushCanvasHistory();
        set((s) => {
          const nextEdges = updater(s.canvasEdges);
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === s.activeCanvasBoardId ? { ...b, edges: nextEdges, updatedAt: Date.now() } : b
          );
          scheduleDiskBoardsSave(s.diskVaultPath, nextBoards, s.activeCanvasBoardId);
          return {
            canvasEdges: nextEdges,
            canvasBoards: nextBoards,
          };
        });
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      addStickyNode: (pos) => {
        return get().addCanvasNode({
          type: "sticky",
          title: "New Idea",
          text: "Click to edit this canvas card...",
          x: pos?.x ?? 160 + Math.round(Math.random() * 160),
          y: pos?.y ?? 160 + Math.round(Math.random() * 120),
          w: 260,
          h: 140,
        });
      },

      addNoteCard: (noteId, pos) => {
        return get().addCanvasNode({
          type: "note",
          noteId,
          x: pos?.x ?? 120 + Math.round(Math.random() * 200),
          y: pos?.y ?? 120 + Math.round(Math.random() * 140),
          w: 340,
          h: 220,
        });
      },

      updateStickyNode: (id, text) => {
        get().updateCanvasNodes((nodes) => nodes.map((n) => (n.id === id ? { ...n, text } : n)));
      },

      updateStickyTitle: (id, title) => {
        get().updateCanvasNodes((nodes) => nodes.map((n) => (n.id === id ? { ...n, title } : n)));
      },

      deleteCanvasNode: (id) => {
        get().deleteCanvasSelection([id]);
      },

      deleteCanvasSelection: (nodeIds, edgeIds = []) => {
        if (nodeIds.length === 0 && edgeIds.length === 0) return;
        get().pushCanvasHistory();
        const nodeSet = new Set(nodeIds);
        const edgeSet = new Set(edgeIds);
        set((s) => {
          const nextNodes = s.canvasNodes.filter((n) => !nodeSet.has(n.id) || n.locked);
          const removedIds = new Set(
            s.canvasNodes.filter((n) => nodeSet.has(n.id) && !n.locked).map((n) => n.id)
          );
          const nextEdges = s.canvasEdges.filter(
            (e) => !edgeSet.has(e.id) && !removedIds.has(e.from) && !removedIds.has(e.to)
          );
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === s.activeCanvasBoardId
              ? { ...b, nodes: nextNodes, edges: nextEdges, updatedAt: Date.now() }
              : b
          );
          scheduleDiskBoardsSave(s.diskVaultPath, nextBoards, s.activeCanvasBoardId);
          return {
            canvasNodes: nextNodes,
            canvasEdges: nextEdges,
            canvasBoards: nextBoards,
          };
        });
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      duplicateCanvasNodes: (nodeIds) => {
        const nodeSet = new Set(nodeIds);
        const sources = get().canvasNodes.filter((n) => nodeSet.has(n.id));
        if (sources.length === 0) return [];
        get().pushCanvasHistory();
        const idMap = new Map<string, string>();
        const copies: CanvasNode[] = sources.map((n) => {
          const newId = uid("CN");
          idMap.set(n.id, newId);
          return { ...n, id: newId, x: n.x + 28, y: n.y + 28, locked: false };
        });
        const edgeCopies: CanvasEdge[] = get()
          .canvasEdges.filter((e) => idMap.has(e.from) && idMap.has(e.to))
          .map((e) => ({
            ...e,
            id: uid("CE"),
            from: idMap.get(e.from)!,
            to: idMap.get(e.to)!,
          }));
        set((s) => {
          const nextNodes = [...s.canvasNodes, ...copies];
          const nextEdges = [...s.canvasEdges, ...edgeCopies];
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === s.activeCanvasBoardId
              ? { ...b, nodes: nextNodes, edges: nextEdges, updatedAt: Date.now() }
              : b
          );
          scheduleDiskBoardsSave(s.diskVaultPath, nextBoards, s.activeCanvasBoardId);
          return {
            canvasNodes: nextNodes,
            canvasEdges: nextEdges,
            canvasBoards: nextBoards,
          };
        });
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
        return copies.map((c) => c.id);
      },

      promoteStickyToNote: (nodeId) => {
        const node = get().canvasNodes.find((n) => n.id === nodeId && n.type === "sticky");
        if (!node) return;
        const newNoteId = get().createNote("Inbox", node.title || "Canvas Note", false, "backlog");
        get().updateNote(newNoteId, { body: node.text || "" });
        get().updateCanvasNodes(
          (nodes) =>
            nodes.map((n) =>
              n.id === nodeId
                ? { ...n, type: "note", noteId: newNoteId, w: Math.max(n.w, 320), h: Math.max(n.h, 200) }
                : n
            ),
          true
        );
      },

      addCanvasEdge: (from, to, label = "", opts) => {
        if (from === to) return null;
        const exists = get().canvasEdges.some((e) => e.from === from && e.to === to);
        if (exists) return null;
        get().pushCanvasHistory();
        const id = uid("CE");
        const edge: CanvasEdge = {
          id,
          from,
          to,
          label,
          routing: opts?.routing ?? "curve",
          startMarker: opts?.startMarker ?? "none",
          endMarker: opts?.endMarker ?? "arrow",
        };
        set((s) => {
          const nextEdges = [...s.canvasEdges, edge];
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === s.activeCanvasBoardId ? { ...b, edges: nextEdges, updatedAt: Date.now() } : b
          );
          scheduleDiskBoardsSave(s.diskVaultPath, nextBoards, s.activeCanvasBoardId);
          return {
            canvasEdges: nextEdges,
            canvasBoards: nextBoards,
          };
        });
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
        return id;
      },

      createCanvasBoard: (name) => {
        const id = uid("BRD");
        const board: CanvasBoard = {
          id,
          name: name.trim() || `Canvas ${get().canvasBoards.length + 1}`,
          nodes: [],
          edges: [],
          updatedAt: Date.now(),
        };
        set((s) => {
          const nextBoards = [...s.canvasBoards, board];
          scheduleDiskBoardsSave(s.diskVaultPath, nextBoards, id);
          return {
            canvasBoards: nextBoards,
            activeCanvasBoardId: id,
            canvasNodes: [],
            canvasEdges: [],
            canvasHistoryPast: [],
            canvasHistoryFuture: [],
          };
        });
        persistActiveWorkspaceSnapshot(get());
        return id;
      },

      switchCanvasBoard: (boardId) => {
        const board = get().canvasBoards.find((b) => b.id === boardId);
        if (!board) return;
        set({
          activeCanvasBoardId: board.id,
          canvasNodes: board.nodes,
          canvasEdges: board.edges,
          canvasHistoryPast: [],
          canvasHistoryFuture: [],
        });
      },

      renameCanvasBoard: (boardId, name) => {
        set((s) => {
          const nextBoards = s.canvasBoards.map((b) =>
            b.id === boardId ? { ...b, name: name.trim() || b.name, updatedAt: Date.now() } : b
          );
          scheduleDiskBoardsSave(s.diskVaultPath, nextBoards, s.activeCanvasBoardId);
          return { canvasBoards: nextBoards };
        });
        persistActiveWorkspaceSnapshot(get());
      },

      deleteCanvasBoard: (boardId) => {
        const boards = get().canvasBoards;
        if (boards.length <= 1) return;
        const remaining = boards.filter((b) => b.id !== boardId);
        const nextActive = remaining[0];
        set((s) => {
          scheduleDiskBoardsSave(s.diskVaultPath, remaining, nextActive.id);
          return {
            canvasBoards: remaining,
            activeCanvasBoardId: nextActive.id,
            canvasNodes: nextActive.nodes,
            canvasEdges: nextActive.edges,
            canvasHistoryPast: [],
            canvasHistoryFuture: [],
          };
        });
        persistActiveWorkspaceSnapshot(get());
      },

      setOffline: (offline) => {
        set((s) => ({
          sync: {
            ...s.sync,
            offline,
            status: offline
              ? "offline"
              : s.sync.googleConnected
              ? s.sync.pendingDeltas > 0
                ? "local"
                : "synced"
              : "local",
          },
        }));
      },

      configureSyncCredentials: (token, passphrase) => {
        const cleanToken = token.trim();
        const cleanPass = passphrase.trim();
        set((s) => ({
          gdriveAccessToken: cleanToken,
          vaultPassphrase: cleanPass,
          sync: {
            ...s.sync,
            googleConnected: cleanToken.length > 10,
            passphraseConfigured: cleanPass.length >= 6,
            lastError: undefined,
          },
        }));
      },

      pushToGoogleDrive: async () => {
        const {
          activeWorkspaceId,
          workspaces,
          gdriveAccessToken,
          vaultPassphrase,
          notes,
          canvasBoards,
          activeCanvasBoardId,
          canvasNodes,
          canvasEdges,
          savedCollections,
          attachments,
          diskVaultPath,
          sync,
        } = get();
        if (sync.offline) return { ok: false, message: "Cannot push while in Offline mode." };
        if (vaultPassphrase.length < 6) {
          return { ok: false, message: "Enter your vault E2EE passphrase (at least 6 characters)." };
        }
        set((s) => ({ sync: { ...s.sync, status: "syncing", lastError: undefined } }));
        try {
          let token = gdriveAccessToken.trim();
          if (!token && isDesktopRuntime()) {
            token = await getDesktopGoogleAccessToken();
            set({ gdriveAccessToken: token });
          }
          if (!token) {
            set((s) => ({ sync: { ...s.sync, status: "local" } }));
            return {
              ok: false,
              message: isDesktopRuntime()
                ? "Sign in with Google Drive first."
                : "Provide a Google Drive OAuth token and passphrase.",
            };
          }

          // 1. Push content-addressed encrypted binary blobs (deduplicated)
          const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
          let uploadedBlobs = 0;
          for (const att of attachments) {
            try {
              let bytes: Uint8Array | null = null;
              if (isDesktopRuntime() && diskVaultPath && activeWs?.storageKind === "local-folder") {
                bytes = await readDiskAttachmentBytes(diskVaultPath, att.relPath);
              } else {
                const blob = await idbGetAttachmentBlob(activeWorkspaceId, att.relPath);
                if (blob) bytes = new Uint8Array(await blob.arrayBuffer());
              }
              if (bytes) {
                const res = await pushEncryptedBlobToDrive(token, att.hash, bytes, vaultPassphrase);
                if (!res.skipped) uploadedBlobs++;
              }
            } catch {
              // Continue pushing remaining blobs & workspace metadata
            }
          }

          // 2. Push workspace-namespaced encrypted snapshot
          const payload: SyncPayload = {
            workspaceId: activeWorkspaceId,
            notes,
            canvasBoards,
            activeCanvasBoardId,
            canvasNodes,
            canvasEdges,
            savedCollections,
            attachments,
            exportedAt: Date.now(),
          };
          const envelope = await encryptVaultPayload(payload, vaultPassphrase);
          await pushEncryptedVaultToDrive(token, envelope, activeWorkspaceId);

          set((s) => ({
            sync: {
              ...s.sync,
              status: "synced",
              pendingDeltas: 0,
              lastSyncedAt: Date.now(),
              googleConnected: true,
              passphraseConfigured: true,
            },
          }));
          const blobNote = uploadedBlobs > 0 ? ` + ${uploadedBlobs} new encrypted media blob(s)` : "";
          return {
            ok: true,
            message: `Encrypted workspace "${activeWs?.name ?? activeWorkspaceId}" pushed${blobNote}.`,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Google Drive push failed";
          set((s) => ({ sync: { ...s.sync, status: "error", lastError: msg } }));
          return { ok: false, message: msg };
        }
      },

      pullFromGoogleDrive: async () => {
        const {
          activeWorkspaceId,
          workspaces,
          gdriveAccessToken,
          vaultPassphrase,
          notes: localNotes,
          attachments: localAttachments,
          sync,
          diskVaultPath,
        } = get();
        if (sync.offline) return { ok: false, message: "Cannot pull while in Offline mode." };
        if (vaultPassphrase.length < 6) {
          return { ok: false, message: "Enter your vault E2EE passphrase (at least 6 characters)." };
        }
        set((s) => ({ sync: { ...s.sync, status: "syncing", lastError: undefined } }));
        try {
          let token = gdriveAccessToken.trim();
          if (!token && isDesktopRuntime()) {
            token = await getDesktopGoogleAccessToken();
            set({ gdriveAccessToken: token });
          }
          if (!token) {
            set((s) => ({ sync: { ...s.sync, status: "local" } }));
            return {
              ok: false,
              message: isDesktopRuntime()
                ? "Sign in with Google Drive first."
                : "Provide a Google Drive OAuth token and your vault passphrase.",
            };
          }

          const payload = await pullEncryptedVaultFromDrive<SyncPayload>(
            token,
            vaultPassphrase,
            activeWorkspaceId
          );
          if (!payload || !Array.isArray(payload.notes) || payload.notes.length === 0) {
            set((s) => ({ sync: { ...s.sync, status: "synced", googleConnected: true } }));
            return { ok: false, message: "No encrypted snapshot found for this workspace in Google Drive yet." };
          }

          // Safe 3-way merge so offline edits are preserved
          const { merged, conflictCount } = mergeNotesSafely(
            localNotes,
            payload.notes,
            sync.lastSyncedAt
          );

          const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
          const attachmentsDir = activeWs?.attachmentsDir || "Assets";

          // Pull any missing encrypted media blobs
          const existingHashes = new Set(localAttachments.map((a) => a.hash));
          const mergedAttachments = [...localAttachments];
          let pulledBlobs = 0;

          for (const remoteAtt of payload.attachments ?? []) {
            if (existingHashes.has(remoteAtt.hash)) continue;
            try {
              const bytes = await pullEncryptedBlobFromDrive(token, remoteAtt.hash, vaultPassphrase);
              if (!bytes) continue;
              if (isDesktopRuntime() && diskVaultPath && activeWs?.storageKind === "local-folder") {
                const saved = await saveDiskAttachmentBytes(
                  diskVaultPath,
                  attachmentsDir,
                  remoteAtt.fileName,
                  bytes
                );
                mergedAttachments.unshift(saved);
              } else {
                await idbSaveAttachmentAtExactPath(activeWorkspaceId, remoteAtt, bytes);
                mergedAttachments.unshift(remoteAtt);
              }
              existingHashes.add(remoteAtt.hash);
              pulledBlobs++;
            } catch {
              // Skip individual blob failure gracefully
            }
          }

          const nextBoards =
            payload.canvasBoards && payload.canvasBoards.length > 0
              ? payload.canvasBoards
              : get().canvasBoards;
          const nextBoardId = payload.activeCanvasBoardId ?? nextBoards[0]?.id ?? get().activeCanvasBoardId;
          const activeBoard = nextBoards.find((b) => b.id === nextBoardId) ?? nextBoards[0];

          if (diskVaultPath && isDesktopRuntime()) {
            for (const note of merged) {
              const prevRel = noteDiskPathMap.get(note.id);
              const rel = await saveDiskNote(diskVaultPath, note, prevRel);
              noteDiskPathMap.set(note.id, rel);
            }
            await saveDiskBoards(diskVaultPath, nextBoards).catch(() => {});
            if (payload.savedCollections) {
              await saveDiskCollections(diskVaultPath, payload.savedCollections).catch(() => {});
            }
          }

          set((s) => ({
            notes: merged,
            attachments: mergedAttachments,
            canvasBoards: nextBoards,
            activeCanvasBoardId: activeBoard?.id ?? s.activeCanvasBoardId,
            canvasNodes: activeBoard?.nodes ?? payload.canvasNodes ?? s.canvasNodes,
            canvasEdges: activeBoard?.edges ?? payload.canvasEdges ?? s.canvasEdges,
            savedCollections: payload.savedCollections ?? s.savedCollections,
            activeNoteId: selectLiveNotes(merged)[0]?.id ?? merged[0].id,
            sync: {
              ...s.sync,
              status: "synced",
              pendingDeltas: 0,
              lastSyncedAt: Date.now(),
              googleConnected: true,
            },
          }));
          persistActiveWorkspaceSnapshot(get());

          const extras = [
            pulledBlobs > 0 ? `${pulledBlobs} media file(s)` : "",
            conflictCount > 0 ? `${conflictCount} conflict copy(ies) preserved` : "",
          ]
            .filter(Boolean)
            .join(", ");
          return {
            ok: true,
            message: `Merged ${merged.length} notes from Google Drive${extras ? ` (${extras})` : ""}.`,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Decryption or Drive pull failed";
          set((s) => ({ sync: { ...s.sync, status: "error", lastError: msg } }));
          return { ok: false, message: msg };
        }
      },

      exportEncryptedBackup: async (passphrase) => {
        const {
          activeWorkspaceId,
          notes,
          canvasBoards,
          activeCanvasBoardId,
          canvasNodes,
          canvasEdges,
          savedCollections,
          attachments,
        } = get();
        const payload: SyncPayload = {
          workspaceId: activeWorkspaceId,
          notes,
          canvasBoards,
          activeCanvasBoardId,
          canvasNodes,
          canvasEdges,
          savedCollections,
          attachments,
          exportedAt: Date.now(),
        };
        return encryptVaultPayload(payload, passphrase);
      },

      importEncryptedBackup: async (envelope, passphrase) => {
        const payload = await decryptVaultPayload<SyncPayload>(envelope, passphrase);
        if (!payload || !Array.isArray(payload.notes) || payload.notes.length === 0) {
          throw new Error("Decrypted backup contains no valid notes.");
        }
        const nextBoards =
          payload.canvasBoards && payload.canvasBoards.length > 0
            ? payload.canvasBoards
            : get().canvasBoards;
        const activeBoard =
          nextBoards.find((b) => b.id === payload.activeCanvasBoardId) ?? nextBoards[0];

        set((s) => ({
          notes: payload.notes,
          canvasBoards: nextBoards,
          activeCanvasBoardId: activeBoard?.id ?? s.activeCanvasBoardId,
          canvasNodes: activeBoard?.nodes ?? payload.canvasNodes ?? s.canvasNodes,
          canvasEdges: activeBoard?.edges ?? payload.canvasEdges ?? s.canvasEdges,
          savedCollections: payload.savedCollections ?? s.savedCollections,
          activeNoteId: payload.notes[0].id,
        }));
        persistActiveWorkspaceSnapshot(get());
      },

      deleteAllDemoData: async () => {
        await flushAllPendingWrites();
        const state = get();
        const demoNotes = state.notes.filter(isDemoNoteItem);
        const demoNoteIdSet = new Set(demoNotes.map((n) => n.id));
        const vaultPath = state.diskVaultPath;

        if (vaultPath && isDesktopRuntime()) {
          for (const dn of demoNotes) {
            const rel = noteDiskPathMap.get(dn.id) ?? computeNoteRelPath(dn.folder, dn.title);
            noteDiskPathMap.delete(dn.id);
            await deleteDiskNote(vaultPath, rel).catch(() => {});
          }
        }

        let remainingNotes = state.notes.filter((n) => !demoNoteIdSet.has(n.id));
        if (selectLiveNotes(remainingNotes).length === 0) {
          const blank = makeBlankNote();
          remainingNotes = [blank, ...remainingNotes];
          if (vaultPath && isDesktopRuntime()) {
            const rel = await saveDiskNote(vaultPath, blank).catch(() => computeNoteRelPath(blank.folder, blank.title));
            noteDiskPathMap.set(blank.id, rel);
          }
        }

        let removedCanvasItems = 0;
        const nextBoards = state.canvasBoards.map((board) => {
          const nextNodes = board.nodes.filter((cn) => {
            const isDemo =
              DEMO_CANVAS_NODE_IDS.has(cn.id) ||
              (cn.noteId ? demoNoteIdSet.has(cn.noteId) : false);
            if (isDemo) removedCanvasItems++;
            return !isDemo;
          });
          const keptIds = new Set(nextNodes.map((n) => n.id));
          const nextEdges = board.edges.filter((ce) => {
            const isDemo =
              DEMO_CANVAS_EDGE_IDS.has(ce.id) || !keptIds.has(ce.from) || !keptIds.has(ce.to);
            if (isDemo) removedCanvasItems++;
            return !isDemo;
          });
          const nextName = board.id === "board_arch" && nextNodes.length === 0 ? "Main Canvas" : board.name;
          return { ...board, name: nextName, nodes: nextNodes, edges: nextEdges, updatedAt: Date.now() };
        });

        const activeBoard =
          nextBoards.find((b) => b.id === state.activeCanvasBoardId) ?? nextBoards[0];
        const nextCheckpoints = state.checkpoints.filter((cp) => !demoNoteIdSet.has(cp.noteId));
        const liveFolders = expandFolderAncestors(selectLiveNotes(remainingNotes).map((n) => n.folder));
        const nextActiveNote =
          remainingNotes.find((n) => n.id === state.activeNoteId && !n.trashedAt) ??
          selectLiveNotes(remainingNotes)[0] ??
          remainingNotes[0];

        if (vaultPath && isDesktopRuntime()) {
          await saveDiskBoards(vaultPath, nextBoards).catch(() => {});
          if (activeBoard) {
            await saveDiskCanvas(vaultPath, activeBoard.nodes, activeBoard.edges).catch(() => {});
          }
        }

        set({
          demoDataCleared: true,
          notes: remainingNotes,
          folders: liveFolders,
          activeNoteId: nextActiveNote?.id ?? "",
          checkpoints: nextCheckpoints,
          canvasBoards: nextBoards,
          canvasNodes: activeBoard?.nodes ?? [],
          canvasEdges: activeBoard?.edges ?? [],
          canvasHistoryPast: [],
          canvasHistoryFuture: [],
          activeTagFilter: null,
        });
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();

        return { removedNotes: demoNotes.length, removedCanvasItems };
      },

      resetActiveWorkspaceToBlank: async () => {
        await flushAllPendingWrites();
        const state = get();
        const vaultPath = state.diskVaultPath;
        const activeWs = state.workspaces.find((w) => w.id === state.activeWorkspaceId);

        if (vaultPath && isDesktopRuntime() && activeWs?.storageKind === "local-folder") {
          for (const n of state.notes) {
            const rel = noteDiskPathMap.get(n.id) ?? computeNoteRelPath(n.folder, n.title);
            noteDiskPathMap.delete(n.id);
            await deleteDiskNote(vaultPath, rel).catch(() => {});
          }
          for (const att of state.attachments) {
            await deleteDiskAttachment(vaultPath, att.relPath).catch(() => {});
          }
        } else {
          for (const att of state.attachments) {
            await idbDeleteAttachment(state.activeWorkspaceId, att.relPath).catch(() => {});
            revokeAssetUrl(state.activeWorkspaceId, att.relPath);
          }
        }

        const blank = makeBlankNote();
        if (vaultPath && isDesktopRuntime()) {
          const rel = await saveDiskNote(vaultPath, blank).catch(() => computeNoteRelPath(blank.folder, blank.title));
          noteDiskPathMap.set(blank.id, rel);
        }

        const cleanBoard = makeDefaultBoard(false);
        const cleanCollections = makeDefaultCollections();

        if (vaultPath && isDesktopRuntime()) {
          await saveDiskBoards(vaultPath, [cleanBoard]).catch(() => {});
          await saveDiskCanvas(vaultPath, [], []).catch(() => {});
          await saveDiskCollections(vaultPath, cleanCollections).catch(() => {});
        }

        set({
          demoDataCleared: true,
          notes: [blank],
          folders: ["Inbox"],
          activeNoteId: blank.id,
          checkpoints: [],
          attachments: [],
          canvasBoards: [cleanBoard],
          activeCanvasBoardId: cleanBoard.id,
          canvasNodes: [],
          canvasEdges: [],
          canvasHistoryPast: [],
          canvasHistoryFuture: [],
          savedCollections: cleanCollections,
          activeTagFilter: null,
        });
        persistActiveWorkspaceSnapshot(get());
        get().markDirty();
      },

      markDirty: () => {
        set((s) => ({
          sync: {
            ...s.sync,
            pendingDeltas: s.sync.pendingDeltas + 1,
            status: s.sync.offline ? "offline" : "local",
          },
        }));
      },
    }),
    {
      name: "loreweft-prefs-v2",
      partialize: (s) => ({
        // Keep ONLY tiny global preferences in localStorage (all workspace data lives on disk or IndexedDB)
        activeWorkspaceId: s.activeWorkspaceId,
        demoDataCleared: s.demoDataCleared,
        theme: s.theme,
        typography: s.typography,
        diskVaultPath: s.diskVaultPath,
      }),
    }
  )
);

export const FONT_PRESET_MAP: Record<FontPreset, { label: string; sub: string; cssVar: string; tracking: string }> = {
  humanist: { label: "Humanist", sub: "Inter · Crisp Sans", cssVar: "var(--font-humanist)", tracking: "-0.011em" },
  editorial: { label: "Editorial", sub: "Newsreader · Serif", cssVar: "var(--font-editorial)", tracking: "-0.002em" },
  geometric: { label: "Geometric", sub: "Plus Jakarta · Soft", cssVar: "var(--font-geometric)", tracking: "-0.008em" },
  mono: { label: "Writer Mono", sub: "JetBrains Mono", cssVar: "var(--font-mono)", tracking: "-0.015em" },
};

export const THEME_OPTIONS: Array<{ id: ThemeMode; label: string; desc: string; swatchBg: string; swatchFg: string; swatchAccent: string }> = [
  { id: "light", label: "Light", desc: "Crisp daylight studio", swatchBg: "#faf9f7", swatchFg: "#1d1c1a", swatchAccent: "#2f6f5e" },
  { id: "warm-light", label: "Warm Light", desc: "Paper sepia reading", swatchBg: "#f6efe4", swatchFg: "#2d241b", swatchAccent: "#9a5b25" },
  { id: "dark", label: "Dark", desc: "Neutral slate studio", swatchBg: "#141517", swatchFg: "#e6e7e9", swatchAccent: "#4aa38b" },
  { id: "comfort-dark", label: "Comfort Dark", desc: "Warm low-blue-light", swatchBg: "#1b1816", swatchFg: "#dfd7ca", swatchAccent: "#d49b54" },
];

export const STATUS_ORDER: NoteStatus[] = ["backlog", "in-progress", "done"];
