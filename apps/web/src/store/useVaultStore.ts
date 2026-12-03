import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  decryptVaultPayload,
  encryptVaultPayload,
  pullEncryptedVaultFromDrive,
  pushEncryptedVaultToDrive,
  type EncryptedEnvelope,
} from "../lib/gdriveSync";
import {
  computeNoteRelPath,
  deleteDiskNote,
  dtoToVaultNote,
  getDefaultVaultPath,
  getDesktopGoogleAccessToken,
  getDesktopGoogleOAuthStatus,
  isDesktopRuntime,
  openDiskVault,
  pickVaultFolder,
  saveDiskCanvas,
  saveDiskNote,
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
  VaultNote,
  WorkspaceMode,
} from "../types/vault";

const diskSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const noteDiskPathMap = new Map<string, string>();
let diskCanvasTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleDiskCanvasSave(
  vaultPath: string | null,
  nodes: CanvasNode[],
  edges: CanvasEdge[]
) {
  if (!vaultPath || !isDesktopRuntime()) return;
  if (diskCanvasTimer) clearTimeout(diskCanvasTimer);
  diskCanvasTimer = setTimeout(() => {
    diskCanvasTimer = null;
    saveDiskCanvas(vaultPath, nodes, edges).catch(() => {});
  }, 400);
}

function scheduleDiskNoteSave(vaultPath: string | null, note: VaultNote) {
  if (!vaultPath || !isDesktopRuntime()) return;
  const existing = diskSaveTimers.get(note.id);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    diskSaveTimers.delete(note.id);
    const prevRel = noteDiskPathMap.get(note.id);
    saveDiskNote(vaultPath, note, prevRel)
      .then((nextRel) => {
        noteDiskPathMap.set(note.id, nextRel);
      })
      .catch(() => {
        // Keep in-memory state intact if disk write fails transiently
      });
  }, 250);
  diskSaveTimers.set(note.id, timer);
}

function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}${Date.now().toString(36).toUpperCase()}${rand}`;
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
- **Local-First Durability:** Every note lives as a readable \`.md\` file backed by a fast local index and Loro CRDT oplog.
- **Cross-Browser Google Drive Sync:** Encrypted deltas sync seamlessly through your own [[Google Drive E2EE Sync]] private app folder — zero vendor lock-in.
- **Eye-Comfort Themes & Smooth Fonts:** Switch between Light, Warm Light, Dark, and Comfort Dark with tuned typography for hours of reading. See [[Typography & Reading Comfort]].

> [!tip] Desktop-First Hybrid Workflow
> Type \`/\` anywhere for AFFiNE slash commands, highlight text for the floating formatting bar, click any [[Google Drive E2EE Sync]] wikilink to jump, or press \`Ctrl/Cmd + E\` to toggle raw Markdown Source.`,
  },
  {
    id: "01JE5X9K3P",
    folder: "Projects",
    title: "Google Drive E2EE Sync",
    status: "in-progress",
    tags: ["sync", "security"],
    createdAt: now - 80_000_000,
    updatedAt: now - 600_000,
    body: `## Zero-Knowledge Cross-Browser Sync
Loreweft uses **Google Drive (\`appDataFolder\`)** as an encrypted transport layer so your personal workspace syncs across Desktop, Chrome/Firefox/Edge, and Android without a paid proprietary cloud.

## Security Model
- **Client-Side Encryption:** All notes and CRDT deltas are encrypted locally with \`PBKDF2-SHA256 + AES-256-GCM\` before upload.
- **Offline Queue:** Edits made offline persist immediately on-device and flush automatically on reconnect.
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
4. You own your plain-text Markdown and JSON Canvas files forever.

Referenced by [[Loreweft Architecture]].`,
  },
  {
    id: "01JE5X9K6V",
    folder: "Daily",
    title: "2026-12-02",
    status: "backlog",
    tags: ["daily"],
    createdAt: now - 18_000_000,
    updatedAt: now - 300_000,
    body: `## Today's Focus
- [x] Finalize hybrid Obsidian + AFFiNE desktop architecture
- [x] Ship 4 eye-comfort themes (Light, Warm Light, Dark, Comfort Dark)
- [x] Upgrade editor to TipTap with \`/\` slash commands & bubble toolbar
- [ ] Connect Google Drive OAuth token in [[Google Drive E2EE Sync]]
- [ ] Wrap desktop shell with Tauri v2, then port to Android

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
    title: "Desktop → Android",
    text: "Every view (Page, Source .md, Canvas, Collections) mutates the exact same local-first vault model.",
    x: 80,
    y: 320,
    w: 290,
    h: 135,
  },
];

const SEED_CANVAS_EDGES: CanvasEdge[] = [
  { id: "e1", from: "c1", to: "c2", label: "E2EE sync" },
  { id: "e2", from: "c1", to: "c3", label: "4 themes" },
  { id: "e3", from: "c4", to: "c1", label: "principles" },
];

interface SyncPayload {
  notes: VaultNote[];
  canvasNodes: CanvasNode[];
  canvasEdges: CanvasEdge[];
  exportedAt: number;
}

interface VaultStore {
  notes: VaultNote[];
  checkpoints: NoteCheckpoint[];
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

  saveCheckpoint: (noteId: string, label?: string) => void;
  restoreCheckpoint: (checkpointId: string) => void;

  moveCanvasNode: (id: string, x: number, y: number) => void;
  addStickyNode: (pos?: { x: number; y: number }) => string;
  addNoteCard: (noteId: string, pos?: { x: number; y: number }) => string;
  addCanvasNode: (node: Omit<CanvasNode, "id">) => string;
  updateCanvasNodes: (updater: (nodes: CanvasNode[]) => CanvasNode[], recordHistory?: boolean) => void;
  updateCanvasEdges: (updater: (edges: CanvasEdge[]) => CanvasEdge[], recordHistory?: boolean) => void;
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
  openLocalVault: (explicitPath?: string) => Promise<{ ok: boolean; message: string }>;
  initDesktopVault: () => Promise<void>;
  markDirty: () => void;
}

const DEFAULT_TYPOGRAPHY: TypographySettings = {
  fontPreset: "humanist",
  fontSize: 16,
  lineHeight: 1.74,
  measure: "70ch",
};

export const useVaultStore = create<VaultStore>()(
  persist(
    (set, get) => ({
      notes: SEED_NOTES,
      checkpoints: [],
      activeNoteId: SEED_NOTES[0].id,
      activeMode: "page",
      theme: "comfort-dark",
      typography: DEFAULT_TYPOGRAPHY,
      sidebarOpen: typeof window !== "undefined" ? window.innerWidth > 900 : true,
      inspectorOpen: typeof window !== "undefined" ? window.innerWidth > 1100 : true,
      activeTagFilter: null,
      canvasNodes: SEED_CANVAS_NODES,
      canvasEdges: SEED_CANVAS_EDGES,
      canvasBoards: [
        {
          id: "board_arch",
          name: "Architecture",
          nodes: SEED_CANVAS_NODES,
          edges: SEED_CANVAS_EDGES,
          updatedAt: Date.now(),
        },
      ],
      activeCanvasBoardId: "board_arch",
      canvasHistoryPast: [],
      canvasHistoryFuture: [],
      savedCollections: [
        { id: "col_all", name: "All Notes", filterStatus: "all", viewMode: "table" },
        { id: "col_active", name: "In Progress", filterStatus: "in-progress", viewMode: "kanban" },
        { id: "col_fav", name: "Favorites", onlyFavorites: true, viewMode: "table" },
      ],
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
        const note: VaultNote = {
          id,
          folder,
          title,
          status,
          tags: ["draft"],
          body: "## Notes\nStart writing here. Type `/` for commands or `[[` to link a note.",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        set((s) => ({
          notes: [note, ...s.notes],
          activeNoteId: switchToNew ? id : s.activeNoteId,
          activeMode: switchToNew ? "page" : s.activeMode,
        }));
        scheduleDiskNoteSave(get().diskVaultPath, note);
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
        }));
        if (updated) {
          scheduleDiskNoteSave(get().diskVaultPath, updated);
        }
        get().markDirty();
      },

      deleteNote: (id) => {
        // Soft-delete to Trash so notes are always recoverable!
        set((s) => {
          const activeNonTrashed = s.notes.filter((n) => !n.trashedAt && n.id !== id);
          return {
            notes: s.notes.map((n) => (n.id === id ? { ...n, trashedAt: Date.now() } : n)),
            activeNoteId:
              s.activeNoteId === id
                ? activeNonTrashed[0]?.id ?? s.activeNoteId
                : s.activeNoteId,
          };
        });
        get().markDirty();
      },

      toggleFavoriteNote: (id) => {
        set((s) => ({
          notes: s.notes.map((n) => (n.id === id ? { ...n, favorite: !n.favorite } : n)),
        }));
        get().markDirty();
      },

      restoreTrashedNote: (id) => {
        set((s) => ({
          notes: s.notes.map((n) => (n.id === id ? { ...n, trashedAt: null } : n)),
          activeNoteId: id,
          activeMode: "page",
        }));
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
          return {
            notes: remaining,
            activeNoteId: s.activeNoteId === id ? remaining[0].id : s.activeNoteId,
            canvasNodes: s.canvasNodes.filter((cn) => !removedNodeIds.has(cn.id)),
            canvasEdges: s.canvasEdges.filter(
              (ce) => !removedNodeIds.has(ce.from) && !removedNodeIds.has(ce.to)
            ),
            checkpoints: s.checkpoints.filter((cp) => cp.noteId !== id),
          };
        });
        if (target && vaultPath && isDesktopRuntime()) {
          const rel = noteDiskPathMap.get(id) ?? computeNoteRelPath(target.folder, target.title);
          noteDiskPathMap.delete(id);
          deleteDiskNote(vaultPath, rel).catch(() => {});
        }
        get().markDirty();
      },

      addSavedCollection: (col) => {
        set((s) => ({
          savedCollections: [...s.savedCollections, { ...col, id: uid("COL") }],
        }));
      },

      deleteSavedCollection: (id) => {
        set((s) => ({
          savedCollections: s.savedCollections.filter((c) => c.id !== id),
        }));
      },

      openDailyNote: () => {
        const today = new Date().toISOString().slice(0, 10);
        const existing = get().notes.find((n) => n.folder === "Daily" && n.title === today);
        if (existing) {
          set({ activeNoteId: existing.id, activeMode: "page" });
          return;
        }
        const id = get().createNote("Daily", today, true, "in-progress");
        get().updateNote(id, {
          tags: ["daily"],
          body: `## ${today} — Daily Focus\n- [ ] Capture key thoughts\n- [ ] Review [[Loreweft Architecture]]\n\n## Scratchpad\n`,
        });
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

      undoCanvas: () => {
        const { canvasHistoryPast, canvasNodes, canvasEdges, activeCanvasBoardId, diskVaultPath } = get();
        if (canvasHistoryPast.length === 0) return;
        const previous = canvasHistoryPast[canvasHistoryPast.length - 1];
        set((s) => ({
          canvasNodes: previous.nodes,
          canvasEdges: previous.edges,
          canvasBoards: s.canvasBoards.map((b) =>
            b.id === activeCanvasBoardId
              ? { ...b, nodes: previous.nodes, edges: previous.edges, updatedAt: Date.now() }
              : b
          ),
          canvasHistoryPast: s.canvasHistoryPast.slice(0, -1),
          canvasHistoryFuture: [{ nodes: canvasNodes, edges: canvasEdges }, ...s.canvasHistoryFuture.slice(0, 59)],
        }));
        scheduleDiskCanvasSave(diskVaultPath, previous.nodes, previous.edges);
      },

      redoCanvas: () => {
        const { canvasHistoryFuture, canvasNodes, canvasEdges, activeCanvasBoardId, diskVaultPath } = get();
        if (canvasHistoryFuture.length === 0) return;
        const next = canvasHistoryFuture[0];
        set((s) => ({
          canvasNodes: next.nodes,
          canvasEdges: next.edges,
          canvasBoards: s.canvasBoards.map((b) =>
            b.id === activeCanvasBoardId
              ? { ...b, nodes: next.nodes, edges: next.edges, updatedAt: Date.now() }
              : b
          ),
          canvasHistoryPast: [...s.canvasHistoryPast.slice(-59), { nodes: canvasNodes, edges: canvasEdges }],
          canvasHistoryFuture: s.canvasHistoryFuture.slice(1),
        }));
        scheduleDiskCanvasSave(diskVaultPath, next.nodes, next.edges);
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
          scheduleDiskCanvasSave(s.diskVaultPath, nextNodes, s.canvasEdges);
          return {
            canvasNodes: nextNodes,
            canvasBoards: s.canvasBoards.map((b) =>
              b.id === s.activeCanvasBoardId ? { ...b, nodes: nextNodes, updatedAt: Date.now() } : b
            ),
          };
        });
        get().markDirty();
        return id;
      },

      updateCanvasNodes: (updater, recordHistory = false) => {
        if (recordHistory) get().pushCanvasHistory();
        set((s) => {
          const nextNodes = updater(s.canvasNodes);
          scheduleDiskCanvasSave(s.diskVaultPath, nextNodes, s.canvasEdges);
          return {
            canvasNodes: nextNodes,
            canvasBoards: s.canvasBoards.map((b) =>
              b.id === s.activeCanvasBoardId ? { ...b, nodes: nextNodes, updatedAt: Date.now() } : b
            ),
          };
        });
        get().markDirty();
      },

      updateCanvasEdges: (updater, recordHistory = false) => {
        if (recordHistory) get().pushCanvasHistory();
        set((s) => {
          const nextEdges = updater(s.canvasEdges);
          scheduleDiskCanvasSave(s.diskVaultPath, s.canvasNodes, nextEdges);
          return {
            canvasEdges: nextEdges,
            canvasBoards: s.canvasBoards.map((b) =>
              b.id === s.activeCanvasBoardId ? { ...b, edges: nextEdges, updatedAt: Date.now() } : b
            ),
          };
        });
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
          scheduleDiskCanvasSave(s.diskVaultPath, nextNodes, nextEdges);
          return {
            canvasNodes: nextNodes,
            canvasEdges: nextEdges,
            canvasBoards: s.canvasBoards.map((b) =>
              b.id === s.activeCanvasBoardId
                ? { ...b, nodes: nextNodes, edges: nextEdges, updatedAt: Date.now() }
                : b
            ),
          };
        });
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
          scheduleDiskCanvasSave(s.diskVaultPath, nextNodes, nextEdges);
          return {
            canvasNodes: nextNodes,
            canvasEdges: nextEdges,
            canvasBoards: s.canvasBoards.map((b) =>
              b.id === s.activeCanvasBoardId
                ? { ...b, nodes: nextNodes, edges: nextEdges, updatedAt: Date.now() }
                : b
            ),
          };
        });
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
          scheduleDiskCanvasSave(s.diskVaultPath, s.canvasNodes, nextEdges);
          return {
            canvasEdges: nextEdges,
            canvasBoards: s.canvasBoards.map((b) =>
              b.id === s.activeCanvasBoardId ? { ...b, edges: nextEdges, updatedAt: Date.now() } : b
            ),
          };
        });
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
        set((s) => ({
          canvasBoards: [...s.canvasBoards, board],
          activeCanvasBoardId: id,
          canvasNodes: [],
          canvasEdges: [],
          canvasHistoryPast: [],
          canvasHistoryFuture: [],
        }));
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
        set((s) => ({
          canvasBoards: s.canvasBoards.map((b) =>
            b.id === boardId ? { ...b, name: name.trim() || b.name, updatedAt: Date.now() } : b
          ),
        }));
      },

      deleteCanvasBoard: (boardId) => {
        const boards = get().canvasBoards;
        if (boards.length <= 1) return;
        const remaining = boards.filter((b) => b.id !== boardId);
        const nextActive = remaining[0];
        set({
          canvasBoards: remaining,
          activeCanvasBoardId: nextActive.id,
          canvasNodes: nextActive.nodes,
          canvasEdges: nextActive.edges,
          canvasHistoryPast: [],
          canvasHistoryFuture: [],
        });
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
        const { gdriveAccessToken, vaultPassphrase, notes, canvasNodes, canvasEdges, sync } = get();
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
          const payload: SyncPayload = { notes, canvasNodes, canvasEdges, exportedAt: Date.now() };
          const envelope = await encryptVaultPayload(payload, vaultPassphrase);
          await pushEncryptedVaultToDrive(token, envelope);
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
          return { ok: true, message: "Encrypted vault pushed to Google Drive appDataFolder." };
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Google Drive push failed";
          set((s) => ({ sync: { ...s.sync, status: "error", lastError: msg } }));
          return { ok: false, message: msg };
        }
      },

      pullFromGoogleDrive: async () => {
        const { gdriveAccessToken, vaultPassphrase, sync, diskVaultPath } = get();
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
          const payload = await pullEncryptedVaultFromDrive<SyncPayload>(token, vaultPassphrase);
          if (!payload || !Array.isArray(payload.notes) || payload.notes.length === 0) {
            set((s) => ({ sync: { ...s.sync, status: "synced", googleConnected: true } }));
            return { ok: false, message: "No encrypted Loreweft snapshot found in Google Drive yet." };
          }
          if (diskVaultPath && isDesktopRuntime()) {
            for (const note of payload.notes) {
              const rel = await saveDiskNote(diskVaultPath, note);
              noteDiskPathMap.set(note.id, rel);
            }
          }
          set((s) => ({
            notes: payload.notes,
            canvasNodes: payload.canvasNodes ?? s.canvasNodes,
            canvasEdges: payload.canvasEdges ?? s.canvasEdges,
            activeNoteId: payload.notes[0].id,
            sync: {
              ...s.sync,
              status: "synced",
              pendingDeltas: 0,
              lastSyncedAt: Date.now(),
              googleConnected: true,
            },
          }));
          return { ok: true, message: `Pulled & decrypted ${payload.notes.length} notes from Google Drive.` };
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Decryption or Drive pull failed";
          set((s) => ({ sync: { ...s.sync, status: "error", lastError: msg } }));
          return { ok: false, message: msg };
        }
      },

      exportEncryptedBackup: async (passphrase) => {
        const { notes, canvasNodes, canvasEdges } = get();
        const payload: SyncPayload = { notes, canvasNodes, canvasEdges, exportedAt: Date.now() };
        return encryptVaultPayload(payload, passphrase);
      },

      importEncryptedBackup: async (envelope, passphrase) => {
        const payload = await decryptVaultPayload<SyncPayload>(envelope, passphrase);
        if (!payload || !Array.isArray(payload.notes) || payload.notes.length === 0) {
          throw new Error("Decrypted backup contains no valid notes.");
        }
        set((s) => ({
          notes: payload.notes,
          canvasNodes: payload.canvasNodes ?? s.canvasNodes,
          canvasEdges: payload.canvasEdges ?? s.canvasEdges,
          activeNoteId: payload.notes[0].id,
        }));
      },

      openLocalVault: async (explicitPath) => {
        if (!isDesktopRuntime()) {
          return { ok: false, message: "Local folder vaults require the Loreweft Desktop app." };
        }
        try {
          const chosen = explicitPath ?? (await pickVaultFolder());
          if (!chosen) return { ok: false, message: "Vault selection cancelled." };

          const snap = await openDiskVault(chosen);
          noteDiskPathMap.clear();

          if (snap.notes.length > 0) {
            const loaded = snap.notes.map((dto) => {
              noteDiskPathMap.set(dto.id, dto.relPath);
              return dtoToVaultNote(dto);
            });
            set((s) => ({
              diskVaultPath: snap.vaultPath,
              notes: loaded,
              activeNoteId: loaded[0].id,
              sync: { ...s.sync, pendingDeltas: 0 },
            }));
          } else {
            // Seed starter notes as real .md files into a brand-new empty vault folder
            const currentNotes = get().notes;
            for (const note of currentNotes) {
              const rel = await saveDiskNote(snap.vaultPath, note);
              noteDiskPathMap.set(note.id, rel);
            }
            set({ diskVaultPath: snap.vaultPath });
          }

          return { ok: true, message: `Opened local vault: ${snap.vaultPath}` };
        } catch (err) {
          return {
            ok: false,
            message: err instanceof Error ? err.message : "Failed to open local vault.",
          };
        }
      },

      initDesktopVault: async () => {
        if (!isDesktopRuntime()) return;
        try {
          const target = get().diskVaultPath ?? (await getDefaultVaultPath());
          await get().openLocalVault(target);
        } catch {
          // Fallback silently to in-memory/localStorage vault
        }
        try {
          const status = await getDesktopGoogleOAuthStatus();
          if (status.connected) {
            set((s) => ({
              sync: { ...s.sync, googleConnected: true },
            }));
          }
        } catch {
          // Ignore OAuth status probe errors
        }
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
      name: "loreweft-local-vault-v1",
      partialize: (s) => ({
        notes: s.notes,
        checkpoints: s.checkpoints,
        activeNoteId: s.activeNoteId,
        theme: s.theme,
        typography: s.typography,
        canvasNodes: s.canvasNodes,
        canvasEdges: s.canvasEdges,
        canvasBoards: s.canvasBoards,
        activeCanvasBoardId: s.activeCanvasBoardId,
        savedCollections: s.savedCollections,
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
