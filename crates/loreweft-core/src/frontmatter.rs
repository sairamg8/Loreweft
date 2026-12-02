use std::collections::BTreeMap;

/// Structured YAML frontmatter metadata attached to every Loreweft Markdown note.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NoteFrontmatter {
    pub id: String,
    pub title: String,
    pub status: String,
    pub tags: Vec<String>,
    pub extra: BTreeMap<String, String>,
}

/// A parsed Markdown note split into its frontmatter and body.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedNote {
    pub frontmatter: NoteFrontmatter,
    pub body: String,
}

fn unquote_yaml(val: &str) -> String {
    let trimmed = val.trim();
    if trimmed.len() >= 2 && trimmed.starts_with('"') && trimmed.ends_with('"') {
        trimmed[1..trimmed.len() - 1]
            .replace("\\\"", "\"")
            .replace("\\\\", "\\")
    } else if trimmed.len() >= 2 && trimmed.starts_with('\'') && trimmed.ends_with('\'') {
        trimmed[1..trimmed.len() - 1].replace("''", "'")
    } else {
        trimmed.to_string()
    }
}

fn quote_yaml_if_needed(val: &str) -> String {
    let needs_quote = val.is_empty()
        || val.contains(':')
        || val.contains('#')
        || val.contains('"')
        || val.contains('\n')
        || val.starts_with(' ')
        || val.ends_with(' ');
    if needs_quote {
        let escaped = val.replace('\\', "\\\\").replace('"', "\\\"");
        format!("\"{}\"", escaped)
    } else {
        val.to_string()
    }
}

/// Parses a Markdown document with optional `---` YAML frontmatter (handles CRLF and empty frontmatter).
pub fn parse_note(raw: &str, fallback_id: &str, fallback_title: &str) -> ParsedNote {
    let mut fm = NoteFrontmatter {
        id: fallback_id.to_string(),
        title: fallback_title.to_string(),
        status: "backlog".to_string(),
        tags: Vec::new(),
        extra: BTreeMap::new(),
    };

    let normalized = raw.trim_start_matches('\u{feff}').replace("\r\n", "\n");
    let mut lines = normalized.split('\n');

    if lines.next() == Some("---") {
        let mut fm_lines = Vec::new();
        let mut closed = false;
        let mut body_lines = Vec::new();

        for line in lines {
            if !closed {
                if line.trim() == "---" {
                    closed = true;
                } else {
                    fm_lines.push(line);
                }
            } else {
                body_lines.push(line);
            }
        }

        if closed {
            for line in fm_lines {
                let line = line.trim();
                if line.is_empty() || line.starts_with('#') {
                    continue;
                }
                if let Some((k, v)) = line.split_once(':') {
                    let key = k.trim();
                    let val = v.trim();
                    match key {
                        "id" if !val.is_empty() => fm.id = unquote_yaml(val),
                        "title" if !val.is_empty() => fm.title = unquote_yaml(val),
                        "status" if !val.is_empty() => fm.status = unquote_yaml(val),
                        "tags" => {
                            let inner = val.trim_start_matches('[').trim_end_matches(']');
                            fm.tags = inner
                                .split(',')
                                .map(|t| unquote_yaml(t).trim_start_matches('#').to_string())
                                .filter(|t| !t.is_empty())
                                .collect();
                        }
                        _ => {
                            fm.extra.insert(key.to_string(), unquote_yaml(val));
                        }
                    }
                }
            }

            let body = body_lines.join("\n").trim_start_matches('\n').to_string();
            return ParsedNote { frontmatter: fm, body };
        }
    }

    ParsedNote {
        frontmatter: fm,
        body: normalized,
    }
}

/// Serializes a `ParsedNote` back into clean, human-readable Markdown with YAML frontmatter.
pub fn serialize_note(note: &ParsedNote) -> String {
    let mut out = String::new();
    out.push_str("---\n");
    out.push_str(&format!("id: {}\n", quote_yaml_if_needed(&note.frontmatter.id)));
    out.push_str(&format!("title: {}\n", quote_yaml_if_needed(&note.frontmatter.title)));
    out.push_str(&format!("status: {}\n", quote_yaml_if_needed(&note.frontmatter.status)));
    out.push_str(&format!("tags: [{}]\n", note.frontmatter.tags.join(", ")));
    for (k, v) in &note.frontmatter.extra {
        out.push_str(&format!("{}: {}\n", k, quote_yaml_if_needed(v)));
    }
    out.push_str("---\n\n");
    out.push_str(&note.body);
    if !out.ends_with('\n') {
        out.push('\n');
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip_frontmatter_with_colons_and_crlf() {
        let raw = "---\r\nid: 01JE5X9K2M\r\ntitle: \"Loreweft: Architecture #1\"\r\nstatus: in-progress\r\ntags: [architecture, local-first]\r\n---\r\n\r\n## Vision\r\nOffline first.\r\n";
        let parsed = parse_note(raw, "fallback", "Untitled");
        assert_eq!(parsed.frontmatter.id, "01JE5X9K2M");
        assert_eq!(parsed.frontmatter.title, "Loreweft: Architecture #1");
        assert_eq!(parsed.frontmatter.status, "in-progress");
        assert_eq!(parsed.frontmatter.tags, vec!["architecture", "local-first"]);
        assert!(parsed.body.starts_with("## Vision"));

        let serialized = serialize_note(&parsed);
        assert!(serialized.contains("title: \"Loreweft: Architecture #1\""));
        let reparsed = parse_note(&serialized, "fallback", "Untitled");
        assert_eq!(parsed, reparsed);
    }

    #[test]
    fn handles_empty_frontmatter() {
        let raw = "---\n---\nBody only.";
        let parsed = parse_note(raw, "id1", "Fallback");
        assert_eq!(parsed.frontmatter.id, "id1");
        assert_eq!(parsed.body, "Body only.");
    }
}
