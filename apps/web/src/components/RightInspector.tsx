import { useState } from "react";
import { ArrowUpRight, BookmarkPlus, History, Info, Link2, ListTree, RotateCcw } from "lucide-react";
import { extractHeadings, extractWikilinks, formatRelativeTime } from "../lib/markdown";
import { useVaultStore } from "../store/useVaultStore";

type InspectorTab = "info" | "outline" | "history";

export function RightInspector() {
  const {
    notes,
    checkpoints,
    activeNoteId,
    setActiveNote,
    saveCheckpoint,
    restoreCheckpoint,
    createNote,
  } = useVaultStore();

  const [tab, setTab] = useState<InspectorTab>("info");

  const activeNotes = notes.filter((n) => !n.trashedAt);
  const note = activeNotes.find((n) => n.id === activeNoteId) ?? activeNotes[0];
  if (!note) return null;

  const backlinks = activeNotes.filter(
    (other) =>
      other.id !== note.id &&
      extractWikilinks(other.body).some((t) => t.toLowerCase() === note.title.toLowerCase())
  );

  const outgoingTargets = Array.from(new Set(extractWikilinks(note.body)));

  const unlinkedMentions =
    note.title.trim().length >= 3
      ? activeNotes.filter(
          (other) =>
            other.id !== note.id &&
            !backlinks.some((b) => b.id === other.id) &&
            other.body.toLowerCase().includes(note.title.toLowerCase())
        )
      : [];

  const headings = extractHeadings(note.body);
  const noteCheckpoints = checkpoints.filter((c) => c.noteId === note.id);

  const words = note.body.trim() ? note.body.trim().split(/\s+/).length : 0;
  const chars = note.body.length;
  const readMins = Math.max(1, Math.ceil(words / 220));

  const scrollToHeading = (headingText: string) => {
    const els = Array.from(
      document.querySelectorAll(
        ".affine-prosemirror h1, .affine-prosemirror h2, .affine-prosemirror h3, .affine-prosemirror h4"
      )
    );
    const match = els.find((el) => el.textContent?.trim().toLowerCase() === headingText.toLowerCase());
    if (match) {
      match.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <aside className="inspector">
      {/* Tabbed Inspector Header (W9) */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          padding: "8px 10px",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        {(
          [
            { id: "info", label: "Info", Icon: Info },
            { id: "outline", label: "Outline", Icon: ListTree },
            { id: "history", label: "History", Icon: History },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`icon-btn ${tab === id ? "active" : ""}`}
            style={{ flex: 1, height: 28, fontSize: 11.5 }}
          >
            <Icon size={13} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: 14,
          display: "grid",
          gap: 20,
          alignContent: "start",
          fontSize: 12,
        }}
      >
        {tab === "info" && (
          <>
            {/* Live Document Stats */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 6,
                padding: 8,
                borderRadius: 9,
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-surface)",
                textAlign: "center",
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, fontFamily: "var(--font-mono)" }}>{words}</div>
                <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Words</div>
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, fontFamily: "var(--font-mono)" }}>{chars}</div>
                <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Chars</div>
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, fontFamily: "var(--font-mono)" }}>{readMins}m</div>
                <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Read</div>
              </div>
            </div>

            {/* Backlinks */}
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-muted)",
                  marginBottom: 8,
                }}
              >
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

            {/* Outgoing Links */}
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-muted)",
                  marginBottom: 8,
                }}
              >
                Outgoing Links ({outgoingTargets.length})
              </div>
              {outgoingTargets.length === 0 ? (
                <div style={{ color: "var(--text-muted)", fontStyle: "italic" }}>
                  Type <code>[[</code> to link another note.
                </div>
              ) : (
                <div style={{ display: "grid", gap: 5 }}>
                  {outgoingTargets.map((target) => {
                    const matched = activeNotes.find(
                      (n) => n.title.toLowerCase() === target.toLowerCase()
                    );
                    return (
                      <button
                        key={target}
                        onClick={() => {
                          if (matched) setActiveNote(matched.id, true);
                          else createNote("Projects", target, true);
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                          padding: "6px 9px",
                          borderRadius: 7,
                          border: "1px solid var(--border-subtle)",
                          background: "var(--bg-surface)",
                          color: matched ? "var(--link)" : "var(--text-muted)",
                          cursor: "pointer",
                          fontSize: 12,
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
                          <Link2 size={12} style={{ flexShrink: 0 }} />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {target}
                          </span>
                        </span>
                        <ArrowUpRight size={12} style={{ flexShrink: 0 }} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Unlinked Mentions */}
            {unlinkedMentions.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--text-muted)",
                    marginBottom: 8,
                  }}
                >
                  Unlinked Mentions ({unlinkedMentions.length})
                </div>
                <div style={{ display: "grid", gap: 5 }}>
                  {unlinkedMentions.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => setActiveNote(u.id, true)}
                      style={{
                        textAlign: "left",
                        padding: "6px 9px",
                        borderRadius: 7,
                        border: "1px dashed var(--border-subtle)",
                        background: "transparent",
                        color: "var(--text-secondary)",
                        cursor: "pointer",
                        fontSize: 11.5,
                      }}
                    >
                      {u.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {tab === "outline" && (
          <div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--text-muted)",
                marginBottom: 8,
              }}
            >
              Document Outline ({headings.length})
            </div>
            {headings.length === 0 ? (
              <div style={{ color: "var(--text-muted)", fontStyle: "italic" }}>No headings yet</div>
            ) : (
              <div style={{ display: "grid", gap: 2 }}>
                {headings.map((h) => (
                  <button
                    key={h.lineIndex}
                    onClick={() => scrollToHeading(h.text)}
                    style={{
                      textAlign: "left",
                      padding: "5px 6px",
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
        )}

        {tab === "history" && (
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 10,
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-muted)",
                }}
              >
                Checkpoints ({noteCheckpoints.length})
              </span>
              <button
                className="icon-btn bordered"
                style={{ height: 24, fontSize: 11, padding: "0 7px" }}
                onClick={() => saveCheckpoint(note.id)}
                title="Save local snapshot of this note"
              >
                <BookmarkPlus size={12} /> Save
              </button>
            </div>
            <div style={{ display: "grid", gap: 6, fontSize: 11, color: "var(--text-secondary)" }}>
              <div
                style={{
                  padding: "7px 9px",
                  borderRadius: 8,
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border-subtle)",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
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
                    <div
                      style={{
                        fontWeight: 500,
                        color: "var(--text-primary)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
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
        )}
      </div>
    </aside>
  );
}
