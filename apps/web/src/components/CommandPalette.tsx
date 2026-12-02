import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { THEME_OPTIONS, useVaultStore } from "../store/useVaultStore";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const { notes, setActiveNote, setMode, setTheme, openDailyNote, createNote } = useVaultStore();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const items = [
    ...notes.map((n) => ({
      id: `note-${n.id}`,
      label: n.title,
      sub: `${n.folder} · ${n.status}`,
      run: () => setActiveNote(n.id, true),
    })),
    { id: "cmd-daily", label: "Open Today's Daily Note", sub: "Command · ⌘D", run: () => openDailyNote() },
    { id: "cmd-new", label: "Create New Note", sub: "Command", run: () => createNote("Projects", "Untitled Note") },
    { id: "cmd-canvas", label: "Switch to Infinite Canvas", sub: "View", run: () => setMode("canvas") },
    { id: "cmd-col", label: "Switch to Collections (Table / Kanban)", sub: "View", run: () => setMode("collections") },
    { id: "cmd-graph", label: "Switch to Knowledge Graph", sub: "View", run: () => setMode("graph") },
    ...THEME_OPTIONS.map((t) => ({
      id: `theme-${t.id}`,
      label: `Theme: ${t.label}`,
      sub: t.desc,
      run: () => setTheme(t.id),
    })),
  ].filter((item) => !q || item.label.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q));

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
            placeholder="Jump to note, theme, or command..."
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

        <div style={{ maxHeight: 320, overflowY: "auto", padding: 6, display: "grid", gap: 2 }}>
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                item.run();
                onClose();
              }}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "9px 12px",
                borderRadius: 8,
                border: "none",
                background: "transparent",
                cursor: "pointer",
                textAlign: "left",
                fontSize: 13,
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-surface-hover)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span style={{ fontWeight: 500 }}>{item.label}</span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{item.sub}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
