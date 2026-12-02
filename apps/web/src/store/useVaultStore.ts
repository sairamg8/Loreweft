import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  CanvasEdge,
  CanvasNode,
  FontPreset,
  NoteStatus,
  SyncState,
  ThemeMode,
  TypographySettings,
  VaultNote,
  WorkspaceMode,
} from "../types/vault";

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
> Click any wikilink above, press \`Ctrl/Cmd + E\` to toggle raw Markdown Source, switch to **Canvas** to drag live note cards, or open **Collections** to move notes on a Kanban board.`,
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
- **Client-Side Encryption:** All notes and CRDT deltas are encrypted locally with \`AES-256-GCM / XChaCha20-Poly1305\` before upload.
- **Offline Queue:** Edits made offline persist immediately on-device and flush automatically on reconnect.
- **Recovery:** Back up your vault at any time as plain Markdown + JSON Canvas 1.0 files.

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
- [ ] Connect OAuth PKCE client ID for [[Google Drive E2EE Sync]]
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

interface VaultStore {
  notes: VaultNote[];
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

  setTheme: (theme: ThemeMode) => void;
  setMode: (mode: WorkspaceMode) => void;
  setActiveNote: (id: string, switchToPage?: boolean) => void;
  setTypography: (patch: Partial<TypographySettings>) => void;
  resetTypography: () => void;
  toggleSidebar: () => void;
  toggleInspector: () => void;
  setTagFilter: (tag: string | null) => void;

  createNote: (folder?: string, title?: string) => string;
  updateNote: (id: string, patch: Partial<VaultNote>) => void;
  deleteNote: (id: string) => void;
  openDailyNote: () => void;

  moveCanvasNode: (id: string, x: number, y: number) => void;
  addStickyNode: () => void;
  updateStickyNode: (id: string, text: string) => void;

  setOffline: (offline: boolean) => void;
  triggerSync: () => void;
  markDirty: () => void;
}

const DEFAULT_TYPOGRAPHY: TypographySettings = {
  fontPreset: "humanist",
  fontSize: 16,
  lineHeight: 1.74,
  measure: "70ch",
};

let syncTimer: ReturnType<typeof setTimeout> | null = null;

export const useVaultStore = create<VaultStore>()(
  persist(
    (set, get) => ({
      notes: SEED_NOTES,
      activeNoteId: SEED_NOTES[0].id,
      activeMode: "page",
      theme: "comfort-dark",
      typography: DEFAULT_TYPOGRAPHY,
      sidebarOpen: true,
      inspectorOpen: true,
      activeTagFilter: null,
      canvasNodes: SEED_CANVAS_NODES,
      canvasEdges: SEED_CANVAS_EDGES,
      sync: {
        offline: false,
        status: "synced",
        pendingDeltas: 0,
        lastSyncedAt: Date.now(),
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
      toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),
      setTagFilter: (activeTagFilter) => set({ activeTagFilter }),

      createNote: (folder = "Projects", title = "Untitled Note") => {
        const id = "01LW" + Date.now().toString(36).toUpperCase();
        const note: VaultNote = {
          id,
          folder,
          title,
          status: "backlog",
          tags: ["draft"],
          body: "## Notes\nStart writing here. Link any note with [[Loreweft Architecture]].",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        set((s) => ({
          notes: [note, ...s.notes],
          activeNoteId: id,
          activeMode: "page",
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
          return {
            notes: remaining,
            activeNoteId: s.activeNoteId === id ? remaining[0].id : s.activeNoteId,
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
        const id = get().createNote("Daily", today);
        get().updateNote(id, {
          tags: ["daily"],
          body: `## ${today} — Daily Focus\n- [ ] Capture key thoughts\n- [ ] Review [[Loreweft Architecture]]\n\n## Scratchpad\n`,
        });
      },

      moveCanvasNode: (id, x, y) => {
        set((s) => ({
          canvasNodes: s.canvasNodes.map((n) => (n.id === id ? { ...n, x, y } : n)),
        }));
      },

      addStickyNode: () => {
        const id = "c_" + Date.now().toString(36);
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
              h: 130,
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

      setOffline: (offline) => {
        set((s) => ({
          sync: {
            ...s.sync,
            offline,
            status: offline ? "offline" : s.sync.pendingDeltas > 0 ? "syncing" : "synced",
          },
        }));
        if (!offline && get().sync.pendingDeltas > 0) {
          get().triggerSync();
        }
      },

      triggerSync: () => {
        if (get().sync.offline) return;
        set((s) => ({ sync: { ...s.sync, status: "syncing" } }));
        if (syncTimer) clearTimeout(syncTimer);
        syncTimer = setTimeout(() => {
          set((s) => ({
            sync: {
              ...s.sync,
              status: s.sync.offline ? "offline" : "synced",
              pendingDeltas: s.sync.offline ? s.sync.pendingDeltas : 0,
              lastSyncedAt: Date.now(),
            },
          }));
        }, 550);
      },

      markDirty: () => {
        set((s) => ({
          sync: {
            ...s.sync,
            pendingDeltas: s.sync.pendingDeltas + 1,
            status: s.sync.offline ? "offline" : "syncing",
          },
        }));
        if (!get().sync.offline) {
          get().triggerSync();
        }
      },
    }),
    {
      name: "loreweft-local-vault-v1",
      partialize: (s) => ({
        notes: s.notes,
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
