import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { getAudioClips } from '../dist/audio-catalog.js';

const projectRoot = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const workspaceRoot = fs.realpathSync(path.resolve(projectRoot, '..'));
const audioRoot = path.join(projectRoot, 'dist', 'audio');
const cacheRoot = path.join(projectRoot, '.cache', 'audio-source');
const stagingParent = path.join(projectRoot, '.cache', 'audio-staging');
const manifestPath = path.join(audioRoot, 'manifest.json');

function inside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function safePath(root, candidate) {
  const absolute = path.resolve(candidate);
  if (!inside(workspaceRoot, absolute) || !inside(root, absolute)) throw new Error(`Unsafe audio path: ${absolute}`);
  let ancestor = absolute;
  while (!fs.existsSync(ancestor)) ancestor = path.dirname(ancestor);
  const realAncestor = fs.realpathSync(ancestor);
  if (!inside(workspaceRoot, realAncestor)) throw new Error(`Audio path resolves outside the workspace: ${absolute}`);
  // Cloud placeholders are allowed; actual symbolic links and junctions are not.
  let current = absolute;
  while (inside(projectRoot, current) && current !== projectRoot) {
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error(`Linked audio path is not allowed: ${current}`);
    current = path.dirname(current);
  }
  return absolute;
}

function ensureDirectory(root) {
  safePath(workspaceRoot, root);
  fs.mkdirSync(root, { recursive: true });
  safePath(workspaceRoot, root);
}

function digest(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function findFfmpeg() {
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH.trim().replace(/^"|"$/g, ''));
  else {
    if (process.platform === 'win32') {
      const found = spawnSync('where.exe', ['ffmpeg.exe'], { encoding: 'utf8', windowsHide: true });
      if (found.status === 0) candidates.push(...found.stdout.trim().split(/\r?\n/u));
      for (const programFiles of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean)) {
        if (!fs.existsSync(programFiles)) continue;
        for (const entry of fs.readdirSync(programFiles, { withFileTypes: true })) {
          if (entry.isDirectory() && entry.name.startsWith('ImageMagick-')) candidates.push(path.join(programFiles, entry.name, 'ffmpeg.exe'));
        }
      }
    } else candidates.push('ffmpeg');
  }
  for (const executable of candidates) {
    const result = spawnSync(executable, ['-hide_banner', '-version'], { encoding: 'utf8', windowsHide: true });
    if (result.status === 0) return executable;
  }
  throw new Error('找不到可用的已安装 ffmpeg。请把 FFMPEG_PATH 设置为 ffmpeg 可执行文件的完整路径；脚本不会安装软件。');
}

function run(executable, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-6000); });
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}: ${stderr.trim()}`)));
  });
}

function cpuSnapshot() {
  return os.cpus().reduce((sum, cpu) => ({
    idle: sum.idle + cpu.times.idle,
    total: sum.total + Object.values(cpu.times).reduce((a, b) => a + b, 0)
  }), { idle: 0, total: 0 });
}

async function waitForCpuBudget() {
  let announced = false;
  while (true) {
    const before = cpuSnapshot();
    await delay(450);
    const after = cpuSnapshot();
    const total = after.total - before.total;
    const percent = total > 0 ? 100 * (1 - (after.idle - before.idle) / total) : 0;
    if (percent < 85) return;
    if (!announced) console.log(`[audio] Total CPU ${percent.toFixed(0)}%; pausing this serial conversion until there is headroom.`);
    announced = true;
    await delay(1800);
  }
}

function validateMp3(file) {
  const buffer = fs.readFileSync(file);
  if (buffer.length < 100) throw new Error(`Empty MP3: ${file}`);
  let start = 0;
  if (buffer.toString('ascii', 0, 3) === 'ID3') {
    const size = ((buffer[6] & 127) << 21) | ((buffer[7] & 127) << 14) | ((buffer[8] & 127) << 7) | (buffer[9] & 127);
    start = 10 + size + ((buffer[5] & 16) ? 10 : 0);
  }
  for (let offset = start; offset < Math.min(buffer.length - 3, start + 65536); offset++) {
    const header = buffer.readUInt32BE(offset);
    if ((header >>> 21) !== 0x7ff) continue;
    const version = (header >>> 19) & 3;
    const layer = (header >>> 17) & 3;
    const bitrateIndex = (header >>> 12) & 15;
    const sampleIndex = (header >>> 10) & 3;
    const channelMode = (header >>> 6) & 3;
    const bitrate = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0][bitrateIndex];
    const rate = [22050, 24000, 16000, 0][sampleIndex];
    if (version === 2 && layer === 1 && bitrate === 64 && rate === 22050 && channelMode === 3) return;
  }
  throw new Error(`MP3 does not contain the expected MPEG Layer III / 64 kbps / 22050 Hz / mono header: ${file}`);
}

async function copyVerified(sourceRoot, source, destinationRoot, destination) {
  safePath(sourceRoot, source);
  safePath(destinationRoot, destination);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.copyFileSync(source, destination);
      if (fs.statSync(source).size !== fs.statSync(destination).size || digest(source) !== digest(destination)) throw new Error('Audio copy verification failed.');
      return;
    } catch (error) {
      if (attempt === 4) throw error;
      await delay(150);
    }
  }
}

async function preserveSource(source, destination) {
  safePath(audioRoot, source);
  safePath(cacheRoot, destination);
  if (fs.existsSync(destination) && digest(source) === digest(destination)) {
    safePath(audioRoot, source);
    fs.unlinkSync(source);
    return;
  }
  await copyVerified(audioRoot, source, cacheRoot, destination);
  safePath(audioRoot, source);
  fs.unlinkSync(source);
}

async function removeEmptyDirectory(root, directory) {
  safePath(root, directory);
  for (let attempt = 0; attempt < 6 && fs.existsSync(directory); attempt++) {
    if (fs.readdirSync(directory).length) return;
    try { fs.rmdirSync(directory); } catch (error) {
      if (!['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) throw error;
      await delay(150);
    }
  }
}

async function main() {
  safePath(audioRoot, manifestPath);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const catalog = getAudioClips();
  const entries = Object.entries(manifest.clips ?? {});
  if (entries.length !== catalog.length || catalog.some(clip => manifest.clips[clip.id]?.text !== clip.text)) {
    throw new Error('音频清单与课程不一致。请先运行 tools/build-audio.ps1 重新生成录音。');
  }
  const ffmpeg = findFfmpeg();
  ensureDirectory(cacheRoot);
  ensureDirectory(stagingParent);
  const stagingRoot = safePath(stagingParent, path.join(stagingParent, crypto.randomUUID()));
  fs.mkdirSync(stagingRoot);
  const nextClips = {};
  const staged = new Map();
  const originalFiles = [];
  let converted = 0;
  let reused = 0;
  let sourceBytes = 0;

  console.log(`[audio] Serial MP3 conversion: ${entries.length} clips; 64 kbps, 22050 Hz, mono, one ffmpeg process.`);
  for (let index = 0; index < entries.length; index++) {
    if (index % 20 === 0) await waitForCpuBudget();
    const [id, entry] = entries[index];
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ![`audio/${id}.wav`, `audio/${id}.mp3`].includes(entry.file)) throw new Error(`Unsafe manifest ID or file: ${id}`);
    const distributedWav = safePath(audioRoot, path.join(audioRoot, `${id}.wav`));
    const cachedWav = safePath(cacheRoot, path.join(cacheRoot, `${id}.wav`));
    const wav = fs.existsSync(distributedWav) ? distributedWav : cachedWav;
    const wavRoot = wav === distributedWav ? audioRoot : cacheRoot;
    safePath(wavRoot, wav);
    if (!fs.existsSync(wav)) throw new Error(`缺少无损音频源：${wav}。请先生成 WAV。`);
    const sourceHash = digest(wav);
    sourceBytes += fs.statSync(wav).size;
    if (wav === distributedWav) originalFiles.push([distributedWav, cachedWav]);
    const published = safePath(audioRoot, path.join(audioRoot, `${id}.mp3`));
    const reusable = entry.format === 'mp3' && entry.bitrateKbps === 64 && entry.sourceSha256 === sourceHash &&
      fs.existsSync(published) && fs.statSync(published).size === entry.bytes && digest(published) === entry.sha256;
    let output;
    if (reusable) {
      validateMp3(published);
      output = published;
      reused++;
    } else {
      output = safePath(stagingRoot, path.join(stagingRoot, `${id}.mp3`));
      await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-i', wav,
        '-codec:a', 'libmp3lame', '-b:a', '64k', '-ar', '22050', '-ac', '1', '-threads', '1', output]);
      validateMp3(output);
      // Decode every freshly encoded clip, so a readable header is not the only check.
      await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-xerror', '-i', output, '-threads', '1', '-f', 'null', '-']);
      staged.set(id, output);
      converted++;
    }
    nextClips[id] = {
      ...entry, file: `audio/${id}.mp3`, bytes: fs.statSync(output).size,
      format: 'mp3', bitrateKbps: 64, sourceSha256: sourceHash, sha256: digest(output)
    };
    if ((index + 1) % 50 === 0) console.log(`[audio] Validated ${index + 1}/${entries.length}.`);
  }

  // No formal MP3 or manifest is replaced until the entire new set is validated.
  for (const [id, source] of staged) await copyVerified(stagingRoot, source, audioRoot, path.join(audioRoot, `${id}.mp3`));
  const nextManifest = {
    ...manifest, version: 3, format: 'mp3', codec: 'libmp3lame', bitrateKbps: 64,
    compressedAt: converted ? new Date().toISOString() : manifest.compressedAt,
    sourceFormat: 'wav-pcm16', sourceBytes, clips: nextClips
  };
  delete nextManifest.bitsPerSample;
  const stagedManifest = safePath(stagingRoot, path.join(stagingRoot, 'manifest.json'));
  fs.writeFileSync(stagedManifest, JSON.stringify(nextManifest, null, 2) + '\n', 'utf8');
  await copyVerified(stagingRoot, stagedManifest, audioRoot, manifestPath);

  // Move each lossless original only after its published MP3 has passed checks.
  for (const [source, destination] of originalFiles) await preserveSource(source, destination);
  const samplesRoot = safePath(audioRoot, path.join(audioRoot, 'samples'));
  if (fs.existsSync(samplesRoot)) {
    const cachedSamples = safePath(cacheRoot, path.join(cacheRoot, 'samples'));
    ensureDirectory(cachedSamples);
    for (const sample of fs.readdirSync(samplesRoot, { withFileTypes: true })) {
      if (!sample.isFile()) throw new Error(`Unexpected item in voice samples: ${sample.name}`);
      await preserveSource(path.join(samplesRoot, sample.name), path.join(cachedSamples, sample.name));
    }
    await removeEmptyDirectory(audioRoot, samplesRoot);
  }
  for (const file of [...staged.values(), stagedManifest]) {
    safePath(stagingRoot, file);
    fs.unlinkSync(file);
  }
  await removeEmptyDirectory(stagingParent, stagingRoot);
  const unexpected = fs.readdirSync(audioRoot, { withFileTypes: true }).filter(entry =>
    !entry.isFile() || (entry.name !== 'manifest.json' &&
      (!entry.name.endsWith('.mp3') || !Object.hasOwn(nextClips, entry.name.slice(0, -4))))
  ).map(entry => entry.name);
  if (unexpected.length) throw new Error(`Unexpected files remain in dist/audio: ${unexpected.join(', ')}`);
  const totalBytes = Object.values(nextClips).reduce((sum, clip) => sum + clip.bytes, 0);
  console.log(`[audio] Complete: ${converted} encoded, ${reused} reused; ${(totalBytes / 1048576).toFixed(2)} MiB MP3 (${(100 * (1 - totalBytes / sourceBytes)).toFixed(1)}% smaller). WAV sources preserved in .cache/audio-source/.`);
}

main().catch(error => {
  console.error(`[audio] ${error.message}`);
  process.exitCode = 1;
});
