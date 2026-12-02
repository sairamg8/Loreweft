import { useRef, useState } from "react";
import { CloudDownload, CloudUpload, Download, Lock, ShieldCheck, Upload, X } from "lucide-react";
import type { EncryptedEnvelope } from "../lib/gdriveSync";
import { useVaultStore } from "../store/useVaultStore";

interface SyncModalProps {
  open: boolean;
  onClose: () => void;
}

export function SyncModal({ open, onClose }: SyncModalProps) {
  const {
    gdriveAccessToken,
    vaultPassphrase,
    sync,
    configureSyncCredentials,
    pushToGoogleDrive,
    pullFromGoogleDrive,
    exportEncryptedBackup,
    importEncryptedBackup,
  } = useVaultStore();

  const [token, setToken] = useState(gdriveAccessToken);
  const [passphrase, setPassphrase] = useState(vaultPassphrase);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const saveCreds = () => {
    configureSyncCredentials(token, passphrase);
    setFeedback({ ok: true, text: "Credentials stored in memory for this session (never saved to localStorage)." });
  };

  const handlePush = async () => {
    configureSyncCredentials(token, passphrase);
    setBusy(true);
    const res = await pushToGoogleDrive();
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handlePull = async () => {
    configureSyncCredentials(token, passphrase);
    setBusy(true);
    const res = await pullFromGoogleDrive();
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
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
          maxWidth: 500,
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
          Your notes and canvas are encrypted locally with <code>PBKDF2-SHA256 + AES-256-GCM</code> before
          leaving your device. Credentials are kept in RAM only for this session.
        </p>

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
            Save Session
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
