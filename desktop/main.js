'use strict';
// MindSpace desktop buddy: the shell around buddy.html.
//
// It draws one small always-on-top window in the bottom-right corner of the
// screen (just Sol's face, or the open panel), puts an icon in the system tray,
// and can start with the computer. Everything the person sees, including the
// chat and every safety panel, is the website's own pages, loaded from the
// MindSpace site. Nothing about the conversation is handled here.
//
// The window can only load the MindSpace site. Any other link opens in the
// person's normal browser (web links, tel: and sms: only).
const { app, BrowserWindow, Tray, Menu, nativeImage, screen, shell, ipcMain, session } = require('electron');
const fs = require('fs');
const path = require('path');

// ------------------------------------------------------------------ where the site lives
function siteOrigin() {
  let raw = process.env.MINDSPACE_SITE;
  if (!raw) {
    try { raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')).siteUrl; } catch (e) { /* use the default */ }
  }
  const fallback = 'http://localhost:8532';
  let u;
  try { u = new URL(raw || fallback); } catch (e) { u = new URL(fallback); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  // Real sites must be https; plain http is for this computer only.
  if (!(u.protocol === 'https:' || (u.protocol === 'http:' && local))) u = new URL(fallback);
  return u.origin;
}
const SITE = siteOrigin();
const PAGE = `${SITE}/buddy.html`;

// ------------------------------------------------------------------ window
const SIZES = { bubble: { w: 84, h: 84 }, peek: { w: 340, h: 84 }, panel: { w: 392, h: 640 } };
const MARGIN = 12;
let win = null;
let tray = null;
let current = 'hidden';
let quitting = false;

function place(state) {
  const area = screen.getPrimaryDisplay().workArea;
  const s = SIZES[state];
  const h = Math.min(s.h, area.height - 2 * MARGIN);
  win.setBounds({ x: area.x + area.width - s.w - MARGIN, y: area.y + area.height - h - MARGIN, width: s.w, height: h });
}

function setState(state) {
  if (!win || win.isDestroyed()) return;
  if (state === 'hidden') { current = 'hidden'; win.hide(); return; }
  if (!SIZES[state]) return;
  current = state;
  place(state);
  if (state === 'panel') { win.show(); win.focus(); } else win.showInactive();
}

function command(cmd) {
  if (win && !win.isDestroyed()) win.webContents.send('buddy:command', cmd);
}

function openExternalSafe(url) {
  try {
    const u = new URL(url);
    if (['https:', 'tel:', 'sms:'].includes(u.protocol)) shell.openExternal(u.href);
  } catch (e) { /* not a URL: ignore */ }
}

function errorPage() {
  const html = `<meta charset="utf-8"><body style="font:14px system-ui;margin:0;padding:22px;color:#1F3B3E;background:#EAF5F6">
    <h3 style="margin:0 0 8px">I can’t reach MindSpace right now.</h3>
    <p style="color:#5C7A7D">Trying again in a moment. If this keeps happening, check your internet connection.</p>
    <p style="color:#5C7A7D;font-size:12px">${SITE}</p>`;
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
}

function createWindow() {
  win = new BrowserWindow({
    width: SIZES.bubble.w, height: SIZES.bubble.h, minWidth: 60, minHeight: 60,
    frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false, title: 'MindSpace buddy',
    icon: path.join(__dirname, 'icons', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false, // the check-in timer keeps running while the buddy is just a face
    },
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true);

  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => { openExternalSafe(url); return { action: 'deny' }; });
  const guard = (details) => {
    let u;
    try { u = new URL(details.url); } catch (e) { details.preventDefault(); return; }
    if (u.origin !== SITE) { details.preventDefault(); openExternalSafe(details.url); }
  };
  wc.on('will-navigate', guard);
  wc.on('will-frame-navigate', guard);
  wc.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 = cancelled
    setState('panel');
    wc.loadURL(errorPage());
    setTimeout(() => { if (win && !win.isDestroyed()) wc.loadURL(PAGE); }, 15000);
  });

  win.on('close', (e) => { if (!quitting) { e.preventDefault(); setState('hidden'); } });
  win.loadURL(PAGE);
}

// ------------------------------------------------------------------ start with the computer
function loginOptions() {
  // Unpackaged (npm start) has to point back at Electron and this folder.
  return app.isPackaged ? { args: ['--autostart'] } : { path: process.execPath, args: [app.getAppPath(), '--autostart'] };
}
const getAutoStart = () => app.getLoginItemSettings(loginOptions()).openAtLogin === true;
function setAutoStart(on) {
  app.setLoginItemSettings(Object.assign({ openAtLogin: !!on }, loginOptions()));
  buildTray();
}

// ------------------------------------------------------------------ tray
function buildTray() {
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icons', 'tray.png')));
    tray.setToolTip('MindSpace buddy');
    tray.on('click', () => command({ type: 'open' }));
  }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open the buddy', click: () => command({ type: 'open' }) },
    { label: 'Check in now', click: () => command({ type: 'checkin' }) },
    { label: 'Open MindSpace in my browser', click: () => shell.openExternal(`${SITE}/chat.html?guide=sol`) },
    { type: 'separator' },
    { label: 'Pause check-ins for 1 hour', click: () => command({ type: 'pause', minutes: 60 }) },
    { label: 'Pause check-ins until tomorrow', click: () => command({ type: 'pause', minutes: 'today' }) },
    { label: 'Resume check-ins', click: () => command({ type: 'pause', minutes: 0 }) },
    { type: 'separator' },
    { label: 'Start with my computer', type: 'checkbox', checked: getAutoStart(), click: (item) => setAutoStart(item.checked) },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]));
}

// ------------------------------------------------------------------ messages from the page
// Only the buddy page itself (not a frame inside it) may ask for anything.
function fromBuddyPage(event) {
  const frame = event.senderFrame;
  return !!(win && event.sender === win.webContents && frame && frame === win.webContents.mainFrame && frame.url.startsWith(SITE + '/'));
}
ipcMain.on('buddy:state', (event, state) => { if (fromBuddyPage(event) && ['hidden', 'bubble', 'peek', 'panel'].includes(state)) setState(state); });
ipcMain.on('buddy:open-site', (event, sitePath) => {
  if (fromBuddyPage(event) && typeof sitePath === 'string' && /^\/[a-z]+\.html(\?[\w=&%.-]*)?$/i.test(sitePath)) shell.openExternal(SITE + sitePath);
});
ipcMain.handle('buddy:get-autostart', (event) => (fromBuddyPage(event) ? getAutoStart() : false));
ipcMain.handle('buddy:set-autostart', (event, on) => { if (!fromBuddyPage(event)) return false; setAutoStart(on === true); return getAutoStart(); });

// ------------------------------------------------------------------ app
app.setAppUserModelId('ai.mindspace.buddy');
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => command({ type: 'open' }));
  app.on('window-all-closed', () => { /* stay in the tray */ });
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(() => {
    // Notifications only: no camera, microphone, location, etc.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(permission === 'notifications'));
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'notifications');
    createWindow();
    buildTray();
    screen.on('display-metrics-changed', () => { if (current !== 'hidden') place(current); });
  });
}
