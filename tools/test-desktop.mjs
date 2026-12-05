import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { getAudioClips } from '../dist/audio-catalog.js';
import { VOICE_OPTIONS } from '../dist/voices.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifact = path.resolve(process.argv[2] || path.join(root, 'desktop-release', '小小中文探险家.exe'));
const runRoot = path.join(root, '.cache', 'desktop-portable-qa', Date.now().toString());
const profile = path.join(runRoot, 'isolated-profile');
const totalClips = getAudioClips().length * VOICE_OPTIONS.length;
await fs.mkdir(runRoot, { recursive: true });

function windowsSubsystem(buffer) {
  assert.equal(buffer.toString('ascii', 0, 2), 'MZ');
  const pe = buffer.readUInt32LE(0x3c);
  assert.equal(buffer.toString('ascii', pe, pe + 4), 'PE\0\0');
  return buffer.readUInt16LE(pe + 24 + 68);
}
const binary = await fs.readFile(artifact);
assert.equal(windowsSubsystem(binary), 2, 'The deliverable must be a Windows GUI program, not a console executable');
const sourceHash = crypto.createHash('sha256').update(binary).digest('hex');

async function runPhase(executable, phase) {
  const output = path.join(runRoot, phase + '.json');
  const env = { ...process.env, CHINESE_GAME_TEST_REPORT: output, CHINESE_GAME_TEST_DATA: profile, CHINESE_GAME_TEST_PHASE: phase };
  // Exercise the delivered runtime without a system Node or npm on PATH.
  for (const key of Object.keys(env)) if (['path', 'electron_run_as_node', 'node_options', 'node_path', 'electron_override_dist_path'].includes(key.toLowerCase())) delete env[key];
  env.Path = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  const child = spawn(executable, ['--self-test'], { cwd: os.tmpdir(), env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = '', launchError, closed = false, exitCode;
  child.stdout.on('data', data => logs += data.toString()); child.stderr.on('data', data => logs += data.toString());
  child.once('error', error => launchError = error);
  const exited = new Promise(resolve => child.once('close', code => { closed = true; exitCode = code; resolve(); }));
  let report;
  const deadline = Date.now() + 150000;
  while (Date.now() < deadline) {
    if (launchError) throw launchError;
    try { report = JSON.parse(await fs.readFile(output, 'utf8')); break; } catch {}
    if (closed && exitCode) throw new Error('Portable launcher failed: ' + exitCode + '\n' + logs);
    await delay(200);
  }
  assert.ok(report, 'No diagnostic report from the final executable. ' + logs);
  assert.equal(report.ok, true, report.error);
  assert.equal(report.isPackaged, true);
  assert.equal(report.url, 'app://game/');
  assert.equal(report.nodeInRenderer, 'undefined');
  assert.equal(report.webPreferences.sandbox, true);
  assert.equal(report.webPreferences.contextIsolation, true);
  assert.equal(report.webPreferences.nodeIntegration, false);
  assert.deepEqual(report.counts, [24, 1]);
  assert.equal(report.voice, 'yunxi', 'The chosen voice must survive restart and moving the executable');
  if (phase === 'journey') {
    assert.equal(report.audioClips, totalClips);
    assert.equal(report.legacyImport, true);
    assert.equal(report.handwriting, true, 'Writing practice must work inside the delivered executable');
    assert.deepEqual(report.playedVoices.map(voice => voice.id), ['xiaoxiao', 'xiaoyi', 'yunxi']);
    assert.ok(report.playedVoices.every(voice => voice.duration > 0));
  }
  await Promise.race([exited, delay(15000)]);
  assert.ok(closed, 'The portable wrapper should exit when the game closes');
  assert.equal(exitCode, 0, logs);
  console.log(JSON.stringify({ phase, ok: true, executable, report: output, counts: report.counts, audioClips: report.audioClips }));
  return report;
}

const standalone = path.join(runRoot, '只有一个 exe 中文目录 with spaces');
await fs.mkdir(standalone);
const copy = path.join(standalone, '小小中文探险家.exe');
await fs.copyFile(artifact, copy);
assert.deepEqual(await fs.readdir(standalone), ['小小中文探险家.exe']);
await runPhase(copy, 'journey');

// Move the only executable, keep the same isolated Windows-user profile, and
// prove local saves do not depend on the self-extraction or executable folder.
const moved = path.join(runRoot, '移到这里仍保留进度');
await fs.mkdir(moved);
const movedExe = path.join(moved, '小小中文探险家.exe');
const canonicalRoot = await fs.realpath(root);
for (const target of [await fs.realpath(copy), path.join(await fs.realpath(moved), path.basename(movedExe))]) {
  const relative = path.relative(canonicalRoot, target);
  assert.ok(relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative), 'Moving test artifacts must stay within the workspace');
}
await fs.rename(copy, movedExe);
await runPhase(movedExe, 'persist');
const verifiedHash = crypto.createHash('sha256').update(await fs.readFile(movedExe)).digest('hex');
assert.equal(verifiedHash, sourceHash);
await fs.writeFile(path.join(runRoot, 'verification.json'), JSON.stringify({ ok: true, artifact, sha256: sourceHash, bytes: binary.length, subsystem: 2, noSystemNode: true, standalone: true, restartAndMovePersist: true, voicePacks: VOICE_OPTIONS.length, audioClips: totalClips, selectedVoicePersists: true, legacyImport: true, handwriting: true }, null, 2));
console.log('Verified portable GUI executable: ' + artifact);
