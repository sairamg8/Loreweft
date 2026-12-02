import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useVaultStore } from "../store/useVaultStore";
import type { NoteStatus } from "../types/vault";

export function PageEditor() {
  const { notes, activeNoteId, updateNote, deleteNote, setActiveNote } = useVaultStore();
  const note = notes.find((n) => n.id === activeNoteId) ?? notes[0];
  if (!note) return null;

  const lines = note.body.split("\n");

  const updateLine = (idx: number, nextLine: string) => {
    const copy = [...lines];
    copy[idx] = nextLine;
    updateNote(note.id, { body: copy.join("\n") });
  };

  const renderInline = (text: string): ReactNode[] => {
    const parts = text.split(/(\[\[[^\]]+\]\]|`[^`]+`|\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("[[") && part.endsWith("]]")) {
        const inner = part.slice(2, -2);
        const [rawTarget, alias] = inner.split("|");
        const targetTitle = rawTarget.split("#")[0].trim();
        return (
          <span
            key={i}
            className="wikilink"
            onClick={(e) => {
              e.stopPropagation();
              const found = notes.find(
                (n) => n.title.toLowerCase() === targetTitle.toLowerCase()
              );
              if (found) setActiveNote(found.id, true);
            }}
          >
            {alias ? alias.trim() : targetTitle}
          </span>
        );
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={i}>{part.slice(1, -1)}</code>;
      }
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i}>{part.slice(2, -2)}</strong>;
      }
      return <span key={i}>{part}</span>;
    });
  };

  // Group callout lines together for clean rendering
  const blocks: Array<{ kind: "callout"; title: string; body: string; key: number } | { kind: "line"; line: string; idx: number }> = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith("> [!")) {
      const title = line.replace(/^>\s*\[!\w+\]\s*/, "");
      const bodyLines: string[] = [];
      const startKey = i;
      i++;
      while (i < lines.length && lines[i].startsWith(">")) {
        bodyLines.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ kind: "callout", title, body: bodyLines.join(" "), key: startKey });
      continue;
    }
    blocks.push({ kind: "line", line, idx: i });
    i++;
  }

  return (
    <div className="page-scroll">
      <article className="lore-prose">
        {/* YAML Frontmatter Properties Bar */}
        <div className="properties-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              color: "var(--text-muted)",
            }}
          >
            <span style={{ fontWeight: 600, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Properties (YAML Frontmatter)
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}>id: {note.id}</span>
              {notes.length > 1 && (
                <button
                  onClick={() => deleteNote(note.id)}
                  title="Delete note"
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--text-muted)",
                    cursor: "pointer",
                    display: "inline-flex",
                  }}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="prop-grid">
            <div className="prop-cell">
              <span style={{ color: "var(--text-secondary)" }}>status</span>
              <select
                value={note.status}
                onChange={(e) => updateNote(note.id, { status: e.target.value as NoteStatus })}
                style={{
                  background: "transparent",
                  border: "none",
                  fontWeight: 600,
                  cursor: "pointer",
                  outline: "none",
                }}
              >
                <option value="backlog">backlog</option>
                <option value="in-progress">in-progress</option>
                <option value="done">done</option>
              </select>
            </div>
            <div className="prop-cell">
              <span style={{ color: "var(--text-secondary)" }}>folder</span>
              <span style={{ fontWeight: 500 }}>{note.folder}</span>
            </div>
            <div className="prop-cell">
              <span style={{ color: "var(--text-secondary)" }}>tags</span>
              <span style={{ color: "var(--link)", fontWeight: 500 }}>
                {note.tags.map((t) => `#${t}`).join(" ")}
              </span>
            </div>
          </div>
        </div>

        {/* Editable Title */}
        <h1
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          onBlur={(e) => {
            const val = e.currentTarget.innerText.trim();
            if (val && val !== note.title) updateNote(note.id, { title: val });
          }}
        >
          {note.title}
        </h1>

        {/* Rendered Interactive Blocks */}
        <div>
          {blocks.map((b) => {
            if (b.kind === "callout") {
              return (
                <div key={`c-${b.key}`} className="callout-box">
                  <div
                    style={{
                      fontWeight: 600,
                      marginBottom: 4,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: "var(--accent)",
                      }}
                    />
                    {renderInline(b.title)}
                  </div>
                  <div style={{ color: "var(--text-secondary)" }}>{renderInline(b.body)}</div>
                </div>
              );
            }

            const { line, idx } = b;
            if (line.startsWith("## ")) {
              return (
                <div key={idx} className="block-row">
                  <span className="block-handle">⋮⋮</span>
                  <h2
                    contentEditable
                    suppressContentEditableWarning
                    spellCheck={false}
                    style={{ flex: 1, margin: "14px 0 6px" }}
                    onBlur={(e) => updateLine(idx, `## ${e.currentTarget.innerText.trim()}`)}
                  >
                    {line.slice(3)}
                  </h2>
                </div>
              );
            }

            if (line.startsWith("- [x] ") || line.startsWith("- [ ] ")) {
              const checked = line.startsWith("- [x] ");
              return (
                <div key={idx} className="block-row">
                  <span className="block-handle">⋮⋮</span>
                  <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 10, padding: "2px 0" }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        updateLine(
                          idx,
                          checked ? line.replace("- [x] ", "- [ ] ") : line.replace("- [ ] ", "- [x] ")
                        )
                      }
                      style={{ marginTop: 6, accentColor: "var(--accent)", cursor: "pointer" }}
                    />
                    <span
                      style={{
                        textDecoration: checked ? "line-through" : "none",
                        color: checked ? "var(--text-muted)" : "var(--text-primary)",
                      }}
                    >
                      {renderInline(line.slice(6))}
                    </span>
                  </div>
                </div>
              );
            }

            if (line.startsWith("- ")) {
              return (
                <div key={idx} className="block-row">
                  <span className="block-handle">⋮⋮</span>
                  <div style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 10, padding: "2px 0" }}>
                    <span style={{ color: "var(--text-muted)" }}>•</span>
                    <div
                      contentEditable
                      suppressContentEditableWarning
                      spellCheck={false}
                      style={{ flex: 1, outline: "none" }}
                      onBlur={(e) => updateLine(idx, `- ${e.currentTarget.innerText.trim()}`)}
                    >
                      {renderInline(line.slice(2))}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={idx} className="block-row">
                <span className="block-handle">⋮⋮</span>
                <p
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck={false}
                  style={{ flex: 1 }}
                  onBlur={(e) => updateLine(idx, e.currentTarget.innerText.trim())}
                >
                  {renderInline(line)}
                </p>
              </div>
            );
          })}
        </div>

        {/* Footer Block Actions */}
        <div
          style={{
            marginTop: 28,
            paddingTop: 16,
            borderTop: "1px solid var(--border-subtle)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            fontSize: 12,
            color: "var(--text-muted)",
          }}
        >
          <span>Click any block to edit inline · Toggle Source .md with ⌘E</span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              className="icon-btn bordered"
              onClick={() => updateNote(note.id, { body: `${note.body}\n\nNew paragraph block.` })}
            >
              <Plus size={13} /> Paragraph
            </button>
            <button
              className="icon-btn bordered"
              onClick={() => updateNote(note.id, { body: `${note.body}\n- [ ] New task` })}
            >
              <Plus size={13} /> Task
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}
