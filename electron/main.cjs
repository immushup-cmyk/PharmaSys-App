const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;

autoUpdater.on('update-downloaded', (info) => {
  dialog.showMessageBox({
    type: 'info',
    title: 'Update Ready',
    message: `PharmaSys v${info.version} has been downloaded. Restart now to install?`,
    buttons: ['Restart & Install', 'Later']
  }).then((result) => {
    if (result.response === 0) {
      autoUpdater.quitAndInstall();
    }
  });
});

autoUpdater.on('error', (err) => {
  console.error('AutoUpdater error:', err);
});

let mainWindow;

function createWindow() {
  // Check if we are running in dev mode or prod mode
  const isDev = process.env.NODE_ENV === 'development';

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "PharmaSys",
    icon: path.join(__dirname, isDev ? '../public/logo.png' : '../dist/logo.png'),
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs')
    }
  });

  mainWindow.setMenu(null);

  // Security: Disable devtools and context menu in production to prevent cracking
  if (!isDev) {
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools();
    });
    
    mainWindow.webContents.on('context-menu', (e) => {
      e.preventDefault();
    });
  }

  if (isDev) {
    // In dev mode, load the Vite dev server URL
    mainWindow.loadURL('http://localhost:3492');
    // Open DevTools.
    // mainWindow.webContents.openDevTools();
  } else {
    // In prod mode, load the built React app
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('ready', () => {
  createWindow();
  
  // Automatically check for updates and notify the user if one is available.
  // This will only run when not in development mode.
  if (process.env.NODE_ENV !== 'development') {
    try {
      autoUpdater.checkForUpdatesAndNotify();
    } catch (e) {
      console.error('Error checking for updates:', e);
    }
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

ipcMain.on('check-for-updates', () => {
  try {
    autoUpdater.checkForUpdatesAndNotify();
  } catch (e) {
    console.error('Error checking for updates:', e);
  }
});
