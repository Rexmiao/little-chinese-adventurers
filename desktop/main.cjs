const { app, BrowserWindow, Menu, dialog, protocol, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { createAssetHandler, isGameURL } = require('./assets.cjs');

const selfTest = process.argv.includes('--self-test') && Boolean(process.env.CHINESE_GAME_TEST_REPORT);
const dataDirectory = process.env.CHINESE_GAME_TEST_DATA && (selfTest || process.argv.includes('--desktop-qa'))
  ? path.resolve(process.env.CHINESE_GAME_TEST_DATA)
  : path.join(app.getPath('appData'), 'LittleChineseAdventurers');
fs.mkdirSync(dataDirectory, { recursive: true });
app.setPath('userData', dataDirectory);
app.setPath('sessionData', dataDirectory);
app.setName('小小中文探险家');
app.setAppUserModelId('family.little-chinese-adventurers');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

let gameWindow;
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
app.on('second-instance', () => { if (gameWindow) { if (gameWindow.isMinimized()) gameWindow.restore(); gameWindow.show(); gameWindow.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { try { session.defaultSession.flushStorageData(); } catch {} });

app.whenReady().then(async () => {
  if (!gotLock) return;
  protocol.handle('app', createAssetHandler(path.join(app.getAppPath(), 'dist')));
  const gameSession = session.defaultSession;
  gameSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  gameSession.setPermissionCheckHandler(() => false);
  gameSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, callback) => callback({ cancel: true }));
  gameSession.on('will-download', (event, item) => {
    if (!item.getURL().startsWith('blob:app://game/') && !isGameURL(item.getURL())) { event.preventDefault(); return; }
    if (selfTest) item.setSavePath(path.join(path.dirname(path.resolve(process.env.CHINESE_GAME_TEST_REPORT)), '桌面进度备份.json'));
    else item.setSaveDialogOptions({ title: '保存孩子的探险进度', defaultPath: path.join(app.getPath('documents'), item.getFilename()), filters: [{ name: '游戏进度备份', extensions: ['json'] }] });
  });

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '游戏', submenu: [{ role: 'togglefullscreen', label: '切换全屏' }, { type: 'separator' }, { role: 'quit', label: '退出游戏' }] },
    { label: '帮助', submenu: [{ label: '迁移网页版进度', click: () => dialog.showMessageBox(gameWindow, { type: 'info', title: '把旧进度带过来', message: '先在旧版游戏的家长页面导出进度，再在桌面版家长页面导入这个 JSON 文件。', detail: '桌面版会单独保存记录。导入时会确认替换两个孩子的档案；原网页版记录不会因此被删除。' }) }] },
  ]));
  gameWindow = new BrowserWindow({
    width: 1280, height: 900, minWidth: 360, minHeight: 600,
    title: '小小中文探险家', backgroundColor: '#f7fbff',
    icon: path.join(__dirname, 'icon.png'), show: false, autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, spellcheck: false, backgroundThrottling: !selfTest },
  });
  gameWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  gameWindow.webContents.on('will-navigate', (event, url) => { if (!isGameURL(url)) event.preventDefault(); });
  gameWindow.webContents.on('will-attach-webview', event => event.preventDefault());
  if (!selfTest) gameWindow.once('ready-to-show', () => gameWindow.show());
  gameWindow.on('closed', () => { gameWindow = null; });
  await gameWindow.loadURL('app://game/');
  if (selfTest) {
    const { runSelfTest } = require('./self-test.cjs');
    try {
      const report = await runSelfTest(gameWindow, { phase: process.env.CHINESE_GAME_TEST_PHASE || 'journey', reportPath: path.resolve(process.env.CHINESE_GAME_TEST_REPORT) });
      report.isPackaged = app.isPackaged; report.version = app.getVersion(); report.userData = dataDirectory;
      report.executable = process.execPath; report.webPreferences = gameWindow.webContents.getLastWebPreferences();
      gameSession.flushStorageData();
      fs.writeFileSync(path.resolve(process.env.CHINESE_GAME_TEST_REPORT), JSON.stringify(report, null, 2));
      app.quit();
    } catch (error) {
      fs.writeFileSync(path.resolve(process.env.CHINESE_GAME_TEST_REPORT), JSON.stringify({ ok: false, error: error.stack, isPackaged: app.isPackaged, userData: dataDirectory }, null, 2));
      app.exit(1);
    }
  }
}).catch(error => {
  if (selfTest) { fs.mkdirSync(path.dirname(path.resolve(process.env.CHINESE_GAME_TEST_REPORT)), { recursive: true }); fs.writeFileSync(path.resolve(process.env.CHINESE_GAME_TEST_REPORT), JSON.stringify({ ok: false, error: error.stack })); }
  else dialog.showErrorBox('游戏暂时没能打开', `请重新打开游戏，或查看随附的使用说明。\n\n${error.message}`);
  app.exit(1);
});
