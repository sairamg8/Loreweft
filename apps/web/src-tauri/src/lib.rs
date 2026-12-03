use std::collections::BTreeMap;
use std::fs;
use std::io::Write;
use std::path::Path;
use std::time::UNIX_EPOCH;

use loreweft_core::frontmatter::{NoteFrontmatter, ParsedNote};
use loreweft_core::vault::Vault;
use serde::{Deserialize, Serialize};

mod oauth;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskNoteDto {
    pub id: String,
    pub title: String,
    pub folder: String,
    pub rel_path: String,
    pub status: String,
    pub tags: Vec<String>,
    pub body: String,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultSnapshotDto {
    pub vault_path: String,
    pub notes: Vec<DiskNoteDto>,
    pub canvas_json: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveNotePayload {
    pub id: String,
    pub title: String,
    pub status: String,
    pub tags: Vec<String>,
    pub body: String,
}

#[tauri::command]
fn default_vault_path() -> Result<String, String> {
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .map_err(|_| "Could not determine user home directory".to_string())?;
    let path = Path::new(&home).join("LoreweftVault");
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn vault_open(vault_path: String) -> Result<VaultSnapshotDto, String> {
    let vault = Vault::open(&vault_path).map_err(|e| format!("Failed to open vault: {:?}", e))?;
    let files = vault
        .list_markdown_files()
        .map_err(|e| format!("Failed to scan vault: {:?}", e))?;

    let mut notes = Vec::with_capacity(files.len());
    for rel in files {
        match vault.read_note(&rel) {
            Ok(parsed) => {
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                let folder = rel
                    .parent()
                    .and_then(|p| {
                        let s = p.to_string_lossy().replace('\\', "/");
                        if s.is_empty() {
                            None
                        } else {
                            Some(s)
                        }
                    })
                    .unwrap_or_else(|| "Inbox".to_string());

                let updated_at = fs::metadata(vault.root().join(&rel))
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);

                notes.push(DiskNoteDto {
                    id: parsed.frontmatter.id,
                    title: parsed.frontmatter.title,
                    folder,
                    rel_path: rel_str,
                    status: parsed.frontmatter.status,
                    tags: parsed.frontmatter.tags,
                    body: parsed.body,
                    updated_at,
                });
            }
            Err(_) => {
                // Skip unreadable files rather than failing the whole vault load
            }
        }
    }

    let canvas_path = vault.root().join(".loreweft").join("canvas.json");
    let canvas_json = fs::read_to_string(canvas_path).ok();

    Ok(VaultSnapshotDto {
        vault_path,
        notes,
        canvas_json,
    })
}

#[tauri::command]
fn vault_save_note(
    vault_path: String,
    rel_path: String,
    note: SaveNotePayload,
) -> Result<(), String> {
    let vault = Vault::open(&vault_path).map_err(|e| format!("Failed to open vault: {:?}", e))?;
    let parsed = ParsedNote {
        frontmatter: NoteFrontmatter {
            id: note.id,
            title: note.title,
            status: note.status,
            tags: note.tags,
            extra: BTreeMap::new(),
        },
        body: note.body,
    };
    vault
        .write_note_atomic(Path::new(&rel_path), &parsed)
        .map_err(|e| format!("Failed to save note atomically: {:?}", e))
}

#[tauri::command]
fn vault_delete_note(vault_path: String, rel_path: String) -> Result<(), String> {
    let vault = Vault::open(&vault_path).map_err(|e| format!("Failed to open vault: {:?}", e))?;
    vault
        .delete_note(Path::new(&rel_path))
        .map_err(|e| format!("Failed to delete note: {:?}", e))
}

#[tauri::command]
fn vault_save_canvas(vault_path: String, canvas_json: String) -> Result<(), String> {
    let vault = Vault::open(&vault_path).map_err(|e| format!("Failed to open vault: {:?}", e))?;
    let dir = vault.root().join(".loreweft");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create .loreweft dir: {}", e))?;
    let target = dir.join("canvas.json");
    let tmp = dir.join(format!(".canvas.{}.tmp", std::process::id()));
    {
        let mut f = fs::File::create(&tmp).map_err(|e| format!("Create tmp failed: {}", e))?;
        f.write_all(canvas_json.as_bytes())
            .map_err(|e| format!("Write tmp failed: {}", e))?;
        f.sync_all()
            .map_err(|e| format!("Sync tmp failed: {}", e))?;
    }
    fs::rename(&tmp, &target).map_err(|e| format!("Rename canvas failed: {}", e))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            default_vault_path,
            vault_open,
            vault_save_note,
            vault_delete_note,
            vault_save_canvas,
            oauth::oauth_google_status,
            oauth::oauth_google_save_config,
            oauth::oauth_google_sign_in,
            oauth::oauth_google_access_token,
            oauth::oauth_google_disconnect,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Loreweft desktop application");
}
