const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("minepireDesk", {
  platform: process.platform,
  getMarketAppraisal: (items, regionId, side) =>
    ipcRenderer.invoke("esi:market-appraisal", items, regionId, side),
  getMarketOrders: (name, regionId) => ipcRenderer.invoke("esi:market", name, regionId),
  getMarketHistory: (typeId, regionId) =>
    ipcRenderer.invoke("esi:market-history", typeId, regionId),
  getNavigationRoute: (origin, destination) =>
    ipcRenderer.invoke("esi:navigation-route", origin, destination),
  getPlanetaryCatalog: () => ipcRenderer.invoke("sde:planetary-catalog"),
  getRattingBoard: () => ipcRenderer.invoke("esi:ratting-board"),
  getSystemRatting: (name) => ipcRenderer.invoke("esi:system-ratting", name),
  getUniverseTypeDetails: (typeIds) =>
    ipcRenderer.invoke("esi:universe-type-details", typeIds),
  copyMultibuy: (text) => ipcRenderer.invoke("clipboard:multibuy", text),
});
