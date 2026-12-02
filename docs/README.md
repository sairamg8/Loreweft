# Loreweft — Offline-First Personal Knowledge Workspace

**Status:** Architecture & Specification Complete — Ready for Phase 0 (`M0`) Bootstrap  
**Stack:** Tauri v2 (Rust Core + React/TypeScript UI) · Loro CRDT · SQLite + FTS5 · Self-Hostable E2EE Sync Server  
**Targets:** Linux, macOS, Windows, Android, iOS

---

## What is Loreweft?

**Loreweft** is an offline-first, local-first personal knowledge workspace that fuses **Obsidian's portable Markdown vault and knowledge graph** with **AFFiNE's rich block editor, infinite spatial canvas, and structured collections** — backed by a native Rust core and optional, zero-knowledge end-to-end encrypted (E2EE) sync.

Every device holds a complete, durable local copy of the vault. Notes remain readable `.md` files on disk, while a native Rust CRDT engine (`Loro`) and rebuildable `SQLite + FTS5` index power instant search, live canvas note references, structured table/board views, version history, and conflict-free cross-device sync.

---

## Non-Negotiable Engineering Principles

1. **Local is complete:** Full editing, search, linking, canvas, and collection workflows work offline with zero account required.
2. **Portable user-owned files:** Notes live as standard `.md` files with YAML frontmatter; attachments are ordinary files; canvases use **JSON Canvas 1.0** with stable ID extensions.
3. **Single source of truth across views:** A note can be edited in Page Mode, Source Mode, a Table/Board Collection, or embedded on an Infinite Canvas without duplicating content.
4. **Zero-knowledge E2EE sync:** Optional self-hostable (or hosted) sync server stores only `XChaCha20-Poly1305` ciphertext and BLAKE3-verified chunks.
5. **Never silently lose work:** Atomic disk writes, CRDT merging, recoverable conflict copies, Loro version history, and standalone vault backups.

---

## Documentation Index

| Document | Purpose |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | System topology, monorepo layout, hybrid Markdown/SQLite/Loro storage spec, SQLite schema, E2EE sync protocol, and performance budgets. |
| [PRODUCT_SPEC.md](PRODUCT_SPEC.md) | Concrete feature & UX implementation spec (Dual-mode editor, knowledge graph, infinite canvas, collections, sync UX, mobile parity). |
| [ROADMAP.md](ROADMAP.md) | Milestone-driven engineering plan (`M0`–`M12`) with crate/package scopes, deliverables, and exit criteria. |
| [PRODUCT_BRIEF.md](PRODUCT_BRIEF.md) | Product positioning and Obsidian vs. AFFiNE differentiation matrix. |
| [NAME_MEANING.md](NAME_MEANING.md) | Origin and meaning of the name *Loreweft*. |
