import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { existsSync } from 'node:fs';
import { dirname, join, delimiter } from 'node:path';
import { homedir } from 'node:os';
import { createExample } from '../scripts/example.mjs';

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let window;
  let url;
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });

  const open = async () => {
    const bundled = join(process.resourcesPath, 'profile', 'profile.json');
    if (existsSync(bundled)) process.env.ATOLYE_PROFILE ??= bundled;
    process.env.ATOLYE_DATA ??= join(app.getPath('userData'), 'workspace');
    process.env.ATOLYE_PORT = '0';
    const user = homedir();
    const localBin = [join(user, '.local', 'bin'), join(user, '.npm-global', 'bin')];
    if (process.platform === 'win32' && process.env.APPDATA) localBin.push(join(process.env.APPDATA, 'npm'));
    process.env.PATH = [process.env.PATH, ...localBin].filter(Boolean).join(delimiter);
    const { ready } = await import('../server/index.mjs');
    url = await ready;

    const verify = ({ sender, senderFrame }) => {
      if (!window || sender !== window.webContents || senderFrame?.url !== url + '/') throw new Error('Geçersiz pencere.');
    };
    ipcMain.handle('project:choose', async (event) => {
      verify(event);
      const selection = await dialog.showOpenDialog(window, { title: 'Flutter Git deposunu seç', properties: ['openDirectory'] });
      return selection.filePaths[0] || null;
    });
    ipcMain.handle('project:sample', async (event) => {
      verify(event);
      return await createExample(join(process.env.ATOLYE_DATA, 'examples'));
    });

    window = new BrowserWindow({
      width: 1420, height: 940, minWidth: 650, minHeight: 550,
      title: app.getName(), backgroundColor: '#101915', autoHideMenuBar: true,
      webPreferences: { preload: join(dirname(import.meta.filename), 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event, destination) => {
      if (destination !== url + '/') event.preventDefault();
    });
    await window.loadURL(url);
    console.log(`Masaüstü Atölye: ${url}`);
  };
  app.whenReady().then(open).catch((error) => {
    dialog.showErrorBox('Atölye açılamadı', error.message);
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
}
