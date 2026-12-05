"""Generate three optional voice auditions without changing game recordings.

Install edge-tts into .cache/voice-preview-deps, then run this script.
Only fictional sample dialogue is sent to Microsoft's online read-aloud service.
The auditions use voice selection and rate only, without Azure emotion styles.
"""

import asyncio
import hashlib
import html
import importlib.metadata
import json
from pathlib import Path
import sys


PROJECT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT / ".cache" / "voice-preview-deps"))

import edge_tts


TEXT = (
    "早上好，小探险家！小恐龙豆豆肚子饿啦。"
    "它看着你，小声地说：你能帮我找点吃的吗？"
    "这里有树叶，还有一杯水。你想先给豆豆哪一个呢？"
    "哇，谢谢你！豆豆开心地摇起了尾巴。"
    "我们再去看看积木小屋吧！"
)
VOICES = [
    ("xiaoxiao", "晓晓 · 女声", "zh-CN-XiaoxiaoNeural"),
    ("xiaoyi", "晓伊 · 女声", "zh-CN-XiaoyiNeural"),
    ("yunxi", "云希 · 男声", "zh-CN-YunxiNeural"),
]


async def main():
    # Deliver samples alongside the project; never overwrite bundled game audio.
    output = PROJECT.parent / "语音试听"
    output.mkdir(exist_ok=True)
    if output.resolve().parent != PROJECT.parent.resolve():
        raise RuntimeError("Voice audition output must stay in this workspace")
    entries = []
    for slug, label, voice in VOICES:
        destination = output / f"{slug}.mp3"
        if destination.is_symlink():
            raise RuntimeError("Refusing to overwrite an audition link")
        await asyncio.wait_for(
            edge_tts.Communicate(TEXT, voice, rate="-5%").save(str(destination)),
            timeout=50,
        )
        audio = destination.read_bytes()
        if len(audio) < 5000 or not (
            audio.startswith(b"ID3") or (audio[0] == 0xFF and audio[1] & 0xE0 == 0xE0)
        ):
            raise RuntimeError(f"No valid MP3 received for {voice}")
        entries.append({
            "label": label, "voice": voice, "file": destination.name,
            "bytes": len(audio), "sha256": hashlib.sha256(audio).hexdigest(),
        })
        print(json.dumps(entries[-1], ensure_ascii=False), flush=True)
    metadata = {
        "provider": "Microsoft Edge online read-aloud via edge-tts",
        "toolVersion": importlib.metadata.version("edge-tts"),
        "rate": "-5%", "emotionStyle": None, "text": TEXT, "samples": entries,
    }
    (output / "samples.json").write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    cards = "\n".join(
        f'<article><h2>{html.escape(item["label"])}</h2>'
        f'<audio controls preload="metadata" src="{item["file"]}"></audio></article>'
        for item in entries
    )
    page = """<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>小小中文探险家 · 新声音试听</title>
<style>
body{margin:0;background:#f5f8fc;color:#183448;font:18px/1.7 system-ui,'Microsoft YaHei',sans-serif}
main{max-width:780px;margin:48px auto;padding:0 24px}h1{font-size:30px;line-height:1.3}
article{background:white;border:1px solid #dce6ef;border-radius:20px;padding:20px 24px;margin:18px 0}
h2{font-size:21px;margin:0 0 12px}audio{width:100%}p{color:#4c6272}
blockquote{margin:30px 0;padding:20px;background:#eaf4f0;border-radius:16px}
</style><main><h1>给小探险家选个新声音</h1>
<p>三种声音读的是同一段故事，语速相同。先听音色，再选择喜欢的搭配。</p>
""" + cards + f"""
<blockquote>{html.escape(TEXT)}</blockquote>
<p>以上是 AI 合成声音，试听使用基本音色与语速，尚未添加情绪风格。
现有游戏配音保持原样。选定后可把新录音装进桌面游戏，离线播放。</p></main></html>
"""
    (output / "试听.html").write_text(page, encoding="utf-8")
    print(str(output / "试听.html"), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
