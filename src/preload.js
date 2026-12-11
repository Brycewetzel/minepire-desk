const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("minepireDesk", {
  platform: process.platform,
  getMarketAppraisal: (items, regionId, side) =>
    ipcRenderer.invoke("esi:market-appraisal", items, regionId, side),
  getMarketOrders: (name, regionId) => ipcRenderer.invoke("esi:market", name, regionId),
  getMarketHistory: (typeId, regionId) =>
    ipcRenderer.invoke("esi:market-history", typeId, regionId),
  getRattingBoard: () => ipcRenderer.invoke("esi:ratting-board"),
  getSystemRatting: (name) => ipcRenderer.invoke("esi:system-ratting", name),
  copyMultibuy: (text) => ipcRenderer.invoke("clipboard:multibuy", text),
});
