import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { readFile, writeFile, mkdir, copyFile, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const launcher = path.join(project, '开始游戏.cmd');

async function verifyLaunch(prefix, fallback = false) {
  const cache = path.join(project, '.cache', 'launcher-tests');
  await mkdir(cache, { recursive: true });
  const fixture = await mkdtemp(path.join(cache, prefix));
  try {
    const script = path.join(fixture, '开始游戏.cmd');
    await copyFile(launcher, script);
    // A finite entry point exercises real cmd/Node without leaving a server.
    await writeFile(path.join(fixture, 'server.mjs'), 'console.log(JSON.stringify({marker:"LAUNCHER_NODE_READY",cwd:process.cwd(),args:process.argv.slice(2)}));\n', 'utf8');
    const env = { ...process.env };
    if (fallback) {
      for (const key of Object.keys(env)) if (key.toLowerCase() === 'path') delete env[key];
      env.Path = path.join(process.env.SystemRoot, 'System32');
      // Exercise an owned, conventional fallback installation instead of
      // depending on where a developer machine or setup-node installed Node.
      const installation = path.join(fixture, 'local-app-data', 'Programs', 'nodejs');
      await mkdir(installation, { recursive: true });
      await copyFile(process.execPath, path.join(installation, 'node.exe'));
      const programFiles = path.join(fixture, 'empty-program-files');
      await mkdir(programFiles);
      for (const key of Object.keys(env)) if (['localappdata', 'programfiles', 'programw6432'].includes(key.toLowerCase())) delete env[key];
      env.LOCALAPPDATA = path.join(fixture, 'local-app-data');
      env.ProgramFiles = programFiles;
      env.ProgramW6432 = programFiles;
    }
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/v:off', '/s', '/c', `""${script}" --no-open"`], {
        cwd: os.tmpdir(), env, windowsHide: true, windowsVerbatimArguments: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
      child.stdout.on('data', chunk => output += chunk); child.stderr.on('data', chunk => output += chunk);
      child.once('error', reject); child.once('close', code => resolve({ code, output }));
    });
    assert.equal(result.code, 0, result.output);
    assert.doesNotMatch(result.output, /不是内部|not recognized|cannot find|找不到指定/i);
    const line = result.output.split(/\r?\n/).find(line => line.includes('LAUNCHER_NODE_READY'));
    assert.ok(line, result.output);
    const ready = JSON.parse(line);
    assert.equal(ready.cwd.toLowerCase(), fixture.toLowerCase());
    assert.deepEqual(ready.args, []);
  } finally {
    const absolute = path.resolve(fixture), allowed = path.resolve(cache) + path.sep;
    assert.ok(absolute.startsWith(allowed), 'Cleanup must stay inside the owned test fixture directory');
    await rm(absolute, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

test('Windows launcher retains ASCII and CRLF so cmd code-page changes cannot split commands', async () => {
  const bytes = await readFile(launcher);
  assert.ok(bytes.every(byte => byte < 128));
  assert.ok(bytes.toString('ascii').startsWith('@echo off\r\n'));
  assert.doesNotMatch(bytes.toString('ascii'), /(?<!\r)\n/);
});

test('real cmd.exe launches Node from a different working directory and a Chinese path', { skip: process.platform !== 'win32', timeout: 20000 }, async () => {
  await verifyLaunch('中文启动验证-');
});

test('real cmd.exe preserves spaces, ampersands and exclamation marks with Node PATH fallback', { skip: process.platform !== 'win32', timeout: 20000 }, async () => {
  await verifyLaunch('中文 spaces & marks! ', true);
});
