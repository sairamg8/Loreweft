import { useState } from "react";
import {
  Calendar,
  Cloud,
  CloudOff,
  Folder,
  FolderOpen,
  GitFork,
  LayoutGrid,
  Paperclip,
  Plus,
  RotateCcw,
  Settings2,
  Star,
  Trash2,
} from "lucide-react";
import { formatRelativeTime } from "../lib/markdown";
import { isDesktopRuntime } from "../lib/nativeVault";
import { useVaultStore } from "../store/useVaultStore";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

interface SidebarProps {
  onOpenSync: () => void;
}

export function Sidebar({ onOpenSync }: SidebarProps) {
  const {
    notes,
    attachments,
    activeNoteId,
    activeMode,
    activeTagFilter,
    sync,
    diskVaultPath,
    canvasBoards,
    activeCanvasBoardId,
    setActiveNote,
    setMode,
    setTagFilter,
    createNote,
    openDailyNote,
    openLocalVault,
    restoreTrashedNote,
    permanentlyDeleteNote,
    setOffline,
    setSidebarOpen,
  } = useVaultStore();

  const [trashExpanded, setTrashExpanded] = useState(false);

  const desktopMode = isDesktopRuntime();
  const activeBoardName =
    canvasBoards.find((b) => b.id === activeCanvasBoardId)?.name ?? "Main Canvas";
  const vaultFolderName = diskVaultPath
    ? diskVaultPath.split(/[\\/]/).filter(Boolean).pop() ?? diskVaultPath
    : "Open Local Vault";

  const closeOnMobile = () => {
    if (window.innerWidth <= 900) setSidebarOpen(false);
  };

  const liveNotes = notes.filter((n) => !n.trashedAt);
  const trashedNotes = notes.filter((n) => Boolean(n.trashedAt));
  const favoriteNotes = liveNotes.filter((n) => n.favorite);

  const filteredNotes = activeTagFilter
    ? liveNotes.filter((n) => n.tags.includes(activeTagFilter))
    : liveNotes;

  const folders = filteredNotes.reduce<Record<string, typeof notes>>((acc, note) => {
    if (!acc[note.folder]) acc[note.folder] = [];
    acc[note.folder].push(note);
    return acc;
  }, {});

  const allTags = Array.from(new Set(liveNotes.flatMap((n) => n.tags))).sort();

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
      {/* Workspace Switcher & New Note Header */}
      <div
        style={{
          padding: "8px 10px",
          borderBottom: "1px solid var(--border-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        }}
      >
        <WorkspaceSwitcher onSwitched={closeOnMobile} />
        <button
          className="icon-btn bordered"
          onClick={() => {
            createNote("Projects", "Untitled Note");
            closeOnMobile();
          }}
          title="New Note"
          style={{ flexShrink: 0 }}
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
          <LayoutGrid size={14} /> {activeBoardName}.canvas
        </button>
        <button
          className={`icon-btn ${activeMode === "collections" ? "active" : ""}`}
          style={{ justifyContent: "flex-start", width: "100%", fontSize: 12 }}
          onClick={() => {
            setMode("collections");
            closeOnMobile();
          }}
        >
          <GitFork size={14} /> Collections
        </button>
        <button
          className={`icon-btn ${activeMode === "attachments" ? "active" : ""}`}
          style={{ justifyContent: "space-between", width: "100%", fontSize: 12 }}
          onClick={() => {
            setMode("attachments");
            closeOnMobile();
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Paperclip size={14} /> Files &amp; Media
          </span>
          {attachments.length > 0 && (
            <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
              {attachments.length}
            </span>
          )}
        </button>
      </div>

      {/* Vault Tree, Favorites, Tags & Trash */}
      <div style={{ flex: 1, overflowY: "auto", padding: "10px 8px" }}>
        {favoriteNotes.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div
              style={{
                padding: "0 8px 6px",
                fontSize: 11,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--status-warn)",
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Star size={11} fill="currentColor" />
              <span>Favorites</span>
            </div>
            <div style={{ display: "grid", gap: 2 }}>
              {favoriteNotes.map((n) => {
                const isActive = n.id === activeNoteId && activeMode === "page";
                return (
                  <button
                    key={`fav-${n.id}`}
                    onClick={() => {
                      setActiveNote(n.id, true);
                      closeOnMobile();
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "5px 9px",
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
                    {n.icon ? `${n.icon} ` : ""}{n.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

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
                justifyContent: "space-between",
                padding: "4px 8px",
                fontSize: 11,
                fontWeight: 500,
                color: "var(--text-secondary)",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Folder size={12} />
                <span>{folder}</span>
              </span>
              <button
                onClick={() => createNote(folder, "Untitled Note")}
                title={`New note in ${folder}`}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 0, display: "inline-flex" }}
              >
                <Plus size={12} />
              </button>
            </div>
            <div style={{ paddingLeft: 10, display: "grid", gap: 2 }}>
              {folderNotes.map((n) => {
                const isActive = n.id === activeNoteId && activeMode === "page";
                return (
                  <button
                    key={n.id}
                    onClick={() => {
                      setActiveNote(n.id, true);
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
                    {n.icon ? `${n.icon} ` : ""}{n.title}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Trash & Recovery Drawer (W11) */}
        {trashedNotes.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <button
              onClick={() => setTrashExpanded((v) => !v)}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "5px 8px",
                background: "none",
                border: "none",
                fontSize: 11,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--text-muted)",
                cursor: "pointer",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <Trash2 size={11} /> Trash ({trashedNotes.length})
              </span>
              <span>{trashExpanded ? "▾" : "▸"}</span>
            </button>
            {trashExpanded && (
              <div style={{ display: "grid", gap: 4, padding: "4px 6px" }}>
                {trashedNotes.map((tn) => (
                  <div
                    key={tn.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 4,
                      padding: "5px 7px",
                      borderRadius: 6,
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                      fontSize: 11.5,
                    }}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-muted)" }}>
                      {tn.title}
                    </span>
                    <span style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                      <button
                        onClick={() => restoreTrashedNote(tn.id)}
                        title="Restore note"
                        style={{ background: "none", border: "none", color: "var(--status-ok)", cursor: "pointer", padding: 0 }}
                      >
                        <RotateCcw size={12} />
                      </button>
                      <button
                        onClick={() => permanentlyDeleteNote(tn.id)}
                        title="Delete permanently"
                        style={{ background: "none", border: "none", color: "var(--status-warn)", cursor: "pointer", padding: 0 }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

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

      {/* Desktop Local Vault Picker (Tauri v2 only) */}
      {desktopMode && (
        <div
          style={{
            padding: "8px 12px",
            borderTop: "1px solid var(--border-subtle)",
            background: "var(--bg-sidebar)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            fontSize: 11.5,
          }}
        >
          <span
            title={diskVaultPath ?? "Select a local Markdown vault folder"}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
              color: "var(--text-secondary)",
              fontFamily: "var(--font-mono)",
            }}
          >
            <FolderOpen size={13} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {vaultFolderName}
            </span>
          </span>
          <button
            className="icon-btn bordered"
            style={{ height: 24, padding: "0 8px", fontSize: 11 }}
            onClick={() => void openLocalVault()}
            title="Switch or open local Markdown vault folder"
          >
            Switch
          </button>
        </div>
      )}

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
