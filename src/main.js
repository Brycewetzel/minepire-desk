const { app, BrowserWindow, clipboard, ipcMain, session, shell } = require("electron");
const path = require("node:path");
const { fileURLToPath } = require("node:url");
const {
  getMarketHistory,
  getMarketAppraisal,
  getMarketOrders,
  getNavigationRoute,
  getRattingBoard,
  getSystemRatting,
  getUniverseTypeDetails,
} = require("./esi");
const { getPlanetaryCatalog } = require("./sde");

function isTrustedRenderer(frame) {
  try {
    const url = new URL(frame.url);
    return url.protocol === "file:" && fileURLToPath(url) === path.join(__dirname, "index.html");
  } catch {
    return false;
  }
}

function registerTrustedHandler(channel, handler) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isTrustedRenderer(event.senderFrame)) {
      throw new Error("This request is not allowed from this page.");
    }
    return handler(...args);
  });
}

registerTrustedHandler("esi:market", (name, regionId) => getMarketOrders(name, regionId));
registerTrustedHandler("esi:market-history", (typeId, regionId) => getMarketHistory(typeId, regionId));
registerTrustedHandler("esi:market-appraisal", (items, regionId, side) =>
  getMarketAppraisal(items, regionId, side));
registerTrustedHandler("esi:navigation-route", (origin, destination) =>
  getNavigationRoute(origin, destination));
registerTrustedHandler("esi:ratting-board", () => getRattingBoard());
registerTrustedHandler("esi:system-ratting", (name) => getSystemRatting(name));
registerTrustedHandler("sde:planetary-catalog", () => getPlanetaryCatalog());
registerTrustedHandler("esi:universe-type-details", (typeIds) =>
  getUniverseTypeDetails(typeIds));
registerTrustedHandler("clipboard:multibuy", (text) => {
  if (typeof text !== "string" || text.length > 20000 || text.includes("\0")) {
    throw new Error("The shopping list is invalid or too large to copy.");
  }
  clipboard.writeText(text);
  return true;
});

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 980,
    minHeight: 680,
    title: "Minepire Desk",
    backgroundColor: "#090d12",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.on("will-navigate", (event, url) => {
    if (!isTrustedRenderer({ url })) {
      event.preventDefault();
    }
  });
  window.loadFile(path.join(__dirname, "index.html"));

  window.webContents.setWindowOpenHandler(({ url }) => {
    const protocol = new URL(url).protocol;
    if (protocol === "https:" || protocol === "mailto:") {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
