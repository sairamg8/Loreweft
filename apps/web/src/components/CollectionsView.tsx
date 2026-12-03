import { useState } from "react";
import { ArrowRight, ArrowUpDown, Bookmark, Plus, Search, X } from "lucide-react";
import { extractWikilinks } from "../lib/markdown";
import { STATUS_ORDER, useVaultStore } from "../store/useVaultStore";
import type { NoteStatus } from "../types/vault";

export function CollectionsView() {
  const {
    notes,
    savedCollections,
    setActiveNote,
    updateNote,
    createNote,
    addSavedCollection,
    deleteSavedCollection,
  } = useVaultStore();
  const [activeColId, setActiveColId] = useState<string>(savedCollections[0]?.id ?? "col_all");
  const [view, setView] = useState<"table" | "board">("table");
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<NoteStatus | "all">("all");
  const [sortBy, setSortBy] = useState<"updatedAt" | "title" | "status">("updatedAt");
  const [sortAsc, setSortAsc] = useState(false);

  const activeCollection = savedCollections.find((c) => c.id === activeColId) ?? savedCollections[0];

  const statusLabel: Record<NoteStatus, string> = {
    backlog: "Backlog",
    "in-progress": "In Progress",
    done: "Done",
  };

  const q = filter.trim().toLowerCase();
  const filtered = notes
    .filter((n) => !n.trashedAt)
    .filter((n) => {
      if (activeCollection?.onlyFavorites && !n.favorite) return false;
      const effStatus =
        statusFilter !== "all"
          ? statusFilter
          : activeCollection?.filterStatus && activeCollection.filterStatus !== "all"
          ? activeCollection.filterStatus
          : "all";
      if (effStatus !== "all" && n.status !== effStatus) return false;
      if (activeCollection?.filterTag && !n.tags.includes(activeCollection.filterTag)) return false;
      if (activeCollection?.filterFolder && n.folder !== activeCollection.filterFolder) return false;
      return (
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.folder.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortBy === "title") cmp = a.title.localeCompare(b.title);
      else if (sortBy === "status") cmp = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
      else cmp = a.updatedAt - b.updatedAt;
      return sortAsc ? cmp : -cmp;
    });

  const saveCurrentFilterAsCollection = () => {
    const label = filter.trim()
      ? `Search: ${filter.trim()}`
      : statusFilter !== "all"
      ? `Status: ${statusLabel[statusFilter]}`
      : `Collection #${savedCollections.length + 1}`;
    addSavedCollection({
      name: label,
      filterStatus: statusFilter,
      filterTag: filter.trim().startsWith("#") ? filter.trim().slice(1) : undefined,
      viewMode: view === "board" ? "kanban" : "table",
    });
  };

  const toggleSort = (col: "updatedAt" | "title" | "status") => {
    if (sortBy === col) setSortAsc((v) => !v);
    else {
      setSortBy(col);
      setSortAsc(col === "title");
    }
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "28px 36px", userSelect: "text" }}>
      <div style={{ maxWidth: 1020, margin: "0 auto", display: "grid", gap: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 650, letterSpacing: "-0.02em" }}>
              Vault Collection — Roadmap &amp; Knowledge
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
              Live SQL-style view over YAML frontmatter. Mutating status updates the underlying note directly.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "4px 10px",
                borderRadius: 8,
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-surface)",
                fontSize: 12,
              }}
            >
              <Search size={13} style={{ color: "var(--text-muted)" }} />
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter notes or #tags..."
                style={{ border: "none", background: "transparent", outline: "none", width: 150, fontSize: 12 }}
              />
            </div>

            <div className="mode-bar">
              <button className={`mode-btn ${view === "table" ? "active" : ""}`} onClick={() => setView("table")}>
                Table
              </button>
              <button className={`mode-btn ${view === "board" ? "active" : ""}`} onClick={() => setView("board")}>
                Kanban Board
              </button>
            </div>

            <button
              onClick={() => createNote("Projects", "New Collection Note")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "6px 11px",
                borderRadius: 8,
                border: "none",
                background: "var(--accent)",
                color: "var(--accent-fg)",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <Plus size={13} /> New Note
            </button>
          </div>
        </div>

        {/* Saved Dynamic Collections Strip (W2) */}
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
          {savedCollections.map((col) => {
            const active = col.id === activeCollection?.id;
            return (
              <div
                key={col.id}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "4px 10px",
                  borderRadius: 999,
                  border: `1px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                  background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                }}
              >
                <button
                  onClick={() => {
                    setActiveColId(col.id);
                    setStatusFilter("all");
                    setView(col.viewMode === "kanban" ? "board" : "table");
                  }}
                  style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", gap: 5 }}
                >
                  <Bookmark size={11} />
                  <span>{col.name}</span>
                </button>
                {savedCollections.length > 1 && (
                  <button
                    onClick={() => deleteSavedCollection(col.id)}
                    title="Remove saved collection"
                    style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: 0, display: "inline-flex" }}
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          })}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as NoteStatus | "all")}
            style={{
              height: 28,
              borderRadius: 8,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface)",
              fontSize: 11.5,
              padding: "0 8px",
            }}
          >
            <option value="all">Status: All</option>
            <option value="backlog">Backlog</option>
            <option value="in-progress">In Progress</option>
            <option value="done">Done</option>
          </select>
          <button
            className="icon-btn bordered"
            onClick={saveCurrentFilterAsCollection}
            style={{ height: 28, fontSize: 11.5 }}
            title="Save current filter as a Dynamic Collection"
          >
            <Plus size={12} /> Save View
          </button>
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
                  <th>
                    <button
                      onClick={() => toggleSort("title")}
                      style={{ background: "none", border: "none", display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer", fontWeight: 500 }}
                    >
                      Title <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th>Folder</th>
                  <th>
                    <button
                      onClick={() => toggleSort("status")}
                      style={{ background: "none", border: "none", display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer", fontWeight: 500 }}
                    >
                      Status <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th>Tags</th>
                  <th style={{ textAlign: "right" }}>Links</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((n) => (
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
              const items = filtered.filter((n) => n.status === status);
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
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-muted)" }}>
                        {items.length}
                      </span>
                      <button
                        className="icon-btn"
                        style={{ height: 22, padding: "0 4px" }}
                        title={`Add note in ${statusLabel[status]}`}
                        onClick={() => createNote("Projects", "Untitled Note", true, status)}
                      >
                        <Plus size={12} />
                      </button>
                    </div>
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
