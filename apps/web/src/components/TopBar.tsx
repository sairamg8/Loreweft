import { useEffect, useRef, useState } from "react";
import {
  FileText,
  GitFork,
  LayoutGrid,
  Network,
  Palette,
  PanelLeft,
  PanelRight,
  Paperclip,
  Search,
  Settings,
  Type,
} from "lucide-react";
import { FONT_PRESET_MAP, THEME_OPTIONS, useVaultStore } from "../store/useVaultStore";
import type { FontPreset, WorkspaceMode } from "../types/vault";

interface TopBarProps {
  onOpenPalette: () => void;
  onOpenSettings: () => void;
}

const MODES: Array<{ id: WorkspaceMode; label: string; icon: typeof FileText }> = [
  { id: "page", label: "Page", icon: FileText },
  { id: "canvas", label: "Canvas", icon: LayoutGrid },
  { id: "collections", label: "Collections", icon: GitFork },
  { id: "graph", label: "Graph", icon: Network },
  { id: "attachments", label: "Files", icon: Paperclip },
];

export function TopBar({ onOpenPalette, onOpenSettings }: TopBarProps) {
  const {
    workspaces,
    activeWorkspaceId,
    notes,
    activeNoteId,
    activeMode,
    theme,
    typography,
    setMode,
    setTheme,
    setTypography,
    resetTypography,
    toggleSidebar,
    toggleInspector,
  } = useVaultStore();

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const activeNote = notes.find((n) => n.id === activeNoteId && !n.trashedAt) ?? notes.find((n) => !n.trashedAt) ?? notes[0];
  const [openMenu, setOpenMenu] = useState<"theme" | "typo" | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <header className="topbar">
      {/* Left: Sidebar Toggle & Breadcrumb */}
      <div className="topbar-group">
        <button className="icon-btn" onClick={toggleSidebar} title="Toggle Vault Sidebar">
          <PanelLeft size={16} />
        </button>
        <span style={{ fontWeight: 650, letterSpacing: "-0.02em", display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span>{activeWs?.icon ?? "🧭"}</span>
          <span>{activeWs?.name ?? "Loreweft"}</span>
        </span>
        <span style={{ color: "var(--text-muted)" }}>/</span>
        <span style={{ color: "var(--text-secondary)" }}>{activeNote?.folder}</span>
        <span style={{ color: "var(--text-muted)" }}>/</span>
        <span
          style={{
            fontWeight: 500,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            maxWidth: 200,
          }}
        >
          {activeNote?.title}
        </span>
      </div>

      {/* Center: Obsidian + AFFiNE Hybrid Mode Switcher */}
      <nav className="mode-bar" aria-label="Workspace View Mode">
        {MODES.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              className={`mode-btn ${activeMode === m.id ? "active" : ""}`}
              onClick={() => setMode(m.id)}
            >
              <Icon size={13} />
              <span>{m.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Search, 4-Theme Picker, Typography Studio, Inspector */}
      <div className="topbar-group" ref={menuRef} style={{ position: "relative" }}>
        <button className="icon-btn bordered" onClick={onOpenPalette} title="Quick Switcher (Ctrl/Cmd+K)">
          <Search size={13} />
          <span style={{ fontSize: 12 }}>Search</span>
          <kbd
            style={{
              fontSize: 10,
              fontFamily: "var(--font-mono)",
              opacity: 0.7,
              marginLeft: 4,
            }}
          >
            ⌘K
          </kbd>
        </button>

        {/* 4-Theme Picker Button */}
        <button
          className={`icon-btn bordered ${openMenu === "theme" ? "active" : ""}`}
          onClick={() => setOpenMenu(openMenu === "theme" ? null : "theme")}
          title="Themes (Light, Warm Light, Dark, Comfort Dark)"
        >
          <Palette size={14} />
          <span style={{ fontSize: 12 }}>
            {THEME_OPTIONS.find((t) => t.id === theme)?.label}
          </span>
        </button>

        {/* Typography Studio Button */}
        <button
          className={`icon-btn bordered ${openMenu === "typo" ? "active" : ""}`}
          onClick={() => setOpenMenu(openMenu === "typo" ? null : "typo")}
          title="Typography & Reading Comfort"
        >
          <Type size={14} />
          <span style={{ fontSize: 12, fontWeight: 600 }}>Aa</span>
        </button>

        <button className="icon-btn" onClick={onOpenSettings} title="Global Settings (Ctrl/Cmd+,)">
          <Settings size={15} />
        </button>

        <button className="icon-btn" onClick={toggleInspector} title="Toggle Inspector">
          <PanelRight size={16} />
        </button>

        {/* THEME POPOVER (Light, Warm Light, Dark, Comfort Dark) */}
        {openMenu === "theme" && (
          <div className="popover" style={{ width: 280 }}>
            <div
              style={{
                fontWeight: 600,
                paddingBottom: 8,
                marginBottom: 10,
                borderBottom: "1px solid var(--border-subtle)",
              }}
            >
              Eye-Comfort Themes
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setTheme(opt.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "9px 11px",
                      borderRadius: 9,
                      border: `1px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                      background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{opt.label}</div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>{opt.desc}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 5,
                          background: opt.swatchBg,
                          border: "1px solid var(--border-strong)",
                        }}
                      />
                      <span
                        style={{
                          width: 10,
                          height: 18,
                          borderRadius: 4,
                          background: opt.swatchAccent,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TYPOGRAPHY POPOVER */}
        {openMenu === "typo" && (
          <div className="popover">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingBottom: 8,
                marginBottom: 12,
                borderBottom: "1px solid var(--border-subtle)",
              }}
            >
              <span style={{ fontWeight: 600 }}>Typography &amp; Reading Comfort</span>
              <button
                onClick={resetTypography}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--link)",
                  cursor: "pointer",
                  fontSize: 11,
                }}
              >
                Reset
              </button>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ color: "var(--text-secondary)", marginBottom: 6, fontWeight: 500 }}>
                Font Family
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {(Object.keys(FONT_PRESET_MAP) as FontPreset[]).map((key) => {
                  const preset = FONT_PRESET_MAP[key];
                  const active = typography.fontPreset === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setTypography({ fontPreset: key })}
                      style={{
                        padding: "7px 9px",
                        borderRadius: 8,
                        border: `1px solid ${active ? "var(--accent)" : "var(--border-subtle)"}`,
                        background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ fontWeight: 600, fontFamily: preset.cssVar }}>{preset.label}</div>
                      <div style={{ fontSize: 10, color: "var(--text-secondary)" }}>{preset.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ color: "var(--text-secondary)" }}>Font Size</span>
                <span style={{ fontFamily: "var(--font-mono)" }}>{typography.fontSize}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={20}
                step={0.5}
                value={typography.fontSize}
                onChange={(e) => setTypography({ fontSize: Number(e.target.value) })}
                style={{ width: "100%", accentColor: "var(--accent)" }}
              />
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ color: "var(--text-secondary)" }}>Line Spacing</span>
                <span style={{ fontFamily: "var(--font-mono)" }}>{typography.lineHeight.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={1.45}
                max={2.0}
                step={0.02}
                value={typography.lineHeight}
                onChange={(e) => setTypography({ lineHeight: Number(e.target.value) })}
                style={{ width: "100%", accentColor: "var(--accent)" }}
              />
            </div>

            <div>
              <div style={{ color: "var(--text-secondary)", marginBottom: 6, fontWeight: 500 }}>
                Reading Width
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                {(["62ch", "70ch", "100%"] as const).map((w) => (
                  <button
                    key={w}
                    onClick={() => setTypography({ measure: w })}
                    style={{
                      padding: "5px 0",
                      borderRadius: 7,
                      border: `1px solid ${typography.measure === w ? "var(--accent)" : "var(--border-subtle)"}`,
                      background: typography.measure === w ? "var(--accent-soft)" : "var(--bg-surface)",
                      cursor: "pointer",
                      fontSize: 11,
                      fontWeight: 500,
                    }}
                  >
                    {w === "62ch" ? "Focused" : w === "70ch" ? "Balanced" : "Wide"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
