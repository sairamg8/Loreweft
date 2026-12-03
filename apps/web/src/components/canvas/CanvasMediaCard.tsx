import { useEffect, useState } from "react";
import {
  ExternalLink,
  FileAudio,
  FileText,
  FileVideo,
  Paperclip,
} from "lucide-react";
import {
  formatFileSize,
  getAttachmentKind,
  resolveAssetUrl,
  resolveAssetUrlSync,
} from "../../lib/assetResolver";
import { useVaultStore } from "../../store/useVaultStore";
import type { CanvasNode } from "../../types/vault";

interface CanvasMediaCardProps {
  node: CanvasNode;
}

export function CanvasMediaCard({ node }: CanvasMediaCardProps) {
  const { activeWorkspaceId, workspaces, openAttachmentExternal } = useVaultStore();
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId);
  const isLocalDisk = activeWs?.storageKind === "local-folder";

  const src = node.attachmentPath ?? "";
  const kind = getAttachmentKind(node.mimeType, src);

  const [url, setUrl] = useState<string | null>(() =>
    resolveAssetUrlSync(src, activeWorkspaceId, isLocalDisk)
  );

  useEffect(() => {
    let alive = true;
    const sync = resolveAssetUrlSync(src, activeWorkspaceId, isLocalDisk);
    if (sync) {
      setUrl(sync);
      return;
    }
    void resolveAssetUrl(src, activeWorkspaceId, isLocalDisk).then((u) => {
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [src, activeWorkspaceId, isLocalDisk]);

  const label = node.fileName || node.title || src.split("/").pop() || "Attachment";

  if (node.type === "image" || kind === "image") {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          borderRadius: 10,
          overflow: "hidden",
          background: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--shadow-md)",
        }}
      >
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden", background: "var(--bg-sidebar)" }}>
          {url ? (
            <img
              src={url}
              alt={label}
              draggable={false}
              style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", pointerEvents: "none" }}
            />
          ) : (
            <div style={{ padding: 16, fontSize: 12, color: "var(--text-muted)" }}>
              Loading image…
            </div>
          )}
        </div>
        <div
          style={{
            padding: "5px 10px",
            borderTop: "1px solid var(--border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
            fontSize: 11,
            color: "var(--text-secondary)",
          }}
        >
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {label}
          </span>
          {node.sizeBytes ? (
            <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>
              {formatFileSize(node.sizeBytes)}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  const Icon =
    kind === "pdf"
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
        height: "100%",
        borderRadius: 11,
        background: "var(--bg-surface)",
        border: "1px solid var(--border-subtle)",
        boxShadow: "var(--shadow-md)",
        padding: "12px 14px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <span
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: "var(--accent-soft)",
            color: "var(--accent)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Icon size={17} />
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </div>
          <div style={{ fontSize: 10.5, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
            {node.sizeBytes ? `${formatFileSize(node.sizeBytes)} · ` : ""}
            {src}
          </div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          className="icon-btn bordered"
          style={{ height: 24, fontSize: 11 }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            void openAttachmentExternal(src);
          }}
        >
          <ExternalLink size={11} /> Open File
        </button>
      </div>
    </div>
  );
}
