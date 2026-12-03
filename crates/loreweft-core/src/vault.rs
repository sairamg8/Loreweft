use std::fs;
use std::io::{self, Write};
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::frontmatter::{parse_note, serialize_note, ParsedNote};

#[derive(Debug)]
pub enum VaultError {
    Io(io::Error),
    InvalidPath(String),
}

impl From<io::Error> for VaultError {
    fn from(err: io::Error) -> Self {
        Self::Io(err)
    }
}

/// Manages a local-first Markdown vault directory with safe path resolution and atomic persistence.
pub struct Vault {
    root: PathBuf,
}

impl Vault {
    pub fn open(root: impl AsRef<Path>) -> Result<Self, VaultError> {
        let root = root.as_ref().to_path_buf();
        fs::create_dir_all(&root)?;
        fs::create_dir_all(root.join(".loreweft"))?;
        Ok(Self { root })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Resolves a vault-relative path safely, rejecting absolute paths and `..` traversal.
    fn resolve_safe_path(&self, rel_path: &Path) -> Result<PathBuf, VaultError> {
        if rel_path.as_os_str().is_empty() || rel_path.is_absolute() {
            return Err(VaultError::InvalidPath(format!(
                "Path must be non-empty and relative: {:?}",
                rel_path
            )));
        }
        for comp in rel_path.components() {
            match comp {
                Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                    return Err(VaultError::InvalidPath(format!(
                        "Path traversal rejected: {:?}",
                        rel_path
                    )));
                }
                _ => {}
            }
        }
        Ok(self.root.join(rel_path))
    }

    /// Recursively lists all `.md` note paths relative to the vault root (skipping hidden dirs).
    pub fn list_markdown_files(&self) -> Result<Vec<PathBuf>, VaultError> {
        let mut results = Vec::new();
        self.walk_dir(&self.root, &mut results)?;
        results.sort();
        Ok(results)
    }

    fn walk_dir(&self, dir: &Path, acc: &mut Vec<PathBuf>) -> Result<(), VaultError> {
        for entry in fs::read_dir(dir)? {
            let entry = entry?;
            let path = entry.path();
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if name.starts_with('.') {
                    continue;
                }
            }
            if path.is_dir() {
                self.walk_dir(&path, acc)?;
            } else if path.extension().and_then(|e| e.to_str()) == Some("md") {
                if let Ok(rel) = path.strip_prefix(&self.root) {
                    acc.push(rel.to_path_buf());
                }
            }
        }
        Ok(())
    }

    /// Reads and parses a note by vault-relative path.
    pub fn read_note(&self, rel_path: &Path) -> Result<ParsedNote, VaultError> {
        let full = self.resolve_safe_path(rel_path)?;
        let raw = fs::read_to_string(&full)?;
        let fallback_title = rel_path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled");
        let fallback_id = format!("note_{}", fallback_title.to_lowercase().replace(' ', "_"));
        Ok(parse_note(&raw, &fallback_id, fallback_title))
    }

    /// Atomically writes a note to disk (unique `tmp` + `sync_all` + `rename`) for crash safety.
    pub fn write_note_atomic(&self, rel_path: &Path, note: &ParsedNote) -> Result<(), VaultError> {
        let full = self.resolve_safe_path(rel_path)?;
        let parent = full.parent().ok_or_else(|| {
            VaultError::InvalidPath(format!("Missing parent directory for {:?}", rel_path))
        })?;
        fs::create_dir_all(parent)?;

        let file_name = full
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("note");
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let tmp = parent.join(format!(
            ".{}.{}.{}.loreweft.tmp",
            file_name,
            std::process::id(),
            nanos
        ));

        let content = serialize_note(note);
        {
            let mut f = fs::File::create(&tmp)?;
            f.write_all(content.as_bytes())?;
            f.sync_all()?;
        }
        fs::rename(&tmp, &full)?;
        Ok(())
    }

    /// Safely deletes a note by vault-relative path, rejecting traversal attempts.
    pub fn delete_note(&self, rel_path: &Path) -> Result<(), VaultError> {
        let full = self.resolve_safe_path(rel_path)?;
        if full.exists() {
            fs::remove_file(&full)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::frontmatter::NoteFrontmatter;
    use std::collections::BTreeMap;

    #[test]
    fn atomic_write_scan_and_reject_path_traversal() {
        let dir = std::env::temp_dir().join(format!("loreweft_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let vault = Vault::open(&dir).expect("open vault");

        let note = ParsedNote {
            frontmatter: NoteFrontmatter {
                id: "01TESTID".into(),
                title: "Atomic Note".into(),
                status: "done".into(),
                tags: vec!["rust".into()],
                extra: BTreeMap::new(),
            },
            body: "Hello from atomic write.".into(),
        };

        let rel = Path::new("Projects/Atomic Note.md");
        vault.write_note_atomic(rel, &note).expect("atomic write");

        let files = vault.list_markdown_files().expect("list files");
        assert_eq!(files, vec![rel.to_path_buf()]);

        let loaded = vault.read_note(rel).expect("read back");
        assert_eq!(loaded.frontmatter.id, "01TESTID");

        assert!(matches!(
            vault.write_note_atomic(Path::new("../escape.md"), &note),
            Err(VaultError::InvalidPath(_))
        ));
        assert!(matches!(
            vault.read_note(Path::new("/etc/passwd")),
            Err(VaultError::InvalidPath(_))
        ));

        let _ = fs::remove_dir_all(&dir);
    }
}
