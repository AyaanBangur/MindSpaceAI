'use strict';
// The only bridge between the page (buddy.html) and the desktop shell. The page
// gets a few plain functions; it never gets ipcRenderer or any Node access.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('buddyHost', {
  isDesktop: true,
  platform: process.platform,
  // 'hidden' | 'bubble' (just the floating face) | 'panel' (the open buddy)
  setState: (state) => ipcRenderer.send('buddy:state', String(state)),
  // Opens a page of the MindSpace site in the person's normal browser.
  openWebsite: (sitePath) => ipcRenderer.send('buddy:open-site', String(sitePath)),
  getAutoStart: () => ipcRenderer.invoke('buddy:get-autostart'),
  setAutoStart: (on) => ipcRenderer.invoke('buddy:set-autostart', !!on),
  // Commands from the tray menu: { type: 'open' | 'checkin' | 'pause', minutes? }
  onCommand: (callback) => {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('buddy:command', (_event, command) => callback(command));
  },
});
