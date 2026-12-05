import path from 'node:path';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const env = { ...process.env, ELECTRON_BUILDER_CACHE: path.join(root, '.cache', 'electron-builder'), ELECTRON_CACHE: path.join(root, '.cache', 'electron'), CSC_IDENTITY_AUTO_DISCOVERY: 'false' };
async function runNode(script, args = []) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], { cwd: root, env, windowsHide: true, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`${path.basename(script)} failed: ${code}`)));
  });
}

// Electron 45 can defer downloading its runtime until first use. The builder
// uses electronDist, so a fresh npm ci must bootstrap that binary explicitly.
const electronRuntime = path.join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : process.platform === 'darwin' ? 'Electron.app/Contents/MacOS/Electron' : 'electron');
try { await fs.access(electronRuntime); }
catch {
  console.log('Preparing the pinned Electron runtime for this build...');
  await runNode(path.join(root, 'node_modules', 'electron', 'install.js'));
  await fs.access(electronRuntime);
}
const cli = path.join(root, 'node_modules', 'electron-builder', 'cli.js');
await runNode(cli, ['--config', 'electron-builder.cjs', '--win', 'portable', '--x64', '--publish', 'never']);
const artifact = path.join(root, 'desktop-release', '小小中文探险家.exe');
const info = await fs.stat(artifact);
if (info.size < 1000000) throw new Error('Desktop executable is unexpectedly small');
console.log(JSON.stringify({ artifact, bytes: info.size }));
