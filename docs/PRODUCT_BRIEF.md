# Loreweft — Product Brief & Positioning

## Product Promise

Capture and connect ideas as portable local files you own forever, then work with that exact same knowledge as **rich block documents**, **raw Markdown**, **linked knowledge graphs**, **structured table/board collections**, or an **infinite spatial canvas** — completely offline, with zero-knowledge E2EE sync across desktop and mobile.

---

## Why Loreweft Exists (Obsidian vs. AFFiNE Gap)

| Dimension | Obsidian | AFFiNE | **Loreweft** |
|---|---|---|---|
| **File Ownership** | Plain `.md` files in local folders | Opaque binary/CRDT workspace store | **Hybrid:** Plain `.md` + YAML frontmatter on disk, paired with `.loreweft/` Loro CRDT & rebuildable SQLite index |
| **Editing Model** | Fast Markdown editor (limited native block/layout ergonomics) | Rich block editor (weaker raw Markdown portability) | **Dual-Mode:** TipTap/ProseMirror Block Mode + CodeMirror 6 Raw Markdown Mode over one AST |
| **Spatial Canvas** | JSON Canvas (good portability, basic drawing/framing) | Edgeless mode (rich visuals, locked into proprietary format) | **JSON Canvas 1.0 + Extensions:** Live inline-editable note cards, frames, connectors, sketching, open file format |
| **Structured Views** | Relies on third-party plugins (Dataview/Projects) | Built-in databases/collections | **Native SQL-backed Collections:** Table, Kanban Board, and List views directly mutating note YAML frontmatter |
| **Sync & Privacy** | Paid proprietary sync or DIY third-party file sync (conflict-prone) | Proprietary cloud / heavy self-host stack | **Lightweight Rust E2EE Sync Server:** Zero-knowledge CRDT deltas + resumable chunked blobs, single-binary self-host |
| **Runtime Footprint** | Electron (~150–300 MB RAM) | Electron + heavy web stack | **Tauri v2 + Rust Core:** Native OS webview + Rust engine across Linux, macOS, Windows, Android, and iOS |

---

## Core Design Tradeoffs (Settled)

1. **Markdown-first portability with CRDT sync:** Plain `.md` files remain directly editable by external tools (VS Code, Neovim, git). Loreweft reconciles external file edits into its Loro CRDT oplog automatically.
2. **Derived index, never source of truth:** `index.sqlite` powers sub-25ms search, backlinks, and collections, and can be deleted and rebuilt from disk at any time.
3. **Personal reliability before multiplayer:** Single-user multi-device offline reliability, conflict safety, and version history ship first. Real-time team collaboration and AI are explicitly deferred until the personal core is rock-solid.

For concrete implementation details, see [ARCHITECTURE.md](ARCHITECTURE.md), [PRODUCT_SPEC.md](PRODUCT_SPEC.md), and [ROADMAP.md](ROADMAP.md).
