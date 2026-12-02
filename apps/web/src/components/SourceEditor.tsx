import { Download } from "lucide-react";
import { parseMarkdownIntoNotePatch, sanitizeFilename, serializeNoteMarkdown } from "../lib/markdown";
import { useVaultStore } from "../store/useVaultStore";

export function SourceEditor() {
  const { notes, activeNoteId, updateNote } = useVaultStore();
  const note = notes.find((n) => n.id === activeNoteId) ?? notes[0];
  if (!note) return null;

  const fullMarkdown = serializeNoteMarkdown(note);

  const exportMarkdownFile = () => {
    const blob = new Blob([fullMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sanitizeFilename(note.title)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "24px 32px", minHeight: 0, userSelect: "text" }}>
      <div
        style={{
          maxWidth: 820,
          width: "100%",
          margin: "0 auto",
          flex: 1,
          display: "flex",
          flexDirection: "column",
          borderRadius: 12,
          border: "1px solid var(--border-subtle)",
          background: "var(--bg-surface)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "8px 14px",
            borderBottom: "1px solid var(--border-subtle)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 12,
            color: "var(--text-secondary)",
          }}
        >
          <span style={{ fontFamily: "var(--font-mono)" }}>
            {note.folder}/{sanitizeFilename(note.title)}.md
          </span>
          <button className="icon-btn bordered" onClick={exportMarkdownFile}>
            <Download size={13} /> Export .md
          </button>
        </div>
        <textarea
          value={fullMarkdown}
          spellCheck={false}
          onChange={(e) => {
            const patch = parseMarkdownIntoNotePatch(e.target.value);
            updateNote(note.id, patch);
          }}
          style={{
            flex: 1,
            width: "100%",
            padding: 20,
            border: "none",
            background: "transparent",
            fontFamily: "var(--font-mono)",
            fontSize: 14,
            lineHeight: 1.75,
            resize: "none",
            outline: "none",
          }}
        />
      </div>
    </div>
  );
}
