# Loreweft — product specification (concept draft)

## Vision

Give one person a trusted knowledge workspace combining file-friendly notes and connected thinking with rich documents and spatial planning. It should be useful without a network, preserve user ownership of data, and synchronize the same workspace across platforms.

## Target user and core job

**Target user:** a person who wants to capture ideas, build a connected personal knowledge base, write longer notes, plan visually, and move between devices.

**Core job:** “Let me take notes anywhere, even offline, and have the same personal workspace on my other devices when they reconnect.”

## Product areas

### Notes and knowledge

- Markdown-friendly editor plus richer blocks where useful.
- Folders, tags, typed properties, wikilinks, backlinks, unlinked mentions, and previews.
- Fast local search, quick switcher, daily notes, and templates.
- Images, documents, audio, and other attachments stored with the workspace.
- Graph navigation and note outline.

### Documents and visual thinking

- Comfortable linear page mode for reading and writing.
- Infinite canvas for arranging and connecting notes, cards, and attachments.
- Canvas references point to source notes so content is not duplicated.
- Shared blocks work in pages and canvases where the representation makes sense.

### Structured organization

- Collections based on note properties and filters.
- Table, list, and board views as a useful starting set.
- Views organize existing notes instead of creating copies.

### Local-first, cross-platform sync

- Core functionality remains available on each device while offline.
- Every platform stores a persistent local workspace and can make local edits.
- Sync resumes after network interruptions and handles large attachments reliably.
- Clear per-workspace status, last-sync details, and device list.
- Concurrent changes merge where safe; other collisions retain both versions for review.
- Version history and separate export/backup workflows support recovery.
- Design for desktop and mobile first; decide whether web is a launch platform.

## Data ownership and portability

A reasonable starting direction is Markdown for text notes, ordinary files for attachments, stable IDs for references, and a documented open format for canvas layout. Search and graph indexes can be rebuilt locally.

Rich blocks and collections may need metadata beyond Markdown. Decide how to preserve it in documented sidecars or another open, exportable format. Do not promise Markdown export captures every spatial or structured feature unless round-trip behavior proves it.

## Privacy and trust

- Offline note taking must not require signing in.
- Sync is user-controlled and its state is visible.
- Evaluate end-to-end encryption as a core sync requirement before choosing a hosted sync design.
- Show where data is stored and whether changes are pending sync.
- Provide export, backup, and restore workflows.

## First meaningful release

- Cross-platform local workspaces.
- Notes, attachments, links/backlinks, tags, properties, and search.
- Daily notes and templates.
- Canvas with note references.
- Basic collections with structured views.
- Cross-device sync, interrupted-sync recovery, version history, and conflict safety.
- Import/export and a clear backup path.

Defer plugin ecosystem parity, team collaboration, public publishing, advanced AI, and elaborate automation until local use and sync are dependable.

## Success criteria

- Create and search notes with no network and no account.
- Local work survives app and device restarts.
- An offline edit appears on another device after reconnection.
- Interrupted transfers resume without corrupting notes or attachments.
- Simultaneous edits never silently erase either side.
- Workspace exports are understandable and recoverable.
- Renaming a note does not break stable references or canvas cards.

## Decisions before implementation

1. First-class launch platforms: Windows, macOS, Linux, iOS, Android, and/or web.
2. Canonical note representation: Markdown with open sidecars, or a richer documented model with Markdown export.
3. Sync transport: hosted, self-hosted, peer-to-peer, or multiple options.
4. Encryption and account model.
5. Mobile editing and canvas scope for the first release.
