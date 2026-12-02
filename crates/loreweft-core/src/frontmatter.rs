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

/// Parses a Markdown document with optional `---` YAML frontmatter.
pub fn parse_note(raw: &str, fallback_id: &str, fallback_title: &str) -> ParsedNote {
    let mut fm = NoteFrontmatter {
        id: fallback_id.to_string(),
        title: fallback_title.to_string(),
        status: "backlog".to_string(),
        tags: Vec::new(),
        extra: BTreeMap::new(),
    };

    let trimmed = raw.trim_start_matches('\u{feff}');
    if let Some(rest) = trimmed.strip_prefix("---\n").or_else(|| trimmed.strip_prefix("---\r\n")) {
        if let Some(end_idx) = rest.find("\n---") {
            let fm_block = &rest[..end_idx];
            let after = &rest[end_idx + 4..];
            let body = after.trim_start_matches(['\r', '\n']).to_string();

            for line in fm_block.lines() {
                let line = line.trim();
                if line.is_empty() || line.starts_with('#') {
                    continue;
                }
                if let Some((k, v)) = line.split_once(':') {
                    let key = k.trim();
                    let val = v.trim();
                    match key {
                        "id" if !val.is_empty() => fm.id = val.to_string(),
                        "title" if !val.is_empty() => fm.title = val.trim_matches('"').to_string(),
                        "status" if !val.is_empty() => fm.status = val.to_string(),
                        "tags" => {
                            let inner = val.trim_start_matches('[').trim_end_matches(']');
                            fm.tags = inner
                                .split(',')
                                .map(|t| t.trim().trim_start_matches('#').to_string())
                                .filter(|t| !t.is_empty())
                                .collect();
                        }
                        _ => {
                            fm.extra.insert(key.to_string(), val.to_string());
                        }
                    }
                }
            }

            return ParsedNote { frontmatter: fm, body };
        }
    }

    ParsedNote {
        frontmatter: fm,
        body: raw.to_string(),
    }
}

/// Serializes a `ParsedNote` back into clean, human-readable Markdown with YAML frontmatter.
pub fn serialize_note(note: &ParsedNote) -> String {
    let mut out = String::new();
    out.push_str("---\n");
    out.push_str(&format!("id: {}\n", note.frontmatter.id));
    out.push_str(&format!("title: {}\n", note.frontmatter.title));
    out.push_str(&format!("status: {}\n", note.frontmatter.status));
    out.push_str(&format!("tags: [{}]\n", note.frontmatter.tags.join(", ")));
    for (k, v) in &note.frontmatter.extra {
        out.push_str(&format!("{}: {}\n", k, v));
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
    fn round_trip_frontmatter() {
        let raw = "---\nid: 01JE5X9K2M\ntitle: Loreweft Architecture\nstatus: in-progress\ntags: [architecture, local-first]\n---\n\n## Vision\nOffline first.\n";
        let parsed = parse_note(raw, "fallback", "Untitled");
        assert_eq!(parsed.frontmatter.id, "01JE5X9K2M");
        assert_eq!(parsed.frontmatter.title, "Loreweft Architecture");
        assert_eq!(parsed.frontmatter.status, "in-progress");
        assert_eq!(parsed.frontmatter.tags, vec!["architecture", "local-first"]);
        assert!(parsed.body.starts_with("## Vision"));

        let serialized = serialize_note(&parsed);
        let reparsed = parse_note(&serialized, "fallback", "Untitled");
        assert_eq!(parsed, reparsed);
    }
}
