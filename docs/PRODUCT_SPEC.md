# Loreweft — Feature & Implementation Specification

This specification defines the concrete user-facing features, interaction contracts, and implementation details for **Loreweft**. For storage, schemas, and sync internals, see [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 1. Workspace & Vault Management

- **Multi-Vault Support:** Open any local folder as a vault; switch vaults instantly without restarting.
- **Zero-Account Offline First:** Full application functionality works with zero network access and no login.
- **File Explorer & Pane System:**
  - Collapsible sidebar with Folder Tree, Bookmarks/Pinned Notes, Tags Tree (nested `#parent/child`), and Collections list.
  - Multi-pane workspace: split horizontally/vertically, tabbed documents, linked panes (e.g., Note + Backlinks or Note + Canvas side-by-side).
  - Command Palette (`Cmd/Ctrl + P`) and Quick Switcher (`Cmd/Ctrl + O`) with fuzzy search across titles, aliases, headings, and recent files.

---

## 2. Dual-Mode Editor (Rich Blocks + Raw Markdown)

Loreweft bridges AFFiNE's block ergonomics and Obsidian's Markdown speed using a unified document model:

| Mode | Engine | Purpose |
|---|---|---|
| **Page / Block Mode (Default)** | ProseMirror / TipTap | Slash commands (`/`), drag-and-drop block reordering, collapsible toggles, callouts, embedded note transclusions (`![[Note]]`), inline math (KaTeX), syntax-highlighted code blocks, tables, and task checkboxes. |
| **Source Mode** | CodeMirror 6 | Instant toggle (`Cmd/Ctrl + E`) to raw Markdown + YAML frontmatter editing with live syntax highlighting and Vim/Emacs keymap support. |

### Core Editor Capabilities
- **YAML Properties Panel:** Structured top-of-note property editor supporting typed fields (`text`, `number`, `boolean`, `date`, `list`, `wikilink`) synced bidirectionally with YAML frontmatter.
- **Wikilinks & Embeds:**
  - `[[Note Title]]`, `[[Note Title|Alias]]`, `[[Note Title#Heading]]`, `[[Note Title^block-id]]`.
  - Autocomplete popup with fuzzy match + instant "Create note if missing".
  - Hover preview popover showing rendered target note.
  - Transclusion (`![[Note]]` / `![[Note#Heading]]`) renders live inline content.
- **Attachments:** Drag-and-drop or paste images, PDFs, and audio into notes; files are saved to the vault's configured attachments folder and tracked by BLAKE3 hash.
- **Document Outline:** Live sticky Table of Contents derived from headings with click-to-jump and drag-to-reorder sections.

---

## 3. Knowledge Graph, Search & Daily Workflows

- **Backlinks & Unlinked Mentions:**
  - Dedicated right-sidebar panel showing all incoming links with surrounding paragraph context and one-click navigation.
  - Unlinked mentions scan (via FTS5) surfaces notes mentioning the current note's title or aliases, with one-click "Convert to `[[wikilink]]`".
- **Full-Text Search:**
  - Powered by SQLite `FTS5` with boolean operators (`AND`, `OR`, `NOT`), exact phrases (`"local first"`), and structured filters (`tag:#rust`, `path:Projects/`, `prop:status=active`).
  - Highlighted match snippets and regex toggle.
- **Graph View:**
  - **Local Graph:** Shows 1-hop or 2-hop neighbors around the active note.
  - **Global Graph:** Interactive force-directed visualization of the entire vault with color grouping by folder/tag, orphan-note filter, and search highlighting.
- **Daily Notes & Templates:**
  - One-shortcut (`Cmd/Ctrl + D`) open/create today's daily note using configurable date path (`Daily/YYYY/YYYY-MM-DD.md`) and template.
  - Templates support dynamic variables (`{{date}}`, `{{time}}`, `{{title}}`, `{{cursor}}`) and frontmatter merging.
- **Quick Capture:** Global hotkey / mobile widget to append a timestamped thought to today's Daily Note or an `Inbox.md` in < 1 second.

---

## 4. Infinite Spatial Canvas

Combines Obsidian Canvas's file-based portability with AFFiNE Edgeless's visual freedom:

- **Open Format:** Stored as `.canvas` JSON files compatible with **JSON Canvas 1.0**, extended with stable `note_id` references so renaming a note never breaks canvas cards.
- **Node Types:**
  1. **Live Note Reference Card:** Points to a vault note by `note_id`. Editable inline on the canvas; edits sync immediately to the source `.md` file and all other views.
  2. **Freeform Text Card:** Quick sticky-note / Markdown card scoped to the canvas, with one-click "Promote to Vault Note".
  3. **Media / File Card:** Embedded images, PDF page viewer, audio player, or external web bookmark card.
  4. **Group / Frame:** Resizable labeled container that moves child nodes together and supports frame-to-frame presentation mode.
- **Connectors & Drawing:**
  - Bezier / orthogonal / straight arrows anchored to node edges with optional labels and arrowheads.
  - Lightweight freehand pen/highlighter strokes (stored as SVG/point arrays in Loro) for quick visual sketching.
- **Viewport Controls:** Smooth 60fps zoom/pan, minimap, snap-to-grid, alignment guides, multi-select marquee, and "Zoom to fit / selection".

---

## 5. Structured Collections & Views

Collections are **live saved queries** over existing vault notes (no duplicated data):

- **Query Definition:** Filter by folder, tags, and typed frontmatter properties (`status = "in-progress" AND priority >= 2`), plus multi-column sorting and grouping.
- **View Types (v1):**
  - **Table View:** Virtualized spreadsheet-like grid with inline editing of frontmatter properties, resizable/reorderable columns, and summary footers (count, sum, avg).
  - **Board (Kanban) View:** Group notes into columns by a single-select property (e.g., `status`). Dragging a card between columns mutates the note's frontmatter property directly.
  - **List View:** Compact grouped list with configurable property badges and quick-preview.
- **Reusable Views:** A single collection can be opened as a standalone tab or embedded inside a note or canvas.

---

## 6. Sync UX, Version History & Portability

- **Visible Sync Status:** Persistent status pill in the bottom bar showing `Offline (Local Only)`, `Synced`, `Syncing (N deltas / X MB)`, or `Action Needed (Conflict)`.
- **Device Management:** View linked devices, last-seen timestamps, and revoke compromised devices.
- **Version History Timeline:** Per-note and per-canvas history drawer powered by Loro snapshots; view visual diffs and restore full document or copy older sections.
- **Conflict Resolver:** Side-by-side diff view for any conflict copies with "Keep Local", "Keep Remote", or "Manual Merge" actions.
- **Import / Export & Backup:**
  - **Obsidian Vault Importer:** Zero-conversion open of existing Obsidian vaults (preserves `.md`, wikilinks, tags, frontmatter, and `.canvas`).
  - **Backup / Snapshot Export:** One-click `.zip` / `.tar.zst` full vault archive (pure Markdown + attachments + `.canvas` JSON) independent of sync.

---

## 7. Mobile Scope (v1 Parity Rules)

Mobile (Android & iOS via Tauri v2) shares the exact same Rust core, SQLite index, Loro CRDT engine, and E2EE sync engine:
- **Full Parity:** Reading, Markdown/Block editing, quick capture, daily notes, full-text search, backlinks, tags, properties, and background/foreground sync.
- **Adapted UX:** Bottom navigation bar, mobile-optimized formatting toolbar above the keyboard, swipe gestures, and touch-friendly Canvas pan/zoom/card-reading (with lightweight card creation; complex multi-select layout editing prioritized for desktop/tablet).

---

## 8. Explicitly Deferred (Post-v1)

To keep v1 fast, reliable, and focused:
- Real-time multi-user team collaboration & RBAC permissions.
- Public web publishing / static site hosting.
- Third-party plugin marketplace & sandboxed plugin API (planned for Phase 4).
- Built-in AI assistant / RAG chat (planned for Phase 5 as an optional local/BYO-key module).
