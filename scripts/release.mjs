#!/usr/bin/env node
/**
 * Loreweft Unified Release Builder (`npm run release` / `pnpm release`)
 *
 * Default targets:
 *   1. Linux Desktop `.deb` installer (Tauri v2)
 *   2. Portable runnable Linux bundle (`.tar.gz` + `.zip` containing binary + `run-loreweft.sh`)
 *   3. Android `.apk` (built automatically by default once Android project is initialized)
 *
 * Flags:
 *   --desktop-only   Skip Android even if initialized
 *   --android-only   Only build Android `.apk`
 *   --skip-checks    Skip typecheck & Rust unit tests
 *   --help           Show usage
 */

import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
const VERSION = PKG.version || "0.1.0";
const RELEASES_DIR = path.join(ROOT_DIR, "releases");

const args = new Set(process.argv.slice(2));
if (args.has("--help") || args.has("-h")) {
  console.log(`
Loreweft Release Builder v${VERSION}

Usage:
  npm run release                  Build Desktop (.deb + portable .tar.gz & .zip) + Android (.apk when initialized)
  npm run release -- --desktop-only
  npm run release -- --android-only
  npm run release -- --skip-checks
`);
  process.exit(0);
}

const buildDesktop = !args.has("--android-only");
const buildAndroid = !args.has("--desktop-only");
const skipChecks = args.has("--skip-checks");

function resolveAndroidEnv() {
  const env = { ...process.env };
  const home = process.env.HOME || process.env.USERPROFILE || "";

  if (!env.ANDROID_HOME && home) {
    const candidate = path.join(home, "Android/Sdk");
    if (fs.existsSync(candidate)) env.ANDROID_HOME = candidate;
  }
  if (env.ANDROID_HOME && !env.NDK_HOME) {
    const ndkRoot = path.join(env.ANDROID_HOME, "ndk");
    if (fs.existsSync(ndkRoot)) {
      const versions = fs.readdirSync(ndkRoot).filter((d) => !d.startsWith(".")).sort();
      if (versions.length > 0) {
        env.NDK_HOME = path.join(ndkRoot, versions[versions.length - 1]);
      }
    }
  }
  // Gradle / AGP requires JDK 17 or 21 (avoid JDK 25 incompatibility when sdkman JDK 21 exists)
  if (home) {
    const jdk21 = path.join(home, ".sdkman/candidates/java/21.0.5-tem");
    if (fs.existsSync(jdk21)) {
      env.JAVA_HOME = jdk21;
      env.PATH = `${path.join(jdk21, "bin")}:${env.PATH || ""}`;
    }
  }
  return env;
}

function run(label, cmd, cmdArgs, cwd = ROOT_DIR, customEnv = process.env) {
  console.log(`\n==> ${label}`);
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    stdio: "inherit",
    env: customEnv,
  });
  if (res.status !== 0) {
    throw new Error(`Step failed (${cmd} ${cmdArgs.join(" ")}) with exit code ${res.status}`);
  }
}

function findFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findFiles(full, ext));
    else if (entry.name.endsWith(ext)) found.push(full);
  }
  return found;
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function buildPortableArchives(releaseBinPath) {
  const folderName = `Loreweft-v${VERSION}-linux-x64`;
  const stageRoot = path.join(RELEASES_DIR, ".stage");
  const stageDir = path.join(stageRoot, folderName);

  fs.rmSync(stageRoot, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  // Copy compiled desktop binary
  const binDest = path.join(stageDir, "loreweft-desktop");
  fs.copyFileSync(releaseBinPath, binDest);
  fs.chmodSync(binDest, 0o755);

  // Copy app icon
  const iconSrc = path.join(ROOT_DIR, "apps/web/src-tauri/icons/icon.png");
  if (fs.existsSync(iconSrc)) {
    fs.copyFileSync(iconSrc, path.join(stageDir, "icon.png"));
  }

  // 1-click manual runner script
  const runScript = `#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
exec "$DIR/loreweft-desktop" "$@"
`;
  const runScriptPath = path.join(stageDir, "run-loreweft.sh");
  fs.writeFileSync(runScriptPath, runScript, { mode: 0o755 });

  // Optional desktop menu installer for manual tarball users
  const desktopInstallScript = `#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
mkdir -p "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/512x512/apps"
cp "$DIR/icon.png" "$HOME/.local/share/icons/hicolor/512x512/apps/loreweft.png"
cat > "$HOME/.local/share/applications/loreweft.desktop" << EOF
[Desktop Entry]
Name=Loreweft
Comment=Offline-First Markdown, Knowledge Graph & Infinite Canvas Workspace
Exec=$DIR/run-loreweft.sh %U
Icon=loreweft
Type=Application
Categories=Office;Utility;
StartupNotify=true
EOF
echo "Installed Loreweft launcher to ~/.local/share/applications/loreweft.desktop"
`;
  fs.writeFileSync(path.join(stageDir, "install-launcher.sh"), desktopInstallScript, { mode: 0o755 });

  const readme = `Loreweft v${VERSION} — Portable Linux x64 Release
=================================================

Quick Start (No Root Required):
  ./run-loreweft.sh

Optional: Add to Application Menu:
  ./install-launcher.sh

System Requirements (Debian/Ubuntu):
  libwebkit2gtk-4.1-0, libgtk-3-0
`;
  fs.writeFileSync(path.join(stageDir, "README.txt"), readme);

  const tarGzPath = path.join(RELEASES_DIR, `${folderName}.tar.gz`);
  const zipPath = path.join(RELEASES_DIR, `${folderName}.zip`);
  fs.rmSync(tarGzPath, { force: true });
  fs.rmSync(zipPath, { force: true });

  run("Creating portable runnable .tar.gz archive", "tar", ["-czf", tarGzPath, "-C", stageRoot, folderName]);
  run("Creating portable runnable .zip archive", "zip", ["-rq", zipPath, folderName], stageRoot);

  fs.rmSync(stageRoot, { recursive: true, force: true });
  return [tarGzPath, zipPath];
}

function tryBuildAndroid() {
  const tauriAndroidDir = path.join(ROOT_DIR, "apps/web/src-tauri/gen/android");
  const standaloneAndroidDir = path.join(ROOT_DIR, "apps/android/android");

  if (fs.existsSync(tauriAndroidDir)) {
    const androidEnv = resolveAndroidEnv();
    run(
      "Building Android APK via Tauri v2",
      "pnpm",
      ["--filter", "@loreweft/web", "tauri", "android", "build", "--apk"],
      ROOT_DIR,
      androidEnv
    );
    const apks = findFiles(path.join(tauriAndroidDir, "app/build/outputs/apk"), ".apk");
    if (apks.length === 0) {
      throw new Error("Tauri Android build succeeded but no .apk found in outputs/apk");
    }
    const preferred = apks.find((p) => p.includes("universal") && p.includes("release")) ?? apks[0];
    const dest = path.join(RELEASES_DIR, `Loreweft-v${VERSION}-android.apk`);
    fs.copyFileSync(preferred, dest);
    return dest;
  }

  if (fs.existsSync(standaloneAndroidDir)) {
    run("Building Android APK via Gradle", "./gradlew", ["assembleRelease"], standaloneAndroidDir);
    const apks = findFiles(path.join(standaloneAndroidDir, "app/build/outputs/apk"), ".apk");
    if (apks.length === 0) {
      throw new Error("Gradle build succeeded but no .apk found in outputs/apk");
    }
    const dest = path.join(RELEASES_DIR, `Loreweft-v${VERSION}-android.apk`);
    fs.copyFileSync(apks[0], dest);
    return dest;
  }

  console.log(
    "\n[android] Skipped — Android project not initialized yet (no apps/web/src-tauri/gen/android or apps/android)."
  );
  console.log(
    "[android] Once Android is initialized, `npm run release` will automatically build and output Loreweft-v" +
      VERSION +
      "-android.apk by default."
  );
  return null;
}

function main() {
  console.log(`Loreweft Release Pipeline v${VERSION}`);
  fs.mkdirSync(RELEASES_DIR, { recursive: true });

  if (!skipChecks) {
    run("Running TypeScript typecheck", "pnpm", ["typecheck"]);
    run("Running Rust workspace tests", "cargo", ["test", "--workspace"]);
  }

  const produced = [];

  if (buildDesktop) {
    run("Building Tauri v2 Linux Desktop release (.deb)", "pnpm", [
      "--filter",
      "@loreweft/web",
      "tauri",
      "build",
      "--bundles",
      "deb",
    ]);

    const debDir = path.join(ROOT_DIR, "target/release/bundle/deb");
    const debs = findFiles(debDir, ".deb");
    if (debs.length === 0) {
      throw new Error(`Expected .deb artifact in ${debDir}, found none.`);
    }
    for (const debSrc of debs) {
      const debDest = path.join(RELEASES_DIR, path.basename(debSrc));
      fs.copyFileSync(debSrc, debDest);
      produced.push(debDest);
    }

    const releaseBin = path.join(ROOT_DIR, "target/release/loreweft-desktop");
    if (!fs.existsSync(releaseBin)) {
      throw new Error(`Expected release binary at ${releaseBin}`);
    }
    produced.push(...buildPortableArchives(releaseBin));
  }

  if (buildAndroid) {
    const apk = tryBuildAndroid();
    if (apk) produced.push(apk);
  }

  // Write SHA256SUMS.txt
  const checksumLines = produced.map((file) => `${sha256File(file)}  ${path.basename(file)}`);
  const sumsPath = path.join(RELEASES_DIR, "SHA256SUMS.txt");
  fs.writeFileSync(sumsPath, checksumLines.join("\n") + "\n");

  console.log("\n========================================================");
  console.log(`Loreweft v${VERSION} Release Artifacts Ready in ./releases/`);
  console.log("========================================================");
  for (const file of produced) {
    const size = fs.statSync(file).size;
    console.log(`  - ${path.basename(file)} (${formatBytes(size)})`);
  }
  console.log(`  - SHA256SUMS.txt`);
}

try {
  main();
} catch (err) {
  console.error(`\n[release] ERROR: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
