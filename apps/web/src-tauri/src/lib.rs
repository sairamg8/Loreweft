use std::collections::BTreeMap;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::UNIX_EPOCH;

use loreweft_core::frontmatter::{NoteFrontmatter, ParsedNote};
use loreweft_core::vault::Vault;
use serde::{Deserialize, Serialize};
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WindowEvent};

mod oauth;

static TRAY_READY: AtomicBool = AtomicBool::new(false);

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = win.hide();
        } else {
            show_main_window(app);
        }
    }
}

#[cfg(unix)]
fn instance_socket_path() -> Option<PathBuf> {
    let home = std::env::var("HOME").ok()?;
    let dir = PathBuf::from(home).join(".config").join("loreweft");
    let _ = fs::create_dir_all(&dir);
    Some(dir.join("instance.sock"))
}

#[cfg(unix)]
enum InstanceRole {
    Primary(Option<std::os::unix::net::UnixListener>),
    SecondaryWoken,
}

/// Attempts to wake an already-running background Loreweft instance.
/// Only exits early when an existing instance explicitly replies `LOREWEFT_ACK`.
#[cfg(unix)]
fn acquire_single_instance() -> InstanceRole {
    use std::os::unix::net::{UnixListener, UnixStream};
    use std::time::Duration;

    let sock_path = match instance_socket_path() {
        Some(p) => p,
        None => return InstanceRole::Primary(None),
    };

    if let Ok(mut stream) = UnixStream::connect(&sock_path) {
        let _ = stream.set_read_timeout(Some(Duration::from_millis(600)));
        if stream.write_all(b"LOREWEFT_SHOW\n").is_ok() {
            let mut ack = [0u8; 32];
            if let Ok(n) = stream.read(&mut ack) {
                if std::str::from_utf8(&ack[..n]).unwrap_or("").starts_with("LOREWEFT_ACK") {
                    return InstanceRole::SecondaryWoken;
                }
            }
        }
    }

    if sock_path.exists() {
        let _ = fs::remove_file(&sock_path);
    }

    InstanceRole::Primary(UnixListener::bind(&sock_path).ok())
}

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
    #[cfg(unix)]
    let instance_listener = match acquire_single_instance() {
        InstanceRole::Primary(listener) => listener,
        InstanceRole::SecondaryWoken => return,
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            #[cfg(unix)]
            if let Some(listener) = instance_listener {
                let app_handle = app.handle().clone();
                std::thread::spawn(move || {
                    for stream in listener.incoming().flatten() {
                        let mut s = stream;
                        let mut buf = [0u8; 32];
                        if let Ok(n) = s.read(&mut buf) {
                            if std::str::from_utf8(&buf[..n])
                                .unwrap_or("")
                                .starts_with("LOREWEFT_SHOW")
                            {
                                let _ = s.write_all(b"LOREWEFT_ACK\n");
                                show_main_window(&app_handle);
                            }
                        }
                    }
                });
            }

            let show_item =
                MenuItemBuilder::with_id("show", "Show / Hide Loreweft").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit Loreweft").build(app)?;
            let menu = MenuBuilder::new(app)
                .item(&show_item)
                .separator()
                .item(&quit_item)
                .build()?;

            let mut tray_builder = TrayIconBuilder::with_id("loreweft-tray")
                .tooltip("Loreweft — Running in background")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => toggle_main_window(app),
                    "quit" => {
                        #[cfg(unix)]
                        if let Some(p) = instance_socket_path() {
                            let _ = fs::remove_file(p);
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            if tray_builder.build(app).is_ok() {
                TRAY_READY.store(true, Ordering::SeqCst);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" && TRAY_READY.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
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
