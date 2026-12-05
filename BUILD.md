# Build the Windows EXE

These instructions build the v1.5.0 game from this repository. End users downloading an EXE from [Releases](https://github.com/Rexmiao/little-chinese-adventurers/releases/latest) do not need these development tools.

## Requirements

- Windows x64; build and final-executable verification were performed on Windows.
- Git and **Node.js 22.12.0 or newer**, including npm. The pinned Electron npm package declares this Node minimum.
- Internet access for the first dependency/runtime/build-tool downloads.
- A directory in which you can install dependencies and create build output. Paths containing Chinese characters and spaces are supported.

The repository already contains all **three complete voice packs** and the frontend. Python, an API key, and speech regeneration are **not required to build the EXE**.

## Fresh clone

In PowerShell:

```powershell
git clone https://github.com/Rexmiao/little-chinese-adventurers.git
Set-Location -LiteralPath './little-chinese-adventurers'
npm ci
```

The lockfile pins Electron **45.6.1** and electron-builder **26.18.0**. Electron's package can defer downloading its runtime. `npm run desktop:build` detects a missing runtime and automatically runs its installer before packaging, with the cache inside this project. To prepare the runtime separately, you can also run:

```powershell
$env:ELECTRON_CACHE = Join-Path (Get-Location) '.cache/electron'
node node_modules/electron/install.js
```

This downloads the runtime to the project rather than requiring a system Electron installation. The build script also places Electron and builder download caches in `.cache/`. Do not set `ELECTRON_RUN_AS_NODE` when starting the game.

## Check source and resources

```powershell
npm test
npm run check
```

`npm test` verifies authored lessons, both child profiles, old-save compatibility, audio cancellation and selection, drag-and-drop behavior, handwriting input, local asset handling, and all 1,239 MP3s against their manifests and SHA-256 hashes. The v1.5.0 baseline contains 80 tests.

## Build

```powershell
npm run desktop:build
```

The script invokes electron-builder with the `portable` Windows x64 target, local Electron runtime, and `--publish never`. It does not automatically upload a release.

Outputs:

```text
desktop-release/
  小小中文探险家.exe
  win-unpacked/
    LittleChineseAdventurers.exe
    ...runtime files...
```

**Distribute `desktop-release/小小中文探险家.exe`**, the portable single file. The executable in `win-unpacked/` needs the files beside it and is not the single-file deliverable. You may rename the portable EXE for the release; its normal save location does not depend on the filename or executable directory.

The current configuration does not sign the executable. First-time builds may download electron-builder's Windows packaging helpers as well as Electron. The generated binary's exact hash can vary across rebuilds; use the release checksum to verify a downloaded published artifact, rather than treating a local rebuild as necessarily byte-for-byte identical.

Build one packaging job at a time when the machine is busy. Check whole-machine CPU and leave room for desktop use; around 85% sustained CPU, reduce your own task's concurrency or pause it. This is a development preference, not a system-wide CPU limit.

## Verify the actual portable file

```powershell
npm run desktop:verify
```

This uses an isolated test profile, not a family's real application data. It copies only the final EXE into a folder with Chinese characters and spaces, removes system Node paths from the launched application's environment, and checks the Windows GUI subsystem. It then runs the complete mission journey, tests both profiles, plays each voice, imports a legacy backup, and draws on the writing board. A second launch after moving that EXE checks saved progress and voice selection. Reports are generated below `.cache/desktop-portable-qa/` and are not committed.

To verify a renamed portable artifact:

```powershell
node tools/test-desktop.mjs 'C:/path/to/your-game.exe'
```

For optional real-window input checks on the unpacked packaged app:

```powershell
node tools/check-handwriting.mjs --packaged
node tools/check-voice-choice.mjs --packaged
```

These commands also use isolated profiles. The handwriting check mutes native audio output while testing actual media playback and mouse, automated touch, and pen input. Automated touch does not establish compatibility with every physical touch device.

You can start the desktop app directly during development with:

```powershell
npm run desktop:dev
```

Unlike diagnostic checks, normal development play uses the application's normal Windows-user save directory. Export a backup in the parent toolbox before deliberately testing resets or imports in a normal profile.

## Optional: publish the browser version

The public trial is maintained in the author's [Hugging Face Space](https://huggingface.co/spaces/Rexymiao/little-chinese-adventurers). Follow [HOSTING.md](HOSTING.md) to deploy the included static files with the `hf` CLI. Hosting does not require building an EXE or regenerating voices.

The [online trial](https://rexymiao-little-chinese-adventurers.static.hf.space) serves the existing `dist/` application. The browser game does not need the Electron shell, an EXE build, Node.js on the visitor's device, or a backend API.

For another static deployment, publish the contents of **`dist/`** to an HTTPS static host, with `index.html` as the entry point. Keep the JavaScript modules, CSS, SVGs, JSON manifests, and the entire `audio/` tree together, including `audio/voices/xiaoyi/` and `audio/voices/yunxi/`. Asset paths are relative to the game files. Do not publish the development cache, `node_modules/`, child backups, or desktop build output.

The hosted page loads narration files when needed. Opening or reloading requires access to the host; the app has no service worker or installed offline cache. Browser progress belongs to that site's origin and does not automatically sync with the EXE or a local server. Use the existing parent JSON backup/import flow to migrate it, including from the previous trial host. Changing the host does not carry browser storage over automatically.

This is an additional delivery route for the same v1.5.0 game. It does not change the Windows release or its checksum.

## Optional: regenerate the AI voices

Skip this section unless lesson narration changes. Bundled files are sufficient for ordinary builds and playback.

Requirements: Python 3.9+, Node, and development network access. The script reads the common audio catalog through Node; it sends authored lesson text to Microsoft's online read-aloud service and does not upload child saves or recordings.

```powershell
python -m pip install --target .cache/voice-preview-deps edge-tts==7.4.2 psutil
python tools/build-neural-audio.py
```

The generator uses Xiaoxiao, Xiaoyi, and Yunxi at `-5%` synthesis rate. It caches by text, voice, and parameters; validates MP3 frames; and publishes the packs only after all synthesis and validation complete. It dynamically adjusts request concurrency to the whole-machine CPU load and pauses new requests around 85%. It uses basic voices/rate, without Azure emotion-style controls.

Outputs are:

- Xiaoxiao: `dist/audio/*.mp3` and `dist/audio/manifest.json`.
- Xiaoyi: `dist/audio/voices/xiaoyi/`.
- Yunxi: `dist/audio/voices/yunxi/`.
- Pack index: `dist/audio/voices.json`.

Rerun `npm test`, build, and final-EXE verification after changing lesson text or audio. The older `tools/build-audio.ps1` and `tools/compress-audio.mjs` are a separate Windows-system-voice fallback workflow: they replace the default voice pack and are not the normal three-voice build path.

## 中文快速步骤

普通用户直接下载 Releases 中的 EXE，双击使用，不需要安装 Node.js。

需要自己生成 EXE 时，在 Windows x64 安装 Git 和 Node.js 22.12.0 或更新版本，克隆本仓库，然后依次执行：

```powershell
npm ci
npm test
npm run check
npm run desktop:build
npm run desktop:verify
```

打包脚本会自动下载缺少的 Electron 运行环境。成品是 `desktop-release/小小中文探险家.exe`。仓库内已经包含三种声音的全部录音，正常打包无需重新制作语音，也不需要 Python 或 API 密钥。

## Manual GitHub Actions build

In the GitHub repository, open **Actions → Build Windows EXE → Run workflow**. The workflow installs the pinned dependencies, checks source/resources, builds the Windows x64 portable EXE, and uploads it as a downloadable workflow artifact. It runs only when explicitly requested, and does not publish a GitHub Release automatically. Download the artifact ZIP and extract the single EXE. The lighter **Source checks** workflow runs on pushes and pull requests without downloading or launching the Electron runtime.
