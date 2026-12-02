import type { JSONContent } from "@tiptap/react";
import { marked } from "marked";

/**
 * Replaces `==highlight==` outside fenced/inline code with `<mark>` before Markdown parsing.
 */
function preprocessHighlights(md: string): string {
  const parts = md.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  return parts
    .map((segment, idx) => {
      if (idx % 2 === 1) return segment; // inside code block/span
      return segment.replace(/==([^=\n]+)==/g, "<mark>$1</mark>");
    })
    .join("");
}

/**
 * Converts stored Markdown into TipTap-compatible HTML (preserving task lists,
 * callouts, highlights, underline, code blocks, tables, and [[wikilinks]]).
 */
export function markdownToEditorHtml(markdown: string): string {
  const normalized = preprocessHighlights(markdown.replace(/\r\n/g, "\n"));
  const lines = normalized.split("\n");
  const processed: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const calloutMatch = line.match(/^>\s*\[!(\w+)\]\s*(.*)$/);
    if (calloutMatch) {
      const kind = calloutMatch[1].toLowerCase();
      const title = calloutMatch[2].trim();
      const bodyLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].startsWith(">")) {
        bodyLines.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      // Keep title as its own paragraph separated from body so round-trip stays lossless
      const sections: string[] = [];
      if (title) sections.push(`**${title}**`);
      if (bodyLines.length > 0) sections.push(bodyLines.join("\n"));
      const innerHtml = marked.parse(sections.join("\n\n"), { async: false }) as string;
      processed.push(`<div data-callout="${kind}">${innerHtml}</div>`);
      continue;
    }
    processed.push(line);
    i++;
  }

  let html = marked.parse(processed.join("\n"), {
    async: false,
    gfm: true,
    breaks: false,
  }) as string;

  // Convert GFM checkbox lists into TipTap TaskList / TaskItem structure
  html = html.replace(
    /<ul>\s*((?:<li>\s*<input[^>]*type="checkbox"[^>]*>[\s\S]*?<\/li>\s*)+)<\/ul>/gi,
    (_, items: string) => {
      const converted = items.replace(
        /<li>\s*<input([^>]*)type="checkbox"([^>]*)>\s*([\s\S]*?)<\/li>/gi,
        (__, a: string, b: string, content: string) => {
          const isChecked = /checked/i.test(a + b);
          const clean = content.trim();
          const wrapped = clean.startsWith("<p>") ? clean : `<p>${clean}</p>`;
          return `<li data-type="taskItem" data-checked="${isChecked ? "true" : "false"}">${wrapped}</li>`;
        }
      );
      return `<ul data-type="taskList">${converted}</ul>`;
    }
  );

  return html;
}

/**
 * Serializes TipTap ProseMirror JSON back into clean, portable Markdown.
 */
export function editorJsonToMarkdown(doc: JSONContent): string {
  if (!doc.content) return "";
  return doc.content
    .map((node) => serializeBlock(node, 0))
    .filter((s) => s !== null)
    .join("\n\n")
    .trim();
}

function serializeInline(nodes?: JSONContent[]): string {
  if (!nodes) return "";
  return nodes
    .map((n) => {
      if (n.type === "hardBreak") return "\n";
      let text = n.text ?? "";
      if (!n.marks) return text;
      for (const m of n.marks) {
        if (m.type === "code") text = `\`${text}\``;
        else if (m.type === "bold") text = `**${text}**`;
        else if (m.type === "italic") text = `*${text}*`;
        else if (m.type === "underline") text = `<u>${text}</u>`;
        else if (m.type === "strike") text = `~~${text}~~`;
        else if (m.type === "highlight") text = `==${text}==`;
        else if (m.type === "link" && m.attrs?.href) text = `[${text}](${m.attrs.href})`;
      }
      return text;
    })
    .join("");
}

function serializeBlock(node: JSONContent, depth: number): string {
  const indent = "  ".repeat(depth);

  switch (node.type) {
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      return `${"#".repeat(level)} ${serializeInline(node.content)}`;
    }
    case "paragraph":
      return serializeInline(node.content);
    case "bulletList":
      return (node.content ?? [])
        .map((li) => {
          const first = li.content?.[0];
          const rest = li.content?.slice(1) ?? [];
          const head = `${indent}- ${first ? serializeBlock(first, depth) : ""}`;
          const tail = rest.map((r) => serializeBlock(r, depth + 1)).filter(Boolean).join("\n");
          return tail ? `${head}\n${tail}` : head;
        })
        .join("\n");
    case "orderedList":
      return (node.content ?? [])
        .map((li, idx) => {
          const first = li.content?.[0];
          const rest = li.content?.slice(1) ?? [];
          const head = `${indent}${idx + 1}. ${first ? serializeBlock(first, depth) : ""}`;
          const tail = rest.map((r) => serializeBlock(r, depth + 1)).filter(Boolean).join("\n");
          return tail ? `${head}\n${tail}` : head;
        })
        .join("\n");
    case "taskList":
      return (node.content ?? [])
        .map((ti) => {
          const checked = ti.attrs?.checked ? "x" : " ";
          const first = ti.content?.[0];
          const rest = ti.content?.slice(1) ?? [];
          const head = `${indent}- [${checked}] ${first ? serializeBlock(first, depth) : ""}`;
          const tail = rest.map((r) => serializeBlock(r, depth + 1)).filter(Boolean).join("\n");
          return tail ? `${head}\n${tail}` : head;
        })
        .join("\n");
    case "blockquote":
      return (node.content ?? [])
        .map((child) => serializeBlock(child, depth))
        .join("\n")
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n");
    case "callout": {
      const kind = String(node.attrs?.kind ?? "tip");
      const children = (node.content ?? []).map((c) => serializeBlock(c, depth)).filter(Boolean);
      const first = children[0]?.replace(/^\*\*(.+)\*\*$/, "$1") ?? "";
      const rest = children
        .slice(1)
        .join("\n")
        .split("\n")
        .filter((l) => l.length > 0)
        .map((l) => `> ${l}`)
        .join("\n");
      return rest ? `> [!${kind}] ${first}\n${rest}` : `> [!${kind}] ${first}`;
    }
    case "codeBlock": {
      const lang = String(node.attrs?.language ?? "");
      const code = (node.content ?? []).map((c) => c.text ?? "").join("");
      return `\`\`\`${lang}\n${code}\n\`\`\``;
    }
    case "horizontalRule":
      return "---";
    case "table": {
      const rows = node.content ?? [];
      if (rows.length === 0) return "";
      const mdRows = rows.map((row) => {
        const cells = (row.content ?? []).map((cell) =>
          (cell.content ?? []).map((p) => serializeInline(p.content)).join(" ").replace(/\|/g, "\\|")
        );
        return `| ${cells.join(" | ")} |`;
      });
      if (mdRows.length >= 1) {
        const colCount = rows[0].content?.length ?? 1;
        const sep = `| ${Array(colCount).fill("---").join(" | ")} |`;
        mdRows.splice(1, 0, sep);
      }
      return mdRows.join("\n");
    }
    default:
      return serializeInline(node.content);
  }
}
