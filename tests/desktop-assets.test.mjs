import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { createAssetHandler, parseRange, isGameURL } = require('../desktop/assets.cjs');
const project = fileURLToPath(new URL('..', import.meta.url));
const cache = path.resolve(project, '.cache');
const request = (url, options) => new Request(url.includes('://') ? url : `app://game${url}`, options);

function isChild(directory, target) {
  const relative = path.relative(directory, target);
  return relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

async function withFixture(run) {
  await mkdir(cache, { recursive: true });
  const realProject = await realpath(project), realCache = await realpath(cache);
  assert.equal(path.relative(path.join(realProject, '.cache'), realCache), '', 'fixture cache must be inside this project');
  const folder = await mkdtemp(path.join(cache, 'desktop-assets-'));
  let primaryError;
  try {
    const root = path.join(folder, 'game');
    await mkdir(root);
    const html = '<!doctype html><meta charset="utf-8"><h1>中文游戏</h1>';
    const script = "export const message = '你好，豆豆';";
    const sound = Buffer.from([73, 68, 51, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const secret = '{"secret":"this file is outside the allowed asset root"}';
    await Promise.all([
      writeFile(path.join(root, 'index.html'), html, 'utf8'),
      writeFile(path.join(root, '中文 选项.js'), script, 'utf8'),
      writeFile(path.join(root, 'small.mp3'), sound),
      writeFile(path.join(root, 'unknown.bin'), 'not an allowed asset type'),
      writeFile(path.join(folder, 'secret.json'), secret, 'utf8'),
      mkdir(path.join(root, 'directory.js')),
      mkdir(path.join(root, 'plain-directory'))
    ]);
    return await run({ root, folder, html, script, sound, secret, handle: createAssetHandler(root) });
  } catch (error) {
    primaryError = error;
    throw error;
  } finally {
    try {
      const resolved = path.resolve(folder);
      assert.ok(isChild(cache, resolved) && path.basename(resolved).startsWith('desktop-assets-'), 'only this test fixture may be deleted');
      assert.ok(isChild(await realpath(cache), await realpath(resolved)), 'resolved fixture must remain inside project cache');
      // readFile-backed responses do not retain file handles. Windows sync or
      // indexing can still briefly lock a fixture directory; retry only the
      // transient errors supported by rm, and fail if the bounded retry ends.
      await rm(resolved, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
    } catch (cleanupError) {
      if (primaryError) throw new AggregateError([primaryError, cleanupError], 'Desktop asset test failed and fixture cleanup also failed');
      throw cleanupError;
    }
  }
}

test('isGameURL accepts only the intended scheme and authority without credentials', () => {
  for (const value of ['app://game/', 'app://game/中文%20选项.js?version=2#part']) assert.equal(isGameURL(value), true);
  for (const value of ['https://game/', 'file:///game/index.html', 'app://game.evil/', 'app://other/', 'app://game:4173/', 'app://user@game/', 'app://user:password@game/', 'not a URL', null]) {
    assert.equal(isGameURL(value), false, String(value));
  }
});

test('parseRange supports bounded, open, clamped and suffix requests and rejects unusable ranges', () => {
  assert.deepEqual(parseRange('bytes=3-7', 16), { start: 3, end: 7 });
  assert.deepEqual(parseRange('bytes=12-', 16), { start: 12, end: 15 });
  assert.deepEqual(parseRange('bytes=14-999', 16), { start: 14, end: 15 });
  assert.deepEqual(parseRange('bytes=-4', 16), { start: 12, end: 15 });
  assert.deepEqual(parseRange('bytes=-99', 16), { start: 0, end: 15 });
  for (const value of [undefined, '', 'bytes=-', 'bytes=-0', 'bytes=16-', 'bytes=7-3', 'bytes=0-1,3-4', 'bytes=9007199254740992-', 'items=0-1']) {
    assert.equal(parseRange(value, 16), null, String(value));
  }
  assert.equal(parseRange('bytes=0-', 0), null);
});

test('homepage and query URLs serve local content with MIME and restrictive security headers', async () => withFixture(async fixture => {
  const homepage = await fixture.handle(request('/?version=2'));
  assert.equal(homepage.status, 200);
  assert.equal(await homepage.text(), fixture.html);
  assert.match(homepage.headers.get('content-type'), /^text\/html;\s*charset=utf-8$/i);
  assert.equal(homepage.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(homepage.headers.get('cache-control'), 'no-store');
  const policy = homepage.headers.get('content-security-policy');
  assert.match(policy, /(?:^|;\s*)script-src 'self'(?:;|$)/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /frame-src 'none'/);
  const script = await fixture.handle(request('/%E4%B8%AD%E6%96%87%20%E9%80%89%E9%A1%B9.js?cache=123'));
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /^text\/javascript;\s*charset=utf-8$/i);
  assert.equal(script.headers.get('content-length'), String(Buffer.byteLength(fixture.script)));
  assert.equal(await script.text(), fixture.script);
}));

test('MP3 full GET and HEAD return accurate metadata and HEAD returns no body', async () => withFixture(async fixture => {
  const full = await fixture.handle(request('/small.mp3'));
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('content-type'), 'audio/mpeg');
  assert.equal(full.headers.get('content-length'), String(fixture.sound.length));
  assert.equal(full.headers.get('accept-ranges'), 'bytes');
  assert.deepEqual(Buffer.from(await full.arrayBuffer()), fixture.sound);
  const head = await fixture.handle(request('/small.mp3', { method: 'HEAD' }));
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'audio/mpeg');
  assert.equal(head.headers.get('content-length'), String(fixture.sound.length));
  assert.equal((await head.arrayBuffer()).byteLength, 0);
}));

test('MP3 partial and suffix responses contain the exact requested bytes', async () => withFixture(async fixture => {
  for (const [range, start, end] of [['bytes=2-5', 2, 5], ['bytes=12-', 12, 15], ['bytes=-3', 13, 15], ['bytes=14-100', 14, 15], ['bytes=-100', 0, 15]]) {
    const response = await fixture.handle(request('/small.mp3', { headers: { Range: range } }));
    assert.equal(response.status, 206, range);
    assert.equal(response.headers.get('content-range'), `bytes ${start}-${end}/${fixture.sound.length}`);
    assert.equal(response.headers.get('content-length'), String(end - start + 1));
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), fixture.sound.subarray(start, end + 1));
  }
}));

test('unsatisfiable and unsupported ranges return 416 without exposing file bytes', async () => withFixture(async fixture => {
  for (const range of ['bytes=16-', 'bytes=9-2', 'bytes=-0', 'bytes=0-1,3-4', 'invalid']) {
    const response = await fixture.handle(request('/small.mp3', { headers: { Range: range } }));
    assert.equal(response.status, 416, range);
    assert.equal(response.headers.get('content-range'), 'bytes */16');
    assert.equal((await response.arrayBuffer()).byteLength, 0);
  }
}));

test('wrong authority or protocol, POST and unsafe encoded path syntax are rejected', async () => withFixture(async fixture => {
  for (const url of ['app://other/index.html', 'app://game.evil/index.html', 'app://game:80/index.html', 'https://game/index.html', 'file:///index.html']) {
    assert.equal((await fixture.handle(request(url))).status, 403, url);
  }
  assert.equal((await fixture.handle(request('/', { method: 'POST' }))).status, 405);
  for (const url of ['/%5csecret.json', '/bad%00.js', '/file%3astream.js', '/bad%', '/%E0%A4%A']) {
    const response = await fixture.handle(request(url));
    assert.equal(response.status, 400, url);
    assert.equal((await response.arrayBuffer()).byteLength, 0);
  }
}));

test('encoded traversal cannot read an existing JSON file outside the asset root', async () => withFixture(async fixture => {
  assert.equal(await readFile(path.join(fixture.folder, 'secret.json'), 'utf8'), fixture.secret);
  for (const url of ['/%2e%2e%2fsecret.json', '/%2E%2E%2Fsecret.json', '/folder%2f..%2f..%2fsecret.json']) {
    const response = await fixture.handle(request(url));
    assert.equal(response.status, 403, url);
    assert.equal((await response.arrayBuffer()).byteLength, 0);
  }
}));

test('missing assets, unknown extensions and directories return 404 rather than HTML fallback', async () => withFixture(async fixture => {
  for (const url of ['/missing.js', '/unknown.bin', '/directory.js', '/plain-directory/']) {
    const response = await fixture.handle(request(url));
    assert.equal(response.status, 404, url);
    assert.equal((await response.arrayBuffer()).byteLength, 0);
  }
}));

test('realpath containment prevents a directory link from escaping the asset root', async t => withFixture(async fixture => {
  const link = path.join(fixture.root, 'linked');
  try {
    await symlink(fixture.folder, link, process.platform === 'win32' ? 'junction' : 'dir');
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOTSUP', 'ENOSYS', 'EINVAL'].includes(error.code)) {
      t.skip(`directory links unavailable without extra privileges: ${error.code}`);
      return;
    }
    throw error;
  }
  try {
    const response = await fixture.handle(request('/linked/secret.json'));
    assert.equal(response.status, 403);
    assert.equal((await response.arrayBuffer()).byteLength, 0);
  } finally {
    await unlink(link); // Remove the link itself before recursively cleaning this fixture.
  }
}));
