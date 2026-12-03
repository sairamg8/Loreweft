use std::collections::BTreeMap;

/// Structured YAML frontmatter metadata attached to every Loreweft Markdown note.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NoteFrontmatter {
    pub id: String,
    pub title: String,
    pub status: String,
    pub tags: Vec<String>,
    pub favorite: bool,
    pub icon: Option<String>,
    pub created_at: Option<u64>,
    pub trashed_at: Option<u64>,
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
            .replace("\\n", "\n")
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
        || val.contains('\'')
        || val.contains('\n')
        || val.contains('[')
        || val.contains(']')
        || val.starts_with(' ')
        || val.ends_with(' ');
    if needs_quote {
        let escaped = val
            .replace('\\', "\\\\")
            .replace('"', "\\\"")
            .replace('\n', "\\n");
        format!("\"{}\"", escaped)
    } else {
        val.to_string()
    }
}

/// Parses a Markdown document with optional `---` YAML frontmatter.
/// Supports CRLF, empty frontmatter, inline `[a, b]` and Obsidian multi-line `- item` tag lists,
/// Loreweft metadata (`favorite`, `icon`, `createdAt`, `trashedAt`), and preserves unknown user keys.
pub fn parse_note(raw: &str, fallback_id: &str, fallback_title: &str) -> ParsedNote {
    let mut fm = NoteFrontmatter {
        id: fallback_id.to_string(),
        title: fallback_title.to_string(),
        status: "backlog".to_string(),
        tags: Vec::new(),
        favorite: false,
        icon: None,
        created_at: None,
        trashed_at: None,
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
            let mut active_list_key: Option<String> = None;

            for raw_line in fm_lines {
                let trimmed = raw_line.trim();
                if trimmed.is_empty() || trimmed.starts_with('#') {
                    continue;
                }

                // Multi-line YAML list item (e.g. "  - rust")
                if trimmed.starts_with("- ") {
                    if active_list_key.as_deref() == Some("tags") {
                        let item = unquote_yaml(&trimmed[2..])
                            .trim_start_matches('#')
                            .to_string();
                        if !item.is_empty() && !fm.tags.contains(&item) {
                            fm.tags.push(item);
                        }
                    }
                    continue;
                }

                active_list_key = None;

                if let Some((k, v)) = trimmed.split_once(':') {
                    let key = k.trim();
                    let val = v.trim();
                    match key {
                        "id" if !val.is_empty() => fm.id = unquote_yaml(val),
                        "title" if !val.is_empty() => fm.title = unquote_yaml(val),
                        "status" if !val.is_empty() => fm.status = unquote_yaml(val),
                        "favorite" => {
                            fm.favorite = matches!(
                                unquote_yaml(val).to_lowercase().as_str(),
                                "true" | "yes" | "1"
                            );
                        }
                        "icon" => {
                            let u = unquote_yaml(val);
                            if !u.is_empty() {
                                fm.icon = Some(u);
                            }
                        }
                        "createdAt" | "created_at" => {
                            if let Ok(ts) = unquote_yaml(val).parse::<u64>() {
                                fm.created_at = Some(ts);
                            }
                        }
                        "trashedAt" | "trashed_at" => {
                            let u = unquote_yaml(val);
                            if u != "null" && !u.is_empty() {
                                if let Ok(ts) = u.parse::<u64>() {
                                    fm.trashed_at = Some(ts);
                                }
                            }
                        }
                        "tags" => {
                            if val.is_empty() {
                                active_list_key = Some("tags".to_string());
                            } else {
                                let inner = val.trim_start_matches('[').trim_end_matches(']');
                                fm.tags = inner
                                    .split(',')
                                    .map(|t| unquote_yaml(t).trim_start_matches('#').to_string())
                                    .filter(|t| !t.is_empty())
                                    .collect();
                            }
                        }
                        _ => {
                            fm.extra.insert(key.to_string(), unquote_yaml(val));
                        }
                    }
                }
            }

            let body = body_lines.join("\n").trim_start_matches('\n').to_string();
            return ParsedNote {
                frontmatter: fm,
                body,
            };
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
    out.push_str(&format!(
        "id: {}\n",
        quote_yaml_if_needed(&note.frontmatter.id)
    ));
    out.push_str(&format!(
        "title: {}\n",
        quote_yaml_if_needed(&note.frontmatter.title)
    ));
    out.push_str(&format!(
        "status: {}\n",
        quote_yaml_if_needed(&note.frontmatter.status)
    ));
    let formatted_tags: Vec<String> = note
        .frontmatter
        .tags
        .iter()
        .map(|t| quote_yaml_if_needed(t))
        .collect();
    out.push_str(&format!("tags: [{}]\n", formatted_tags.join(", ")));
    if note.frontmatter.favorite {
        out.push_str("favorite: true\n");
    }
    if let Some(icon) = &note.frontmatter.icon {
        if !icon.trim().is_empty() {
            out.push_str(&format!("icon: {}\n", quote_yaml_if_needed(icon)));
        }
    }
    if let Some(created_at) = note.frontmatter.created_at {
        out.push_str(&format!("createdAt: {}\n", created_at));
    }
    if let Some(trashed_at) = note.frontmatter.trashed_at {
        out.push_str(&format!("trashedAt: {}\n", trashed_at));
    }
    for (k, v) in &note.frontmatter.extra {
        if matches!(
            k.as_str(),
            "id" | "title" | "status" | "tags" | "favorite" | "icon" | "createdAt" | "trashedAt"
        ) {
            continue;
        }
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
    fn round_trip_frontmatter_with_colons_crlf_and_metadata() {
        let raw = "---\r\nid: 01JE5X9K2M\r\ntitle: \"Loreweft: Architecture #1\"\r\nstatus: in-progress\r\ntags:\r\n  - architecture\r\n  - \"#local-first\"\r\nfavorite: true\r\nicon: \"🧭\"\r\ncreatedAt: 1700000000000\r\npriority: high\r\n---\r\n\r\n## Vision\r\nOffline first.\r\n";
        let parsed = parse_note(raw, "fallback", "Untitled");
        assert_eq!(parsed.frontmatter.id, "01JE5X9K2M");
        assert_eq!(parsed.frontmatter.title, "Loreweft: Architecture #1");
        assert_eq!(parsed.frontmatter.status, "in-progress");
        assert_eq!(
            parsed.frontmatter.tags,
            vec!["architecture", "local-first"]
        );
        assert!(parsed.frontmatter.favorite);
        assert_eq!(parsed.frontmatter.icon.as_deref(), Some("🧭"));
        assert_eq!(parsed.frontmatter.created_at, Some(1700000000000));
        assert_eq!(
            parsed.frontmatter.extra.get("priority").map(String::as_str),
            Some("high")
        );
        assert!(parsed.body.starts_with("## Vision"));

        let serialized = serialize_note(&parsed);
        assert!(serialized.contains("title: \"Loreweft: Architecture #1\""));
        assert!(serialized.contains("favorite: true"));
        assert!(serialized.contains("priority: high"));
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
