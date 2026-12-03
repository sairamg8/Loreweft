export interface ExtractedHeading {
  level: number;
  text: string;
  lineIndex: number;
}

/**
 * Extracts [[Target]], [[Target|Alias]], and [[Target#Heading]] wikilinks,
 * ignoring fenced code blocks (```) and inline code spans (`...`).
 */
export function extractWikilinks(markdown: string): string[] {
  const stripped = markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`[^`\n]*`/g, "");
  const regex = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(stripped)) !== null) {
    const target = match[1].trim();
    if (target) results.push(target);
  }
  return results;
}

export function extractHeadings(markdown: string): ExtractedHeading[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: ExtractedHeading[] = [];
  let inCode = false;
  lines.forEach((line, lineIndex) => {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      return;
    }
    if (inCode) return;
    const m = line.match(/^(#{1,3})\s+(.+)$/);
    if (m) {
      out.push({ level: m[1].length, text: m[2].trim(), lineIndex });
    }
  });
  return out;
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "Untitled";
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
