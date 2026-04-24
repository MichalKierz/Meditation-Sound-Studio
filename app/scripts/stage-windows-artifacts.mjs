import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');
const repositoryRoot = path.resolve(appRoot, '..');
const tauriConfigPath = path.join(appRoot, 'src-tauri', 'tauri.conf.json');
const cargoManifestPath = path.join(appRoot, 'src-tauri', 'Cargo.toml');
const packageJsonPath = path.join(appRoot, 'package.json');
const releaseDir = path.join(appRoot, 'src-tauri', 'target', 'release');
const nsisBundleDir = path.join(releaseDir, 'bundle', 'nsis');
const stagedArtifactsDir = path.join(repositoryRoot, 'release-artifacts', 'windows');

const CONFIG_FOLDER_NAME = 'config';
const EXPORTS_FOLDER_NAME = 'exported';
const PRESETS_FOLDER_NAME = 'presets';
const RESOURCES_FOLDER_NAME = 'resources';

const PRESET_CATEGORY_FOLDER_NAMES = [
  'noise',
  'binaural-beats',
  'audio-loops',
];

const RUNTIME_DIRECTORY_NAMES = new Set(['locales', 'resources', 'swiftshader']);
const RUNTIME_BIN_EXTENSIONS = new Set(['.dll', '.manifest']);
const RUNTIME_RESOURCE_EXTENSIONS = new Set(['.bin', '.dat', '.json', '.pak']);
const IGNORED_RELEASE_EXTENSIONS = new Set(['.exp', '.iobj', '.ipdb', '.lib', '.pdb']);
const LEGACY_EXECUTABLE_NAMES = new Set(['desktop-shell.exe']);
const LEGACY_RUNTIME_FILE_NAMES = new Set([
  'desktop_shell_runtime.dll',
  'desktop_shell_runtime.manifest',
]);
const PORTABLE_ONLY = process.argv.includes('--portable-only');

async function main() {
  const [tauriConfigRaw, cargoManifestRaw, packageJsonRaw] = await Promise.all([
    fs.readFile(tauriConfigPath, 'utf8'),
    fs.readFile(cargoManifestPath, 'utf8'),
    fs.readFile(packageJsonPath, 'utf8'),
  ]);

  const tauriConfig = JSON.parse(tauriConfigRaw);
  const packageJson = JSON.parse(packageJsonRaw);
  const cargoPackageName = readCargoPackageName(cargoManifestRaw);

  if (!tauriConfig.version) {
    throw new Error(`Missing "version" in ${tauriConfigPath}.`);
  }

  if (packageJson.version !== tauriConfig.version) {
    throw new Error(
      `Version mismatch between package.json (${packageJson.version}) and tauri.conf.json (${tauriConfig.version}).`,
    );
  }

  const version = tauriConfig.version;
  const productName = tauriConfig.productName ?? 'Meditation Sound Studio';
  const artifactSlug = slugify(tauriConfig.mainBinaryName ?? productName);

  const binarySource = await findPortableBinary({
    cargoPackageName,
    mainBinaryName: tauriConfig.mainBinaryName,
    artifactSlug,
  });
  const setupSource = PORTABLE_ONLY ? null : await findSetupInstaller(version);
  const arch = detectArch(path.basename(setupSource ?? binarySource)) ?? normalizeArch(process.arch);

  await fs.rm(stagedArtifactsDir, { recursive: true, force: true });
  await fs.mkdir(stagedArtifactsDir, { recursive: true });

  let stagedSetupPath = null;
  if (setupSource) {
    const stagedSetupName = `${artifactSlug}_${version}_windows-${arch}-setup.exe`;
    stagedSetupPath = path.join(stagedArtifactsDir, stagedSetupName);
    await fs.copyFile(setupSource, stagedSetupPath);
  }

  const portableLayout = await stagePortableLayout({
    artifactSlug,
    arch,
    binarySource,
    productName,
    version,
  });

  const manifest = {
    productName,
    version,
    platform: 'windows',
    arch,
    mode: setupSource ? 'setup-and-portable' : 'portable-only',
    generatedAt: new Date().toISOString(),
    sources: {
      portableBinary: toPortablePath(path.relative(repositoryRoot, binarySource)),
      ...(setupSource
        ? {
            installer: toPortablePath(path.relative(repositoryRoot, setupSource)),
          }
        : {}),
    },
    artifacts: [
      ...(stagedSetupPath
        ? [
            await describeFileArtifact({
              kind: 'setup',
              recommended: true,
              pathFromRepositoryRoot: path.relative(repositoryRoot, stagedSetupPath),
            }),
          ]
        : []),
      await describeDirectoryArtifact({
        kind: 'portable',
        recommended: !stagedSetupPath,
        pathFromRepositoryRoot: path.relative(repositoryRoot, portableLayout.rootDirectory),
        entryPathFromRepositoryRoot: path.relative(repositoryRoot, portableLayout.executablePath),
        notes: [
          'Portable layout keeps the launcher executable at the portable root, beside config, exported, presets, and resources folders.',
          'Create a desktop shortcut that points directly to the launcher executable at the portable root.',
          'Portable build assumes WebView2 is already available on the target Windows machine.',
        ],
      }),
    ],
    notes: stagedSetupPath
      ? []
      : [
          'Installer artifact was not available during staging, so this manifest contains only the portable layout.',
        ],
  };

  await fs.writeFile(
    path.join(stagedArtifactsDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8',
  );

  console.log(`Staged Windows artifacts in ${stagedArtifactsDir}`);
}

async function stagePortableLayout({ artifactSlug, arch, binarySource, productName, version }) {
  const portableFolderName = `${artifactSlug}_${version}_windows-${arch}-portable`;
  const portableRootDirectory = path.join(stagedArtifactsDir, portableFolderName);
  const configDirectory = path.join(portableRootDirectory, CONFIG_FOLDER_NAME);
  const exportsDirectory = path.join(portableRootDirectory, EXPORTS_FOLDER_NAME);
  const presetsDirectory = path.join(portableRootDirectory, PRESETS_FOLDER_NAME);
  const executablePath = path.join(portableRootDirectory, `${productName}.exe`);

  await fs.mkdir(configDirectory, { recursive: true });
  await fs.mkdir(exportsDirectory, { recursive: true });
  await fs.mkdir(presetsDirectory, { recursive: true });

  for (const categoryFolderName of PRESET_CATEGORY_FOLDER_NAMES) {
    await fs.mkdir(path.join(presetsDirectory, categoryFolderName), { recursive: true });
  }
  await fs.copyFile(binarySource, executablePath);

  const runtimeEntries = await collectRuntimeEntries(binarySource);
  const copiedRuntimeEntries = [];
  for (const entry of runtimeEntries) {
    const copied = await copyRuntimeEntry({
      entry,
      portableRootDirectory,
    });
    copiedRuntimeEntries.push(copied);
  }

  const hasResourceEntries = copiedRuntimeEntries.some((entry) =>
    entry.relativeDestination.startsWith(`${RESOURCES_FOLDER_NAME}/`),
  );
  if (hasResourceEntries) {
    await fs.mkdir(path.join(portableRootDirectory, RESOURCES_FOLDER_NAME), {
      recursive: true,
    });
  }

  await fs.writeFile(
    path.join(configDirectory, 'portable-layout.json'),
    JSON.stringify(
      buildPortableLayoutConfig({
        copiedRuntimeEntries,
        executablePath,
        portableRootDirectory,
        productName,
        version,
      }),
      null,
      2,
    ) + '\n',
    'utf8',
  );
  await fs.writeFile(
    path.join(portableRootDirectory, 'README.txt'),
    buildPortableReadme({
      executableName: path.basename(executablePath),
      productName,
    }),
    'utf8',
  );

  return {
    rootDirectory: portableRootDirectory,
    executablePath,
  };
}

async function collectRuntimeEntries(binarySource) {
  const entries = await fs.readdir(releaseDir, { withFileTypes: true });
  const binaryFileName = path.basename(binarySource).toLowerCase();
  const runtimeEntries = [];

  for (const entry of entries) {
    const entryName = entry.name;
    const lowerName = entryName.toLowerCase();
    const sourcePath = path.join(releaseDir, entryName);

    if (entry.isDirectory()) {
      if (RUNTIME_DIRECTORY_NAMES.has(lowerName)) {
        runtimeEntries.push({
          kind: 'resources',
          sourcePath,
          relativeSource: entryName,
          fileName: entryName,
          isDirectory: true,
        });
      }
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (lowerName === binaryFileName) {
      continue;
    }

    if (
      lowerName.endsWith('-setup.exe') ||
      lowerName.includes('uninstall') ||
      lowerName.includes('updater') ||
      lowerName.includes('crashpad')
    ) {
      continue;
    }

    const extension = path.extname(lowerName);
    if (LEGACY_RUNTIME_FILE_NAMES.has(lowerName)) {
      continue;
    }

    if (IGNORED_RELEASE_EXTENSIONS.has(extension)) {
      continue;
    }

    if (RUNTIME_BIN_EXTENSIONS.has(extension)) {
      runtimeEntries.push({
        kind: 'root',
        sourcePath,
        relativeSource: entryName,
        fileName: entryName,
        isDirectory: false,
      });
      continue;
    }

    if (RUNTIME_RESOURCE_EXTENSIONS.has(extension)) {
      runtimeEntries.push({
        kind: 'resources',
        sourcePath,
        relativeSource: entryName,
        fileName: entryName,
        isDirectory: false,
      });
    }
  }

  return runtimeEntries;
}

async function copyRuntimeEntry({ entry, portableRootDirectory }) {
  const relativeDestination =
    entry.kind === 'root'
      ? entry.fileName
      : path.posix.join(RESOURCES_FOLDER_NAME, entry.fileName);
  const destinationPath = path.join(portableRootDirectory, ...relativeDestination.split('/'));

  if (entry.isDirectory) {
    await copyDirectory(entry.sourcePath, destinationPath);
  } else {
    await fs.mkdir(path.dirname(destinationPath), { recursive: true });
    await fs.copyFile(entry.sourcePath, destinationPath);
  }

  return {
    ...entry,
    relativeDestination,
    destinationPath,
  };
}

async function copyDirectory(sourceDirectory, destinationDirectory) {
  await fs.mkdir(destinationDirectory, { recursive: true });
  const entries = await fs.readdir(sourceDirectory, { withFileTypes: true });

  for (const entry of entries) {
    const sourcePath = path.join(sourceDirectory, entry.name);
    const destinationPath = path.join(destinationDirectory, entry.name);

    if (entry.isDirectory()) {
      await copyDirectory(sourcePath, destinationPath);
      continue;
    }

    if (entry.isFile()) {
      await fs.copyFile(sourcePath, destinationPath);
    }
  }
}

function buildPortableLayoutConfig({
  copiedRuntimeEntries,
  executablePath,
  portableRootDirectory,
  productName,
  version,
}) {
  return {
    productName,
    version,
    launcher: toPortablePath(path.relative(portableRootDirectory, executablePath)),
    folders: {
      config: CONFIG_FOLDER_NAME,
      state: `${CONFIG_FOLDER_NAME}/last-state.json`,
      exports: EXPORTS_FOLDER_NAME,
      presets: PRESETS_FOLDER_NAME,
      resources: copiedRuntimeEntries.some((entry) => entry.kind === 'resources')
        ? RESOURCES_FOLDER_NAME
        : null,
    },
    runtimeEntries: copiedRuntimeEntries.map((entry) => ({
      source: entry.relativeSource,
      destination: entry.relativeDestination,
      kind: entry.kind,
    })),
  };
}

async function describeFileArtifact({ kind, recommended, pathFromRepositoryRoot, notes = [] }) {
  const normalizedPath = toPortablePath(pathFromRepositoryRoot);
  const fullPath = path.join(repositoryRoot, pathFromRepositoryRoot);
  const stats = await fs.stat(fullPath);

  return {
    kind,
    recommended,
    fileName: path.basename(fullPath),
    relativePath: normalizedPath,
    sizeBytes: stats.size,
    notes,
  };
}

async function describeDirectoryArtifact({
  kind,
  recommended,
  pathFromRepositoryRoot,
  entryPathFromRepositoryRoot,
  notes = [],
}) {
  const fullPath = path.join(repositoryRoot, pathFromRepositoryRoot);

  return {
    kind,
    recommended,
    fileName: path.basename(fullPath),
    relativePath: toPortablePath(pathFromRepositoryRoot),
    entryExecutable: toPortablePath(entryPathFromRepositoryRoot),
    sizeBytes: await directorySize(fullPath),
    notes,
  };
}

async function directorySize(directoryPath) {
  const entries = await fs.readdir(directoryPath, { withFileTypes: true });
  let total = 0;

  for (const entry of entries) {
    const entryPath = path.join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      total += await directorySize(entryPath);
      continue;
    }

    if (entry.isFile()) {
      total += (await fs.stat(entryPath)).size;
    }
  }

  return total;
}

async function findSetupInstaller(version) {
  const nsisExecutables = await listExecutables(nsisBundleDir);
  const setupCandidates = nsisExecutables.filter((filePath) =>
    filePath.toLowerCase().endsWith('-setup.exe'),
  );

  if (setupCandidates.length === 0) {
    return null;
  }

  const versionedCandidates = setupCandidates.filter((filePath) =>
    path.basename(filePath).includes(version),
  );
  const candidates = versionedCandidates.length > 0 ? versionedCandidates : setupCandidates;

  return pickNewestPath(candidates);
}

async function findPortableBinary({ cargoPackageName, mainBinaryName, artifactSlug }) {
  const preferredNames = [
    mainBinaryName ? `${mainBinaryName}.exe` : null,
    `${artifactSlug}.exe`,
    `${cargoPackageName}.exe`,
  ].filter(Boolean);

  for (const fileName of preferredNames) {
    const candidatePath = path.join(releaseDir, fileName);
    if (await fileExists(candidatePath)) {
      return candidatePath;
    }
  }

  const releaseExecutables = await listExecutables(releaseDir);
  const filtered = releaseExecutables.filter((filePath) => {
    const fileName = path.basename(filePath).toLowerCase();

    return (
      !LEGACY_EXECUTABLE_NAMES.has(fileName) &&
      !fileName.endsWith('-setup.exe') &&
      !fileName.includes('uninstall') &&
      !fileName.includes('updater') &&
      !fileName.includes('crashpad')
    );
  });

  if (filtered.length === 0) {
    throw new Error(
      `No standalone executable found in ${releaseDir}. Expected ${preferredNames.join(' or ')}; legacy desktop-shell.exe is intentionally ignored.`,
    );
  }

  return pickNewestPath(filtered);
}

async function listExecutables(directoryPath) {
  try {
    const entries = await fs.readdir(directoryPath, { withFileTypes: true });

    return entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.exe'))
      .map((entry) => path.join(directoryPath, entry.name));
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return [];
    }

    throw error;
  }
}

function buildPortableReadme({ executableName, productName }) {
  return [
    `${productName} Portable`,
    '',
    `Launch the app with ${executableName}.`,
    'Writable app state is stored in config\\last-state.json.',
    'Exports are written into the exported folder unless you choose a custom location.',
    'Saved and editable presets are stored in the presets folder.',
    'The config folder also contains the generated portable-layout manifest for this build.',
    'If you want quick access, create a desktop shortcut that points to the launcher executable at the portable root.',
    '',
  ].join('\n');
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function pickNewestPath(filePaths) {
  const datedEntries = await Promise.all(
    filePaths.map(async (filePath) => ({
      filePath,
      modifiedAtMs: (await fs.stat(filePath)).mtimeMs,
    })),
  );

  datedEntries.sort((left, right) => right.modifiedAtMs - left.modifiedAtMs);

  return datedEntries[0].filePath;
}

function readCargoPackageName(cargoManifest) {
  const packageMatch = cargoManifest.match(/\[package\][\s\S]*?^name\s*=\s*"([^"]+)"/m);

  if (!packageMatch) {
    throw new Error(`Could not read Cargo package name from ${cargoManifestPath}.`);
  }

  return packageMatch[1];
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function detectArch(fileName) {
  const lowerName = fileName.toLowerCase();

  if (lowerName.includes('arm64') || lowerName.includes('aarch64')) {
    return 'arm64';
  }

  if (lowerName.includes('x86') || lowerName.includes('i686')) {
    return 'x86';
  }

  if (lowerName.includes('x64') || lowerName.includes('amd64') || lowerName.includes('win64')) {
    return 'x64';
  }

  return null;
}

function normalizeArch(nodeArch) {
  switch (nodeArch) {
    case 'x64':
      return 'x64';
    case 'arm64':
      return 'arm64';
    case 'ia32':
      return 'x86';
    default:
      return nodeArch;
  }
}

function toPortablePath(filePath) {
  return filePath.split(path.sep).join('/');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
