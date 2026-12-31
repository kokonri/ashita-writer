'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

function on(channel, callback) {
  const listener = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('mojian', {
  platform: process.platform,
  window: {
    minimize: () => invoke('window:minimize'),
    toggleMaximize: () => invoke('window:toggleMaximize'),
    isMaximized: () => invoke('window:isMaximized'),
    close: () => invoke('window:close'),
    onMaximizedChange: (callback) => on('window:maximized-changed', callback),
    onRequestClose: (callback) => on('app:request-close', callback),
    confirmClose: () => invoke('app:confirm-close'),
  },
  app: {
    getInfo: () => invoke('app:getInfo'),
  },
  library: {
    listBooks: () => invoke('library:listBooks'),
    loadBook: (bookId) => invoke('library:loadBook', { bookId }),
    saveChapter: (payload) => invoke('library:saveChapter', payload),
    createBook: (title) => invoke('library:createBook', { title }),
    renameBook: (payload) => invoke('library:renameBook', payload),
    deleteBook: (payload) => invoke('library:deleteBook', payload),
    createVolume: (payload) => invoke('library:createVolume', payload),
    renameVolume: (payload) => invoke('library:renameVolume', payload),
    deleteVolume: (payload) => invoke('library:deleteVolume', payload),
    createChapter: (payload) => invoke('library:createChapter', payload),
    renameChapter: (payload) => invoke('library:renameChapter', payload),
    deleteChapter: (payload) => invoke('library:deleteChapter', payload),
    createSample: () => invoke('library:createSample'),
    openFolder: (payload) => invoke('library:openFolder', payload),
  },
  storage: {
    chooseLibraryDir: () => invoke('storage:chooseLibraryDir'),
    inspectLibraryDir: (dir) => invoke('storage:inspectLibraryDir', { dir }),
    changeLibraryDir: (payload) => invoke('storage:changeLibraryDir', payload),
  },
  workspace: {
    load: (bookId) => invoke('workspace:load', { bookId }),
    save: (bookId, workspace) => invoke('workspace:save', { bookId, workspace }),
  },
  settings: {
    get: () => invoke('settings:get'),
    save: (payload) => invoke('settings:save', payload),
    testApi: (payload) => invoke('settings:testApi', payload),
  },
  ai: {
    review: (payload) => invoke('ai:review', payload),
    extract: (payload) => invoke('ai:extract', payload),
    expand: (payload) => invoke('ai:expand', payload),
  },
  expansion: {
    createTemp: () => invoke('expansion:createTemp'),
    writeTemp: (payload) => invoke('expansion:writeTemp', payload),
    removeTemp: (payload) => invoke('expansion:removeTemp', payload),
  },
  portrait: {
    generate: (payload) => invoke('portrait:generate', payload),
    load: (payload) => invoke('portrait:load', payload),
    remove: (payload) => invoke('portrait:remove', payload),
  },
  illustration: {
    plan: (payload) => invoke('illustration:plan', payload),
    render: (payload) => invoke('illustration:render', payload),
    load: (payload) => invoke('illustration:load', payload),
    confirm: (payload) => invoke('illustration:confirm', payload),
    discard: (payload) => invoke('illustration:discard', payload),
  },
  research: {
    verify: (question) => invoke('research:verify', { question }),
  },
  music: {
    neteaseStatus: () => invoke('music:neteaseStatus'),
    launchNetease: () => invoke('music:launchNetease'),
  },
  system: {
    openExternal: (url) => invoke('system:openExternal', { url }),
    notify: (payload) => invoke('system:notify', payload),
    copyText: (text) => invoke('system:copyText', { text }),
  },
});
