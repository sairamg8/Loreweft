import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { FileText, Plus } from "lucide-react";
import { useVaultStore } from "../../store/useVaultStore";

interface WikilinkMenuProps {
  editor: Editor;
  open: boolean;
  query: string;
  position: { top: number; left: number };
  range: { from: number; to: number } | null;
  onClose: () => void;
}

export function WikilinkMenu({
  editor,
  open,
  query,
  position,
  range,
  onClose,
}: WikilinkMenuProps) {
  const { notes, createNote } = useVaultStore();
  const [selectedIndex, setSelectedIndex] = useState(0);

  const q = query.trim().toLowerCase();
  const liveNotes = notes.filter((n) => !n.trashedAt);
  const matches = liveNotes.filter((n) => !q || n.title.toLowerCase().includes(q));
  const exactMatch = liveNotes.some((n) => n.title.toLowerCase() === q);
  const showCreate = q.length > 0 && !exactMatch;
  const totalCount = matches.length + (showCreate ? 1 : 0);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const insertLink = (title: string, shouldCreate = false) => {
    if (shouldCreate) {
      // Create note silently without ripping focus away from the active document
      createNote("Projects", title, false);
    }
    if (range) {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent(`[[${title}]] `)
        .run();
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((i) => (totalCount ? (i + 1) % totalCount : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((i) => (totalCount ? (i - 1 + totalCount) % totalCount : 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        if (selectedIndex < matches.length) {
          insertLink(matches[selectedIndex].title);
        } else if (showCreate) {
          insertLink(query.trim(), true);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, matches, selectedIndex, showCreate, query, range]);

  if (!open) return null;

  const clampedTop = Math.max(12, Math.min(position.top + 8, window.innerHeight - 280));
  const clampedLeft = Math.max(12, Math.min(position.left, window.innerWidth - 280));

  return (
    <div
      className="affine-floating-menu"
      style={{
        position: "fixed",
        top: clampedTop,
        left: clampedLeft,
        width: 264,
        maxWidth: "calc(100vw - 24px)",
        maxHeight: 260,
        overflowY: "auto",
        zIndex: 82,
        padding: 6,
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div
        style={{
          padding: "4px 8px",
          fontSize: 10.5,
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.06em",
          color: "var(--text-muted)",
        }}
      >
        Link to Vault Note
      </div>

      {matches.map((n, idx) => (
        <button
          key={n.id}
          onMouseEnter={() => setSelectedIndex(idx)}
          onClick={() => insertLink(n.title)}
          className={`affine-menu-item ${selectedIndex === idx ? "selected" : ""}`}
        >
          <span className="affine-menu-icon">
            <FileText size={14} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 500, fontSize: 12.5, color: "var(--text-primary)" }}>{n.title}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{n.folder}</div>
          </div>
        </button>
      ))}

      {showCreate && (
        <button
          onMouseEnter={() => setSelectedIndex(matches.length)}
          onClick={() => insertLink(query.trim(), true)}
          className={`affine-menu-item ${selectedIndex === matches.length ? "selected" : ""}`}
        >
          <span className="affine-menu-icon">
            <Plus size={14} />
          </span>
          <div>
            <div style={{ fontWeight: 500, fontSize: 12.5, color: "var(--accent)" }}>
              Create “{query.trim()}”
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>New vault note</div>
          </div>
        </button>
      )}
    </div>
  );
}
