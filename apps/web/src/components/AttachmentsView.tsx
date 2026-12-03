import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  ExternalLink,
  FileAudio,
  FileImage,
  FileText,
  FileVideo,
  LayoutGrid,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  formatFileSize,
  getAttachmentKind,
  resolveAssetUrl,
  resolveAssetUrlSync,
} from "../lib/assetResolver";
import { formatRelativeTime } from "../lib/markdown";
import { isDesktopRuntime } from "../lib/nativeVault";
import { selectLiveNotes, useVaultStore } from "../store/useVaultStore";
import type { VaultAttachment } from "../types/vault";

type FilterKind = "all" | "image" | "pdf" | "media" | "file" | "orphans";

function AttachmentThumbnail({
  att,
  workspaceId,
  isLocalDisk,
}: {
  att: VaultAttachment;
  workspaceId: string;
  isLocalDisk: boolean;
}) {
  const kind = getAttachmentKind(att.mimeType, att.relPath);
  const [url, setUrl] = useState<string | null>(() =>
    kind === "image" ? resolveAssetUrlSync(att.relPath, workspaceId, isLocalDisk) : null
  );

  useEffect(() => {
    if (kind !== "image") return;
    let alive = true;
    void resolveAssetUrl(att.relPath, workspaceId, isLocalDisk).then((u) => {
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [att.relPath, kind, workspaceId, isLocalDisk]);

  if (kind === "image" && url) {
    return (
      <img
        src={url}
        alt={att.fileName}
        style={{ width: "100%", height: 132, objectFit: "cover", display: "block" }}
      />
    );
  }

  const Icon =
    kind === "image"
      ? FileImage
      : kind === "pdf"
      ? FileText
      : kind === "audio"
      ? FileAudio
      : kind === "video"
      ? FileVideo
      : Paperclip;

  return (
    <div
      style={{
        width: "100%",
        height: 132,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        background: "var(--bg-sidebar)",
        color: "var(--accent)",
      }}
    >
      <Icon size={28} />
      <span style={{ fontSize: 10.5, fontFamily: "var(--font-mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>
        {att.fileName.split(".").pop() || kind}
      </span>
    </div>
  );
}

export function AttachmentsView() {
  const {
    workspaces,
    activeWorkspaceId,
    notes,
    activeNoteId,
    canvasBoards,
    attachments,
    uploadAttachmentFile,
    importDesktopAttachments,
    deleteAttachment,
    openAttachmentExternal,
    updateNote,
    addCanvasNode,
    setActiveNote,
    setMode,
  } = useVaultStore();

  const [filter, setFilter] = useState<FilterKind>("all");
  const [query, setQuery] = useState("");
  const [draggingOver, setDraggingOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const isLocalDisk = activeWs?.storageKind === "local-folder";
  const liveNotes = useMemo(() => selectLiveNotes(notes), [notes]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3000);
  };

  // Compute usage backlinks across all live notes + all canvas boards
  const usageMap = useMemo(() => {
    const map = new Map<string, { noteRefs: Array<{ id: string; title: string }>; canvasCount: number }>();
    for (const att of attachments) {
      const noteRefs = liveNotes
        .filter((n) => n.body.includes(att.relPath) || n.body.includes(att.fileName))
        .map((n) => ({ id: n.id, title: n.title }));

      let canvasCount = 0;
      for (const board of canvasBoards) {
        for (const node of board.nodes) {
          if (node.attachmentPath === att.relPath) canvasCount++;
        }
      }
      map.set(att.relPath, { noteRefs, canvasCount });
    }
    return map;
  }, [attachments, liveNotes, canvasBoards]);

  const orphanList = useMemo(
    () =>
      attachments.filter((a) => {
        const u = usageMap.get(a.relPath);
        return !u || (u.noteRefs.length === 0 && u.canvasCount === 0);
      }),
    [attachments, usageMap]
  );

  const totalBytes = useMemo(
    () => attachments.reduce((sum, a) => sum + a.sizeBytes, 0),
    [attachments]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return attachments.filter((a) => {
      if (q && !a.fileName.toLowerCase().includes(q) && !a.relPath.toLowerCase().includes(q)) {
        return false;
      }
      const kind = getAttachmentKind(a.mimeType, a.relPath);
      if (filter === "image") return kind === "image";
      if (filter === "pdf") return kind === "pdf";
      if (filter === "media") return kind === "audio" || kind === "video";
      if (filter === "file") return kind === "file";
      if (filter === "orphans") {
        const u = usageMap.get(a.relPath);
        return !u || (u.noteRefs.length === 0 && u.canvasCount === 0);
      }
      return true;
    });
  }, [attachments, filter, query, usageMap]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploading(true);
    try {
      for (const f of list) {
        await uploadAttachmentFile(f);
      }
      showToast(`Uploaded ${list.length} file${list.length > 1 ? "s" : ""} to ${activeWs?.attachmentsDir ?? "Assets"}/`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handlePickerClick = async () => {
    if (isDesktopRuntime() && isLocalDisk) {
      setUploading(true);
      try {
        const imported = await importDesktopAttachments("all");
        if (imported.length > 0) {
          showToast(`Imported ${imported.length} file${imported.length > 1 ? "s" : ""} into workspace`);
        }
      } finally {
        setUploading(false);
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const insertIntoActiveNote = (att: VaultAttachment) => {
    const target = liveNotes.find((n) => n.id === activeNoteId) ?? liveNotes[0];
    if (!target) return;
    const kind = getAttachmentKind(att.mimeType, att.relPath);
    const md = kind === "image" ? `![${att.fileName}](${att.relPath})` : `[${att.fileName}](${att.relPath})`;
    const nextBody = target.body.trimEnd() ? `${target.body.trimEnd()}\n\n${md}` : md;
    updateNote(target.id, { body: nextBody });
    setActiveNote(target.id, true);
    showToast(`Inserted "${att.fileName}" into ${target.title}`);
  };

  const addToActiveCanvas = (att: VaultAttachment) => {
    const kind = getAttachmentKind(att.mimeType, att.relPath);
    addCanvasNode({
      type: kind === "image" ? "image" : "file",
      title: att.fileName,
      fileName: att.fileName,
      attachmentPath: att.relPath,
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes,
      x: 160 + Math.round(Math.random() * 140),
      y: 120 + Math.round(Math.random() * 120),
      w: kind === "image" ? 340 : 280,
      h: kind === "image" ? 240 : 120,
    });
    setMode("canvas");
  };

  const cleanOrphans = async () => {
    if (orphanList.length === 0) return;
    if (
      !confirm(
        `Delete ${orphanList.length} unreferenced attachment(s) from "${activeWs?.name}"? This cannot be undone.`
      )
    ) {
      return;
    }
    for (const o of orphanList) {
      await deleteAttachment(o.relPath);
    }
    showToast(`Cleaned up ${orphanList.length} orphaned attachment(s).`);
  };

  return (
    <div
      style={{
        flex: 1,
        overflowY: "auto",
        padding: "22px 28px",
        display: "flex",
        flexDirection: "column",
        gap: 18,
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingOver(false);
        if (e.dataTransfer.files?.length) {
          void handleUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Files &amp; Attachments
          </h2>
          <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 3 }}>
            {activeWs?.name} · {attachments.length} file{attachments.length === 1 ? "" : "s"} ·{" "}
            {formatFileSize(totalBytes)} total · Folder:{" "}
            <code style={{ fontFamily: "var(--font-mono)" }}>{activeWs?.attachmentsDir ?? "Assets"}/</code>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {orphanList.length > 0 && (
            <button
              className="icon-btn bordered"
              onClick={() => void cleanOrphans()}
              style={{ fontSize: 12, color: "var(--status-warn)" }}
              title="Remove files not referenced in any note or canvas"
            >
              <Sparkles size={13} /> Clean {orphanList.length} Orphan{orphanList.length > 1 ? "s" : ""}
            </button>
          )}
          <button
            className="icon-btn bordered active"
            onClick={() => void handlePickerClick()}
            disabled={uploading}
            style={{ fontSize: 12.5, fontWeight: 600, padding: "0 14px", height: 34 }}
          >
            <Upload size={14} /> {uploading ? "Uploading..." : "Upload Files"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleUploadFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />
        </div>
      </div>

      {/* Dropzone banner */}
      <div
        onClick={() => void handlePickerClick()}
        style={{
          padding: "16px 20px",
          borderRadius: 12,
          border: `1.5px dashed ${draggingOver ? "var(--accent)" : "var(--border-strong)"}`,
          background: draggingOver ? "var(--accent-soft)" : "var(--bg-surface)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          cursor: "pointer",
          transition: "all 0.15s ease",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Upload size={18} style={{ color: "var(--accent)" }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 550 }}>
              {draggingOver ? "Release to upload into workspace" : "Drop images, PDFs, audio, videos, or documents here"}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              SHA-256 deduplicated · Stored locally in your workspace · Portable Markdown links
            </div>
          </div>
        </div>
        <span style={{ fontSize: 11.5, color: "var(--accent)", fontWeight: 500 }}>Browse…</span>
      </div>

      {/* Filter & Search Bar */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(
            [
              ["all", `All (${attachments.length})`],
              ["image", "Images"],
              ["pdf", "PDFs"],
              ["media", "Audio / Video"],
              ["file", "Documents"],
              ["orphans", `Orphans (${orphanList.length})`],
            ] as Array<[FilterKind, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`icon-btn bordered ${filter === id ? "active" : ""}`}
              style={{ fontSize: 12, height: 30, padding: "0 10px" }}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "5px 10px",
            borderRadius: 8,
            border: "1px solid var(--border-subtle)",
            background: "var(--bg-surface)",
            minWidth: 220,
          }}
        >
          <Search size={13} style={{ color: "var(--text-muted)" }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter attachments..."
            style={{ border: "none", background: "transparent", outline: "none", fontSize: 12.5, flex: 1 }}
          />
        </div>
      </div>

      {toast && (
        <div
          style={{
            padding: "8px 14px",
            borderRadius: 9,
            background: "var(--accent-soft)",
            border: "1px solid var(--accent)",
            color: "var(--text-primary)",
            fontSize: 12.5,
          }}
        >
          {toast}
        </div>
      )}

      {/* Attachments Grid */}
      {filtered.length === 0 ? (
        <div
          style={{
            padding: 40,
            textAlign: "center",
            color: "var(--text-muted)",
            fontSize: 13.5,
            borderRadius: 12,
            border: "1px solid var(--border-subtle)",
            background: "var(--bg-surface)",
          }}
        >
          {attachments.length === 0
            ? "No files uploaded to this workspace yet. Drop any file above or paste a screenshot into a note."
            : "No attachments match your current filter."}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            gap: 14,
          }}
        >
          {filtered.map((att) => {
            const usage = usageMap.get(att.relPath);
            const noteRefs = usage?.noteRefs ?? [];
            const canvasCount = usage?.canvasCount ?? 0;
            const isOrphan = noteRefs.length === 0 && canvasCount === 0;
            const kind = getAttachmentKind(att.mimeType, att.relPath);

            return (
              <div
                key={att.relPath}
                style={{
                  borderRadius: 11,
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-surface)",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                <AttachmentThumbnail
                  att={att}
                  workspaceId={activeWorkspaceId}
                  isLocalDisk={isLocalDisk}
                />

                <div style={{ padding: "10px 12px", display: "grid", gap: 6, flex: 1 }}>
                  <div
                    title={att.fileName}
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {att.fileName}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", justifyContent: "space-between" }}>
                    <span>{formatFileSize(att.sizeBytes)}</span>
                    <span>{att.createdAt ? formatRelativeTime(att.createdAt) : "local"}</span>
                  </div>

                  {/* Usage Backlinks */}
                  <div style={{ fontSize: 11, color: isOrphan ? "var(--status-warn)" : "var(--text-secondary)" }}>
                    {isOrphan ? (
                      <span>Unused orphan</span>
                    ) : (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
                        {noteRefs.slice(0, 2).map((nr) => (
                          <button
                            key={nr.id}
                            onClick={() => setActiveNote(nr.id, true)}
                            style={{
                              background: "var(--accent-soft)",
                              color: "var(--accent)",
                              border: "none",
                              borderRadius: 5,
                              padding: "1px 6px",
                              fontSize: 10.5,
                              cursor: "pointer",
                              maxWidth: 140,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {nr.title}
                          </button>
                        ))}
                        {noteRefs.length > 2 && <span>+{noteRefs.length - 2} notes</span>}
                        {canvasCount > 0 && <span>· {canvasCount} canvas</span>}
                      </div>
                    )}
                  </div>

                  {/* Action Row */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 4,
                      paddingTop: 6,
                      marginTop: "auto",
                      borderTop: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div style={{ display: "flex", gap: 3 }}>
                      <button
                        className="icon-btn"
                        style={{ height: 26, padding: "0 6px", fontSize: 11 }}
                        onClick={() => insertIntoActiveNote(att)}
                        title="Insert into active note"
                      >
                        <Plus size={12} /> Note
                      </button>
                      <button
                        className="icon-btn"
                        style={{ height: 26, padding: "0 6px", fontSize: 11 }}
                        onClick={() => addToActiveCanvas(att)}
                        title="Place on active canvas"
                      >
                        <LayoutGrid size={12} />
                      </button>
                      <button
                        className="icon-btn"
                        style={{ height: 26, padding: "0 6px" }}
                        onClick={() => {
                          const md =
                            kind === "image"
                              ? `![${att.fileName}](${att.relPath})`
                              : `[${att.fileName}](${att.relPath})`;
                          void navigator.clipboard.writeText(md);
                          showToast("Copied Markdown link!");
                        }}
                        title="Copy Markdown link"
                      >
                        <Copy size={12} />
                      </button>
                    </div>
                    <div style={{ display: "flex", gap: 3 }}>
                      <button
                        className="icon-btn"
                        style={{ height: 26, padding: "0 6px" }}
                        onClick={() => void openAttachmentExternal(att.relPath)}
                        title="Open file"
                      >
                        <ExternalLink size={12} />
                      </button>
                      <button
                        className="icon-btn"
                        style={{ height: 26, padding: "0 6px", color: "var(--status-warn)" }}
                        onClick={() => {
                          if (confirm(`Delete "${att.fileName}" from workspace?`)) {
                            void deleteAttachment(att.relPath);
                          }
                        }}
                        title="Delete file"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
