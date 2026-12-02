# Loreweft — local first personal knowledge app

## Product idea

Build a personal knowledge and note-taking app that combines Obsidian’s fast, portable knowledge base with AFFiNE’s rich documents, spatial canvas, and structured planning. It should work completely offline, keep a complete usable copy on each device, and sync those copies when a connection is available.

**Product promise:** capture and connect ideas as files you can keep, then view the same knowledge as notes, linked pages, collections, or a canvas.

## What to learn from each app

| Obsidian strengths | AFFiNE strengths |
| --- | --- |
| Notes stored as local Markdown files in folders | A block editor for structured pages |
| Wikilinks, backlinks, tags, properties, graph, and search | A doc can be read as a page or arranged on an edgeless canvas |
| Canvas for arranging and linking notes and other files | Databases/collections for filtering pages and changing views |
| Daily notes, templates, keyboard workflows, and a large plugin ecosystem | Offline editing, cross-device apps, and optional cloud sync |

These are not mutually exclusive: both products have local/offline workflows and canvas features. The opportunity is to make the two ways of working feel like one coherent personal system, with trustworthy local data and sync built in.

Sources: [Obsidian core plugins](https://obsidian.md/help/plugins), [Obsidian storage](https://obsidian.md/help/data-storage), [Obsidian Canvas](https://obsidian.md/help/Plugins/Canvas), [Obsidian sync options](https://obsidian.md/help/Getting%20started/Sync%20your%20notes%20across%20devices), [AFFiNE page mode](https://docs.affine.pro/core-concepts/elements-of-affine/page-mode), [AFFiNE docs and collections](https://docs.affine.pro/core-concepts/elements-of-affine/docs), [AFFiNE offline app](https://affine.pro/download).

## Product principles

1. **Local is complete.** Create, edit, search, link, and use canvases without an account or network.
2. **Sync is optional and dependable.** Every device keeps a working local copy. Sync resumes after reconnecting and explains its status.
3. **Users can leave with their data.** Notes, attachments, and canvas layouts have documented export formats; avoid making the cloud database the only copy.
4. **The same knowledge appears in different views.** A note can be linked, included in a collection, and placed on a canvas without duplicating its content.
5. **Conflicts are recoverable.** Preserve both sides of conflicting edits and provide version history and a clear resolution path.
6. **Personal use comes first.** Sharing and real-time collaboration can follow after single-user sync is solid.

## Suggested first release

### Core notes and knowledge graph

- Local workspace with folders and Markdown notes.
- Fast editor with headings, lists, code, images, and attachments.
- Wikilinks, backlinks, tags, frontmatter/properties, and note preview.
- Quick capture, daily notes, templates, keyboard shortcuts, and full-text search.
- Local graph view and note outline.

### Visual and structured work

- Infinite canvas that can place notes, text cards, images, PDFs, and links.
- Canvas cards reference source notes, so editing the source updates the card.
- Collections that filter and display notes as a table, list, or board using properties.
- Start with basic shared blocks and avoid promising that every block works identically in every view.

### Local-first sync and safety

- Offline-first on each device; the app remains fully usable while sync is unavailable.
- Optional account or self-hosted sync service, with end-to-end encryption as a design requirement.
- Sync status, resumable attachment transfers, device management, and version history.
- Detect concurrent edits and preserve recoverable copies rather than silently overwriting data.
- Export/import for Markdown, attachments, and canvas data; test round-tripping before adding more formats.

## Data and sync direction

Use portable files as the durable user-owned layer: Markdown for text notes, ordinary files for attachments, and a documented JSON format for canvas layout. Give notes stable IDs so links and canvas references survive renames. Treat search indexes, graph edges, and collection results as local derived data that can be rebuilt.

Rich page blocks and databases may need structured metadata beyond Markdown. Keep that metadata in documented sidecar files or a documented open format, and make export behavior explicit. This is the main product decision to settle before implementation: pure Markdown is easy to inspect and move, while richer blocks need a richer representation.

For sync, each device should edit its own local replica and exchange changes when online. Use a merge strategy suited to the data type: collaborative text needs operation-aware merging, while attachments can sync as immutable blobs and metadata changes can be merged by field. Keep deletion markers and history long enough to recover from stale devices. Do not equate sync with backup; provide a separate backup/export path.

## Build order

1. **Desktop foundation:** local workspace, Markdown editor, files/attachments, links/backlinks, search, properties, import/export.
2. **Visual layer:** canvas with references to notes and files; graph view.
3. **Cross-device reliability:** sync engine, encryption, conflict handling, history, and mobile capture/review.
4. **Structured workflows:** collections, board/table views, tasks, and richer shared blocks.
5. **Extensibility:** plugin/API model, themes, integrations, and optional collaboration or AI.

Avoid launching with an unbounded promise of “all features from both apps.” A focused first release should prove the local workspace, references, canvas, and sync are excellent before expanding into plugin parity or team collaboration.

## Key open decision

Choose the first target platform before selecting the editor and sync implementation. A practical default is desktop first, then mobile capture and review, with the data model designed for cross-device sync from day one.
