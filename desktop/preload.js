'use strict';
/**
 * window.RaspiNative para la web de RaspiGames, con la MISMA forma que el puente de Android (RaspiActivity.Bridge):
 * métodos síncronos que devuelven cadenas/booleanos/números. Cada llamada va al proceso principal por IPC síncrono.
 * Los eventos (window.RG.ev) los manda el proceso principal directamente a la página.
 */
const { contextBridge, ipcRenderer } = require('electron');

const call = (m, ...a) => ipcRenderer.sendSync('rn', m, a);
const METHODS = [
  'version', 'reveal', 'haptic', 'hosts', 'apps', 'add', 'remove', 'pair', 'unpair', 'wake', 'launch', 'quit',
  'streamPrefs', 'setStreamPref', 'defaultBitrate', 'http', 'widgetsSupported', 'pinWidget', 'setWidgetData',
  'openApp', 'canTip', 'buy', 'checkUpdate', 'canUpdate', 'storeState', 'openUrl', 'setLang', 'imgCache',
  'hasSgdbKey', 'setSgdbKey', 'sgdb',
  // solo escritorio (desktop.js)
  'dskInfo', 'dskSet', 'dskFullscreen', 'dskOpenFolder', 'dskStream', 'dskStreamEnd', 'dskStreamFocus', 'dskUpdate',
];
const api = {};
for (const m of METHODS) api[m] = (...a) => call(m, ...a);
contextBridge.exposeInMainWorld('RaspiNative', api);
contextBridge.exposeInMainWorld('RaspiDesktop', { platform: process.platform });
