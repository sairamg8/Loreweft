import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { THEME_OPTIONS, useVaultStore } from "../store/useVaultStore";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenSync: () => void;
  onOpenSettings: () => void;
}

export function CommandPalette({ open, onClose, onOpenSync, onOpenSettings }: CommandPaletteProps) {
  const {
    workspaces,
    activeWorkspaceId,
    notes,
    switchWorkspace,
    setActiveNote,
    setMode,
    setTheme,
    openDailyNote,
    openTomorrowNote,
    createNote,
  } = useVaultStore();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const q = query.trim().toLowerCase();
  const liveNotes = notes.filter((n) => !n.trashedAt);
  const items = [
    ...liveNotes
      .map((n) => {
        const inTitle = n.title.toLowerCase().includes(q);
        const inTags = n.tags.some((t) => t.toLowerCase().includes(q));
        const bodyIdx = q ? n.body.toLowerCase().indexOf(q) : -1;
        if (q && !inTitle && !inTags && bodyIdx === -1 && !n.folder.toLowerCase().includes(q)) {
          return null;
        }
        let sub = `${n.folder} · ${n.status}`;
        if (q && !inTitle && bodyIdx !== -1) {
          const start = Math.max(0, bodyIdx - 20);
          sub = `…${n.body.slice(start, start + 56).replace(/\n/g, " ")}…`;
        }
        return {
          id: `note-${n.id}`,
          label: n.title,
          sub,
          run: () => setActiveNote(n.id, true),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null),
    ...[
      { id: "cmd-daily", label: "Open Today's Daily Note", sub: "Command · ⌘D (auto carry-forward)", run: () => openDailyNote() },
      { id: "cmd-tomorrow", label: "Plan Tomorrow's Daily Note", sub: "Command · Schedule ahead", run: () => openTomorrowNote() },
      { id: "cmd-new", label: "Create New Note", sub: "Command", run: () => createNote("Projects", "Untitled Note") },
      { id: "cmd-files", label: "Open Files & Attachment Manager", sub: "View · Upload / Orphans", run: () => setMode("attachments") },
      { id: "cmd-settings", label: "Open Global Settings (Delete Demo Data)", sub: "Settings · ⌘,", run: () => onOpenSettings() },
      { id: "cmd-sync", label: "Google Drive E2EE Sync & Backups", sub: "Sync Settings", run: () => onOpenSync() },
      { id: "cmd-canvas", label: "Switch to Infinite Canvas", sub: "View", run: () => setMode("canvas") },
      { id: "cmd-col", label: "Switch to Collections (Table / Kanban)", sub: "View", run: () => setMode("collections") },
      { id: "cmd-graph", label: "Switch to Knowledge Graph", sub: "View", run: () => setMode("graph") },
      ...workspaces
        .filter((w) => w.id !== activeWorkspaceId)
        .map((w) => ({
          id: `ws-${w.id}`,
          label: `Switch Workspace: ${w.icon} ${w.name}`,
          sub: w.storageKind === "local-folder" ? "Local Folder Vault" : "Browser Workspace",
          run: () => void switchWorkspace(w.id),
        })),
      ...THEME_OPTIONS.map((t) => ({
        id: `theme-${t.id}`,
        label: `Theme: ${t.label}`,
        sub: t.desc,
        run: () => setTheme(t.id),
      })),
    ].filter((item) => !q || item.label.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q)),
  ];

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-pal-idx="${selectedIndex}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [selectedIndex, open]);

  if (!open) return null;

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].run();
      onClose();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        background: "rgba(0, 0, 0, 0.45)",
        backdropFilter: "blur(3px)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: 84,
        paddingLeft: 16,
        paddingRight: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 540,
          borderRadius: 14,
          border: "1px solid var(--border-subtle)",
          background: "var(--bg-elevated)",
          boxShadow: "var(--shadow-lg)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "11px 14px",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <Search size={15} style={{ color: "var(--text-muted)" }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search note titles, body text, tags, themes, or commands..."
            style={{
              flex: 1,
              border: "none",
              background: "transparent",
              fontSize: 14,
              outline: "none",
            }}
          />
          <kbd style={{ fontSize: 10, padding: "2px 6px", borderRadius: 5, border: "1px solid var(--border-subtle)", color: "var(--text-muted)" }}>
            ESC
          </kbd>
        </div>

        <div ref={listRef} style={{ maxHeight: 320, overflowY: "auto", padding: 6, display: "grid", gap: 2 }}>
          {items.length === 0 ? (
            <div style={{ padding: "14px 12px", fontSize: 12.5, color: "var(--text-muted)" }}>
              No results for “{query}”
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                data-pal-idx={idx}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => {
                  item.run();
                  onClose();
                }}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "none",
                  background: idx === selectedIndex ? "var(--bg-surface-hover)" : "transparent",
                  cursor: "pointer",
                  textAlign: "left",
                  fontSize: 13,
                }}
              >
                <span style={{ fontWeight: 500, whiteSpace: "nowrap" }}>{item.label}</span>
                <span style={{ fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {item.sub}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
