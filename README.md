# Little Chinese Adventurers · 小小中文探险家

An AI-assisted Mandarin learning game for young heritage-language learners, designed for short, shared sessions with a parent. Children hear a story, make choices, feed a dinosaur, build with blocks, and try simple Chinese handwriting.

This is an independent personal **AI Education** project. The shipped game uses an authored curriculum and pre-generated AI voices; it does not generate lessons or call a language model while a child plays.

[Play online](https://rexymiao-little-chinese-adventurers.static.hf.space) · [Download the Windows game](https://github.com/Rexmiao/little-chinese-adventurers/releases/latest) · [Project page](https://rexy.levyquant.ai/projects/little-chinese-adventurers/) · [Product specification](SPEC.md) · [Build the EXE](BUILD.md) · [中文使用说明](DESKTOP.md)

![The four adventure worlds](docs/images/home.png)

## What is included

- **Four story worlds, 24 missions:** dinosaurs, a block town, an animal farm, and a space camp. Every mission starts with a short Mandarin story and an unscored story choice.
- **Seven hands-on activities:** drag food to a companion, arrange a habitat, or assemble a house and rocket. Clicking an item and then its target provides an alternative to dragging.
- **Three selectable Mandarin voices:** Xiaoxiao, Xiaoyi, and Yunxi. Each voice covers all 413 clips, including stories, options, feedback, and handwriting prompts: **1,239 bundled MP3s** in total.
- **Beginning handwriting:** trace 一、二、三、十、人、大、口 on a large grid, watch stroke order, undo or clear, and receive encouragement. Mouse, touch, and pen input are supported. Handwriting is not recognized or scored.
- **Two local child profiles:** separate progress and stars, a parent toolbox, and JSON backup/import. Older valid v1 saves remain compatible.
- **A portable Windows x64 EXE:** includes its runtime and voices. Playing requires no separate Node.js installation, terminal, account, or API key.

![A drag-and-drop feeding activity](docs/images/feeding.png)

## Play

### In a browser

The trial is hosted in the author's public [Hugging Face Space](https://huggingface.co/spaces/Rexymiao/little-chinese-adventurers); the play link opens the game directly. Source code and Windows releases remain on GitHub.

Open the [online trial](https://rexymiao-little-chinese-adventurers.static.hf.space) without downloading an EXE or installing Node.js. It includes the same four worlds, 24 missions, hands-on activities, three narration voices, and handwriting playground. The personal [project page](https://rexy.levyquant.ai/projects/little-chinese-adventurers/) also links to the trial.

Use a desktop or mobile browser, with mouse, touch, or pen input where the device supports it. Opening or reloading the hosted game requires internet access; pages and audio are served as static files, with narration loaded as needed. There is no installed offline cache. If a browser blocks automatic sound, tap a speaker or audition button.

Progress is stored in that browser profile for the trial's site address. The previous trial address has separate storage; export its progress there and import it here to continue. It is separate from the Windows app, a local server, other browsers, and other devices. There is no cloud sync: use the parent toolbox's JSON export/import to move progress. Clearing site data or using a private browsing session can remove the local record.

### On Windows

Download the EXE from [Releases](https://github.com/Rexmiao/little-chinese-adventurers/releases/latest), close any older running instance, and double-click it. The first launch may take a moment while the portable wrapper prepares its runtime. Closing the game window exits it.

The Windows release is unsigned. It is a Windows x64 application; an EXE does not run on an iPad. The online trial provides a browser option on other devices; compatibility with every physical touch device has not been established.

**Choose a voice:** 家长 → 选择中文声音 → 试听／选择 → 保存设置. The small parent gate is `6 + 7`; it prevents accidental edits and is not authentication. The saved voice is used by stories, choices, and companions, and is retained after restarting.

**Open handwriting:** scroll below the four worlds on the home page → 写字小乐园 → 写一写. No parent gate is needed. Drawn strokes remain while resizing or adjusting settings on that page; leaving the handwriting activity clears its practice canvas. It does not alter the 24-mission star total.

![Introductory handwriting](docs/images/handwriting.png)

To reproduce or update the static deployment, see [HOSTING.md](HOSTING.md). A GitHub source push does not automatically redeploy the Space.

## Run the browser version from source

With Node.js available, run from the repository root:

```powershell
node server.mjs
```

Open [http://localhost:4173](http://localhost:4173) and keep the server running. The frontend needs no dependency install or bundling step. On Windows, `开始游戏.cmd` starts this browser version. Alternatively:

```powershell
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Use an HTTP server rather than double-clicking `dist/index.html`: browser ESM and origin restrictions apply to `file://`. The browser version has no service-worker offline cache; reloading requires access to its host or local server.

## Build and verify

See [BUILD.md](BUILD.md) for the complete fresh-clone Windows instructions, including the pinned Electron runtime bootstrap. The short version is:

```powershell
npm ci
npm test
npm run check
npm run desktop:build
npm run desktop:verify
```

The build script downloads the pinned Electron runtime if it is missing. The single-file output is `desktop-release/小小中文探险家.exe`. Generated executables belong in GitHub Releases and are excluded from the source repository.

The v1.5.0 validation covered 80 automated tests, a real Electron handwriting flow, and final portable-EXE checks. See [validation details](docs/VALIDATION.md). Touch checks used automated touch input rather than a physical iPad.

## Learning and data boundaries

The initial audience is approximately ages 4–5: children who understand some everyday Mandarin and often answer in English. Parents can adapt the pace and accept words, gestures, or equivalent expressions. A star records participation, not a proficiency level. Suggested short sessions and the review ordering remain design choices, not proven learning-effect claims.

The desktop game loads its pages and bundled voices locally and blocks external page requests. It does not request microphone access, record children, use speech recognition, or automatically grade pronunciation. There are no accounts, ads, purchases, or cloud progress sync.

Desktop saves live under `%APPDATA%\LittleChineseAdventurers` for the current Windows user. Browser saves are tied to their browser origin. Use the parent toolbox to export/import JSON when moving computers or switching from a browser to the desktop app; these backups contain the locally entered nicknames, ages, settings, and progress, so keep them private.

AI speech is synthesized in advance using Microsoft Edge Neural voices. Rebuilding speech sends authored lesson text to an online read-aloud service; playing the bundled clips does not generate speech online or incur per-play synthesis fees. The desktop app also retains a device-TTS fallback for unavailable audio; browser/system capabilities determine that fallback.

The complete feature scope, teaching references, and future ideas are in [SPEC.md](SPEC.md).

## Repository map

| Path | Purpose |
| --- | --- |
| `dist/` | Static game, original SVG illustrations, authored lessons, and bundled MP3s |
| `desktop/` | Sandboxed Electron shell and local asset protocol |
| `tools/` | Packaging, diagnostics, and optional speech-generation tools |
| `tests/` | Curriculum, storage, audio, dragging, handwriting, and asset checks |
| `SPEC.md` | Full product specification and regression checklist |
| `BUILD.md` | Rebuild the portable Windows EXE from a fresh clone |
| `DESKTOP.md` | Chinese play, voice, handwriting, and save-migration guide |

Development caches, installed dependencies, private saves, and previous local repository history are not part of this publication.
