import { extractHeadings, extractWikilinks, formatRelativeTime } from "../lib/markdown";
import { useVaultStore } from "../store/useVaultStore";

export function RightInspector() {
  const { notes, activeNoteId, setActiveNote } = useVaultStore();
  const note = notes.find((n) => n.id === activeNoteId) ?? notes[0];
  if (!note) return null;

  const backlinks = notes.filter(
    (other) =>
      other.id !== note.id &&
      extractWikilinks(other.body).some((t) => t.toLowerCase() === note.title.toLowerCase())
  );

  const headings = extractHeadings(note.body);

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

        {/* Document Outline */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", marginBottom: 8 }}>
            Outline
          </div>
          {headings.length === 0 ? (
            <div style={{ color: "var(--text-muted)", fontStyle: "italic" }}>No headings</div>
          ) : (
            <div style={{ display: "grid", gap: 4 }}>
              {headings.map((h) => (
                <div
                  key={h.lineIndex}
                  style={{
                    paddingLeft: (h.level - 1) * 10,
                    color: "var(--text-secondary)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {h.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Version History */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", marginBottom: 8 }}>
            Local Checkpoints
          </div>
          <div style={{ display: "grid", gap: 6, fontSize: 11, color: "var(--text-secondary)" }}>
            <div style={{ padding: "7px 9px", borderRadius: 8, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: "var(--text-primary)", fontWeight: 500 }}>Current Frontier</span>
              <span>{formatRelativeTime(note.updatedAt)}</span>
            </div>
            <div style={{ padding: "7px 9px", borderRadius: 8, border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between" }}>
              <span>Loro Snapshot #12</span>
              <span>30m ago</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
