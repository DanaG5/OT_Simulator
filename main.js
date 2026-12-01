const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let mainWindow;
let editWindow;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

 mainWindow.loadFile(path.join(__dirname, 'src/index.html'));
}

ipcMain.on('open-edit-window', (event, castData) => {
  if (editWindow) {
    editWindow.focus();
    return;
  }
  editWindow = new BrowserWindow({
    width: 750,
    height: 700,
    parent: mainWindow,
    modal: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });
  editWindow.loadFile(path.join(__dirname, 'src/edit.html'));
  editWindow.webContents.on('did-finish-load', () => {
    editWindow.webContents.send('load-cast-data', castData);
  });
  editWindow.on('closed', () => {
    editWindow = null;
  });
});

ipcMain.on('save-cast-data', (event, updatedData) => {
  if (mainWindow) {
    mainWindow.webContents.send('update-grid-data', updatedData);
  }
  if (editWindow) {
    editWindow.close();
  }
});

ipcMain.on('close-edit-window', () => {
  if (editWindow) editWindow.close();
});

app.whenReady().then(createMainWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});