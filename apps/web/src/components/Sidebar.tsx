import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Folder,
  FolderMinus,
  FolderOpen,
  FolderPlus,
  GitFork,
  LayoutGrid,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  Star,
  Trash2,
} from "lucide-react";
import { getDailyTaskSummary } from "../lib/dailyTasks";
import { formatRelativeTime } from "../lib/markdown";
import { isAndroidTauriRuntime, isDesktopRuntime } from "../lib/nativeVault";
import { MAX_FOLDER_DEPTH, useVaultStore } from "../store/useVaultStore";
import type { VaultNote } from "../types/vault";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

interface SidebarProps {
  onOpenSync: () => void;
}

interface FolderTreeNode {
  name: string;
  path: string;
  depth: number;
  children: FolderTreeNode[];
  notes: VaultNote[];
}

function buildFolderTree(folderPaths: string[], liveNotes: VaultNote[]): FolderTreeNode[] {
  const allPaths = new Set<string>();
  const addWithAncestors = (raw: string) => {
    const clean = raw.split("/").filter(Boolean);
    let acc = "";
    for (const seg of clean) {
      acc = acc ? `${acc}/${seg}` : seg;
      allPaths.add(acc);
    }
  };

  for (const f of folderPaths) addWithAncestors(f);
  for (const n of liveNotes) addWithAncestors(n.folder || "Inbox");

  const nodeMap = new Map<string, FolderTreeNode>();
  const roots: FolderTreeNode[] = [];

  const sortedPaths = Array.from(allPaths).sort((a, b) => a.localeCompare(b));
  for (const path of sortedPaths) {
    const parts = path.split("/");
    const name = parts[parts.length - 1];
    const node: FolderTreeNode = {
      name,
      path,
      depth: parts.length - 1,
      children: [],
      notes: [],
    };
    nodeMap.set(path, node);
    if (parts.length === 1) {
      roots.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join("/");
      const parent = nodeMap.get(parentPath);
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
  }

  for (const note of liveNotes) {
    const target = nodeMap.get(note.folder || "Inbox");
    if (target) target.notes.push(note);
  }

  return roots;
}

export function Sidebar({ onOpenSync }: SidebarProps) {
  const {
    notes,
    folders,
    attachments,
    activeNoteId,
    activeMode,
    activeTagFilter,
    activeWorkspaceId,
    sync,
    diskVaultPath,
    canvasBoards,
    activeCanvasBoardId,
    setActiveNote,
    setMode,
    setTagFilter,
    createNote,
    openDailyNote,
    openTomorrowNote,
    createFolder,
    renameFolder,
    deleteFolder,
    moveNoteToFolder,
    openLocalVault,
    restoreTrashedNote,
    permanentlyDeleteNote,
    setOffline,
    setSidebarOpen,
  } = useVaultStore();

  const [trashExpanded, setTrashExpanded] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(258);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    Projects: true,
    Knowledge: true,
    Daily: true,
    Inbox: true,
  });
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [folderDialog, setFolderDialog] = useState<
    | { mode: "create"; parentPath: string }
    | { mode: "rename"; folderPath: string }
    | { mode: "delete"; folderPath: string }
    | null
  >(null);
  const [folderNameInput, setFolderNameInput] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);
  const resizingRef = useRef(false);

  const desktopMode = isDesktopRuntime() && !isAndroidTauriRuntime();
  const activeBoardName =
    canvasBoards.find((b) => b.id === activeCanvasBoardId)?.name ?? "Main Canvas";
  const vaultFolderName = diskVaultPath
    ? diskVaultPath.split(/[\\/]/).filter(Boolean).pop() ?? diskVaultPath
    : "Open Local Vault";

  const closeOnMobile = () => {
    if (window.innerWidth <= 900) setSidebarOpen(false);
  };

  const liveNotes = useMemo(() => notes.filter((n) => !n.trashedAt), [notes]);
  const trashedNotes = useMemo(() => notes.filter((n) => Boolean(n.trashedAt)), [notes]);
  const favoriteNotes = useMemo(() => liveNotes.filter((n) => n.favorite), [liveNotes]);

  const filteredNotes = useMemo(
    () => (activeTagFilter ? liveNotes.filter((n) => n.tags.includes(activeTagFilter)) : liveNotes),
    [liveNotes, activeTagFilter]
  );

  const folderTree = useMemo(
    () => buildFolderTree(activeTagFilter ? [] : folders, filteredNotes),
    [folders, filteredNotes, activeTagFilter]
  );

  const allTags = useMemo(
    () => Array.from(new Set(liveNotes.flatMap((n) => n.tags))).sort(),
    [liveNotes]
  );

  // Live Daily Carry-Forward & Urgency summary for the tiny Sidebar notification bubble
  const dailySummary = useMemo(() => getDailyTaskSummary(notes), [notes]);

  // Auto-expand ancestor folders whenever active note changes
  useEffect(() => {
    const active = liveNotes.find((n) => n.id === activeNoteId);
    if (!active?.folder) return;
    const parts = active.folder.split("/").filter(Boolean);
    setExpandedFolders((prev) => {
      const next = { ...prev };
      let acc = "";
      let changed = false;
      for (const p of parts) {
        acc = acc ? `${acc}/${p}` : p;
        if (!next[acc]) {
          next[acc] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeNoteId, activeWorkspaceId, liveNotes]);

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const collapseAllFolders = () => {
    setExpandedFolders({});
  };

  const openCreateFolderDialog = (parentPath = "") => {
    setFolderNameInput("");
    setFolderError(null);
    setFolderDialog({ mode: "create", parentPath });
  };

  const openRenameFolderDialog = (folderPath: string) => {
    const leaf = folderPath.split("/").pop() ?? folderPath;
    setFolderNameInput(leaf);
    setFolderError(null);
    setFolderDialog({ mode: "rename", folderPath });
  };

  const submitFolderDialog = async () => {
    if (!folderDialog) return;
    const trimmed = folderNameInput.trim();
    if (!trimmed) {
      setFolderError("Folder name cannot be empty.");
      return;
    }

    if (folderDialog.mode === "create") {
      const fullPath = folderDialog.parentPath
        ? `${folderDialog.parentPath}/${trimmed}`
        : trimmed;
      const res = await createFolder(fullPath);
      if (!res.ok) {
        setFolderError(res.message ?? "Could not create folder.");
        return;
      }
      setExpandedFolders((prev) => ({
        ...prev,
        ...(folderDialog.parentPath ? { [folderDialog.parentPath]: true } : {}),
        [fullPath]: true,
      }));
      setFolderDialog(null);
    } else if (folderDialog.mode === "rename") {
      const parent = folderDialog.folderPath.split("/").slice(0, -1).join("/");
      const nextPath = parent ? `${parent}/${trimmed}` : trimmed;
      const res = await renameFolder(folderDialog.folderPath, nextPath);
      if (!res.ok) {
        setFolderError(res.message ?? "Could not rename folder.");
        return;
      }
      setExpandedFolders((prev) => ({ ...prev, [nextPath]: true }));
      setFolderDialog(null);
    }
  };

  const startSidebarResize = (e: React.PointerEvent) => {
    e.preventDefault();
    resizingRef.current = true;
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: PointerEvent) => {
      if (!resizingRef.current) return;
      const next = Math.min(420, Math.max(220, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      resizingRef.current = false;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleFolderDrop = async (e: React.DragEvent, targetFolderPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolder(null);

    const draggedNoteId = e.dataTransfer.getData("application/x-loreweft-note");
    if (draggedNoteId) {
      moveNoteToFolder(draggedNoteId, targetFolderPath);
      setExpandedFolders((prev) => ({ ...prev, [targetFolderPath]: true }));
      return;
    }

    const draggedFolder = e.dataTransfer.getData("application/x-loreweft-folder");
    if (draggedFolder && draggedFolder !== targetFolderPath) {
      const leaf = draggedFolder.split("/").pop() ?? draggedFolder;
      const nextPath = targetFolderPath ? `${targetFolderPath}/${leaf}` : leaf;
      if (nextPath !== draggedFolder) {
        await renameFolder(draggedFolder, nextPath);
        if (targetFolderPath) {
          setExpandedFolders((prev) => ({ ...prev, [targetFolderPath]: true }));
        }
      }
    }
  };

  const renderFolderNode = (node: FolderTreeNode) => {
    const isExpanded = Boolean(expandedFolders[node.path]);
    const visualDepth = Math.min(node.depth, 5);
    const canAddSubfolder = node.depth + 1 < MAX_FOLDER_DEPTH;
    const isDropTarget = dragOverFolder === node.path;

    return (
      <div key={node.path}>
        <div
          className={`lw-folder-row ${isDropTarget ? "drag-over" : ""}`}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("application/x-loreweft-folder", node.path);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes("application/x-loreweft-note") ||
              e.dataTransfer.types.includes("application/x-loreweft-folder")
            ) {
              e.preventDefault();
              e.stopPropagation();
              setDragOverFolder(node.path);
            }
          }}
          onDragLeave={() => {
            if (dragOverFolder === node.path) setDragOverFolder(null);
          }}
          onDrop={(e) => void handleFolderDrop(e, node.path)}
          onClick={() => toggleFolder(node.path)}
          style={{ paddingLeft: 6 + visualDepth * 11 }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0, flex: 1 }}>
            {isExpanded ? (
              <ChevronDown size={11} style={{ flexShrink: 0, color: "var(--text-muted)" }} />
            ) : (
              <ChevronRight size={11} style={{ flexShrink: 0, color: "var(--text-muted)" }} />
            )}
            {isExpanded ? (
              <FolderOpen size={12.5} style={{ flexShrink: 0, color: "var(--accent)" }} />
            ) : (
              <Folder size={12.5} style={{ flexShrink: 0, color: "var(--text-muted)" }} />
            )}
            <span
              title={node.path}
              style={{
                fontWeight: 500,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {node.name}
            </span>
            {node.depth >= 5 && (
              <span style={{ fontSize: 9.5, color: "var(--text-muted)", flexShrink: 0 }}>
                L{node.depth + 1}
              </span>
            )}
          </span>

          <span className="lw-folder-actions" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => {
                createNote(node.path, "Untitled Note");
                setExpandedFolders((prev) => ({ ...prev, [node.path]: true }));
                closeOnMobile();
              }}
              title={`New note in ${node.path}`}
              style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 2, display: "inline-flex" }}
            >
              <Plus size={11.5} />
            </button>
            {canAddSubfolder && (
              <button
                onClick={() => openCreateFolderDialog(node.path)}
                title={`New subfolder inside ${node.name}`}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 2, display: "inline-flex" }}
              >
                <FolderPlus size={11.5} />
              </button>
            )}
            <button
              onClick={() => openRenameFolderDialog(node.path)}
              title={`Rename ${node.name}`}
              style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 2, display: "inline-flex" }}
            >
              <Pencil size={11} />
            </button>
            <button
              onClick={() => setFolderDialog({ mode: "delete", folderPath: node.path })}
              title={`Delete ${node.name}`}
              style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 2, display: "inline-flex" }}
            >
              <Trash2 size={11} />
            </button>
          </span>
        </div>

        {isExpanded && (
          <div
            style={{
              marginLeft: 11 + visualDepth * 11,
              borderLeft: "1px solid var(--border-subtle)",
              paddingLeft: 4,
              display: "grid",
              gap: 1,
            }}
          >
            {node.children.map((child) => renderFolderNode(child))}

            {node.notes.map((n) => {
              const isActive = n.id === activeNoteId && activeMode === "page";
              return (
                <button
                  key={n.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-loreweft-note", n.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => {
                    setActiveNote(n.id, true);
                    closeOnMobile();
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "5px 8px",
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
                  {n.icon ? `${n.icon} ` : ""}
                  {n.title}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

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

  const dailyTooltip =
    dailySummary.totalPendingCount === 0
      ? "Open Today's Daily Note (⌘D)"
      : `${dailySummary.totalPendingCount} open task${dailySummary.totalPendingCount === 1 ? "" : "s"}${
          dailySummary.carryForwardCount > 0
            ? ` · ${dailySummary.carryForwardCount} carried forward (oldest ${dailySummary.maxAgeDays}d)`
            : ""
        }`;

  return (
    <>
      <aside className="sidebar" style={{ width: sidebarWidth }}>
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

        {/* Quick Shortcuts (with Daily Carry-Forward Notification Bubble + Plan Tomorrow) */}
        <div style={{ padding: "8px", borderBottom: "1px solid var(--border-subtle)", display: "grid", gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button
              className="icon-btn"
              style={{ justifyContent: "space-between", flex: 1, fontSize: 12, minWidth: 0 }}
              title={dailyTooltip}
              onClick={() => {
                openDailyNote();
                closeOnMobile();
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <Calendar size={14} style={{ flexShrink: 0 }} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  Daily Note
                </span>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                {dailySummary.totalPendingCount > 0 && (
                  <span
                    className={`lw-daily-bubble tier-${dailySummary.urgency}`}
                    title={dailyTooltip}
                  >
                    {dailySummary.totalPendingCount}
                  </span>
                )}
                <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                  ⌘D
                </span>
              </span>
            </button>
            <button
              className="icon-btn"
              style={{ height: 30, padding: "0 6px", fontSize: 11, color: "var(--text-muted)" }}
              title="Plan Tomorrow's Daily Note"
              onClick={() => {
                openTomorrowNote();
                closeOnMobile();
              }}
            >
              <CalendarPlus size={13.5} />
            </button>
          </div>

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
                      {n.icon ? `${n.icon} ` : ""}
                      {n.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Vault Files Header (also drop target to move a subfolder back to root!) */}
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("application/x-loreweft-folder")) {
                e.preventDefault();
                setDragOverFolder("__root__");
              }
            }}
            onDragLeave={() => {
              if (dragOverFolder === "__root__") setDragOverFolder(null);
            }}
            onDrop={(e) => void handleFolderDrop(e, "")}
            style={{
              padding: "3px 8px 6px",
              fontSize: 11,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: dragOverFolder === "__root__" ? "var(--accent)" : "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderRadius: 6,
              background: dragOverFolder === "__root__" ? "var(--accent-soft)" : "transparent",
            }}
          >
            <span>Vault Files</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              {activeTagFilter && (
                <button
                  onClick={() => setTagFilter(null)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--link)",
                    cursor: "pointer",
                    fontSize: 10,
                    textTransform: "none",
                  }}
                >
                  Clear #{activeTagFilter}
                </button>
              )}
              <button
                onClick={() => openCreateFolderDialog("")}
                title="New Folder"
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  padding: 2,
                  display: "inline-flex",
                }}
              >
                <FolderPlus size={13} />
              </button>
              <button
                onClick={collapseAllFolders}
                title="Collapse all folders"
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  padding: 2,
                  display: "inline-flex",
                }}
              >
                <FolderMinus size={12.5} />
              </button>
            </span>
          </div>

          {/* Recursive Nested Folder Tree (up to 8 levels deep + Drag & Drop) */}
          <div style={{ display: "grid", gap: 2 }}>
            {folderTree.map((rootNode) => renderFolderNode(rootNode))}
          </div>

          {/* Trash & Recovery Drawer */}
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
                      <span
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          color: "var(--text-muted)",
                        }}
                      >
                        {tn.title}
                      </span>
                      <span style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                        <button
                          onClick={() => restoreTrashedNote(tn.id)}
                          title="Restore note"
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--status-ok)",
                            cursor: "pointer",
                            padding: 0,
                          }}
                        >
                          <RotateCcw size={12} />
                        </button>
                        <button
                          onClick={() => permanentlyDeleteNote(tn.id)}
                          title="Delete permanently"
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--status-warn)",
                            cursor: "pointer",
                            padding: 0,
                          }}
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

        {/* Desktop Local Vault Picker */}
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
              title="Open another local Markdown vault folder"
            >
              Open
            </button>
          </div>
        )}

        {/* Google Drive E2EE Sync Footer */}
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

      {/* Drag handle to resize sidebar smoothly */}
      <div
        className="lw-sidebar-resizer"
        onPointerDown={startSidebarResize}
        title="Drag to resize sidebar"
      />

      {/* Folder Create / Rename / Delete Modal */}
      {folderDialog && (
        <div
          onClick={() => setFolderDialog(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 130,
            background: "rgba(0,0,0,0.48)",
            backdropFilter: "blur(3px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 390,
              borderRadius: 13,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-elevated)",
              boxShadow: "var(--shadow-lg)",
              padding: 18,
              display: "grid",
              gap: 12,
            }}
          >
            {folderDialog.mode === "delete" ? (
              <>
                <div style={{ fontSize: 15, fontWeight: 650 }}>
                  Delete folder “{folderDialog.folderPath}”?
                </div>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  Choose what happens to notes inside this folder and its subfolders:
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  <button
                    className="icon-btn bordered"
                    style={{ justifyContent: "flex-start", height: 36, fontSize: 12.5 }}
                    onClick={async () => {
                      await deleteFolder(folderDialog.folderPath, "move-to-inbox");
                      setFolderDialog(null);
                    }}
                  >
                    Move notes to Inbox &amp; remove folder (Recommended)
                  </button>
                  <button
                    className="icon-btn bordered"
                    style={{ justifyContent: "flex-start", height: 36, fontSize: 12.5, color: "var(--status-warn)" }}
                    onClick={async () => {
                      await deleteFolder(folderDialog.folderPath, "trash-notes");
                      setFolderDialog(null);
                    }}
                  >
                    Move notes to Trash &amp; delete folder
                  </button>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button className="icon-btn" onClick={() => setFolderDialog(null)}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 15, fontWeight: 650 }}>
                  {folderDialog.mode === "create"
                    ? folderDialog.parentPath
                      ? `New Subfolder in "${folderDialog.parentPath}"`
                      : "New Folder"
                    : `Rename "${folderDialog.folderPath}"`}
                </div>
                <input
                  autoFocus
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void submitFolderDialog();
                    if (e.key === "Escape") setFolderDialog(null);
                  }}
                  placeholder={
                    folderDialog.mode === "create"
                      ? "e.g. Architecture or Work/Q4 (up to 8 levels)"
                      : "New folder name"
                  }
                  style={{
                    padding: "8px 11px",
                    borderRadius: 8,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-surface)",
                    fontSize: 13.5,
                    outline: "none",
                  }}
                />
                {folderError && (
                  <div style={{ fontSize: 12, color: "var(--status-warn)" }}>{folderError}</div>
                )}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button className="icon-btn bordered" onClick={() => setFolderDialog(null)}>
                    Cancel
                  </button>
                  <button
                    className="icon-btn bordered active"
                    style={{ fontWeight: 600, padding: "0 14px" }}
                    onClick={() => void submitFolderDialog()}
                  >
                    {folderDialog.mode === "create" ? "Create Folder" : "Rename"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
