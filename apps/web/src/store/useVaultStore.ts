import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  decryptVaultPayload,
  encryptVaultPayload,
  pullEncryptedVaultFromDrive,
  pushEncryptedVaultToDrive,
  type EncryptedEnvelope,
} from "../lib/gdriveSync";
import type {
  CanvasEdge,
  CanvasNode,
  FontPreset,
  NoteCheckpoint,
  NoteStatus,
  SyncState,
  ThemeMode,
  TypographySettings,
  VaultNote,
  WorkspaceMode,
} from "../types/vault";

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
  sync: SyncState;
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
  addStickyNode: () => void;
  addNoteCard: (noteId: string) => void;
  updateStickyNode: (id: string, text: string) => void;
  updateStickyTitle: (id: string, title: string) => void;
  deleteCanvasNode: (id: string) => void;
  addCanvasEdge: (from: string, to: string, label?: string) => void;

  setOffline: (offline: boolean) => void;
  configureSyncCredentials: (token: string, passphrase: string) => void;
  pushToGoogleDrive: () => Promise<{ ok: boolean; message: string }>;
  pullFromGoogleDrive: () => Promise<{ ok: boolean; message: string }>;
  exportEncryptedBackup: (passphrase: string) => Promise<EncryptedEnvelope>;
  importEncryptedBackup: (envelope: EncryptedEnvelope, passphrase: string) => Promise<void>;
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
        get().markDirty();
        return id;
      },

      updateNote: (id, patch) => {
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n
          ),
        }));
        get().markDirty();
      },

      deleteNote: (id) => {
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
        get().markDirty();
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

      moveCanvasNode: (id, x, y) => {
        set((s) => ({
          canvasNodes: s.canvasNodes.map((n) => (n.id === id ? { ...n, x, y } : n)),
        }));
      },

      addStickyNode: () => {
        const id = uid("CN");
        set((s) => ({
          canvasNodes: [
            ...s.canvasNodes,
            {
              id,
              type: "sticky",
              title: "New Idea",
              text: "Click to edit this canvas card...",
              x: 160 + Math.round(Math.random() * 160),
              y: 160 + Math.round(Math.random() * 120),
              w: 260,
              h: 135,
            },
          ],
        }));
        get().markDirty();
      },

      addNoteCard: (noteId) => {
        const id = uid("CN");
        set((s) => ({
          canvasNodes: [
            ...s.canvasNodes,
            {
              id,
              type: "note",
              noteId,
              x: 120 + Math.round(Math.random() * 200),
              y: 120 + Math.round(Math.random() * 140),
              w: 310,
              h: 185,
            },
          ],
        }));
        get().markDirty();
      },

      updateStickyNode: (id, text) => {
        set((s) => ({
          canvasNodes: s.canvasNodes.map((n) => (n.id === id ? { ...n, text } : n)),
        }));
        get().markDirty();
      },

      updateStickyTitle: (id, title) => {
        set((s) => ({
          canvasNodes: s.canvasNodes.map((n) => (n.id === id ? { ...n, title } : n)),
        }));
        get().markDirty();
      },

      deleteCanvasNode: (id) => {
        set((s) => ({
          canvasNodes: s.canvasNodes.filter((n) => n.id !== id),
          canvasEdges: s.canvasEdges.filter((e) => e.from !== id && e.to !== id),
        }));
        get().markDirty();
      },

      addCanvasEdge: (from, to, label = "") => {
        if (from === to) return;
        const exists = get().canvasEdges.some((e) => e.from === from && e.to === to);
        if (exists) return;
        set((s) => ({
          canvasEdges: [...s.canvasEdges, { id: uid("CE"), from, to, label }],
        }));
        get().markDirty();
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
        if (!gdriveAccessToken || vaultPassphrase.length < 6) {
          return { ok: false, message: "Provide a Google Drive OAuth token and a passphrase (6+ chars)." };
        }
        set((s) => ({ sync: { ...s.sync, status: "syncing", lastError: undefined } }));
        try {
          const payload: SyncPayload = { notes, canvasNodes, canvasEdges, exportedAt: Date.now() };
          const envelope = await encryptVaultPayload(payload, vaultPassphrase);
          await pushEncryptedVaultToDrive(gdriveAccessToken, envelope);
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
        const { gdriveAccessToken, vaultPassphrase, sync } = get();
        if (sync.offline) return { ok: false, message: "Cannot pull while in Offline mode." };
        if (!gdriveAccessToken || vaultPassphrase.length < 6) {
          return { ok: false, message: "Provide a Google Drive OAuth token and your vault passphrase." };
        }
        set((s) => ({ sync: { ...s.sync, status: "syncing", lastError: undefined } }));
        try {
          const payload = await pullEncryptedVaultFromDrive<SyncPayload>(gdriveAccessToken, vaultPassphrase);
          if (!payload || !Array.isArray(payload.notes) || payload.notes.length === 0) {
            set((s) => ({ sync: { ...s.sync, status: "synced" } }));
            return { ok: false, message: "No encrypted Loreweft snapshot found in Google Drive yet." };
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
