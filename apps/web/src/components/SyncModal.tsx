import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Download,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import type { EncryptedEnvelope } from "../lib/gdriveSync";
import {
  disconnectDesktopGoogleDrive,
  getDesktopGoogleOAuthStatus,
  isDesktopRuntime,
  saveDesktopGoogleOAuthConfig,
  signInDesktopGoogleDrive,
  type GoogleOAuthStatusDto,
} from "../lib/nativeVault";
import { useVaultStore } from "../store/useVaultStore";

interface SyncModalProps {
  open: boolean;
  onClose: () => void;
}

export function SyncModal({ open, onClose }: SyncModalProps) {
  const {
    workspaces,
    activeWorkspaceId,
    attachments,
    gdriveAccessToken,
    vaultPassphrase,
    sync,
    configureSyncCredentials,
    pushToGoogleDrive,
    pullFromGoogleDrive,
    exportEncryptedBackup,
    importEncryptedBackup,
  } = useVaultStore();

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  const desktopMode = isDesktopRuntime();
  const [token, setToken] = useState(gdriveAccessToken);
  const [passphrase, setPassphrase] = useState(vaultPassphrase);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [oauthStatus, setOauthStatus] = useState<GoogleOAuthStatusDto | null>(null);
  const [showClientConfig, setShowClientConfig] = useState(false);
  const [clientIdInput, setClientIdInput] = useState("");
  const [clientSecretInput, setClientSecretInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !desktopMode) return;
    getDesktopGoogleOAuthStatus()
      .then((status) => {
        setOauthStatus(status);
        if (!status.configured) setShowClientConfig(true);
      })
      .catch(() => {});
  }, [open, desktopMode]);

  if (!open) return null;

  const refreshOAuthStatus = async () => {
    if (!desktopMode) return;
    const status = await getDesktopGoogleOAuthStatus();
    setOauthStatus(status);
  };

  const handleDesktopSignIn = async () => {
    setBusy(true);
    setFeedback({ ok: true, text: "Opening Google sign-in in your browser…" });
    try {
      const accessToken = await signInDesktopGoogleDrive();
      setToken(accessToken);
      configureSyncCredentials(accessToken, passphrase);
      await refreshOAuthStatus();
      setFeedback({ ok: true, text: "Signed in to Google Drive (drive.appdata). Refresh token saved securely." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleDesktopDisconnect = async () => {
    setBusy(true);
    try {
      await disconnectDesktopGoogleDrive();
      setToken("");
      configureSyncCredentials("", passphrase);
      await refreshOAuthStatus();
      setFeedback({ ok: true, text: "Disconnected Google Drive from this desktop." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveClientConfig = async () => {
    if (!clientIdInput.trim()) {
      setFeedback({ ok: false, text: "Enter a Google OAuth Desktop Client ID." });
      return;
    }
    setBusy(true);
    try {
      await saveDesktopGoogleOAuthConfig(clientIdInput.trim(), clientSecretInput.trim());
      setClientIdInput("");
      setClientSecretInput("");
      setShowClientConfig(false);
      await refreshOAuthStatus();
      setFeedback({ ok: true, text: "Saved OAuth client config to ~/.config/loreweft/google_oauth.json." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const saveCreds = () => {
    configureSyncCredentials(token, passphrase);
    setFeedback({ ok: true, text: "Session passphrase updated in memory (never saved to localStorage)." });
  };

  const handlePush = async () => {
    configureSyncCredentials(token, passphrase);
    setBusy(true);
    const res = await pushToGoogleDrive();
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok && desktopMode) await refreshOAuthStatus();
  };

  const handlePull = async () => {
    configureSyncCredentials(token, passphrase);
    setBusy(true);
    const res = await pullFromGoogleDrive();
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok && desktopMode) await refreshOAuthStatus();
  };

  const handleExportEncrypted = async () => {
    if (passphrase.trim().length < 6) {
      setFeedback({ ok: false, text: "Enter a passphrase (at least 6 characters) to encrypt your backup." });
      return;
    }
    setBusy(true);
    try {
      const envelope = await exportEncryptedBackup(passphrase.trim());
      const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `loreweft-backup-${new Date().toISOString().slice(0, 10)}.loreweft.enc`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({ ok: true, text: "AES-256-GCM encrypted backup downloaded." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Encryption failed" });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (passphrase.trim().length < 6) {
      setFeedback({ ok: false, text: "Enter the vault passphrase first to decrypt the backup." });
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const envelope = JSON.parse(text) as EncryptedEnvelope;
      await importEncryptedBackup(envelope, passphrase.trim());
      setFeedback({ ok: true, text: "Encrypted backup decrypted and restored to local vault." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Wrong passphrase or invalid backup file." });
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 110,
        background: "rgba(0,0,0,0.5)",
        backdropFilter: "blur(3px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 520,
          maxHeight: "90vh",
          overflowY: "auto",
          borderRadius: 14,
          border: "1px solid var(--border-subtle)",
          background: "var(--bg-elevated)",
          boxShadow: "var(--shadow-lg)",
          padding: 20,
          display: "grid",
          gap: 14,
          fontSize: 13,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 650, fontSize: 15 }}>
            <ShieldCheck size={18} style={{ color: "var(--accent)" }} />
            Google Drive E2EE Sync &amp; Backups
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.55 }}>
          Syncing workspace{" "}
          <strong>
            {activeWs?.icon ?? "🧭"} {activeWs?.name ?? "Personal Lore"}
          </strong>{" "}
          ({attachments.length} attachment{attachments.length === 1 ? "" : "s"}). Notes, boards, and
          deduplicated media blobs are encrypted locally with <code>PBKDF2-SHA256 + AES-256-GCM</code>{" "}
          and merged safely with conflict preservation.
        </p>

        {/* Desktop Native One-Click Google OAuth 2.0 + PKCE */}
        {desktopMode && (
          <div
            style={{
              padding: 12,
              borderRadius: 10,
              border: "1px solid var(--border-subtle)",
              background: "var(--bg-surface)",
              display: "grid",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 12.5 }}>
                  {oauthStatus?.connected ? (
                    <>
                      <CheckCircle2 size={14} style={{ color: "var(--status-ok)" }} />
                      <span>Google Drive Connected</span>
                    </>
                  ) : (
                    <>
                      <KeyRound size={14} style={{ color: "var(--accent)" }} />
                      <span>Google Account (Desktop OAuth PKCE)</span>
                    </>
                  )}
                </div>
                <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                  {oauthStatus?.configured
                    ? `${oauthStatus.clientIdHint ?? "Configured"} · ${oauthStatus.configSource ?? ""}`
                    : "No local google_oauth.json detected"}
                </span>
              </div>

              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                {oauthStatus?.connected ? (
                  <button
                    disabled={busy}
                    onClick={handleDesktopDisconnect}
                    className="icon-btn bordered"
                    style={{ height: 30, fontSize: 12 }}
                  >
                    <LogOut size={13} /> Disconnect
                  </button>
                ) : (
                  <button
                    disabled={busy || !oauthStatus?.configured || sync.offline}
                    onClick={handleDesktopSignIn}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      height: 30,
                      padding: "0 12px",
                      borderRadius: 8,
                      border: "none",
                      background: "var(--accent)",
                      color: "var(--accent-fg)",
                      fontWeight: 600,
                      fontSize: 12,
                      cursor: busy ? "wait" : "pointer",
                      opacity: !oauthStatus?.configured || sync.offline ? 0.5 : 1,
                    }}
                  >
                    <LogIn size={13} /> Sign in with Google
                  </button>
                )}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowClientConfig((v) => !v)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  color: "var(--link)",
                  fontSize: 11.5,
                  cursor: "pointer",
                }}
              >
                {showClientConfig ? "Hide OAuth Client Settings" : "Configure / Override OAuth Client ID"}
              </button>
            </div>

            {showClientConfig && (
              <div style={{ display: "grid", gap: 8, paddingTop: 4 }}>
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                  placeholder="Google Desktop OAuth Client ID (.apps.googleusercontent.com)"
                  style={{
                    padding: "7px 9px",
                    borderRadius: 7,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-app)",
                    fontFamily: "var(--font-mono)",
                    fontSize: 11.5,
                    outline: "none",
                  }}
                />
                <input
                  type="password"
                  value={clientSecretInput}
                  onChange={(e) => setClientSecretInput(e.target.value)}
                  placeholder="Client Secret (optional for PKCE desktop clients)"
                  style={{
                    padding: "7px 9px",
                    borderRadius: 7,
                    border: "1px solid var(--border-subtle)",
                    background: "var(--bg-app)",
                    fontFamily: "var(--font-mono)",
                    fontSize: 11.5,
                    outline: "none",
                  }}
                />
                <button
                  disabled={busy}
                  onClick={handleSaveClientConfig}
                  className="icon-btn bordered"
                  style={{ height: 30, justifySelf: "start" }}
                >
                  Save to ~/.config/loreweft/google_oauth.json
                </button>
              </div>
            )}
          </div>
        )}

        <div style={{ display: "grid", gap: 10 }}>
          <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
            <span style={{ color: "var(--text-secondary)", fontWeight: 500, display: "flex", alignItems: "center", gap: 5 }}>
              <Lock size={12} /> Vault E2EE Passphrase (min 6 chars)
            </span>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Enter strong encryption passphrase"
              style={{
                padding: "8px 10px",
                borderRadius: 8,
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-surface)",
                outline: "none",
              }}
            />
          </label>

          {!desktopMode && (
            <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
              <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>
                Google Drive OAuth Access Token (<code>drive.appdata</code> scope)
              </span>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="ya29.a0..."
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border-subtle)",
                  background: "var(--bg-surface)",
                  fontFamily: "var(--font-mono)",
                  fontSize: 12,
                  outline: "none",
                }}
              />
            </label>
          )}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            disabled={busy || sync.offline}
            onClick={handlePush}
            style={{
              flex: 1,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              padding: "8px 12px",
              borderRadius: 8,
              border: "none",
              background: "var(--accent)",
              color: "var(--accent-fg)",
              fontWeight: 600,
              cursor: busy ? "wait" : "pointer",
              opacity: sync.offline ? 0.5 : 1,
            }}
          >
            <CloudUpload size={14} /> Push to Drive
          </button>
          <button
            disabled={busy || sync.offline}
            onClick={handlePull}
            className="icon-btn bordered"
            style={{ flex: 1, height: 34, fontWeight: 500 }}
          >
            <CloudDownload size={14} /> Pull from Drive
          </button>
          <button onClick={saveCreds} className="icon-btn bordered" style={{ height: 34 }}>
            Save Passphrase
          </button>
        </div>

        <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 12, display: "grid", gap: 8 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-secondary)" }}>
            Zero-Knowledge Offline Encrypted Backup (.loreweft.enc)
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              disabled={busy}
              onClick={handleExportEncrypted}
              className="icon-btn bordered"
              style={{ flex: 1, height: 34 }}
            >
              <Download size={14} /> Export Encrypted
            </button>
            <button
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="icon-btn bordered"
              style={{ flex: 1, height: 34 }}
            >
              <Upload size={14} /> Import Encrypted
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".enc,.json"
              style={{ display: "none" }}
              onChange={handleImportFile}
            />
          </div>
        </div>

        {feedback && (
          <div
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              fontSize: 12,
              background: "var(--bg-surface)",
              border: `1px solid ${feedback.ok ? "var(--status-ok)" : "var(--status-warn)"}`,
              color: feedback.ok ? "var(--status-ok)" : "var(--status-warn)",
            }}
          >
            {feedback.text}
          </div>
        )}
      </div>
    </div>
  );
}
