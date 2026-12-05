"""Build complete, cached offline MP3 packs for the three selectable voices.

Requires the project-local edge-tts audition dependency and installed psutil.
Only curriculum text is sent to Microsoft's online read-aloud service. Existing
game recordings are not replaced until every pack has been generated/validated.
"""

import asyncio
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

PROJECT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT / ".cache" / "voice-preview-deps"))
import edge_tts
import psutil

RATE = "-5%"
CACHE = PROJECT / ".cache" / "neural-audio"
DIST = PROJECT / "dist"
VOICES = [
    ("xiaoxiao", "晓晓", "zh-CN-XiaoxiaoNeural", "audio"),
    ("xiaoyi", "晓伊", "zh-CN-XiaoyiNeural", "audio/voices/xiaoyi"),
    ("yunxi", "云希", "zh-CN-YunxiNeural", "audio/voices/yunxi"),
]


def safe(path, root=PROJECT):
    resolved = path.resolve()
    if not resolved.is_relative_to(root.resolve()) or resolved == root.resolve():
        raise RuntimeError("Audio output must stay in its expected project directory")
    return path


def mp3_info(path):
    data = safe(path).read_bytes()
    offset = 0
    if data.startswith(b"ID3"):
        offset = 10 + sum((data[6 + i] & 127) << (7 * (3 - i)) for i in range(4))
        if data[5] & 16:
            offset += 10
    frames = 0
    duration = 0.0
    rates, bitrates, channels = set(), set(), set()
    while offset + 4 <= len(data):
        if data[offset:offset + 3] == b"TAG" and offset + 128 == len(data):
            offset += 128
            break
        header = int.from_bytes(data[offset:offset + 4], "big")
        version, layer = (header >> 19) & 3, (header >> 17) & 3
        bitrate_index, rate_index = (header >> 12) & 15, (header >> 10) & 3
        if header >> 21 != 0x7FF or version == 1 or layer != 1 or bitrate_index in (0, 15) or rate_index == 3:
            raise RuntimeError(f"Invalid MP3 frame at {offset}: {path.name}")
        table = ([0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
                 if version == 3 else [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])
        bitrate = table[bitrate_index]
        sample_rate = [44100, 48000, 32000][rate_index] // (1 if version == 3 else 2 if version == 2 else 4)
        length = (144000 if version == 3 else 72000) * bitrate // sample_rate + ((header >> 9) & 1)
        if offset + length > len(data):
            raise RuntimeError(f"Truncated MP3 frame: {path.name}")
        duration += (1152 if version == 3 else 576) / sample_rate
        rates.add(sample_rate)
        bitrates.add(bitrate)
        channels.add(1 if (header >> 6) & 3 == 3 else 2)
        offset += length
        frames += 1
    if offset != len(data) or frames < 2 or duration <= 0:
        raise RuntimeError(f"Incomplete MP3: {path.name}")
    if rates != {24000} or bitrates != {48} or channels != {1}:
        raise RuntimeError(f"Unexpected synthesis format: {rates}, {bitrates}, {channels}")
    return {"bytes": len(data), "durationSeconds": round(duration, 3),
            "sha256": hashlib.sha256(data).hexdigest()}


def catalog():
    script = "import {getAudioClips} from './dist/audio-catalog.js'; process.stdout.write(JSON.stringify(getAudioClips()));"
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=PROJECT,
                            capture_output=True, check=True, encoding="utf-8")
    return json.loads(result.stdout)


async def main():
    safe(CACHE).mkdir(parents=True, exist_ok=True)
    clips = catalog()
    jobs = {}
    for slug, name, voice, directory in VOICES:
        for clip in clips:
            key = hashlib.sha256(json.dumps(["edge-neural-v1", voice, RATE, clip["text"], "audio-24khz-48kbitrate-mono-mp3"],
                                           ensure_ascii=False).encode("utf-8")).hexdigest()
            jobs.setdefault(key, {"voice": voice, "text": clip["text"], "file": CACHE / (key + ".mp3")})
    pending = list(jobs.items())
    total = len(pending)
    finished = 0
    started = time.monotonic()
    cpu = psutil.cpu_percent(interval=.4)
    last_progress = 0.0
    errors = []
    active = set()
    reused = 0

    async def generate(key, job):
        nonlocal finished, reused
        destination = safe(job["file"])
        try:
            if destination.exists():
                try:
                    mp3_info(destination)
                    finished += 1
                    reused += 1
                    return
                except RuntimeError:
                    pass
            for attempt in range(5):
                try:
                    staging = safe(CACHE / (key + ".partial.mp3"))
                    await asyncio.wait_for(edge_tts.Communicate(job["text"], job["voice"], rate=RATE).save(str(staging)), timeout=55)
                    mp3_info(staging)
                    # Both resolved paths are explicitly constrained to CACHE.
                    safe(staging, CACHE)
                    safe(destination, CACHE)
                    os.replace(staging, destination)
                    finished += 1
                    return
                except Exception as error:
                    if attempt == 4:
                        raise RuntimeError(f"Synthesis failed for {job['voice']}: {error}") from error
                    await asyncio.sleep(min(20, 2 ** (attempt + 1)))
        except Exception as error:
            errors.append(str(error))

    print(json.dumps({"stage": "generate", "uniqueRecordings": total, "distributedClips": len(clips) * 3,
                      "initialTotalCpu": cpu}), flush=True)
    while pending or active:
        # Dynamic network concurrency; local synthesis is not used. Respect
        # current whole-machine load and leave desktop headroom throughout.
        cpu = psutil.cpu_percent()
        capacity = 0 if cpu >= 85 else 1 if cpu >= 75 else 2 if cpu >= 60 else 4
        if errors:
            for task in active:
                task.cancel()
            await asyncio.gather(*active, return_exceptions=True)
            raise RuntimeError("; ".join(errors))
        while pending and len(active) < capacity:
            key, job = pending.pop(0)
            active.add(asyncio.create_task(generate(key, job)))
        if active:
            done, active = await asyncio.wait(active, timeout=.7, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                await task
        else:
            await asyncio.sleep(.7)
        if time.monotonic() - last_progress > 15 or finished == total:
            print(json.dumps({"stage": "generate", "finished": finished, "total": total, "reused": reused,
                              "active": len(active), "totalCpu": cpu, "elapsedSeconds": round(time.monotonic() - started)}), flush=True)
            last_progress = time.monotonic()

    # Full MP3 frame validation before publishing; cache makes interrupted runs
    # resumable. Old voice sources and an EXE backup remain available locally.
    packs = []
    for slug, name, voice, directory in VOICES:
        entries = {}
        for clip in clips:
            key = hashlib.sha256(json.dumps(["edge-neural-v1", voice, RATE, clip["text"], "audio-24khz-48kbitrate-mono-mp3"],
                                           ensure_ascii=False).encode("utf-8")).hexdigest()
            source = jobs[key]["file"]
            entries[clip["id"]] = {"file": f"{directory}/{clip['id']}.mp3", "text": clip["text"],
                                   "role": clip["role"], "voice": voice, "format": "mp3", "bitrateKbps": 48,
                                   "synthesisKey": key, **mp3_info(source)}
        packs.append((slug, name, voice, directory, entries))
    if errors:
        raise RuntimeError("; ".join(errors))
    legacy = safe(CACHE / "legacy-audio")
    if not legacy.exists():
        legacy.mkdir()
        for original in (DIST / "audio").glob("*.mp3"):
            shutil.copyfile(safe(original), safe(legacy / original.name))
        if (DIST / "audio" / "manifest.json").exists():
            shutil.copyfile(DIST / "audio" / "manifest.json", legacy / "manifest.json")
    generated_at = datetime.now(timezone.utc).isoformat()
    summaries = []
    for slug, name, voice, directory, entries in packs:
        destination = safe(DIST / directory)
        destination.mkdir(parents=True, exist_ok=True)
        for clip_id, entry in entries.items():
            target = safe(DIST / entry["file"])
            shutil.copyfile(safe(CACHE / (entry["synthesisKey"] + ".mp3")), target)
            if hashlib.sha256(target.read_bytes()).hexdigest() != entry["sha256"]:
                raise RuntimeError(f"Published MP3 hash mismatch: {target}")
        manifest = {"version": 4, "voiceId": slug, "voice": voice, "locale": "zh-CN", "rate": RATE,
                    "sampleRate": 24000, "channels": 1, "format": "mp3", "bitrateKbps": 48,
                    "generatedAt": generated_at, "provider": "Microsoft Edge online read-aloud via edge-tts",
                    "emotionStyle": None, "clips": entries}
        safe(destination / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        summaries.append({"id": slug, "name": name, "voice": voice, "manifest": f"{directory}/manifest.json",
                          "clips": len(entries), "bytes": sum(entry["bytes"] for entry in entries.values())})
    summary = {"version": 1, "generatedAt": generated_at, "defaultVoice": "xiaoxiao", "voices": summaries,
               "totalClips": sum(pack["clips"] for pack in summaries), "totalBytes": sum(pack["bytes"] for pack in summaries)}
    safe(DIST / "audio" / "voices.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"stage": "complete", **summary}, ensure_ascii=True), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
