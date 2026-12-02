# Loreweft — Engineering Roadmap & Milestones

This roadmap breaks **Loreweft** into concrete, testable engineering milestones from workspace bootstrap (`M0`) to cross-platform E2EE sync (`M8`) and extensibility (`M11`–`M12`). Each milestone specifies exact crates/packages, deliverables, and verification criteria.

---

## Phase 0 — Monorepo & Core Engine Bootstrap

### M0: Workspace Scaffold & IPC Pipeline
- **Scope:** Cargo workspace (`crates/*`), pnpm workspace (`apps/*`, `packages/*`), Tauri v2 desktop app (`apps/app`), CI workflow (Rust `clippy` + `cargo test`, TS `tsc` + `vitest`).
- **Deliverables:**
  - `loreweft-core` initialized with `rusqlite` (WAL + FTS5), `notify`, `pulldown-cmark`, `serde_yaml`, `blake3`, `ulid`.
  - Auto-generated TypeScript IPC bindings (`specta` / `ts-rs`) in `packages/shared-types`.
  - App opens a local folder as a vault, persists vault config in `.loreweft/vault.json`, and displays folder tree in React UI.
- **Exit Criteria:** Cold launch < 300ms on Linux/macOS/Windows; Rust unit tests and TS typecheck green in CI.

---

## Phase 1 — Local-First Notes, Storage & Knowledge Graph

### M1: Vault Indexer, Stable IDs & Atomic File I/O
- **Scope:** `crates/loreweft-core`
- **Deliverables:**
  - Recursive vault scanner + `notify` debounced FS watcher.
  - YAML frontmatter parser/writer that assigns a stable ULID `id` to every note without mangling user formatting.
  - Atomic file writer (temp file + `fsync` + `rename`) and BLAKE3 content hashing to prevent watcher feedback loops.
  - SQLite schema (`notes`, `notes_fts`, `links`, `tags`, `properties`, `attachments`) with incremental updates and full re-index command.
- **Exit Criteria:** Indexing 5,000 Markdown files completes in < 3s; renaming a file externally updates `notes.path` while preserving `notes.id` and all incoming links.

### M2: Dual-Mode Editor (Block Mode + Raw Markdown Source Mode)
- **Scope:** `packages/editor`, `apps/app`
- **Deliverables:**
  - ProseMirror / TipTap editor with Markdown shortcuts, slash command menu (`/`), headings, lists, task checkboxes, code blocks (syntax highlighted), tables, callouts, toggles, and KaTeX math.
  - CodeMirror 6 raw Markdown source mode with instant toggle (`Cmd/Ctrl + E`) and shared undo/selection state.
  - Structured YAML Properties panel at the top of each note.
  - Drag-and-drop / paste attachment handling (images, PDFs, audio) saved to `Assets/` and tracked in `attachments`.
- **Exit Criteria:** Round-trip fidelity test passes across 50+ Markdown edge cases (nested lists, code fences, frontmatter, callouts, wikilinks) with zero data corruption.

### M3: Wikilinks, Backlinks, Search & Daily Workflows
- **Scope:** `crates/loreweft-core`, `apps/app`
- **Deliverables:**
  - Wikilink parser & autocomplete (`[[Note]]`, `[[Note|Alias]]`, `[[Note#Heading]]`, `![[Embed]]`) with hover preview popovers.
  - Backlinks sidebar panel (linked + unlinked FTS5 mentions with one-click link conversion).
  - Full-text search (`FTS5`) with query filters (`tag:`, `path:`, `prop:`) and Quick Switcher (`Cmd/Ctrl + O`) + Command Palette (`Cmd/Ctrl + P`).
  - Daily Notes (`Cmd/Ctrl + D`), Template engine (`{{date}}`, `{{title}}`, frontmatter merge), Document Outline, and multi-pane split/tab layout.
  - Backup export (`.zip` / `.tar.zst`) and zero-conversion Obsidian vault opening.
- **Exit Criteria:** FTS5 query on 10,000 notes returns in < 25ms; Quick Switcher fuzzy lookup < 15ms.

---

## Phase 2 — CRDT Engine, Spatial Canvas & Structured Collections

### M4: Loro CRDT Integration & Bidirectional Markdown Bridge
- **Scope:** `crates/loreweft-crdt`, `crates/loreweft-core`
- **Deliverables:**
  - Loro document schemas (`NoteDoc`, `CanvasDoc`, `CollectionDoc`) persisted in `.loreweft/crdt/<id>.loro`.
  - Bidirectional Markdown ↔ Loro reconciliation: in-app edits write to Loro + debounced `.md` flush; external `.md` edits diff into Loro transactions.
  - Local Version History drawer using Loro oplog checkpoints (`checkout(frontiers)`) with visual diff and restore.
- **Exit Criteria:** Fuzz/property tests verify that arbitrary sequences of in-app edits + external file edits converge to identical Markdown and CRDT states with zero lost text.

### M5: Infinite Spatial Canvas & Knowledge Graph View
- **Scope:** `packages/canvas`, `packages/graph`, `crates/loreweft-core`
- **Deliverables:**
  - High-performance infinite canvas viewport (HTML5 Canvas/WebGL2 + DOM overlay for focused cards) with R-tree spatial culling, minimap, snap-to-grid, and alignment guides.
  - Node types: **Live Note Reference Card** (inline editable, synced to source `.md`), Freeform Text Card (with "Promote to Note"), Media/PDF Card, and Resizable Groups/Frames.
  - Connectors (straight/bezier/orthogonal arrows with labels) and lightweight freehand sketching.
  - **JSON Canvas 1.0** file persistence (`.canvas`) with stable `note_id` extensions.
  - Local & Global force-directed Graph View (`packages/graph`) with folder/tag color rules and orphan filtering.
- **Exit Criteria:** 60fps pan/zoom with 500 nodes & 200 edges; renaming a vault note preserves its canvas card reference without breaking.

### M6: Structured Collections (Table, List & Board Views)
- **Scope:** `packages/collections`, `crates/loreweft-core`
- **Deliverables:**
  - SQL-backed collection query engine over `notes`, `tags`, and `properties` (`AND`/`OR` filter groups, multi-sort, grouping).
  - Virtualized **Table View** with inline frontmatter property editing and column summaries.
  - **Kanban Board View** with drag-and-drop status transitions that directly update note YAML frontmatter.
  - **List View** with property badges and preview; saved collection configs in `.loreweft/collections/<id>.json`.
- **Exit Criteria:** Filtering & rendering 5,000 notes in Table/Board view stays smooth (< 16ms scroll frame time); dragging a card updates the `.md` file atomically.

---

## Phase 3 — End-to-End Encrypted Sync & Mobile Parity

### M7: Cryptography & Self-Hostable E2EE Sync Server
- **Scope:** `crates/loreweft-crypto`, `crates/loreweft-server`
- **Deliverables:**
  - Key hierarchy: Passphrase → `Argon2id` → `KEK` → wrapped `Vault Root Key` + 24-word BIP-39 recovery key → `HKDF` subkeys (`K_delta`, `K_blob`, `K_meta`) + `XChaCha20-Poly1305` AEAD.
  - `loreweft-server` (`axum` + PostgreSQL + S3/local blob store) packaged as a single binary + `Dockerfile` + `docker-compose.yml`.
  - Endpoints: auth/device registration, idempotent delta push/pull (`POST/GET /v1/vaults/:id/deltas`), WebSocket wake-up channel, and chunked blob existence/upload/download.
- **Exit Criteria:** Zero-knowledge audit verifies server database and blob storage contain zero plaintext titles, paths, tags, or note bodies; recovery key successfully decrypts vault on a fresh device.

### M8: Client Sync Engine, Resumable Blobs & Conflict Recovery UX
- **Scope:** `crates/loreweft-sync`, `apps/app`
- **Deliverables:**
  - Background sync worker in Rust with exponential backoff, offline queue persistence (`sync.sqlite`), and 4 MiB BLAKE3-verified chunked attachment upload/download.
  - Conflict detection for external/binary collisions that preserves recoverable conflict copies and surfaces them in a side-by-side Conflict Resolver UI.
  - Sync Status bar pill, Device Management screen (list/revoke devices), and synced Version History.
- **Exit Criteria:** Automated multi-device chaos test suite passes: two offline devices make concurrent edits + attachment uploads + network drops mid-transfer → reconnect → both converge with zero data loss or corruption.

### M9: Mobile Release (Android & iOS via Tauri v2)
- **Scope:** `apps/app/src-tauri` (mobile targets), `apps/app/src` (responsive UI)
- **Deliverables:**
  - Android & iOS builds sharing 100% of `loreweft-core`, `loreweft-crdt`, `loreweft-crypto`, and `loreweft-sync`.
  - Mobile-first UX: bottom navigation bar, keyboard-attached Markdown/block toolbar, one-tap Quick Capture widget, offline search/backlinks, and touch-friendly Canvas pan/zoom/reading.
- **Exit Criteria:** Offline capture on mobile syncs cleanly to desktop upon reconnect; cold startup < 600ms on mid-range Android/iOS devices.

---

## Phase 4 — Polish, Performance & Extensibility

### M10: Hardening, Migration Tools & Desktop Polish
- Full-vault importers (Obsidian, Notion Markdown export, Logseq).
- Custom themes (CSS variables), keyboard shortcut customization, accessibility audit, and automated crash-recovery verification.
- Installer packaging (Linux AppImage/Flatpak/deb, macOS universal `.dmg`, Windows MSI/NSIS) + auto-updater.

### M11: Plugin & Extension API
- Sandboxed plugin runtime (WASM / QuickJS or isolated JS worker) with explicit capability permissions (filesystem, UI slots, commands, custom views).
- Custom slash commands, property renderers, and theme packs.

---

## Phase 5 — Optional Expansion (Post-v1)

### M12: Optional Advanced Capabilities
- **Selective Sharing / Multiplayer:** Per-folder or per-doc E2EE sharing over the existing Loro CRDT + sync server.
- **Static Site Publishing:** Export selected folders/tags to a clean static HTML knowledge garden.
- **Optional Local / BYO-Key AI:** Local embeddings (`sqlite-vec` / ONNX) for semantic search and optional BYO-key summarization, strictly opt-in and disabled by default.
