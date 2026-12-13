'use strict';
// Errors don't keep their fields when they cross the context bridge, so every call returns
// {ok, data} or {ok:false, error:{code, message}} and the page turns failures into errors itself.
const { contextBridge, ipcRenderer } = require('electron');

const inv = (ch, ...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('ftNative', Object.freeze({
  status: () => inv('g:status'),
  setClient: (id, secret) => inv('g:setClient', { id: String(id || ''), secret: String(secret || '') }),
  clearClient: () => inv('g:clearClient'),
  signIn: () => inv('g:signIn'),
  cancelSignIn: () => inv('g:cancel'),
  signOut: () => inv('g:signOut'),
  version: () => inv('app:version'),
  openExternal: url => inv('app:openExternal', String(url || '')),
  call: (server, tool, input) => inv('g:call', String(server), String(tool), input),
}));
