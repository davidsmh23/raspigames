'use strict';
/**
 * window.RaspiNative para la web de RaspiGames, con la MISMA forma que el puente de Android y la app de PC:
 * métodos síncronos que devuelven cadenas/booleanos/números. Los eventos (window.RG.ev) los manda el proceso principal.
 */
const { contextBridge, ipcRenderer } = require('electron');

const call = (m, ...a) => ipcRenderer.sendSync('rn', m, a);
const METHODS = [
  'version', 'reveal', 'haptic', 'hosts', 'apps', 'add', 'remove', 'pair', 'unpair', 'wake', 'launch', 'quit',
  'streamPrefs', 'setStreamPref', 'defaultBitrate', 'http', 'widgetsSupported', 'pinWidget', 'setWidgetData',
  'openApp', 'canTip', 'buy', 'checkUpdate', 'canUpdate', 'storeState', 'openUrl', 'setLang', 'imgCache',
  'hasSgdbKey', 'setSgdbKey', 'sgdb',
  // capa de PC (desktop.js)
  'dskInfo', 'dskSet', 'dskFullscreen', 'dskOpenFolder', 'dskStream', 'dskStreamEnd', 'dskStreamFocus', 'dskUpdate',
  // solo esta versión (local.js)
  'locInfo', 'locScan', 'locSource', 'locPick', 'locAddRom', 'locRomCmd', 'locRemoveRom', 'locAddGame', 'locEditGame', 'locRemoveGame', 'locOpenPath',
];
const api = {};
for (const m of METHODS) api[m] = (...a) => call(m, ...a);
contextBridge.exposeInMainWorld('RaspiNative', api);
contextBridge.exposeInMainWorld('RaspiDesktop', { platform: process.platform, local: true });
