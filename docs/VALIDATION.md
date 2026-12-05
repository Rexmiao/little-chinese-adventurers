# v1.5.0 validation

Validation was performed on Windows on December 5, 2026, using independent synthetic test profiles. No family save files or raw local test reports are published in this repository.

## Source and input checks

- `npm test`: **80 passed**, 0 failed, 0 skipped.
- `npm run check`: passed.
- All three audio packs match the common catalog: **413 clips per voice, 1,239 MP3s**, totaling **36,718,128 bytes**.
- Real Electron handwriting checks covered mouse, automated CDP touch, and pen Pointer Events; visible ink; taps that do not enable completion; stroke-order demonstration; undo and clear; resize retention; 420-pixel layout; and confirmation before changing a character with existing ink.
- Completion played the selected Yunxi `writing-finish` clip. Handwriting left the synthetic profiles' entire saved JSON, including mission progress and voice settings, unchanged. Leaving and reopening the writing activity started a new practice canvas.

Automated touch checks are not a claim of physical iPad or all stylus-device validation. Parents should try the intended device before handing the game to a child.

## Final portable artifact

The final EXE was copied to a folder containing only that executable and launched with system Node paths removed. Its PE subsystem is **2 (Windows GUI)**, and the application reported that it was packaged.

The diagnostic journey completed 24 missions for one synthetic profile and 1 for the second, played all three bundled voices, imported a valid legacy v1 backup, selected Yunxi, and drew one stroke on the packaged writing board. The writing completion feedback appeared without changing the saved progress. After closing the app, moving the sole EXE, and reopening it, the two progress counts and selected voice were retained.

| Published v1.5.0 artifact property | Value |
| --- | --- |
| Platform | Windows x64 portable GUI |
| Size | 140,262,061 bytes, about 133.76 MiB |
| SHA-256 | `6d4691bf235b29a0460f6952b7ab3fc0a5744ad7f0dd1b69c5023bf435f1cb90` |
| Voice packs / clips | 3 / 1,239 |
| Handwriting / old-save import / restart-and-move retention | Passed |

The checksum identifies the original release binary; a fresh build may have a different binary hash. The executable is distributed through [GitHub Releases](https://github.com/Rexmiao/little-chinese-adventurers/releases/latest), not committed to Git.

## Reproduce checks

Follow [BUILD.md](../BUILD.md). `npm run desktop:verify` generates its own isolated reports under `.cache/desktop-portable-qa/`. Further real-window checks are available in `tools/check-handwriting.mjs` and `tools/check-voice-choice.mjs`. Generated reports, sample profiles, and installed dependencies stay outside the tracked public source.
