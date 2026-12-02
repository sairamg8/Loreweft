import type { NoteStatus, VaultNote } from "../types/vault";

export interface ExtractedHeading {
  level: number;
  text: string;
  lineIndex: number;
}

export function extractWikilinks(markdown: string): string[] {
  const regex = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const target = match[1].trim();
    if (target) results.push(target);
  }
  return results;
}

export function extractHeadings(markdown: string): ExtractedHeading[] {
  return markdown
    .split("\n")
    .map((line, lineIndex) => {
      const m = line.match(/^(#{1,3})\s+(.+)$/);
      if (!m) return null;
      return { level: m[1].length, text: m[2].trim(), lineIndex };
    })
    .filter((h): h is ExtractedHeading => h !== null);
}

export function serializeNoteMarkdown(note: VaultNote): string {
  const tags = note.tags.join(", ");
  return `---\nid: ${note.id}\ntitle: ${note.title}\nstatus: ${note.status}\ntags: [${tags}]\n---\n\n${note.body}`;
}

export function parseMarkdownIntoNotePatch(raw: string): Partial<VaultNote> {
  const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!fmMatch) {
    return { body: raw };
  }

  const fm = fmMatch[1];
  const body = fmMatch[2].replace(/^\n+/, "");
  const patch: Partial<VaultNote> = { body };

  const titleMatch = fm.match(/^title:\s*(.+)$/m);
  if (titleMatch) patch.title = titleMatch[1].trim();

  const statusMatch = fm.match(/^status:\s*(.+)$/m);
  if (statusMatch) {
    const val = statusMatch[1].trim();
    if (val === "backlog" || val === "in-progress" || val === "done") {
      patch.status = val as NoteStatus;
    }
  }

  const tagsMatch = fm.match(/^tags:\s*\[([^\]]*)\]/m);
  if (tagsMatch) {
    patch.tags = tagsMatch[1]
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);
  }

  return patch;
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 15) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
