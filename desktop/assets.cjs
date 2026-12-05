const path = require('node:path');
const fs = require('node:fs/promises');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-src 'none'";

function isGameURL(value) {
  try { const url = new URL(value); return url.protocol === 'app:' && url.host === 'game' && !url.username && !url.password; }
  catch { return false; }
}
function contained(root, file) {
  const relative = path.relative(root, file);
  return Boolean(relative) && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}
function parseRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value || '');
  if (!match || (!match[1] && !match[2]) || size < 1) return null;
  let start, end;
  if (!match[1]) { const suffix = Number(match[2]); if (!Number.isSafeInteger(suffix) || suffix < 1) return null; start = Math.max(0, size - suffix); end = size - 1; }
  else { start = Number(match[1]); end = match[2] ? Number(match[2]) : size - 1; }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) return null;
  return { start, end: Math.min(end, size - 1) };
}

function createAssetHandler(rootDirectory) {
  const root = path.resolve(rootDirectory);
  let realRoot;
  return async request => {
    let url, pathname;
    try { url = new URL(request.url); pathname = decodeURIComponent(url.pathname || '/'); }
    catch { return new Response(null, { status: 400 }); }
    if (!isGameURL(request.url)) return new Response(null, { status: 403 });
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    if (/[\0\\:]/.test(pathname)) return new Response(null, { status: 400 });
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!contained(root, file)) return new Response(null, { status: 403 });
    const type = TYPES[path.extname(file).toLowerCase()];
    if (!type) return new Response(null, { status: 404 });
    try {
      realRoot ||= await fs.realpath(root);
      const realFile = await fs.realpath(file);
      if (!contained(realRoot, realFile)) return new Response(null, { status: 403 });
      const info = await fs.stat(file);
      if (!info.isFile()) return new Response(null, { status: 404 });
      const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, 'Accept-Ranges': 'bytes' };
      const rangeValue = request.headers.get('range');
      const range = rangeValue ? parseRange(rangeValue, info.size) : undefined;
      if (rangeValue && !range) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${info.size}` } });
      const status = range ? 206 : 200;
      headers['Content-Length'] = String(range ? range.end - range.start + 1 : info.size);
      if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;
      if (request.method === 'HEAD') return new Response(null, { status, headers });
      const body = await fs.readFile(file);
      return new Response(range ? body.subarray(range.start, range.end + 1) : body, { status, headers });
    } catch { return new Response(null, { status: 404 }); }
  };
}

module.exports = { createAssetHandler, parseRange, isGameURL };
