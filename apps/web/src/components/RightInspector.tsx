import { BookmarkPlus, RotateCcw } from "lucide-react";
import { extractHeadings, extractWikilinks, formatRelativeTime } from "../lib/markdown";
import { useVaultStore } from "../store/useVaultStore";

export function RightInspector() {
  const {
    notes,
    checkpoints,
    activeNoteId,
    setActiveNote,
    saveCheckpoint,
    restoreCheckpoint,
  } = useVaultStore();
  const note = notes.find((n) => n.id === activeNoteId) ?? notes[0];
  if (!note) return null;

  const backlinks = notes.filter(
    (other) =>
      other.id !== note.id &&
      extractWikilinks(other.body).some((t) => t.toLowerCase() === note.title.toLowerCase())
  );

  const headings = extractHeadings(note.body);
  const noteCheckpoints = checkpoints.filter((c) => c.noteId === note.id);

  const scrollToHeading = (headingText: string) => {
    const els = Array.from(document.querySelectorAll(".affine-prosemirror h1, .affine-prosemirror h2, .affine-prosemirror h3"));
    const match = els.find((el) => el.textContent?.trim().toLowerCase() === headingText.toLowerCase());
    if (match) {
      match.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <aside className="inspector">
      <div
        style={{
          padding: "12px 14px",
          borderBottom: "1px solid var(--border-subtle)",
          fontSize: 12.5,
          fontWeight: 600,
        }}
      >
        Inspector
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "grid", gap: 22, alignContent: "start", fontSize: 12 }}>
        {/* Backlinks */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", marginBottom: 8 }}>
            Backlinks ({backlinks.length})
          </div>
          {backlinks.length === 0 ? (
            <div style={{ color: "var(--text-muted)", fontStyle: "italic" }}>No incoming links yet.</div>
          ) : (
            <div style={{ display: "grid", gap: 6 }}>
              {backlinks.map((b) => (
                <button
                  key={b.id}
                  onClick={() => setActiveNote(b.id, true)}
                  style={{
                    textAlign: "left",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-surface)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 500, color: "var(--text-primary)" }}>{b.title}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                    {b.folder} · {formatRelativeTime(b.updatedAt)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Clickable Document Outline */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", marginBottom: 8 }}>
            Outline
          </div>
          {headings.length === 0 ? (
            <div style={{ color: "var(--text-muted)", fontStyle: "italic" }}>No headings</div>
          ) : (
            <div style={{ display: "grid", gap: 2 }}>
              {headings.map((h) => (
                <button
                  key={h.lineIndex}
                  onClick={() => scrollToHeading(h.text)}
                  style={{
                    textAlign: "left",
                    padding: "4px 6px",
                    paddingLeft: 6 + (h.level - 1) * 10,
                    border: "none",
                    borderRadius: 6,
                    background: "transparent",
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {h.text}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Real Save & Restore Local Checkpoints */}
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 8,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }}>
              Checkpoints ({noteCheckpoints.length})
            </span>
            <button
              className="icon-btn bordered"
              style={{ height: 22, fontSize: 11, padding: "0 6px" }}
              onClick={() => saveCheckpoint(note.id)}
              title="Save local snapshot of this note"
            >
              <BookmarkPlus size={12} /> Save
            </button>
          </div>
          <div style={{ display: "grid", gap: 6, fontSize: 11, color: "var(--text-secondary)" }}>
            <div style={{ padding: "7px 9px", borderRadius: 8, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "var(--text-primary)", fontWeight: 500 }}>Current</span>
              <span>{formatRelativeTime(note.updatedAt)}</span>
            </div>
            {noteCheckpoints.map((cp) => (
              <div
                key={cp.id}
                style={{
                  padding: "7px 9px",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {cp.label}
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                    {formatRelativeTime(cp.createdAt)}
                  </div>
                </div>
                <button
                  className="icon-btn"
                  style={{ height: 22, padding: "0 5px" }}
                  onClick={() => restoreCheckpoint(cp.id)}
                  title="Restore this snapshot"
                >
                  <RotateCcw size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
