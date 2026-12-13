'use strict';
// Errors don't keep their fields when they cross the context bridge, so every call returns
// {ok, data} or {ok:false, error:{code, message}} and the page turns failures into errors itself.
// The page never passes a file path: folders and files are chosen in Windows dialogs that the
// main process opens.
const { contextBridge, ipcRenderer } = require('electron');

const inv = (ch, ...args) => ipcRenderer.invoke(ch, ...args);
const s = v => String(v == null ? '' : v);

contextBridge.exposeInMainWorld('ftNative', Object.freeze({
  status: () => inv('ft:status'),
  setup: () => inv('ft:setup'),
  unlock: key => inv('ft:unlock', s(key)),
  pickBackup: () => inv('ft:pickBackup'),
  restore: key => inv('ft:restore', s(key)),
  saveRecoveryFile: () => inv('ft:saveRecoveryFile'),
  copyKey: () => inv('ft:copyKey'),
  forgetKey: () => inv('ft:forgetKey'),
  newRecovery: () => inv('ft:newRecovery'),
  createProfile: name => inv('ft:createProfile', s(name)),
  openProfile: id => inv('ft:openProfile', s(id)),
  updateProfile: (id, patch) => inv('ft:updateProfile', s(id), patch),
  deleteProfile: id => inv('ft:deleteProfile', s(id)),
  deleteAll: () => inv('ft:deleteAll'),
  chooseFolder: () => inv('ft:chooseFolder'),
  clearFolder: () => inv('ft:clearFolder'),
  openFolder: () => inv('ft:openFolder'),
  saveExcel: (id, bytes) => inv('ft:saveExcel', s(id), bytes),
  excelInfo: id => inv('ft:excelInfo', s(id)),
  openExcel: id => inv('ft:openExcel', s(id)),
  call: (id, op, input) => inv('ft:call', s(id), s(op), input),
  version: () => inv('app:version'),
  openExternal: url => inv('app:openExternal', s(url)),
  fetchRates: () => inv('rates:fetch'),
  updates: Object.freeze({
    info: () => inv('up:info'),
    check: () => inv('up:check'),
    install: version => inv('up:install', s(version)),
    setCheckOnStart: on => inv('up:checkOnStart', on === true),
    onProgress: cb => { ipcRenderer.removeAllListeners('up:progress'); ipcRenderer.on('up:progress', (_e, p) => cb({ got: Number(p && p.got) || 0, total: Number(p && p.total) || 0 })); },
  }),
}));
