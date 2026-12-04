import { useEffect, useState } from "react";
import { FileText, GitFork, LayoutGrid, Network, Paperclip } from "lucide-react";
import { AttachmentsView } from "./components/AttachmentsView";
import { CollectionsView } from "./components/CollectionsView";
import { CommandPalette } from "./components/CommandPalette";
import { GlobalSettingsModal } from "./components/GlobalSettingsModal";
import { GraphView } from "./components/GraphView";
import { InfiniteCanvas } from "./components/InfiniteCanvas";
import { PageEditor } from "./components/PageEditor";
import { RightInspector } from "./components/RightInspector";
import { Sidebar } from "./components/Sidebar";
import { SyncModal } from "./components/SyncModal";
import { TopBar } from "./components/TopBar";
import { syncAndroidSystemBarTheme } from "./lib/nativeVault";
import { FONT_PRESET_MAP, useVaultStore } from "./store/useVaultStore";
import type { WorkspaceMode } from "./types/vault";

const MOBILE_TABS: Array<{ id: WorkspaceMode; label: string; icon: typeof FileText }> = [
  { id: "page", label: "Page", icon: FileText },
  { id: "canvas", label: "Canvas", icon: LayoutGrid },
  { id: "collections", label: "Board", icon: GitFork },
  { id: "graph", label: "Graph", icon: Network },
  { id: "attachments", label: "Files", icon: Paperclip },
];

export function App() {
  const {
    theme,
    typography,
    activeMode,
    sidebarOpen,
    inspectorOpen,
    setMode,
    setSidebarOpen,
    setInspectorOpen,
    openDailyNote,
    initWorkspaces,
  } = useVaultStore();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  // Auto-initialize multi-workspace registry (Desktop local vaults OR Web IndexedDB)
  useEffect(() => {
    void initWorkspaces();
  }, [initWorkspaces]);

  // Sync active theme (light | warm-light | dark | comfort-dark) to root HTML + Android system bars
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    syncAndroidSystemBarTheme(theme);
  }, [theme]);

  // Sync smooth typography variables to root CSS
  useEffect(() => {
    const root = document.documentElement;
    const preset = FONT_PRESET_MAP[typography.fontPreset];
    root.style.setProperty("--lore-font-family", preset.cssVar);
    root.style.setProperty("--lore-tracking", preset.tracking);
    root.style.setProperty("--lore-font-size", `${typography.fontSize}px`);
    root.style.setProperty("--lore-line-height", String(typography.lineHeight));
    root.style.setProperty("--lore-measure", typography.measure);
  }, [typography]);

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setSyncModalOpen(false);
        setSettingsModalOpen(false);
        return;
      }
      if (!(e.metaKey || e.ctrlKey)) return;

      const key = e.key.toLowerCase();
      if (key === "k" || key === "o") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (key === "d") {
        e.preventDefault();
        openDailyNote();
      } else if (key === ",") {
        e.preventDefault();
        setSettingsModalOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openDailyNote]);

  return (
    <div className="app-shell">
      <TopBar
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      <div className="workspace-body">
        {sidebarOpen && (
          <>
            <div className="drawer-backdrop" onClick={() => setSidebarOpen(false)} />
            <Sidebar onOpenSync={() => setSyncModalOpen(true)} />
          </>
        )}

        <main className="main-stage">
          {activeMode === "page" && <PageEditor />}
          {activeMode === "canvas" && <InfiniteCanvas />}
          {activeMode === "collections" && <CollectionsView />}
          {activeMode === "graph" && <GraphView />}
          {activeMode === "attachments" && <AttachmentsView />}
        </main>

        {inspectorOpen && (
          <>
            <div className="drawer-backdrop" onClick={() => setInspectorOpen(false)} />
            <RightInspector />
          </>
        )}
      </div>

      {/* Android / Mobile Bottom Navigation Bar (shown on <= 768px) */}
      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        {MOBILE_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeMode === t.id;
          return (
            <button
              key={t.id}
              className={`mobile-nav-btn ${active ? "active" : ""}`}
              onClick={() => setMode(t.id)}
            >
              <Icon size={18} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenSync={() => setSyncModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
      />
      <SyncModal open={syncModalOpen} onClose={() => setSyncModalOpen(false)} />
      <GlobalSettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        onOpenSync={() => setSyncModalOpen(true)}
      />
    </div>
  );
}
