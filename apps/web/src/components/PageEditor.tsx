import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Link from "@tiptap/extension-link";
import { ChevronDown, ChevronRight, GripVertical, Plus, Trash2 } from "lucide-react";
import { editorJsonToMarkdown, markdownToEditorHtml } from "../lib/editorMarkdown";
import { useVaultStore } from "../store/useVaultStore";
import type { NoteStatus } from "../types/vault";
import { BubbleToolbar } from "./editor/BubbleToolbar";
import { Callout } from "./editor/CalloutExtension";
import { SlashMenu } from "./editor/SlashMenu";
import { WikilinkMenu } from "./editor/WikilinkMenu";

export function PageEditor() {
  const { notes, activeNoteId, updateNote, deleteNote, setActiveNote } = useVaultStore();
  const note = notes.find((n) => n.id === activeNoteId) ?? notes[0];

  const [propsExpanded, setPropsExpanded] = useState(false);
  const [slashState, setSlashState] = useState<{
    open: boolean;
    query: string;
    position: { top: number; left: number };
    range: { from: number; to: number } | null;
  }>({ open: false, query: "", position: { top: 0, left: 0 }, range: null });

  const [wikiState, setWikiState] = useState<{
    open: boolean;
    query: string;
    position: { top: number; left: number };
    range: { from: number; to: number } | null;
  }>({ open: false, query: "", position: { top: 0, left: 0 }, range: null });

  const [gutterTop, setGutterTop] = useState<number | null>(null);
  const hoveredBlockPos = useRef<number | null>(null);
  const editorWrapRef = useRef<HTMLDivElement>(null);
  const lastNoteIdRef = useRef<string | null>(null);
  const suppressSyncRef = useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: "Type '/' for commands, '[[' to link a note...",
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Underline,
      Highlight.configure({ multicolor: false }),
      Link.configure({ openOnClick: false }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Callout,
    ],
    content: note ? markdownToEditorHtml(note.body) : "",
    editorProps: {
      attributes: {
        class: "affine-prosemirror",
        spellcheck: "false",
      },
      handleClick: (_view, _pos, event) => {
        // Click on [[Note Title]] text to jump straight to that note
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const text = target.textContent ?? "";
        const match = text.match(/\[\[([^\]|#]+)/);
        if (match && (event.metaKey || event.ctrlKey || target.classList.contains("wikilink"))) {
          const dest = notes.find(
            (n) => n.title.toLowerCase() === match[1].trim().toLowerCase()
          );
          if (dest) {
            setActiveNote(dest.id, true);
            return true;
          }
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (suppressSyncRef.current || !note) return;

      // 1. Detect /slash command and [[wikilink trigger at caret
      const { from, empty } = ed.state.selection;
      if (empty) {
        const $from = ed.state.selection.$from;
        const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc");

        const slashMatch = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
        if (slashMatch) {
          const query = slashMatch[1];
          const rangeFrom = from - query.length - 1;
          const coords = ed.view.coordsAtPos(from);
          setSlashState({
            open: true,
            query,
            position: { top: coords.bottom, left: coords.left },
            range: { from: rangeFrom, to: from },
          });
          setWikiState((s) => (s.open ? { ...s, open: false } : s));
        } else {
          setSlashState((s) => (s.open ? { ...s, open: false } : s));
        }

        const wikiMatch = textBefore.match(/\[\[([^\]\n]*)$/);
        if (wikiMatch) {
          const query = wikiMatch[1];
          const rangeFrom = from - query.length - 2;
          const coords = ed.view.coordsAtPos(from);
          setWikiState({
            open: true,
            query,
            position: { top: coords.bottom, left: coords.left },
            range: { from: rangeFrom, to: from },
          });
          setSlashState((s) => (s.open ? { ...s, open: false } : s));
        } else {
          setWikiState((s) => (s.open ? { ...s, open: false } : s));
        }
      }

      // 2. Persist Markdown back to vault store
      const md = editorJsonToMarkdown(ed.getJSON());
      if (md !== note.body) {
        updateNote(note.id, { body: md });
      }
    },
  });

  // Sync editor content when switching notes
  useEffect(() => {
    if (!editor || !note) return;
    if (lastNoteIdRef.current !== note.id) {
      suppressSyncRef.current = true;
      editor.commands.setContent(markdownToEditorHtml(note.body));
      suppressSyncRef.current = false;
      lastNoteIdRef.current = note.id;
      setSlashState((s) => ({ ...s, open: false }));
      setWikiState((s) => ({ ...s, open: false }));
    }
  }, [editor, note]);

  // Track hovered top-level block for AFFiNE left gutter (+ / ⋮⋮)
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!editor || !editorWrapRef.current) return;
      const pmDom = editor.view.dom;
      const wrapRect = editorWrapRef.current.getBoundingClientRect();
      const children = Array.from(pmDom.children) as HTMLElement[];
      for (const child of children) {
        const rect = child.getBoundingClientRect();
        if (e.clientY >= rect.top - 4 && e.clientY <= rect.bottom + 4) {
          setGutterTop(rect.top - wrapRect.top + 3);
          try {
            hoveredBlockPos.current = editor.view.posAtDOM(child, 0);
          } catch {
            hoveredBlockPos.current = null;
          }
          return;
        }
      }
    },
    [editor]
  );

  const insertBlockAndSlash = () => {
    if (!editor) return;
    const pos = hoveredBlockPos.current ?? editor.state.doc.content.size;
    const resolved = editor.state.doc.resolve(Math.min(pos, editor.state.doc.content.size));
    const endOfBlock = resolved.depth >= 1 ? resolved.after(1) : editor.state.doc.content.size;
    editor
      .chain()
      .focus()
      .insertContentAt(endOfBlock, { type: "paragraph", content: [{ type: "text", text: "/" }] })
      .setTextSelection(endOfBlock + 2)
      .run();
  };

  if (!note) return null;

  return (
    <div className="page-scroll">
      <article className="lore-prose">
        {/* Compact AFFiNE-style Title */}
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

        {/* Collapsible Properties Strip (Clean AFFiNE Meta Bar) */}
        <div style={{ marginBottom: 20 }}>
          <button
            onClick={() => setPropsExpanded((v) => !v)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "3px 8px",
              borderRadius: 6,
              border: "none",
              background: "transparent",
              color: "var(--text-muted)",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {propsExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span>Properties</span>
            <span style={{ opacity: 0.7 }}>· {note.status}</span>
            <span style={{ color: "var(--link)" }}>{note.tags.map((t) => `#${t}`).join(" ")}</span>
          </button>

          {propsExpanded && (
            <div className="properties-card" style={{ marginTop: 8, marginBottom: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", fontSize: 11 }}>
                <span style={{ fontFamily: "var(--font-mono)" }}>id: {note.id}</span>
                {notes.length > 1 && (
                  <button
                    onClick={() => deleteNote(note.id)}
                    title="Delete note"
                    style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              <div className="prop-grid">
                <div className="prop-cell">
                  <span style={{ color: "var(--text-secondary)" }}>status</span>
                  <select
                    value={note.status}
                    onChange={(e) => updateNote(note.id, { status: e.target.value as NoteStatus })}
                    style={{ background: "transparent", border: "none", fontWeight: 600, cursor: "pointer", outline: "none" }}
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
          )}
        </div>

        {/* TipTap / ProseMirror AFFiNE-Style Rich Block Surface */}
        <div
          ref={editorWrapRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setGutterTop(null)}
          style={{ position: "relative", minHeight: 420 }}
        >
          {/* Floating Left Gutter (+ and ⋮⋮ handle on hovered block) */}
          {gutterTop !== null && (
            <div
              className="affine-block-gutter"
              style={{ top: gutterTop }}
              onMouseDown={(e) => e.preventDefault()}
            >
              <button
                className="affine-gutter-btn"
                title="Insert block below (/)"
                onClick={insertBlockAndSlash}
              >
                <Plus size={14} />
              </button>
              <button
                className="affine-gutter-btn"
                title="Block handle"
                onClick={insertBlockAndSlash}
              >
                <GripVertical size={14} />
              </button>
            </div>
          )}

          <EditorContent editor={editor} />
        </div>
      </article>

      {/* Floating AFFiNE Selection Bubble Toolbar */}
      {editor && <BubbleToolbar editor={editor} />}

      {/* Floating AFFiNE / Slash Command Menu */}
      {editor && (
        <SlashMenu
          editor={editor}
          open={slashState.open}
          query={slashState.query}
          position={slashState.position}
          slashRange={slashState.range}
          onClose={() => setSlashState((s) => ({ ...s, open: false }))}
          onOpenWikilink={() => {
            const pos = editor.state.selection.from;
            const coords = editor.view.coordsAtPos(pos);
            setWikiState({
              open: true,
              query: "",
              position: { top: coords.bottom, left: coords.left },
              range: { from: pos - 2, to: pos },
            });
          }}
        />
      )}

      {/* Floating [[ Wikilink Autocomplete Menu */}
      {editor && (
        <WikilinkMenu
          editor={editor}
          open={wikiState.open}
          query={wikiState.query}
          position={wikiState.position}
          range={wikiState.range}
          onClose={() => setWikiState((s) => ({ ...s, open: false }))}
        />
      )}
    </div>
  );
}
