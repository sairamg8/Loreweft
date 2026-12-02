import { useEffect, useState } from "react";
import { CollectionsView } from "./components/CollectionsView";
import { CommandPalette } from "./components/CommandPalette";
import { GraphView } from "./components/GraphView";
import { InfiniteCanvas } from "./components/InfiniteCanvas";
import { PageEditor } from "./components/PageEditor";
import { RightInspector } from "./components/RightInspector";
import { Sidebar } from "./components/Sidebar";
import { SourceEditor } from "./components/SourceEditor";
import { TopBar } from "./components/TopBar";
import { FONT_PRESET_MAP, useVaultStore } from "./store/useVaultStore";

export function App() {
  const {
    theme,
    typography,
    activeMode,
    sidebarOpen,
    inspectorOpen,
    setMode,
    openDailyNote,
  } = useVaultStore();

  const [paletteOpen, setPaletteOpen] = useState(false);

  // Sync active theme (light | warm-light | dark | comfort-dark) to root HTML
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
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
        return;
      }
      if (!(e.metaKey || e.ctrlKey)) return;

      const key = e.key.toLowerCase();
      if (key === "k" || key === "o") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (key === "e") {
        e.preventDefault();
        setMode(activeMode === "source" ? "page" : "source");
      } else if (key === "d") {
        e.preventDefault();
        openDailyNote();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeMode, setMode, openDailyNote]);

  return (
    <div className="app-shell">
      <TopBar onOpenPalette={() => setPaletteOpen(true)} />

      <div className="workspace-body">
        {sidebarOpen && <Sidebar />}

        <main className="main-stage">
          {activeMode === "page" && <PageEditor />}
          {activeMode === "source" && <SourceEditor />}
          {activeMode === "canvas" && <InfiniteCanvas />}
          {activeMode === "collections" && <CollectionsView />}
          {activeMode === "graph" && <GraphView />}
        </main>

        {inspectorOpen && <RightInspector />}
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
