'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Set();
const deepLinkListeners = new Set();

ipcRenderer.on('payday:menu', (_event, action) => {
  for (const listener of listeners) listener(action);
});

ipcRenderer.on('payday:deep-link', (_event, url) => {
  for (const listener of deepLinkListeners) listener(url);
});

contextBridge.exposeInMainWorld('paydayDesktop', {
  isElectron: true,
  platform: process.platform,
  appInfo: () => ipcRenderer.invoke('payday:app-info'),
  openExternal: (url) => ipcRenderer.invoke('payday:open-external', url),
  onMenuAction: (callback) => {
    if (typeof callback !== 'function') return () => {};
    listeners.add(callback);
    return () => listeners.delete(callback);
  },
  onDeepLink: (callback) => {
    if (typeof callback !== 'function') return () => {};
    deepLinkListeners.add(callback);
    return () => deepLinkListeners.delete(callback);
  },
});
