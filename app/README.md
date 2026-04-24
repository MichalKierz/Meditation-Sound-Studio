# Meditation Sound Studio Desktop App

Version: v1.0

This folder contains the Tauri desktop shell and React UI for Meditation Sound Studio.

The release build is a single native Windows desktop application. It does not require a localhost server; the production frontend is bundled into the Tauri binary during `tauri build`.

## Development

```powershell
npm install
npm run tauri dev
```

## Build

```powershell
npm run build
```

## Portable Windows Release

From the repository root:

```powershell
npm --prefix app run bundle:windows:portable
```

The staged portable app is written outside this folder:

```text
../release-artifacts/windows/
```

The launcher is placed at the portable root as `Meditation Sound Studio.exe`, next to `config`, `exported`, and `presets`.

## Installer Release

```powershell
npm run bundle:windows
```

This runs the Tauri Windows bundler and stages the generated artifacts under `../release-artifacts/windows/`.
