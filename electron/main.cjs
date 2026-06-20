const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "PharmaSys",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.setMenu(null);

  // Check if we are running in dev mode or prod mode
  const isDev = process.env.NODE_ENV === 'development';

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
