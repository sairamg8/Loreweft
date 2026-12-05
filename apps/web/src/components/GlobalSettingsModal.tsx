import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Cloud,
  Eraser,
  FolderOpen,
  Palette,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { isAndroidTauriRuntime, isDesktopRuntime } from "../lib/nativeVault";
import {
  DEMO_CANVAS_EDGE_IDS,
  DEMO_CANVAS_NODE_IDS,
  FONT_PRESET_MAP,
  isDemoNoteItem,
  selectLiveNotes,
  THEME_OPTIONS,
  useVaultStore,
} from "../store/useVaultStore";
import type { FontPreset, UiScaleMode } from "../types/vault";

const UI_SCALE_MODES: Array<{ id: UiScaleMode; label: string }> = [
  { id: "auto", label: "Auto (OS)" },
  { id: "compact", label: "Compact" },
  { id: "default", label: "Default" },
  { id: "large", label: "Large" },
];

interface GlobalSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenSync: () => void;
}

export function GlobalSettingsModal({
  open,
  onClose,
  onOpenSync,
}: GlobalSettingsModalProps) {
  const {
    workspaces,
    activeWorkspaceId,
    notes,
    canvasBoards,
    attachments,
    theme,
    typography,
    diskVaultPath,
    setTheme,
    setTypography,
    resetTypography,
    revealActiveWorkspaceInOs,
    deleteAllDemoData,
    resetActiveWorkspaceToBlank,
  } = useVaultStore();

  const [confirmAction, setConfirmAction] = useState<null | "demo" | "reset">(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmAction(null);
      setFeedback(null);
    }
  }, [open]);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const liveNotes = useMemo(() => selectLiveNotes(notes), [notes]);

  const demoStats = useMemo(() => {
    const demoNotes = notes.filter(isDemoNoteItem);
    const demoIds = new Set(demoNotes.map((n) => n.id));
    let demoCanvasCount = 0;
    for (const b of canvasBoards) {
      for (const n of b.nodes) {
        if (DEMO_CANVAS_NODE_IDS.has(n.id) || (n.noteId && demoIds.has(n.noteId))) {
          demoCanvasCount++;
        }
      }
      for (const e of b.edges) {
        if (DEMO_CANVAS_EDGE_IDS.has(e.id)) {
          demoCanvasCount++;
        }
      }
    }
    return {
      notes: demoNotes.length,
      canvasItems: demoCanvasCount,
      total: demoNotes.length + demoCanvasCount,
    };
  }, [notes, canvasBoards]);

  if (!open) return null;

  const runtimeLabel = isAndroidTauriRuntime()
    ? "Android Native (Tauri v2)"
    : isDesktopRuntime()
    ? "Desktop Native (Tauri v2)"
    : "Web / Browser (IndexedDB)";

  const handleDeleteDemo = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await deleteAllDemoData();
      setConfirmAction(null);
      setFeedback(
        res.removedNotes === 0 && res.removedCanvasItems === 0
          ? "No demo data remaining in this workspace."
          : `Removed ${res.removedNotes} demo note(s) and ${res.removedCanvasItems} demo canvas item(s). Your personal notes remain untouched.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetWorkspace = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await resetActiveWorkspaceToBlank();
      setConfirmAction(null);
      setFeedback(`Reset "${activeWs?.name ?? "Workspace"}" to a clean blank workspace.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lw-modal-backdrop" onClick={onClose}>
      <div
        className="lw-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Global Settings"
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lw-sheet-handle" aria-hidden="true" />
        {/* Header */}
        <div className="lw-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 650, fontSize: "var(--text-body)" }}>
            <Settings size={18} style={{ color: "var(--accent)" }} />
            <span>Global Settings</span>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close Global Settings">
            <X size={20} />
          </button>
        </div>

        {/* 1. Appearance & Typography */}
        <section className="lw-sync-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: "var(--text-secondary)" }}>
              <Palette size={14} style={{ color: "var(--accent)" }} />
              Appearance &amp; Reading Comfort
            </span>
            <button
              type="button"
              onClick={resetTypography}
              style={{
                background: "none",
                border: "none",
                color: "var(--link)",
                fontSize: "var(--text-meta)",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <RotateCcw size={11} /> Reset Font
            </button>
          </div>

          <div className="lw-btn-grid-2">
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setTheme(opt.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "8px 10px",
                    borderRadius: 9,
                    border: `1px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                    background: active ? "var(--accent-soft)" : "var(--bg-app)",
                    cursor: "pointer",
                    textAlign: "left",
                    minWidth: 0,
                  }}
                >
                  <span style={{ fontSize: "var(--text-meta)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {opt.label}
                  </span>
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 4,
                      background: opt.swatchBg,
                      border: "1px solid var(--border-strong)",
                      flexShrink: 0,
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--text-meta)", color: "var(--text-secondary)" }}>
              <Type size={12} /> Font Family
            </div>
            <div className="lw-btn-grid-2">
              {(Object.keys(FONT_PRESET_MAP) as FontPreset[]).map((key) => {
                const preset = FONT_PRESET_MAP[key];
                const active = typography.fontPreset === key;
                return (
                  <button
                    key={key}
                    onClick={() => setTypography({ fontPreset: key })}
                    className={`icon-btn bordered ${active ? "active" : ""}`}
                    style={{ height: 32, fontSize: "var(--text-meta)", fontFamily: preset.cssVar, justifyContent: "center" }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lw-btn-grid-2" style={{ alignItems: "center" }}>
            <label style={{ display: "grid", gap: 4, fontSize: "var(--text-meta)", color: "var(--text-secondary)" }}>
              <span className="lw-tabular">Prose Size: {typography.fontSize}px</span>
              <input
                type="range"
                min={14}
                max={20}
                step={0.5}
                value={typography.fontSize}
                onChange={(e) => setTypography({ fontSize: Number(e.target.value) })}
                style={{ width: "100%", accentColor: "var(--accent)" }}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: "var(--text-meta)", color: "var(--text-secondary)" }}>
              <span className="lw-tabular">Line Spacing: {typography.lineHeight.toFixed(2)}</span>
              <input
                type="range"
                min={1.45}
                max={2.0}
                step={0.02}
                value={typography.lineHeight}
                onChange={(e) => setTypography({ lineHeight: Number(e.target.value) })}
                style={{ width: "100%", accentColor: "var(--accent)" }}
              />
            </label>
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ fontSize: "var(--text-meta)", color: "var(--text-secondary)" }}>
              UI Chrome Scale (independent of document prose)
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }}>
              {UI_SCALE_MODES.map((opt) => {
                const active = (typography.uiScale ?? "auto") === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setTypography({ uiScale: opt.id })}
                    className={`icon-btn bordered ${active ? "active" : ""}`}
                    style={{ fontSize: "var(--text-micro)", justifyContent: "center" }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ fontSize: "var(--text-meta)", color: "var(--text-secondary)" }}>
              Reading Width
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
              {(["62ch", "70ch", "100%"] as const).map((w) => {
                const active = typography.measure === w;
                return (
                  <button
                    key={w}
                    onClick={() => setTypography({ measure: w })}
                    className={`icon-btn bordered ${active ? "active" : ""}`}
                    style={{ fontSize: "var(--text-micro)", justifyContent: "center" }}
                  >
                    {w === "62ch" ? "Focused" : w === "70ch" ? "Balanced" : "Wide"}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. Workspace & Sync */}
        <section className="lw-sync-card">
          <div style={{ fontWeight: 600, fontSize: "var(--text-secondary)" }}>Workspace &amp; Cloud Sync</div>
          <div style={{ fontSize: "var(--text-meta)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            Active: <strong style={{ color: "var(--text-primary)" }}>{activeWs?.icon} {activeWs?.name}</strong>{" "}
            ({liveNotes.length} notes · {attachments.length} files)
            <br />
            Runtime: <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-micro)" }}>{runtimeLabel}</span>
            {diskVaultPath && (
              <>
                <br />
                Path:{" "}
                <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-micro)", wordBreak: "break-all" }}>
                  {diskVaultPath}
                </span>
              </>
            )}
          </div>
          <div className="lw-btn-grid-2">
            <button
              className="icon-btn bordered"
              style={{ height: 34, width: "100%", fontSize: "var(--text-meta)" }}
              onClick={() => {
                onClose();
                onOpenSync();
              }}
            >
              <Cloud size={14} /> Google Drive Sync
            </button>
            {isDesktopRuntime() && !isAndroidTauriRuntime() && diskVaultPath ? (
              <button
                className="icon-btn bordered"
                style={{ height: 34, width: "100%", fontSize: "var(--text-meta)" }}
                onClick={() => void revealActiveWorkspaceInOs()}
              >
                <FolderOpen size={14} /> Reveal Folder
              </button>
            ) : (
              <div
                style={{
                  height: 34,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "var(--text-meta)",
                  color: "var(--text-muted)",
                  borderRadius: 7,
                  border: "1px solid var(--border-subtle)",
                }}
              >
                {workspaces.length} Workspace{workspaces.length === 1 ? "" : "s"}
              </div>
            )}
          </div>
        </section>

        {/* 3. Data & Demo Cleanup */}
        <section className="lw-sync-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: "var(--text-secondary)" }}>
              <Sparkles size={14} style={{ color: "var(--status-warn)" }} />
              Data &amp; Demo Cleanup
            </span>
            <span style={{ fontSize: "var(--text-micro)", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
              {demoStats.total > 0
                ? `${demoStats.notes} demo notes · ${demoStats.canvasItems} canvas`
                : "Clean"}
            </span>
          </div>

          <div style={{ fontSize: "var(--text-meta)", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            Remove the built-in starter guide notes and sample canvas cards while keeping all of
            your own notes, folders, and uploaded files intact.
          </div>

          {confirmAction === "demo" ? (
            <div
              style={{
                padding: 10,
                borderRadius: 9,
                background: "var(--bg-app)",
                border: "1px solid var(--status-warn)",
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ fontSize: "var(--text-meta)", fontWeight: 600, color: "var(--status-warn)", display: "flex", alignItems: "center", gap: 6 }}>
                <AlertTriangle size={14} />
                Delete {demoStats.notes} demo note(s) and {demoStats.canvasItems} demo canvas item(s)?
              </div>
              <div className="lw-btn-grid-2">
                <button
                  disabled={busy}
                  onClick={() => setConfirmAction(null)}
                  className="icon-btn bordered"
                  style={{ height: 34, width: "100%" }}
                >
                  Cancel
                </button>
                <button
                  disabled={busy}
                  onClick={() => void handleDeleteDemo()}
                  style={{
                    height: 34,
                    borderRadius: 8,
                    border: "none",
                    background: "var(--status-warn)",
                    color: "#fff",
                    fontWeight: 600,
                    fontSize: "var(--text-secondary)",
                    cursor: "pointer",
                  }}
                >
                  {busy ? "Deleting..." : "Confirm Delete Demo"}
                </button>
              </div>
            </div>
          ) : confirmAction === "reset" ? (
            <div
              style={{
                padding: 10,
                borderRadius: 9,
                background: "var(--bg-app)",
                border: "1px solid var(--carry-t3-border)",
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ fontSize: "var(--text-meta)", fontWeight: 600, color: "var(--carry-t3-fg)", display: "flex", alignItems: "center", gap: 6 }}>
                <AlertTriangle size={14} />
                Wipe ALL notes, canvases &amp; files in “{activeWs?.name}”?
              </div>
              <div className="lw-btn-grid-2">
                <button
                  disabled={busy}
                  onClick={() => setConfirmAction(null)}
                  className="icon-btn bordered"
                  style={{ height: 34, width: "100%" }}
                >
                  Cancel
                </button>
                <button
                  disabled={busy}
                  onClick={() => void handleResetWorkspace()}
                  style={{
                    height: 34,
                    borderRadius: 8,
                    border: "none",
                    background: "#c83254",
                    color: "#fff",
                    fontWeight: 600,
                    fontSize: "var(--text-secondary)",
                    cursor: "pointer",
                  }}
                >
                  {busy ? "Resetting..." : "Confirm Full Reset"}
                </button>
              </div>
            </div>
          ) : (
            <div className="lw-btn-grid-2">
              <button
                disabled={busy || demoStats.total === 0}
                onClick={() => setConfirmAction("demo")}
                className="icon-btn bordered"
                style={{
                  height: 36,
                  width: "100%",
                  fontSize: "var(--text-meta)",
                  color: demoStats.total > 0 ? "var(--status-warn)" : "var(--text-muted)",
                  opacity: demoStats.total === 0 ? 0.55 : 1,
                }}
              >
                <Eraser size={14} /> Delete Demo Data
              </button>
              <button
                disabled={busy}
                onClick={() => setConfirmAction("reset")}
                className="icon-btn bordered"
                style={{
                  height: 36,
                  width: "100%",
                  fontSize: "var(--text-meta)",
                  color: "var(--carry-t3-fg)",
                }}
              >
                <Trash2 size={14} /> Reset Workspace
              </button>
            </div>
          )}
        </section>

        {feedback && (
          <div
            style={{
              padding: "9px 12px",
              borderRadius: 9,
              fontSize: "var(--text-meta)",
              lineHeight: 1.45,
              background: "var(--bg-surface)",
              border: "1px solid var(--status-ok)",
              color: "var(--status-ok)",
            }}
          >
            {feedback}
          </div>
        )}
      </div>
    </div>
  );
}
