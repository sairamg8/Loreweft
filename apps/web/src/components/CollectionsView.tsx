import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { extractWikilinks } from "../lib/markdown";
import { STATUS_ORDER, useVaultStore } from "../store/useVaultStore";
import type { NoteStatus } from "../types/vault";

export function CollectionsView() {
  const { notes, setActiveNote, updateNote } = useVaultStore();
  const [view, setView] = useState<"table" | "board">("table");

  const statusLabel: Record<NoteStatus, string> = {
    backlog: "Backlog",
    "in-progress": "In Progress",
    done: "Done",
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "32px 40px", userSelect: "text" }}>
      <div style={{ maxWidth: 1020, margin: "0 auto", display: "grid", gap: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 650, letterSpacing: "-0.02em" }}>
              Vault Collection — Roadmap &amp; Knowledge
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
              Live SQL-style view over YAML frontmatter. Mutating status updates the underlying note directly.
            </p>
          </div>
          <div className="mode-bar">
            <button className={`mode-btn ${view === "table" ? "active" : ""}`} onClick={() => setView("table")}>
              Table
            </button>
            <button className={`mode-btn ${view === "board" ? "active" : ""}`} onClick={() => setView("board")}>
              Kanban Board
            </button>
          </div>
        </div>

        {view === "table" ? (
          <div
            style={{
              borderRadius: 12,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface)",
              overflowX: "auto",
            }}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Folder</th>
                  <th>Status</th>
                  <th>Tags</th>
                  <th style={{ textAlign: "right" }}>Links</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((n) => (
                  <tr key={n.id}>
                    <td>
                      <button
                        onClick={() => setActiveNote(n.id, true)}
                        style={{
                          background: "none",
                          border: "none",
                          fontWeight: 500,
                          color: "var(--text-primary)",
                          cursor: "pointer",
                          padding: 0,
                        }}
                      >
                        {n.title}
                      </button>
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>{n.folder}</td>
                    <td>
                      <select
                        value={n.status}
                        onChange={(e) => updateNote(n.id, { status: e.target.value as NoteStatus })}
                        style={{
                          padding: "3px 8px",
                          borderRadius: 999,
                          border: "1px solid var(--border-subtle)",
                          background: "var(--bg-app)",
                          fontSize: 12,
                          cursor: "pointer",
                        }}
                      >
                        {STATUS_ORDER.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ color: "var(--link)", fontSize: 12 }}>
                      {n.tags.map((t) => `#${t}`).join(" ")}
                    </td>
                    <td style={{ textAlign: "right", fontFamily: "var(--font-mono)", color: "var(--text-muted)" }}>
                      {extractWikilinks(n.body).length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="kanban-grid">
            {STATUS_ORDER.map((status) => {
              const items = notes.filter((n) => n.status === status);
              return (
                <div
                  key={status}
                  style={{
                    borderRadius: 12,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-sidebar)",
                    padding: 12,
                    display: "grid",
                    gap: 10,
                    alignContent: "start",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, fontWeight: 600 }}>
                    <span>{statusLabel[status]}</span>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)" }}>
                      {items.length}
                    </span>
                  </div>
                  {items.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        padding: 12,
                        borderRadius: 9,
                        border: "1px solid var(--border-subtle)",
                        background: "var(--bg-surface)",
                        display: "grid",
                        gap: 8,
                      }}
                    >
                      <button
                        onClick={() => setActiveNote(n.id, true)}
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          textAlign: "left",
                          fontWeight: 600,
                          fontSize: 13,
                          cursor: "pointer",
                        }}
                      >
                        {n.title}
                      </button>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "var(--text-secondary)" }}>
                        <span>{n.folder}</span>
                        <button
                          className="icon-btn bordered"
                          style={{ height: 24, fontSize: 11 }}
                          onClick={() => {
                            const next = STATUS_ORDER[(STATUS_ORDER.indexOf(n.status) + 1) % STATUS_ORDER.length];
                            updateNote(n.id, { status: next });
                          }}
                        >
                          Move <ArrowRight size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
