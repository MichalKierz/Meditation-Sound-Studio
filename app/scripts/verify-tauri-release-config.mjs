import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");
const tauriConfigPath = path.join(appRoot, "src-tauri", "tauri.conf.json");
const packageJsonPath = path.join(appRoot, "package.json");
const cargoManifestPath = path.join(appRoot, "src-tauri", "Cargo.toml");
const stagingScriptPath = path.join(appRoot, "scripts", "stage-windows-artifacts.mjs");

async function main() {
  const [tauriConfigRaw, packageJsonRaw, cargoManifest, stagingScript] = await Promise.all([
    fs.readFile(tauriConfigPath, "utf8"),
    fs.readFile(packageJsonPath, "utf8"),
    fs.readFile(cargoManifestPath, "utf8"),
    fs.readFile(stagingScriptPath, "utf8"),
  ]);

  const tauriConfig = JSON.parse(tauriConfigRaw);
  const packageJson = JSON.parse(packageJsonRaw);
  const buildConfig = tauriConfig.build ?? {};

  assertReleaseUsesBundledAssets(buildConfig.frontendDist);
  assertDevUrlStaysDevelopmentOnly(buildConfig.devUrl);
  assertProductNaming({ cargoManifest, packageJson, tauriConfig });
  assertPortableBuildUsesTauri(packageJson.scripts?.["bundle:windows:portable"]);
  assertStagingOutsideApp(stagingScript);

  console.log("Tauri release config is pinned to bundled frontend assets and portable staging.");
}

function assertReleaseUsesBundledAssets(frontendDist) {
  if (typeof frontendDist !== "string" || frontendDist.trim() === "") {
    throw new Error(`Missing build.frontendDist in ${tauriConfigPath}.`);
  }

  if (looksLikeUrl(frontendDist)) {
    throw new Error(
      `Release frontendDist must point to local bundled assets, not a URL: ${frontendDist}`,
    );
  }
}

function assertDevUrlStaysDevelopmentOnly(devUrl) {
  if (typeof devUrl !== "string" || devUrl.trim() === "") {
    throw new Error(`Missing build.devUrl in ${tauriConfigPath}.`);
  }

  if (!looksLikeUrl(devUrl)) {
    throw new Error(`build.devUrl must stay an explicit development URL: ${devUrl}`);
  }

  const url = new URL(devUrl);
  const allowedHosts = new Set(["localhost", "127.0.0.1"]);
  if (!allowedHosts.has(url.hostname)) {
    throw new Error(
      `build.devUrl must stay local-only for development. Received host "${url.hostname}".`,
    );
  }
}

function looksLikeUrl(value) {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
}

function assertProductNaming({ cargoManifest, packageJson, tauriConfig }) {
  const expectedSlug = "meditation-sound-studio";
  if (packageJson.name !== expectedSlug) {
    throw new Error(`package.json name must be "${expectedSlug}", received "${packageJson.name}".`);
  }

  if (tauriConfig.mainBinaryName !== expectedSlug) {
    throw new Error(
      `tauri.conf.json mainBinaryName must be "${expectedSlug}", received "${tauriConfig.mainBinaryName}".`,
    );
  }

  const cargoNameMatch = cargoManifest.match(/\[package\][\s\S]*?^name\s*=\s*"([^"]+)"/m);
  const cargoPackageName = cargoNameMatch?.[1];
  if (cargoPackageName !== expectedSlug) {
    throw new Error(
      `Cargo package name must be "${expectedSlug}", received "${cargoPackageName ?? "missing"}".`,
    );
  }

  if (cargoManifest.includes('name = "desktop-shell"')) {
    throw new Error('Cargo package must not use the old "desktop-shell" executable name.');
  }

  if (cargoManifest.includes('name = "desktop_shell_runtime"')) {
    throw new Error('Cargo library must not use the old "desktop_shell_runtime" DLL name.');
  }
}

function assertPortableBuildUsesTauri(portableScript) {
  if (typeof portableScript !== "string" || portableScript.trim() === "") {
    throw new Error("Missing bundle:windows:portable script in package.json.");
  }

  if (/\bcargo\s+build\b/.test(portableScript)) {
    throw new Error(
      "bundle:windows:portable must not use raw cargo build because it can produce a localhost/devUrl binary.",
    );
  }

  if (!portableScript.includes("tauri build") || !portableScript.includes("--no-bundle")) {
    throw new Error(
      "bundle:windows:portable must run tauri build --no-bundle so release assets are embedded offline before staging.",
    );
  }

  if (!portableScript.includes("stage-windows-artifacts.mjs --portable-only")) {
    throw new Error("bundle:windows:portable must stage the portable Windows artifact after Tauri build.");
  }
}

function assertStagingOutsideApp(stagingScript) {
  if (!stagingScript.includes("const repositoryRoot = path.resolve(appRoot, '..')")) {
    throw new Error("Windows staging must resolve repositoryRoot outside app.");
  }

  if (!stagingScript.includes("path.join(repositoryRoot, 'release-artifacts', 'windows')")) {
    throw new Error("Windows staging must write release-artifacts/windows outside app.");
  }

  if (stagingScript.includes("path.join(appRoot, 'release-artifacts', 'windows')")) {
    throw new Error("Windows staging must not write release artifacts inside app.");
  }

  if (stagingScript.includes("Launch the app with bin\\\\")) {
    throw new Error("Portable launcher must not be documented as nested inside bin.");
  }

  if (!stagingScript.includes("LEGACY_EXECUTABLE_NAMES") || !stagingScript.includes("desktop-shell.exe")) {
    throw new Error("Windows staging must ignore the old desktop-shell.exe fallback artifact.");
  }

  if (!stagingScript.includes("LEGACY_RUNTIME_FILE_NAMES") || !stagingScript.includes("desktop_shell_runtime.dll")) {
    throw new Error("Windows staging must ignore the old desktop_shell_runtime.dll fallback artifact.");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
