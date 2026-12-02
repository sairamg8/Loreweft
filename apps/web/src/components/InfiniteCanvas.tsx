import { useRef, useState } from "react";
import { Download, Minus, Plus, RotateCcw } from "lucide-react";
import { useVaultStore } from "../store/useVaultStore";

export function InfiniteCanvas() {
  const {
    notes,
    canvasNodes,
    canvasEdges,
    moveCanvasNode,
    addStickyNode,
    updateStickyNode,
    setActiveNote,
    markDirty,
  } = useVaultStore();

  const [pan, setPan] = useState({ x: 32, y: 32 });
  const [zoom, setZoom] = useState(1);
  const viewportRef = useRef<HTMLDivElement>(null);

  const onViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest(".canvas-card") || (e.target as HTMLElement).closest(".canvas-toolbar")) {
      return;
    }
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = pan.x;
    const origY = pan.y;

    const onMove = (ev: PointerEvent) => {
      setPan({ x: origX + (ev.clientX - startX), y: origY + (ev.clientY - startY) });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startCardDrag = (e: React.PointerEvent, nodeId: string, origX: number, origY: number) => {
    if ((e.target as HTMLElement).tagName === "BUTTON") return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;

    const onMove = (ev: PointerEvent) => {
      moveCanvasNode(
        nodeId,
        Math.round(origX + (ev.clientX - startX) / zoom),
        Math.round(origY + (ev.clientY - startY) / zoom)
      );
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      markDirty();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const exportJsonCanvas = () => {
    const jsonCanvas = {
      nodes: canvasNodes.map((n) =>
        n.type === "note"
          ? { id: n.id, type: "file", file: `${notes.find((x) => x.id === n.noteId)?.title ?? "Note"}.md`, loreweftNoteId: n.noteId, x: n.x, y: n.y, width: n.w, height: n.h }
          : { id: n.id, type: "text", text: n.text ?? "", x: n.x, y: n.y, width: n.w, height: n.h }
      ),
      edges: canvasEdges.map((e) => ({ id: e.id, fromNode: e.from, toNode: e.to, label: e.label })),
    };
    const blob = new Blob([JSON.stringify(jsonCanvas, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Architecture.canvas";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div ref={viewportRef} className="canvas-viewport" onPointerDown={onViewportPointerDown}>
      {/* Floating Toolbar */}
      <div
        className="canvas-toolbar"
        style={{
          position: "absolute",
          top: 14,
          left: 14,
          zIndex: 20,
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: 6,
          borderRadius: 11,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-subtle)",
          boxShadow: "var(--shadow-md)",
          fontSize: 12,
        }}
      >
        <button
          onClick={addStickyNode}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "5px 10px",
            borderRadius: 7,
            border: "none",
            background: "var(--accent)",
            color: "var(--accent-fg)",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <Plus size={13} /> Sticky Card
        </button>
        <button className="icon-btn" onClick={() => { setPan({ x: 32, y: 32 }); setZoom(1); }} title="Reset Viewport">
          <RotateCcw size={13} />
        </button>
        <button className="icon-btn" onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}>
          <Minus size={13} />
        </button>
        <span style={{ fontFamily: "var(--font-mono)", width: 42, textAlign: "center" }}>
          {Math.round(zoom * 100)}%
        </span>
        <button className="icon-btn" onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))))}>
          <Plus size={13} />
        </button>
        <button className="icon-btn bordered" onClick={exportJsonCanvas} title="Export JSON Canvas 1.0">
          <Download size={13} /> .canvas
        </button>
      </div>

      {/* Transform Stage */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "0 0",
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        {/* SVG Connectors */}
        <svg
          style={{
            position: "absolute",
            inset: 0,
            width: 2400,
            height: 1600,
            pointerEvents: "none",
            overflow: "visible",
          }}
        >
          {canvasEdges.map((edge) => {
            const a = canvasNodes.find((n) => n.id === edge.from);
            const b = canvasNodes.find((n) => n.id === edge.to);
            if (!a || !b) return null;
            const x1 = a.x + a.w / 2;
            const y1 = a.y + a.h / 2;
            const x2 = b.x + b.w / 2;
            const y2 = b.y + b.h / 2;
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            return (
              <g key={edge.id}>
                <path
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="var(--border-strong)"
                  strokeWidth={2}
                />
                {edge.label && (
                  <text
                    x={mx}
                    y={my - 6}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize={12}
                  >
                    {edge.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Cards */}
        {canvasNodes.map((node) => {
          const srcNote = node.type === "note" ? notes.find((n) => n.id === node.noteId) : null;
          const preview = srcNote
            ? srcNote.body
                .split("\n")
                .filter((l) => l.trim() && !l.startsWith("#"))
                .slice(0, 3)
                .join("\n")
            : "";

          return (
            <div
              key={node.id}
              className="canvas-card"
              style={{ left: node.x, top: node.y, width: node.w, minHeight: node.h }}
            >
              <div
                onPointerDown={(e) => startCardDrag(e, node.id, node.x, node.y)}
                style={{
                  padding: "8px 12px",
                  borderBottom: "1px solid var(--border-subtle)",
                  background: "var(--bg-sidebar)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  cursor: "grab",
                  fontSize: 12,
                }}
              >
                <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: "50%",
                      background: node.type === "note" ? "var(--accent)" : "var(--status-info)",
                      flexShrink: 0,
                    }}
                  />
                  {node.type === "note" ? srcNote?.title ?? "Missing Note" : node.title}
                </span>
                {node.type === "note" && node.noteId ? (
                  <button
                    onClick={() => setActiveNote(node.noteId!, true)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--link)",
                      fontSize: 11,
                      cursor: "pointer",
                    }}
                  >
                    Open
                  </button>
                ) : (
                  <span style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    Sticky
                  </span>
                )}
              </div>

              {node.type === "note" ? (
                <div
                  style={{
                    padding: 12,
                    fontSize: 12.5,
                    lineHeight: 1.6,
                    color: "var(--text-secondary)",
                    whiteSpace: "pre-wrap",
                    userSelect: "text",
                  }}
                >
                  {preview}
                </div>
              ) : (
                <textarea
                  value={node.text ?? ""}
                  onChange={(e) => updateStickyNode(node.id, e.target.value)}
                  style={{
                    flex: 1,
                    padding: 12,
                    border: "none",
                    background: "transparent",
                    fontSize: 12.5,
                    lineHeight: 1.6,
                    resize: "none",
                    outline: "none",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
