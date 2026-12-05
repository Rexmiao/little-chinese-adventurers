# Host the browser game on Hugging Face

The browser version is a static HTML/CSS/JavaScript application. Its narration is already included in `dist/audio/`; publishing does not require Electron, an EXE build, a GPU, a model API, or new speech synthesis.

- [Play the game directly](https://rexymiao-little-chinese-adventurers.static.hf.space)
- [Space in the author's account](https://huggingface.co/spaces/Rexymiao/little-chinese-adventurers)
- [Personal project page](https://rexy.levyquant.ai/projects/little-chinese-adventurers/)

The Space hosts the game, while GitHub holds the source and Windows releases. The personal website's Play in Browser button links to the direct game address. A GitHub source push does not automatically redeploy this Space; upload the updated static files separately.

## Requirements

Clone or download this repository, install the current [Hugging Face CLI](https://huggingface.co/docs/huggingface_hub/guides/cli), and open a terminal at the repository root. Check the existing session:

```powershell
hf auth whoami
```

If it is not logged in, use `hf auth login`. Keep credentials in the CLI's normal authentication store; do not add token values, child progress backups, or application data to the repository or upload folder. The publishing account needs write access to the target Space.

The commands below use the author's Space ID. For a fork, replace `Rexymiao/little-chinese-adventurers` with a Space ID in your own account.

## First-time creation

Run this once for a new Space. Skip it when updating an existing Space:

```powershell
hf repos create Rexymiao/little-chinese-adventurers --type space --sdk static --public
```

The configuration card in [hosting/huggingface/README.md](hosting/huggingface/README.md) selects `sdk: static` and `app_file: index.html`. Hugging Face serves this kind of Space as static files without running a compute server; see the [official static Spaces documentation](https://huggingface.co/docs/hub/spaces-sdks-static).

## Upload or update

Upload the contents of `dist/` to the Space root, then upload the Space configuration card as its root `README.md`:

```powershell
hf upload Rexymiao/little-chinese-adventurers dist . --type space --commit-message "Update static Mandarin game"
hf upload Rexymiao/little-chinese-adventurers hosting/huggingface/README.md README.md --type space --commit-message "Update Space configuration and instructions"
```

These commands publish the full four-world game with all three voice packs. Keep the entire `audio/` tree, manifests, JavaScript modules, stylesheet, and icon together. Uploading only `index.html` will break the game. Do not upload `node_modules/`, caches, Windows build output, or family JSON backups.

Folder uploads can produce several commits. Let the command finish before checking the game. These commands add or update files; they do not remove obsolete files automatically. Review any future deletions separately.

The checked-in card is a ready-to-use configuration for the author's Space. When publishing a fork, edit its project/source links and attribution as appropriate. It does not need a build command because the repository already includes the runnable frontend.

## Verify the public deployment

```powershell
hf spaces info Rexymiao/little-chinese-adventurers --json
```

Use the actual app host reported by Hugging Face; static Spaces can have `.static.hf.space` in their hostname. Open that direct address in a signed-out browser and confirm the home screen, a story and its read-aloud choices, three voice previews, dragging, handwriting, and a refresh that preserves progress. The direct app link avoids the Hub page's outer iframe. Wait for a working deployment and this check before changing the personal site's play link.

No child account is required. Opening/reloading the game and loading narration require access to the host; there is no service worker or installed browser offline cache. Progress stays in that browser for that site origin and does not sync with the Windows app, another device, or the previous trial address. To migrate, export JSON from the parent toolbox at the old address and import it at the new one. Export the destination's existing progress first if it must be preserved.

This deployment route does not change the v1.5.0 Windows EXE, its tag, or its published checksum. The game remains an independent personal AI Education project.

## 中文简要步骤

在仓库根目录使用已登录的 `hf`，首次创建公开的静态 Space，再依次上传 `dist/` 的全部内容及配置卡片 `hosting/huggingface/README.md`。后者在 Space 中必须叫根目录的 `README.md`。已有 Space 更新时跳过创建命令。无需重打 EXE、购买 GPU、提供模型 API 密钥或重做语音。

部署后用未登录浏览器验证实际的 `.static.hf.space` 地址，再更新个人网站入口。GitHub 提交不会自动更新 Space；旧网址与新网址也不会自动共享孩子的记录，迁移请使用家长页的 JSON 导出／导入。
