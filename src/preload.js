const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("minepireDesk", {
  platform: process.platform,
  getMarketOrders: (name, regionId) => ipcRenderer.invoke("esi:market", name, regionId),
  getRattingBoard: () => ipcRenderer.invoke("esi:ratting-board"),
  getSystemRatting: (name) => ipcRenderer.invoke("esi:system-ratting", name),
});
