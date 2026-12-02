import { useEffect, useRef } from "react";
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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<PositionedNode[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const draw = () => {
      const rect = parent.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);

      const cs = getComputedStyle(document.documentElement);
      const fg = cs.getPropertyValue("--text-primary").trim();
      const muted = cs.getPropertyValue("--text-muted").trim();
      const accent = cs.getPropertyValue("--accent").trim();
      const border = cs.getPropertyValue("--border-strong").trim();

      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const radius = Math.min(rect.width, rect.height) * 0.3;

      const positioned: PositionedNode[] = notes.map((n, idx) => {
        const angle = (idx / Math.max(1, notes.length)) * Math.PI * 2 - Math.PI / 2;
        return {
          id: n.id,
          title: n.title,
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
        };
      });
      nodesRef.current = positioned;

      // Edges
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.6;
      notes.forEach((src) => {
        const srcPos = positioned.find((p) => p.id === src.id);
        if (!srcPos) return;
        extractWikilinks(src.body).forEach((targetTitle) => {
          const dstPos = positioned.find((p) => p.title.toLowerCase() === targetTitle.toLowerCase());
          if (dstPos) {
            ctx.beginPath();
            ctx.moveTo(srcPos.x, srcPos.y);
            ctx.lineTo(dstPos.x, dstPos.y);
            ctx.stroke();
          }
        });
      });

      // Nodes
      positioned.forEach((p) => {
        const active = p.id === activeNoteId;
        ctx.beginPath();
        ctx.arc(p.x, p.y, active ? 10 : 7, 0, Math.PI * 2);
        ctx.fillStyle = active ? accent : muted;
        ctx.fill();

        ctx.font = "500 12.5px Inter, -apple-system, sans-serif";
        ctx.fillStyle = fg;
        ctx.textAlign = "center";
        ctx.fillText(p.title, p.x, p.y + 24);
      });
    };

    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [notes, activeNoteId, theme]);

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = nodesRef.current.find((p) => Math.hypot(p.x - x, p.y - y) < 18);
    if (hit) setActiveNote(hit.id, true);
  };

  return (
    <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
      <canvas ref={canvasRef} onClick={onClick} style={{ width: "100%", height: "100%", display: "block", cursor: "pointer" }} />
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
        Knowledge Graph · Click any node to open note
      </div>
    </div>
  );
}
