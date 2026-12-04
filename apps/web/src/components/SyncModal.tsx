import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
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
  copyTextWithNativeFallback,
  disconnectDesktopGoogleDrive,
  getDesktopGoogleOAuthStatus,
  isAndroidTauriRuntime,
  isDesktopRuntime,
  openAndroidExternalUrl,
  pollDeviceGoogleSignIn,
  saveDesktopGoogleOAuthConfig,
  signInDesktopGoogleDrive,
  startDeviceGoogleSignIn,
  type DeviceFlowStartDto,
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
  const nativeRuntime = isDesktopRuntime();
  const androidNative = isAndroidTauriRuntime();

  const [token, setToken] = useState(gdriveAccessToken);
  const [passphrase, setPassphrase] = useState(vaultPassphrase);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [oauthStatus, setOauthStatus] = useState<GoogleOAuthStatusDto | null>(null);
  const [showAdvancedOAuth, setShowAdvancedOAuth] = useState(false);
  const [clientIdInput, setClientIdInput] = useState("");
  const [clientSecretInput, setClientSecretInput] = useState("");
  const [deviceFlow, setDeviceFlow] = useState<DeviceFlowStartDto | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setBusy(false);
      return;
    }
    if (!nativeRuntime) return;
    getDesktopGoogleOAuthStatus()
      .then((status) => {
        setOauthStatus(status);
        setShowAdvancedOAuth(false);
      })
      .catch(() => {});
  }, [open, nativeRuntime]);

  // Automatic polling for Google Device Flow (Android)
  useEffect(() => {
    if (!open || !deviceFlow) return;
    let cancelled = false;
    let intervalMs = Math.max(3000, deviceFlow.interval * 1000);

    const tick = async () => {
      if (cancelled) return;
      try {
        const res = await pollDeviceGoogleSignIn(deviceFlow.deviceCode);
        if (cancelled) return;
        if (res.status === "authorized" && res.accessToken) {
          setToken(res.accessToken);
          configureSyncCredentials(res.accessToken, passphrase);
          setDeviceFlow(null);
          const status = await getDesktopGoogleOAuthStatus();
          setOauthStatus(status);
          setFeedback({ ok: true, text: "Google Drive connected! You can push or pull anytime." });
          return;
        }
        if (res.status === "error") {
          setDeviceFlow(null);
          setFeedback({ ok: false, text: res.error || "Google authorization failed." });
          return;
        }
        if (res.status === "slow_down") {
          intervalMs += 3000;
        }
      } catch {
        // Retry silently on transient poll error
      }
      if (!cancelled) {
        setTimeout(() => void tick(), intervalMs);
      }
    };

    const timer = setTimeout(() => void tick(), intervalMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, deviceFlow, configureSyncCredentials, passphrase]);

  if (!open) return null;

  const refreshOAuthStatus = async () => {
    if (!nativeRuntime) return;
    const status = await getDesktopGoogleOAuthStatus();
    setOauthStatus(status);
  };

  const handleNativeSignIn = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      if (androidNative) {
        const flow = await startDeviceGoogleSignIn();
        setDeviceFlow(flow);
        copyTextWithNativeFallback(flow.userCode);
        openAndroidExternalUrl(flow.verificationUrl);
        setFeedback({
          ok: true,
          text: `Code ${flow.userCode} copied! Paste it in the Google page that opened.`,
        });
      } else {
        setFeedback({ ok: true, text: "Opening Google sign-in in your browser…" });
        const accessToken = await signInDesktopGoogleDrive();
        setToken(accessToken);
        configureSyncCredentials(accessToken, passphrase);
        await refreshOAuthStatus();
        setFeedback({ ok: true, text: "Signed in to Google Drive. Refresh token saved locally." });
      }
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Google Sign-In failed" });
    } finally {
      setBusy(false);
    }
  };

  const handleNativeDisconnect = async () => {
    setBusy(true);
    try {
      await disconnectDesktopGoogleDrive();
      setToken("");
      setDeviceFlow(null);
      configureSyncCredentials("", passphrase);
      await refreshOAuthStatus();
      setFeedback({ ok: true, text: "Disconnected Google Drive session." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Disconnect failed" });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveClientConfig = async () => {
    setBusy(true);
    try {
      await saveDesktopGoogleOAuthConfig(clientIdInput, clientSecretInput);
      await refreshOAuthStatus();
      setShowAdvancedOAuth(false);
      setFeedback({ ok: true, text: "Custom Google OAuth client saved." });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "Failed to save OAuth config" });
    } finally {
      setBusy(false);
    }
  };

  const saveCreds = () => {
    configureSyncCredentials(token, passphrase);
    setFeedback({ ok: true, text: "Sync passphrase saved in memory for this session." });
  };

  const handlePush = async () => {
    configureSyncCredentials(token, passphrase);
    setBusy(true);
    setFeedback(null);
    const res = await pushToGoogleDrive();
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handlePull = async () => {
    configureSyncCredentials(token, passphrase);
    setBusy(true);
    setFeedback(null);
    const res = await pullFromGoogleDrive();
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleExportEncrypted = async () => {
    if (passphrase.trim().length < 6) {
      setFeedback({ ok: false, text: "Enter a passphrase (min 6 chars) to encrypt the backup." });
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
    <div className="lw-modal-backdrop" onClick={onClose}>
      <div className="lw-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="lw-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 650, fontSize: 15, minWidth: 0 }}>
            <ShieldCheck size={18} style={{ color: "var(--accent)", flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              Sync &amp; E2EE Backups
            </span>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {/* Workspace Summary */}
        <div
          style={{
            padding: "9px 12px",
            borderRadius: 10,
            background: "var(--bg-surface)",
            border: "1px solid var(--border-subtle)",
            fontSize: 12,
            color: "var(--text-secondary)",
            lineHeight: 1.5,
          }}
        >
          Workspace:{" "}
          <strong style={{ color: "var(--text-primary)" }}>
            {activeWs?.icon ?? "🧭"} {activeWs?.name ?? "Personal Lore"}
          </strong>{" "}
          · {attachments.length} attachment{attachments.length === 1 ? "" : "s"} · AES-256-GCM E2EE
        </div>

        {/* Primary Feedback Banner (always visible near the top on mobile & desktop) */}
        {feedback && (
          <div
            style={{
              padding: "9px 12px",
              borderRadius: 9,
              fontSize: 12,
              lineHeight: 1.45,
              background: "var(--bg-surface)",
              border: `1px solid ${feedback.ok ? "var(--status-ok)" : "var(--status-warn)"}`,
              color: feedback.ok ? "var(--status-ok)" : "var(--status-warn)",
            }}
          >
            {feedback.text}
          </div>
        )}

        {/* Google Account Card (Desktop PKCE or Android Device Flow) */}
        {nativeRuntime && (
          <div className="lw-sync-card">
            <div className="lw-sync-account-row">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 13 }}>
                  {oauthStatus?.connected ? (
                    <>
                      <CheckCircle2 size={15} style={{ color: "var(--status-ok)", flexShrink: 0 }} />
                      <span>Google Drive Connected</span>
                    </>
                  ) : (
                    <>
                      <KeyRound size={15} style={{ color: "var(--accent)", flexShrink: 0 }} />
                      <span>Google Drive Account</span>
                    </>
                  )}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {oauthStatus?.configured
                    ? `Ready (${oauthStatus.configSource ?? "built-in"})`
                    : "OAuth client not configured"}
                </div>
              </div>

              {oauthStatus?.connected ? (
                <button
                  disabled={busy}
                  onClick={handleNativeDisconnect}
                  className="icon-btn bordered"
                  style={{ height: 34, padding: "0 12px", fontSize: 12, flexShrink: 0 }}
                >
                  <LogOut size={13} /> Disconnect
                </button>
              ) : (
                <button
                  disabled={busy || !oauthStatus?.configured || sync.offline}
                  onClick={handleNativeSignIn}
                  className="lw-primary-btn"
                  style={{
                    height: 34,
                    padding: "0 14px",
                    fontSize: 12.5,
                    flexShrink: 0,
                    opacity: !oauthStatus?.configured || sync.offline ? 0.5 : 1,
                  }}
                >
                  <LogIn size={14} /> Sign in with Google
                </button>
              )}
            </div>

            {/* Active Android Device Flow Verification Box */}
            {deviceFlow && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 9,
                  background: "var(--accent-soft)",
                  border: "1px solid var(--accent)",
                  display: "grid",
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>
                  Enter this code on Google to link Drive:
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <code
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 18,
                      fontWeight: 700,
                      letterSpacing: "0.08em",
                      color: "var(--accent)",
                    }}
                  >
                    {deviceFlow.userCode}
                  </code>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="icon-btn bordered"
                      style={{ height: 30, fontSize: 11.5 }}
                      onClick={() => {
                        copyTextWithNativeFallback(deviceFlow.userCode);
                        setFeedback({ ok: true, text: `Copied code ${deviceFlow.userCode}` });
                      }}
                    >
                      <Copy size={12} /> Copy
                    </button>
                    <button
                      type="button"
                      className="icon-btn bordered active"
                      style={{ height: 30, fontSize: 11.5 }}
                      onClick={() => openAndroidExternalUrl(deviceFlow.verificationUrl)}
                    >
                      <ExternalLink size={12} /> Open Page
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                  Waiting for approval in browser… this updates automatically once confirmed.
                </div>
              </div>
            )}

            {/* Advanced override only shown on request or if unconfigured */}
            {(!oauthStatus?.configured || showAdvancedOAuth) && (
              <div style={{ display: "grid", gap: 8, paddingTop: 6, borderTop: "1px solid var(--border-subtle)" }}>
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                  placeholder="OAuth Client ID (.apps.googleusercontent.com)"
                  className="lw-input"
                  style={{ fontFamily: "var(--font-mono)", fontSize: 11.5 }}
                />
                <input
                  type="password"
                  value={clientSecretInput}
                  onChange={(e) => setClientSecretInput(e.target.value)}
                  placeholder="Client Secret (optional)"
                  className="lw-input"
                  style={{ fontFamily: "var(--font-mono)", fontSize: 11.5 }}
                />
                <button
                  disabled={busy}
                  onClick={handleSaveClientConfig}
                  className="icon-btn bordered"
                  style={{ height: 32, width: "100%" }}
                >
                  Save Custom OAuth Client
                </button>
              </div>
            )}

            {oauthStatus?.configured && (
              <button
                type="button"
                onClick={() => setShowAdvancedOAuth((v) => !v)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  color: "var(--text-muted)",
                  fontSize: 11,
                  cursor: "pointer",
                  justifySelf: "start",
                }}
              >
                {showAdvancedOAuth ? "Hide custom OAuth override" : "Advanced: override OAuth client"}
              </button>
            )}
          </div>
        )}

        {/* Passphrase & Web Token */}
        <div style={{ display: "grid", gap: 10 }}>
          <label style={{ display: "grid", gap: 5, fontSize: 12 }}>
            <span style={{ color: "var(--text-secondary)", fontWeight: 500, display: "flex", alignItems: "center", gap: 5 }}>
              <Lock size={12} /> Vault E2EE Passphrase (min 6 chars)
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter encryption passphrase"
                className="lw-input"
                style={{ flex: 1 }}
              />
              <button onClick={saveCreds} className="icon-btn bordered" style={{ height: 36, padding: "0 12px", flexShrink: 0 }}>
                Save
              </button>
            </div>
          </label>

          {!nativeRuntime && (
            <label style={{ display: "grid", gap: 5, fontSize: 12 }}>
              <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>
                Google Drive OAuth Access Token
              </span>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="ya29.a0..."
                className="lw-input"
                style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}
              />
            </label>
          )}
        </div>

        {/* Clean Aligned 2-Column Sync Actions */}
        <div className="lw-btn-grid-2">
          <button
            disabled={busy || sync.offline}
            onClick={handlePush}
            className="lw-primary-btn"
            style={{ height: 38, opacity: sync.offline ? 0.5 : 1 }}
          >
            <CloudUpload size={15} /> Push to Drive
          </button>
          <button
            disabled={busy || sync.offline}
            onClick={handlePull}
            className="icon-btn bordered"
            style={{ height: 38, width: "100%", fontWeight: 500, fontSize: 13 }}
          >
            <CloudDownload size={15} /> Pull from Drive
          </button>
        </div>

        {/* Zero-Knowledge Offline Backup */}
        <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 12, display: "grid", gap: 8 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-secondary)" }}>
            Offline Encrypted Backup (.loreweft.enc)
          </div>
          <div className="lw-btn-grid-2">
            <button
              disabled={busy}
              onClick={handleExportEncrypted}
              className="icon-btn bordered"
              style={{ height: 36, width: "100%", fontSize: 12.5 }}
            >
              <Download size={14} /> Export Encrypted
            </button>
            <button
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="icon-btn bordered"
              style={{ height: 36, width: "100%", fontSize: 12.5 }}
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
      </div>
    </div>
  );
}
