import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  Strikethrough,
  Underline,
} from "lucide-react";

interface BubbleToolbarProps {
  editor: Editor;
}

export function BubbleToolbar({ editor }: BubbleToolbarProps) {
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const update = () => {
      const { from, to, empty } = editor.state.selection;
      if (empty || !editor.isFocused) {
        setCoords(null);
        return;
      }
      try {
        const start = editor.view.coordsAtPos(from);
        const end = editor.view.coordsAtPos(to);
        const centerX = (start.left + end.right) / 2;
        const halfWidth = 132;
        setCoords({
          top: Math.max(54, start.top - 48),
          left: Math.max(halfWidth + 8, Math.min(window.innerWidth - halfWidth - 8, centerX)),
        });
        setTick((t) => t + 1);
      } catch {
        setCoords(null);
      }
    };

    const handleBlur = () => setCoords(null);

    editor.on("selectionUpdate", update);
    editor.on("transaction", update);
    editor.on("blur", handleBlur);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("transaction", update);
      editor.off("blur", handleBlur);
    };
  }, [editor]);

  if (!coords) return null;

  const actions = [
    {
      id: "h1",
      title: "Heading 1",
      active: editor.isActive("heading", { level: 1 }),
      icon: Heading1,
      run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      id: "h2",
      title: "Heading 2",
      active: editor.isActive("heading", { level: 2 }),
      icon: Heading2,
      run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      id: "bold",
      title: "Bold (⌘B)",
      active: editor.isActive("bold"),
      icon: Bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      id: "italic",
      title: "Italic (⌘I)",
      active: editor.isActive("italic"),
      icon: Italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      id: "underline",
      title: "Underline (⌘U)",
      active: editor.isActive("underline"),
      icon: Underline,
      run: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      id: "strike",
      title: "Strikethrough",
      active: editor.isActive("strike"),
      icon: Strikethrough,
      run: () => editor.chain().focus().toggleStrike().run(),
    },
    {
      id: "code",
      title: "Inline Code",
      active: editor.isActive("code"),
      icon: Code,
      run: () => editor.chain().focus().toggleCode().run(),
    },
    {
      id: "highlight",
      title: "Highlight",
      active: editor.isActive("highlight"),
      icon: Highlighter,
      run: () => editor.chain().focus().toggleHighlight().run(),
    },
  ];

  return (
    <div
      className="affine-bubble-toolbar"
      style={{
        position: "fixed",
        top: coords.top,
        left: coords.left,
        transform: "translateX(-50%)",
        zIndex: 85,
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {actions.map((a) => {
        const Icon = a.icon;
        return (
          <button
            key={a.id}
            title={a.title}
            onClick={a.run}
            className={`affine-bubble-btn ${a.active ? "active" : ""}`}
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
}
