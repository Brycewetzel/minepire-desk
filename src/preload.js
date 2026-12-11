const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("minepireDesk", {
  platform: "windows",
});
