'use strict';

const { app, BrowserWindow } = require('electron');
const path = require('node:path');

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 512,
    height: 512,
    frame: false,
    transparent: true,
    show: false,
    webPreferences: {
      backgroundThrottling: false,
    },
  });
  win.setContentSize(512, 512);
  win.loadFile(path.join(__dirname, 'icon-render.html'));
});

app.on('window-all-closed', () => app.quit());
