import { useState } from "react";
import {
  Circle,
  Diamond,
  Download,
  Eraser,
  FilePlus2,
  Frame,
  GitBranch,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Maximize2,
  Minus,
  MousePointer2,
  PenTool,
  Play,
  Plus,
  Redo2,
  Square,
  StickyNote,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Waypoints,
} from "lucide-react";
import type {
  CanvasBoard,
  ConnectorRouting,
  RenderStyle,
  ShapeKind,
  VaultNote,
} from "../../types/vault";

export type CanvasTool =
  | "select"
  | "pan"
  | "shape"
  | "connector"
  | "pen"
  | "highlighter"
  | "eraser"
  | "text"
  | "frame";

export const CANVAS_PALETTE = [
  { label: "Surface", value: "var(--bg-surface)" },
  { label: "Accent", value: "var(--accent)" },
  { label: "Teal", value: "#2f8f7b" },
  { label: "Amber", value: "#d9934c" },
  { label: "Blue", value: "#4d8bc4" },
  { label: "Rose", value: "#c85d6b" },
  { label: "Sage", value: "#5b9a68" },
  { label: "Violet", value: "#8668c7" },
];

export const FRAME_PRESETS = [
  { label: "Slide 16:9", w: 1280, h: 720 },
  { label: "Slide 4:3", w: 1024, h: 768 },
  { label: "Square 1:1", w: 800, h: 800 },
  { label: "Wide 2:1", w: 1200, h: 600 },
];

interface CanvasToolDockProps {
  tool: CanvasTool;
  setTool: (t: CanvasTool) => void;
  shapeKind: ShapeKind;
  setShapeKind: (k: ShapeKind) => void;
  renderStyle: RenderStyle;
  setRenderStyle: (s: RenderStyle) => void;
  connectorRouting: ConnectorRouting;
  setConnectorRouting: (r: ConnectorRouting) => void;
  penColor: string;
  setPenColor: (c: string) => void;
  penWidth: number;
  setPenWidth: (w: number) => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onFitScreen: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  notes: VaultNote[];
  onAddNoteCard: (noteId: string) => void;
  onAddSticky: () => void;
  onAddFramePreset: (label: string, w: number, h: number) => void;
  onAddMindmap: () => void;
  frameCount: number;
  onStartPresentation: () => void;
  onExportCanvas: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
  boards: CanvasBoard[];
  activeBoardId: string;
  onSwitchBoard: (id: string) => void;
  onCreateBoard: () => void;
  onDeleteBoard: (id: string) => void;
}

export function CanvasToolDock({
  tool,
  setTool,
  shapeKind,
  setShapeKind,
  renderStyle,
  setRenderStyle,
  connectorRouting,
  setConnectorRouting,
  penColor,
  setPenColor,
  penWidth,
  setPenWidth,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onFitScreen,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  notes,
  onAddNoteCard,
  onAddSticky,
  onAddFramePreset,
  onAddMindmap,
  frameCount,
  onStartPresentation,
  onExportCanvas,
  onExportSvg,
  onExportPng,
  boards,
  activeBoardId,
  onSwitchBoard,
  onCreateBoard,
  onDeleteBoard,
}: CanvasToolDockProps) {
  const [openMenu, setOpenMenu] = useState<
    null | "shape" | "connector" | "pen" | "note" | "frame" | "export"
  >(null);

  const toggleMenu = (m: "shape" | "connector" | "pen" | "note" | "frame" | "export") =>
    setOpenMenu((prev) => (prev === m ? null : m));

  return (
    <>
      {/* Top-Left Multi-Canvas Board Switcher */}
      <div
        className="canvas-toolbar"
        style={{
          position: "absolute",
          top: 12,
          left: 12,
          zIndex: 25,
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "5px 8px",
          borderRadius: 10,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--shadow-md)",
          fontSize: 12,
        }}
      >
        <select
          value={activeBoardId}
          onChange={(e) => onSwitchBoard(e.target.value)}
          style={{
            background: "transparent",
            border: "none",
            fontWeight: 600,
            fontSize: 12.5,
            outline: "none",
            cursor: "pointer",
            maxWidth: 160,
          }}
        >
          {boards.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <button className="icon-btn" onClick={onCreateBoard} title="New Canvas Board">
          <Plus size={13} />
        </button>
        {boards.length > 1 && (
          <button
            className="icon-btn"
            onClick={() => onDeleteBoard(activeBoardId)}
            title="Delete Current Board"
          >
            <Trash2 size={12} />
          </button>
        )}
      </div>

      {/* Top-Right Viewport, Undo/Redo, Present & Export */}
      <div
        className="canvas-toolbar"
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          zIndex: 25,
          display: "flex",
          alignItems: "center",
          gap: 4,
          padding: "5px 8px",
          borderRadius: 10,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--shadow-md)",
          fontSize: 12,
        }}
      >
        <button className="icon-btn" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl/⌘Z)">
          <Undo2 size={14} style={{ opacity: canUndo ? 1 : 0.35 }} />
        </button>
        <button className="icon-btn" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl/⌘Shift+Z)">
          <Redo2 size={14} style={{ opacity: canRedo ? 1 : 0.35 }} />
        </button>
        <span style={{ width: 1, height: 16, background: "var(--border-subtle)", margin: "0 2px" }} />
        <button className="icon-btn" onClick={onZoomOut} title="Zoom Out (Ctrl/⌘-)">
          <Minus size={13} />
        </button>
        <button
          className="icon-btn"
          onClick={onZoomReset}
          title="Reset to 100% (Alt+0)"
          style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, minWidth: 44 }}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button className="icon-btn" onClick={onZoomIn} title="Zoom In (Ctrl/⌘+)">
          <Plus size={13} />
        </button>
        <button className="icon-btn" onClick={onFitScreen} title="Fit to Screen (Alt+1)">
          <Maximize2 size={13} />
        </button>

        {frameCount > 0 && (
          <>
            <span style={{ width: 1, height: 16, background: "var(--border-subtle)", margin: "0 2px" }} />
            <button
              className="icon-btn bordered"
              onClick={onStartPresentation}
              title={`Present ${frameCount} Frame(s)`}
              style={{ color: "var(--accent)", borderColor: "var(--accent)" }}
            >
              <Play size={12} /> Present
            </button>
          </>
        )}

        <div style={{ position: "relative" }}>
          <button
            className="icon-btn bordered"
            onClick={() => toggleMenu("export")}
            title="Export Canvas (.canvas, PNG, SVG)"
          >
            <Download size={13} /> Export
          </button>
          {openMenu === "export" && (
            <div
              className="affine-floating-menu"
              style={{ position: "absolute", top: 34, right: 0, width: 185, padding: 5, zIndex: 50 }}
            >
              <button
                className="affine-menu-item"
                onClick={() => {
                  onExportCanvas();
                  setOpenMenu(null);
                }}
              >
                <Download size={13} /> JSON Canvas (.canvas)
              </button>
              <button
                className="affine-menu-item"
                onClick={() => {
                  onExportSvg();
                  setOpenMenu(null);
                }}
              >
                <ImageIcon size={13} /> Export SVG Vector
              </button>
              <button
                className="affine-menu-item"
                onClick={() => {
                  onExportPng();
                  setOpenMenu(null);
                }}
              >
                <ImageIcon size={13} /> Export PNG Image
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating AFFiNE-Style Tool Dock */}
      <div
        className="canvas-toolbar"
        style={{
          position: "absolute",
          bottom: 16,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 26,
          display: "flex",
          alignItems: "center",
          gap: 3,
          padding: "6px 8px",
          borderRadius: 13,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--shadow-lg)",
          maxWidth: "calc(100vw - 24px)",
        }}
      >
        {/* Select & Hand */}
        <button
          className={`icon-btn ${tool === "select" ? "active" : ""}`}
          onClick={() => {
            setTool("select");
            setOpenMenu(null);
          }}
          title="Select & Marquee (V)"
        >
          <MousePointer2 size={15} />
        </button>
        <button
          className={`icon-btn ${tool === "pan" ? "active" : ""}`}
          onClick={() => {
            setTool("pan");
            setOpenMenu(null);
          }}
          title="Hand / Pan (H or hold Space)"
        >
          <Hand size={15} />
        </button>

        <span style={{ width: 1, height: 18, background: "var(--border-subtle)", margin: "0 3px" }} />

        {/* Shapes */}
        <div style={{ position: "relative" }}>
          <button
            className={`icon-btn ${tool === "shape" ? "active" : ""}`}
            onClick={() => {
              setTool("shape");
              toggleMenu("shape");
            }}
            title="Shape Tool (S) — drag on canvas to create"
          >
            <Square size={15} />
          </button>
          {openMenu === "shape" && (
            <div
              className="affine-floating-menu"
              style={{
                position: "absolute",
                bottom: 44,
                left: "50%",
                transform: "translateX(-50%)",
                width: 240,
                padding: 8,
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", gap: 4, justifyContent: "space-between" }}>
                {(
                  [
                    { id: "rect", label: "Square", Icon: Square },
                    { id: "roundedRect", label: "Rounded", Icon: Square },
                    { id: "ellipse", label: "Ellipse", Icon: Circle },
                    { id: "diamond", label: "Diamond", Icon: Diamond },
                    { id: "triangle", label: "Triangle", Icon: Triangle },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    className={`icon-btn ${shapeKind === id ? "active" : ""}`}
                    onClick={() => {
                      setShapeKind(id);
                      setTool("shape");
                    }}
                    title={label}
                    style={{
                      flex: 1,
                      height: 32,
                      borderRadius: id === "roundedRect" ? 10 : 6,
                    }}
                  >
                    <Icon size={14} />
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {(["general", "scribbled"] as const).map((s) => (
                  <button
                    key={s}
                    className={`icon-btn bordered ${renderStyle === s ? "active" : ""}`}
                    style={{ flex: 1, height: 28, fontSize: 11.5 }}
                    onClick={() => setRenderStyle(s)}
                  >
                    {s === "general" ? "General" : "Scribbled"}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Connectors */}
        <div style={{ position: "relative" }}>
          <button
            className={`icon-btn ${tool === "connector" ? "active" : ""}`}
            onClick={() => {
              setTool("connector");
              toggleMenu("connector");
            }}
            title="Connector Tool (C) — click two nodes to connect"
          >
            <Waypoints size={15} />
          </button>
          {openMenu === "connector" && (
            <div
              className="affine-floating-menu"
              style={{
                position: "absolute",
                bottom: 44,
                left: "50%",
                transform: "translateX(-50%)",
                width: 220,
                padding: 8,
                display: "flex",
                gap: 4,
              }}
            >
              {(["curve", "elbowed", "straight"] as const).map((r) => (
                <button
                  key={r}
                  className={`icon-btn bordered ${connectorRouting === r ? "active" : ""}`}
                  style={{ flex: 1, height: 28, fontSize: 11.5, textTransform: "capitalize" }}
                  onClick={() => {
                    setConnectorRouting(r);
                    setTool("connector");
                    setOpenMenu(null);
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Pen, Highlighter, Eraser */}
        <div style={{ position: "relative" }}>
          <button
            className={`icon-btn ${tool === "pen" ? "active" : ""}`}
            onClick={() => {
              setTool("pen");
              toggleMenu("pen");
            }}
            title="Freehand Pen (P)"
          >
            <PenTool size={15} />
          </button>
          {openMenu === "pen" && (
            <div
              className="affine-floating-menu"
              style={{
                position: "absolute",
                bottom: 44,
                left: "50%",
                transform: "translateX(-50%)",
                width: 230,
                padding: 10,
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {CANVAS_PALETTE.slice(1).map((c) => (
                  <button
                    key={c.value}
                    onClick={() => setPenColor(c.value)}
                    title={c.label}
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: "50%",
                      background: c.value,
                      border: penColor === c.value ? "2px solid var(--text-primary)" : "1px solid var(--border-subtle)",
                      cursor: "pointer",
                    }}
                  />
                ))}
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: "var(--text-secondary)" }}>
                <span>Width</span>
                <input
                  type="range"
                  min={2}
                  max={18}
                  value={penWidth}
                  onChange={(e) => setPenWidth(Number(e.target.value))}
                  style={{ flex: 1, accentColor: "var(--accent)" }}
                />
                <span style={{ fontFamily: "var(--font-mono)", width: 24 }}>{penWidth}</span>
              </label>
            </div>
          )}
        </div>

        <button
          className={`icon-btn ${tool === "highlighter" ? "active" : ""}`}
          onClick={() => {
            setTool("highlighter");
            setOpenMenu(null);
          }}
          title="Highlighter (Shift+P)"
        >
          <Highlighter size={15} />
        </button>

        <button
          className={`icon-btn ${tool === "eraser" ? "active" : ""}`}
          onClick={() => {
            setTool("eraser");
            setOpenMenu(null);
          }}
          title="Object Eraser (E) — drag over strokes/shapes to erase"
        >
          <Eraser size={15} />
        </button>

        <span style={{ width: 1, height: 18, background: "var(--border-subtle)", margin: "0 3px" }} />

        {/* Text */}
        <button
          className={`icon-btn ${tool === "text" ? "active" : ""}`}
          onClick={() => {
            setTool("text");
            setOpenMenu(null);
          }}
          title="Standalone Text (T) — click canvas to type"
        >
          <Type size={15} />
        </button>

        {/* Note Card & Sticky */}
        <div style={{ position: "relative" }}>
          <button
            className="icon-btn"
            onClick={() => toggleMenu("note")}
            title="Insert Live Note Card or Sticky (N)"
          >
            <FilePlus2 size={15} />
          </button>
          {openMenu === "note" && (
            <div
              className="affine-floating-menu"
              style={{
                position: "absolute",
                bottom: 44,
                left: "50%",
                transform: "translateX(-50%)",
                width: 240,
                maxHeight: 260,
                overflowY: "auto",
                padding: 6,
              }}
            >
              <button
                className="affine-menu-item"
                onClick={() => {
                  onAddSticky();
                  setOpenMenu(null);
                }}
              >
                <StickyNote size={13} style={{ color: "var(--status-warn)" }} />
                <span>New Sticky Card</span>
              </button>
              <div style={{ height: 1, background: "var(--border-subtle)", margin: "4px 0" }} />
              <div style={{ fontSize: 10.5, fontWeight: 600, color: "var(--text-muted)", padding: "2px 8px" }}>
                LIVE VAULT NOTES
              </div>
              {notes.filter((n) => !n.trashedAt).map((n) => (
                <button
                  key={n.id}
                  className="affine-menu-item"
                  onClick={() => {
                    onAddNoteCard(n.id);
                    setOpenMenu(null);
                  }}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {n.title}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Frame / Slide */}
        <div style={{ position: "relative" }}>
          <button
            className={`icon-btn ${tool === "frame" ? "active" : ""}`}
            onClick={() => {
              setTool("frame");
              toggleMenu("frame");
            }}
            title="Frame / Slide (F)"
          >
            <Frame size={15} />
          </button>
          {openMenu === "frame" && (
            <div
              className="affine-floating-menu"
              style={{
                position: "absolute",
                bottom: 44,
                left: "50%",
                transform: "translateX(-50%)",
                width: 195,
                padding: 6,
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 600, color: "var(--text-muted)", padding: "2px 8px" }}>
                SLIDE FRAME PRESETS
              </div>
              {FRAME_PRESETS.map((fp) => (
                <button
                  key={fp.label}
                  className="affine-menu-item"
                  onClick={() => {
                    onAddFramePreset(fp.label, fp.w, fp.h);
                    setTool("select");
                    setOpenMenu(null);
                  }}
                >
                  <span>{fp.label}</span>
                  <span style={{ marginLeft: "auto", fontSize: 10.5, color: "var(--text-muted)" }}>
                    {fp.w}×{fp.h}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Mindmap */}
        <button
          className="icon-btn"
          onClick={() => {
            onAddMindmap();
            setOpenMenu(null);
          }}
          title="Insert Mindmap Branch (Tab child · Enter sibling)"
        >
          <GitBranch size={15} />
        </button>
      </div>
    </>
  );
}
