import { useCallback, useEffect, useRef, useState } from "react";
import { extractWikilinks } from "../lib/markdown";
import { useVaultStore } from "../store/useVaultStore";

interface PositionedNode {
  id: string;
  title: string;
  x: number;
  y: number;
}

export function GraphView() {
  const { notes, activeNoteId, theme, setActiveNote } = useVaultStore();
  const liveNotes = notes.filter((n) => !n.trashedAt);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<PositionedNode[]>([]);
  const draggingRef = useRef<{ id: string; moved: boolean } | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const ensurePositions = useCallback((width: number, height: number) => {
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.3;
    const existing = new Map(nodesRef.current.map((n) => [n.id, n]));

    nodesRef.current = liveNotes.map((n, idx) => {
      const prev = existing.get(n.id);
      if (prev) return { ...prev, title: n.title };
      const angle = (idx / Math.max(1, liveNotes.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        id: n.id,
        title: n.title,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      };
    });
  }, [liveNotes]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const rect = parent.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ensurePositions(rect.width, rect.height);
    const positioned = nodesRef.current;

    const cs = getComputedStyle(document.documentElement);
    const fg = cs.getPropertyValue("--text-primary").trim();
    const muted = cs.getPropertyValue("--text-muted").trim();
    const accent = cs.getPropertyValue("--accent").trim();
    const border = cs.getPropertyValue("--border-strong").trim();

    // Draw edges (highlight edges connected to hovered node)
    liveNotes.forEach((src) => {
      const srcPos = positioned.find((p) => p.id === src.id);
      if (!srcPos) return;
      extractWikilinks(src.body).forEach((targetTitle) => {
        const dstPos = positioned.find((p) => p.title.toLowerCase() === targetTitle.toLowerCase());
        if (dstPos) {
          const isHighlighted = hoveredId && (srcPos.id === hoveredId || dstPos.id === hoveredId);
          ctx.strokeStyle = isHighlighted ? accent : border;
          ctx.lineWidth = isHighlighted ? 2.2 : 1.4;
          ctx.beginPath();
          ctx.moveTo(srcPos.x, srcPos.y);
          ctx.lineTo(dstPos.x, dstPos.y);
          ctx.stroke();
        }
      });
    });

    // Draw nodes
    positioned.forEach((p) => {
      const active = p.id === activeNoteId;
      const hovered = p.id === hoveredId;
      ctx.beginPath();
      ctx.arc(p.x, p.y, hovered ? 11 : active ? 10 : 7, 0, Math.PI * 2);
      ctx.fillStyle = hovered || active ? accent : muted;
      ctx.fill();

      ctx.font = `${hovered || active ? "600" : "500"} 12.5px Inter, -apple-system, sans-serif`;
      ctx.fillStyle = fg;
      ctx.textAlign = "center";
      ctx.fillText(p.title, p.x, p.y + 24);
    });
  }, [liveNotes, activeNoteId, theme, hoveredId, ensurePositions]);

  useEffect(() => {
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [draw]);

  const hitTest = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return { x, y, node: nodesRef.current.find((p) => Math.hypot(p.x - x, p.y - y) < 18) };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { node } = hitTest(e);
    if (node) {
      draggingRef.current = { id: node.id, moved: false };
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, node } = hitTest(e);
    if (draggingRef.current) {
      const target = nodesRef.current.find((p) => p.id === draggingRef.current?.id);
      if (target) {
        target.x = x;
        target.y = y;
        draggingRef.current.moved = true;
        draw();
      }
      return;
    }
    const nextHover = node?.id ?? null;
    if (nextHover !== hoveredId) setHoveredId(nextHover);
  };

  const onPointerUp = () => {
    if (draggingRef.current && !draggingRef.current.moved) {
      setActiveNote(draggingRef.current.id, true);
    }
    draggingRef.current = null;
  };

  return (
    <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          cursor: hoveredId ? "pointer" : "default",
          touchAction: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 14,
          left: 14,
          padding: "6px 12px",
          borderRadius: 9,
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-subtle)",
          fontSize: 12,
          color: "var(--text-secondary)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        Knowledge Graph · Hover to highlight links · Drag nodes · Click to open note
      </div>
    </div>
  );
}
