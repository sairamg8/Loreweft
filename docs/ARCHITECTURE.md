# Loreweft — Technical Architecture & Data Specification

This document defines the concrete system architecture, storage layout, SQLite schema, CRDT reconciliation pipeline, and end-to-end encrypted (E2EE) sync protocol for **Loreweft**.

---

## 1. Tech Stack & Runtime Topology

| Layer | Technology | Rationale |
|---|---|---|
| **App Shell** | **Tauri v2 + Web/PWA (Shared React/TS UI + WASM core)** | Single UI & Rust/WASM core across Desktop (Linux/macOS/Windows), Mobile (Android/iOS), and Cross-Browser Web/PWA (Chrome, Firefox, Safari, Edge). |
| **Core Engine** | **Rust** (`loreweft-core`, native in Tauri + `wasm32` in browser) | Fast filesystem watching, Markdown/YAML parsing, SQLite/OPFS indexing, BLAKE3 hashing, XChaCha20-Poly1305 encryption, and native/WASM CRDT execution. |
| **Frontend UI** | **React 19 + TypeScript + Vite** | Rich ecosystem for editors, virtualized tables/boards, and spatial canvas rendering; strict typing via generated TS bindings (`ts-rs` / `specta`). |
| **CRDT Engine** | **Loro** (Rust-native + WASM) | High-performance CRDT supporting Rich Text, Trees (block hierarchy), Maps (properties/canvas nodes), and Movable Lists — identical engine on Desktop, Mobile, and Browser. |
| **Local Index** | **SQLite 3 + FTS5** (native `rusqlite` / browser `SQLite-WASM + OPFS`) | Sub-25ms full-text search, instant backlink/graph queries, and SQL-backed collection filtering. Strictly derived and 100% rebuildable. |
| **Editor** | **ProseMirror / TipTap** (Block + Live-Markdown mode) + **CodeMirror 6** (Raw Markdown source mode) | Delivers AFFiNE-grade rich blocks & slash commands alongside Obsidian-grade raw Markdown editing over the same document AST. |
| **Infinite Canvas** | **Custom HTML5 Canvas / WebGL2 viewport + DOM overlay for active cards** | 60fps pan/zoom with 500+ nodes, spatial R-tree culling, while rendering live interactive note editors only for focused/visible cards. |
| **Sync Transport** | **Google Drive E2EE Sync (v1 Primary)** + Optional Self-Hostable Rust Sync Server (`axum`) | Zero-infrastructure cross-browser & cross-device sync via user's own Google Drive (`appDataFolder` / encrypted vault folder) using OAuth 2.0 PKCE + client-side `XChaCha20-Poly1305` encryption. |

---

## 2. Monorepo Layout

```text
Loreweft/
├── Cargo.toml                     # Rust workspace root
├── package.json                   # pnpm workspace root
├── crates/
│   ├── loreweft-core/             # Vault manager, FS watcher, Markdown<->Loro bridge, SQLite indexer
│   ├── loreweft-crdt/             # Loro document schemas (NoteDoc, CanvasDoc, CollectionDoc)
│   ├── loreweft-crypto/           # Argon2id KDF, XChaCha20-Poly1305 AEAD, BLAKE3, key hierarchy
│   ├── loreweft-sync/             # Client sync engine, delta framing, chunked blob transfer, conflict log
│   └── loreweft-server/           # Self-hostable E2EE sync server (axum + Postgres + S3/local FS)
├── apps/
│   └── app/                       # Tauri v2 app (Desktop + Android + iOS)
│       ├── src-tauri/             # Tauri IPC commands, mobile plugins, native menus
│       └── src/                   # React app shell, routing, state (Zustand), layout panes
├── packages/
│   ├── editor/                    # ProseMirror/TipTap block editor + CodeMirror 6 raw mode
│   ├── canvas/                    # Infinite canvas engine, viewport math, R-tree, connectors, JSON Canvas I/O
│   ├── collections/               # Query builder, Table / List / Board views, property cell renderers
│   ├── graph/                     # Force-directed local & global graph renderer (WebGL / Canvas)
│   └── shared-types/              # Auto-generated TypeScript types from Rust structs (specta/ts-rs)
└── docs/                          # Architecture, specs, and roadmap
```

---

## 3. Hybrid Storage Layout on Disk

A Loreweft **Vault** is an ordinary directory on disk. User-authored files remain human-readable and portable, while machine-managed state lives inside `.loreweft/`.

```text
MyVault/
├── Daily/
│   └── 2026-12-02.md              # Standard Markdown + YAML frontmatter (with stable `id`)
├── Projects/
│   ├── Loreweft.md
│   └── Architecture.canvas        # JSON Canvas 1.0 compatible file + Loreweft metadata extensions
├── Assets/
│   └── diagram-a1b2c3.png         # Ordinary attachment files (deduplicated/tracked by BLAKE3)
└── .loreweft/                     # Local engine state (safe to gitignore; index is rebuildable)
    ├── vault.json                 # Vault ID, schema version, local settings
    ├── index.sqlite               # Derived FTS5 search, backlinks, tags, properties, graph edges
    ├── crdt/
    │   ├── <doc_ulid>.loro        # Loro binary snapshot + oplog per note/canvas/collection
    │   └── snapshots/             # Periodic compacted version history checkpoints
    ├── blobs/                     # Content-addressed cache (<blake3_hash>) for resumable sync
    ├── sync.sqlite                # Sync cursors, pending outbound deltas, device registry, conflicts
    └── collections/
        └── <col_ulid>.json        # Saved collection definitions (filters, sorts, view configs)
```

### Stable Identity & YAML Frontmatter Contract

Every note managed by Loreweft receives a **ULID** (`id`) in YAML frontmatter on creation or first indexing. Renaming or moving a `.md` file updates its path in the index without breaking wikilinks, canvas references, or sync identity.

```markdown
---
id: 01JE5X9K2M4N8P6Q7R8S9T0V1W
title: Architecture Notes
tags: [architecture, local-first]
status: active
created: 2026-12-02T08:00:00Z
updated: 2026-12-02T09:15:00Z
---

# Architecture Notes

See [[Loreweft]] and ![[diagram-a1b2c3.png]].
```

### Markdown ↔ Loro CRDT Reconciliation

Loreweft solves the classic tension between **plain Markdown files** (Obsidian) and **CRDT rich documents** (AFFiNE) via a deterministic bidirectional bridge:

1. **In-App Edit (Primary Path):**
   - Editor dispatches block/text/property mutations to `loreweft-core`.
   - `loreweft-core` applies the mutation to the note's `LoroDoc` and persists the delta to `.loreweft/crdt/<id>.loro`.
   - A debounced (250ms) **atomic serializer** writes the canonical `.md` file (write to `.tmp` + `rename`) and updates `index.sqlite` in a single transaction.
   - Rich block attributes that have no native Markdown syntax (e.g., callout color, column layout, block collapse state) are preserved in the Loro CRDT and optionally serialized as clean HTML comments or sidecar block metadata so Markdown remains readable.
2. **External File Edit (FS Watcher Path):**
   - `notify` detects a change to a `.md` file whose BLAKE3 content hash differs from the last flushed hash.
   - `loreweft-core` parses the updated frontmatter + Markdown AST, diffs it against the current `LoroDoc` state (using Myers/patience diff on blocks and text), and commits the minimal Loro CRDT transaction.
   - Changes automatically propagate to open UI panes, `index.sqlite`, and the outbound sync queue.
3. **External Rename / Move:**
   - Matched via frontmatter `id` (or BLAKE3 hash fallback if frontmatter was stripped). Updates path references in `index.sqlite` and optionally rewrites relative links if configured.

---

## 4. Local SQLite Derived Index Schema

`index.sqlite` runs in `WAL` mode with `synchronous = NORMAL`. If deleted or corrupted, `loreweft-core` rebuilds it from disk in seconds.

```sql
CREATE TABLE notes (
    id            TEXT PRIMARY KEY,        -- ULID
    path          TEXT UNIQUE NOT NULL,    -- Vault-relative POSIX path
    title         TEXT NOT NULL,
    content_hash  TEXT NOT NULL,           -- BLAKE3 of .md file
    word_count    INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL,        -- Unix ms
    updated_at    INTEGER NOT NULL,        -- Unix ms
    deleted_at    INTEGER                  -- Tombstone timestamp (NULL = active)
);

CREATE VIRTUAL TABLE notes_fts USING fts5(
    note_id UNINDEXED,
    title,
    body,
    tags,
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TABLE links (
    source_id     TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    target_id     TEXT,                    -- NULL if unresolved (dangling wikilink)
    target_raw    TEXT NOT NULL,           -- Raw [[target]] string
    alias         TEXT,
    heading       TEXT,
    block_ref     TEXT,
    context       TEXT,                    -- Surrounding snippet for backlinks pane
    PRIMARY KEY (source_id, target_raw, block_ref)
);
CREATE INDEX idx_links_target ON links(target_id);

CREATE TABLE properties (
    note_id       TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    key           TEXT NOT NULL,
    value_type    TEXT NOT NULL,           -- text | number | boolean | date | list | link
    value_text    TEXT,
    value_num     REAL,
    value_bool    INTEGER,
    PRIMARY KEY (note_id, key, value_text)
);
CREATE INDEX idx_props_key_val ON properties(key, value_text);

CREATE TABLE tags (
    note_id       TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    tag           TEXT NOT NULL,           -- Normalized lowercase hierarchical tag (e.g. dev/rust)
    PRIMARY KEY (note_id, tag)
);
CREATE INDEX idx_tags_tag ON tags(tag);

CREATE TABLE attachments (
    hash          TEXT PRIMARY KEY,        -- BLAKE3 hex
    path          TEXT UNIQUE NOT NULL,
    mime_type     TEXT NOT NULL,
    size_bytes    INTEGER NOT NULL,
    synced        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE canvases (
    id            TEXT PRIMARY KEY,        -- ULID
    path          TEXT UNIQUE NOT NULL,
    title         TEXT NOT NULL,
    node_count    INTEGER NOT NULL DEFAULT 0,
    updated_at    INTEGER NOT NULL
);

CREATE TABLE canvas_refs (
    canvas_id     TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
    node_id       TEXT NOT NULL,
    target_note_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
    PRIMARY KEY (canvas_id, node_id)
);
```

---

## 5. End-to-End Encrypted (E2EE) Sync Architecture

Sync is **optional, zero-knowledge, and self-hostable**. The server never sees plaintext note content, titles, tags, canvas layouts, or attachment contents.

### 5.1 Cryptographic Key Hierarchy

1. **User Passphrase + Random Vault Salt** → `Argon2id` (memory-hard KDF) → **Master Key Encryption Key (`KEK`)**.
2. **Vault Root Key (`VRK`)**: Random 256-bit key generated on vault creation, wrapped with `KEK` via `XChaCha20-Poly1305` and stored on the server alongside a Recovery Key (24-word BIP-39 mnemonic).
3. **Subkeys (HKDF-SHA256 from `VRK`)**:
   - `K_delta`: Encrypts CRDT update payloads (`XChaCha20-Poly1305` with AAD = `vault_id || doc_id || seq`).
   - `K_blob`: Derives per-attachment chunk keys (`HKDF(K_blob, blake3_hash)`), enabling encrypted chunk deduplication within the same vault.
   - `K_meta`: Encrypts vault manifest (doc IDs, folder structure, collection configs).

### 5.2 Sync Protocol (Delta Log + Chunked Blobs)

- **CRDT Delta Sync:**
  - Each device maintains a monotonic server sequence cursor (`last_server_seq`).
  - **Push:** Client exports Loro updates since last acknowledged version vector, encrypts each update envelope with `K_delta`, and `POST /v1/vaults/:id/deltas` with idempotency key (`device_id + local_seq`).
  - **Pull:** Client calls `GET /v1/vaults/:id/deltas?since=<last_server_seq>&limit=500` (plus optional WebSocket/SSE push notification for instant wake-up).
  - Client decrypts envelopes, verifies AEAD tags, imports deltas into local `LoroDoc`s, flushes updated `.md`/`.canvas` files to disk, and updates `index.sqlite`.
- **Resumable Attachment Sync:**
  - Large files are split into 4 MiB chunks, hashed with `BLAKE3`, and encrypted individually.
  - Client checks `POST /v1/vaults/:id/blobs/exists` for missing chunks, then uploads only missing chunks via presigned S3 URLs or direct streaming endpoints.
  - Interrupted transfers resume from the last uploaded chunk without re-uploading completed chunks.

### 5.3 Conflict Recovery & Version History

- **CRDT Auto-Merge:** Concurrent edits to text, frontmatter keys, or different canvas nodes merge automatically via Loro without data loss.
- **Semantic / External Conflict Preservation:** If an external file edit or binary attachment collision cannot be cleanly merged, Loreweft **never overwrites** either side. It writes a conflict copy (`Note (Conflict <device> <timestamp>).md`) and records an entry in `sync.sqlite` so the user can resolve it in the built-in side-by-side Conflict Resolver UI.
- **Version History:** Loro natively supports time-travel over its oplog (`checkout(frontiers)`). Periodic compacted snapshots are retained locally and synced, allowing instant diff/restore of any note or canvas to an earlier point in time.

---

## 6. Performance Budgets & Reliability Invariants

| Metric | Target |
|---|---|
| Cold app startup to interactive workspace | `< 300ms` (Desktop), `< 600ms` (Mobile) |
| Full-text search (`FTS5`) on 10,000 notes | `< 25ms` |
| Wikilink / Quick Switcher fuzzy lookup | `< 15ms` |
| Infinite Canvas pan & zoom (500 nodes, 200 edges) | `60 fps` (frame time `< 16.6ms`) |
| Vault full re-index from scratch (5,000 `.md` files) | `< 3s` |
| Crash safety | All `.md` and `.canvas` writes use atomic temp-file + `fsync` + `rename`. |
