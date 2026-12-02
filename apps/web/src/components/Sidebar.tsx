import {
  Calendar,
  Cloud,
  CloudOff,
  Folder,
  GitFork,
  LayoutGrid,
  Plus,
  Settings2,
} from "lucide-react";
import { formatRelativeTime } from "../lib/markdown";
import { useVaultStore } from "../store/useVaultStore";

interface SidebarProps {
  onOpenSync: () => void;
}

export function Sidebar({ onOpenSync }: SidebarProps) {
  const {
    notes,
    activeNoteId,
    activeMode,
    activeTagFilter,
    sync,
    setActiveNote,
    setMode,
    setTagFilter,
    createNote,
    openDailyNote,
    setOffline,
    setSidebarOpen,
  } = useVaultStore();

  const closeOnMobile = () => {
    if (window.innerWidth <= 900) setSidebarOpen(false);
  };

  const filteredNotes = activeTagFilter
    ? notes.filter((n) => n.tags.includes(activeTagFilter))
    : notes;

  const folders = filteredNotes.reduce<Record<string, typeof notes>>((acc, note) => {
    if (!acc[note.folder]) acc[note.folder] = [];
    acc[note.folder].push(note);
    return acc;
  }, {});

  const allTags = Array.from(new Set(notes.flatMap((n) => n.tags))).sort();

  const syncDotColor =
    sync.status === "offline" || sync.status === "error"
      ? "var(--status-warn)"
      : sync.status === "syncing"
      ? "var(--accent)"
      : sync.status === "synced"
      ? "var(--status-ok)"
      : "var(--status-info)";

  const syncTitle = sync.offline
    ? "Offline (Local Only)"
    : sync.status === "syncing"
    ? "Encrypting → Drive..."
    : sync.status === "synced"
    ? "Drive E2EE Synced"
    : sync.status === "error"
    ? "Sync Error"
    : "Local Vault Only";

  const syncSubtitle = sync.offline
    ? `${sync.pendingDeltas} delta(s) queued`
    : sync.lastSyncedAt
    ? `AES-GCM · ${formatRelativeTime(sync.lastSyncedAt)}`
    : "Configure Drive E2EE";

  return (
    <aside className="sidebar">
      {/* Vault Header */}
      <div
        style={{
          padding: "12px 14px",
          borderBottom: "1px solid var(--border-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Personal Lore</div>
          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
            Offline Vault · {notes.length} notes
          </div>
        </div>
        <button
          className="icon-btn bordered"
          onClick={() => {
            createNote("Projects", "Untitled Note");
            closeOnMobile();
          }}
          title="New Note"
        >
          <Plus size={14} />
        </button>
      </div>

      {/* Quick Shortcuts */}
      <div style={{ padding: "8px", borderBottom: "1px solid var(--border-subtle)", display: "grid", gap: 2 }}>
        <button
          className="icon-btn"
          style={{ justifyContent: "space-between", width: "100%", fontSize: 12 }}
          onClick={() => {
            openDailyNote();
            closeOnMobile();
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Calendar size={14} /> Daily Note
          </span>
          <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
            ⌘D
          </span>
        </button>
        <button
          className={`icon-btn ${activeMode === "canvas" ? "active" : ""}`}
          style={{ justifyContent: "flex-start", width: "100%", fontSize: 12 }}
          onClick={() => {
            setMode("canvas");
            closeOnMobile();
          }}
        >
          <LayoutGrid size={14} /> Architecture.canvas
        </button>
        <button
          className={`icon-btn ${activeMode === "collections" ? "active" : ""}`}
          style={{ justifyContent: "flex-start", width: "100%", fontSize: 12 }}
          onClick={() => {
            setMode("collections");
            closeOnMobile();
          }}
        >
          <GitFork size={14} /> Roadmap Collection
        </button>
      </div>

      {/* Vault Tree & Tags */}
      <div style={{ flex: 1, overflowY: "auto", padding: "10px 8px" }}>
        <div
          style={{
            padding: "0 8px 6px",
            fontSize: 11,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "var(--text-muted)",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>Vault Files</span>
          {activeTagFilter && (
            <button
              onClick={() => setTagFilter(null)}
              style={{
                background: "none",
                border: "none",
                color: "var(--link)",
                cursor: "pointer",
                fontSize: 10,
              }}
            >
              Clear #{activeTagFilter}
            </button>
          )}
        </div>

        {Object.entries(folders).map(([folder, folderNotes]) => (
          <div key={folder} style={{ marginBottom: 10 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "4px 8px",
                fontSize: 11,
                fontWeight: 500,
                color: "var(--text-secondary)",
              }}
            >
              <Folder size={12} />
              <span>{folder}</span>
            </div>
            <div style={{ paddingLeft: 10, display: "grid", gap: 2 }}>
              {folderNotes.map((n) => {
                const isActive =
                  n.id === activeNoteId && (activeMode === "page" || activeMode === "source");
                return (
                  <button
                    key={n.id}
                    onClick={() => {
                      setActiveNote(n.id, activeMode !== "source");
                      closeOnMobile();
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "6px 9px",
                      borderRadius: 7,
                      border: `1px solid ${isActive ? "var(--border-subtle)" : "transparent"}`,
                      background: isActive ? "var(--bg-surface)" : "transparent",
                      color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                      fontWeight: isActive ? 500 : 400,
                      fontSize: 12.5,
                      cursor: "pointer",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {n.title}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Tags */}
        <div
          style={{
            padding: "10px 8px 6px",
            fontSize: 11,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "var(--text-muted)",
          }}
        >
          Tags
        </div>
        <div style={{ padding: "0 8px", display: "flex", flexWrap: "wrap", gap: 5 }}>
          {allTags.map((tag) => {
            const active = activeTagFilter === tag;
            return (
              <button
                key={tag}
                onClick={() => setTagFilter(active ? null : tag)}
                style={{
                  padding: "2px 8px",
                  borderRadius: 999,
                  border: `1px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                  background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* Honest Google Drive E2EE Sync Footer */}
      <div
        style={{
          padding: "10px 12px",
          borderTop: "1px solid var(--border-subtle)",
          background: "var(--bg-surface)",
          fontSize: 12,
          display: "grid",
          gap: 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
          <button
            onClick={onOpenSync}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              minWidth: 0,
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: syncDotColor,
                flexShrink: 0,
              }}
            />
            <span style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {syncTitle}
            </span>
          </button>
          <button
            className="icon-btn"
            style={{ height: 24, padding: "0 6px" }}
            onClick={onOpenSync}
            title="Configure Google Drive E2EE Sync & Backups"
          >
            <Settings2 size={13} />
          </button>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 11,
            color: "var(--text-muted)",
          }}
        >
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {syncSubtitle}
          </span>
          <label style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer", flexShrink: 0 }}>
            <input
              type="checkbox"
              checked={sync.offline}
              onChange={(e) => setOffline(e.target.checked)}
              style={{ accentColor: "var(--status-warn)" }}
            />
            {sync.offline ? <CloudOff size={11} /> : <Cloud size={11} />}
            <span>Offline</span>
          </label>
        </div>
      </div>
    </aside>
  );
}
