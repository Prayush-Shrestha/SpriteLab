import { app, BrowserWindow, Menu, nativeImage, net, protocol, Tray } from "electron";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { registerHandlers } from "./ipc-handlers.js";
import { customPetsDir } from "./custom-pets.js";
import {
  clearAllPets,
  closePet,
  hidePet,
  keepPetsOnTop,
  petState,
  setChaseMouse,
  setMuted,
  toggleSleepAll,
  triggerReactAll,
} from "./pet-window.js";

// Keep all Electron app data, cache, sessions, and logs on D: drive instead of C:\Users\...\AppData
const D_DRIVE_DATA_ROOT = "D:\\DesktopPets\\SpriteLab\\data";
try {
  fs.mkdirSync(D_DRIVE_DATA_ROOT, { recursive: true });
  app.setPath("userData", path.join(D_DRIVE_DATA_ROOT, "userData"));
  app.setPath("sessionData", path.join(D_DRIVE_DATA_ROOT, "sessionData"));
  app.setPath("cache", path.join(D_DRIVE_DATA_ROOT, "cache"));
  app.setPath("logs", path.join(D_DRIVE_DATA_ROOT, "logs"));
} catch {
  // Fallback to default path if D: is unavailable
}

// Set explicit Windows AppUserModelId so the taskbar uses our SpriteLab icon instead of Electron's default atom
app.setAppUserModelId("com.spritelab.desktop");

// Allow pet sound effects & speech synthesis immediately without requiring a click first
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "spritelab",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

let tray: Tray | null = null;
let isQuitting = false;

function createTray(mainWindow: BrowserWindow) {
  const iconPath = path.join(
    app.getAppPath(),
    app.isPackaged ? "out" : "public",
    "icon.ico"
  );
  const icon = nativeImage.createFromPath(iconPath);
  tray = new Tray(icon);
  tray.setToolTip("SpriteLab — Click to open Studio");

  const rebuildMenu = () => {
    const state = petState();
    const hasPet = state.count > 0;
    const menu = Menu.buildFromTemplate([
      {
        label: "✦ Open SpriteLab Studio",
        click: () => {
          if (mainWindow.isDestroyed()) return;
          mainWindow.show();
          mainWindow.focus();
        },
      },
      { type: "separator" },
      {
        label: hasPet ? `Play with ${state.activeName ?? "Pet"} ✨` : "No active desktop pet",
        enabled: hasPet,
        click: () => triggerReactAll(),
      },
      {
        label: "Chase Mouse Cursor",
        type: "checkbox",
        enabled: hasPet,
        checked: state.chaseMouse,
        click: item => setChaseMouse(item.checked),
      },
      {
        label: state.sleeping ? "Wake Up ☀️" : "Take a Nap 💤",
        enabled: hasPet,
        click: () => toggleSleepAll(),
      },
      {
        label: "Mute Sounds",
        type: "checkbox",
        checked: state.muted,
        click: item => setMuted(item.checked),
      },
      { type: "separator" },
      {
        label: "Hide Desktop Pet",
        enabled: hasPet && state.visible,
        click: () => hidePet(),
      },
      {
        label: "Remove Desktop Pet",
        enabled: hasPet,
        click: () => clearAllPets(),
      },
      { type: "separator" },
      {
        label: "Quit SpriteLab",
        click: () => {
          isQuitting = true;
          closePet();
          tray?.destroy();
          tray = null;
          app.quit();
        },
      },
    ]);
    tray?.setContextMenu(menu);
  };

  rebuildMenu();
  tray.on("right-click", () => {
    rebuildMenu();
    tray?.popUpContextMenu();
  });
  tray.on("click", () => {
    if (mainWindow.isDestroyed()) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app
  .whenReady()
  .then(() => {
    protocol.handle("spritelab", request => {
      const url = new URL(request.url);
      if (url.hostname !== "app") return new Response("Not found", { status: 404 });
      let pathname: string;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return new Response("Bad request", { status: 400 });
      }
      if (pathname.endsWith("/")) pathname += "index.html";
      if (pathname.startsWith("/custom-sprites/")) {
        const name = pathname.slice("/custom-sprites/".length);
        if (!/^[a-z0-9-]+\.png$/.test(name)) return new Response("Forbidden", { status: 403 });
        const customFile = path.resolve(customPetsDir(), name);
        if (!customFile.startsWith(customPetsDir() + path.sep)) {
          return new Response("Forbidden", { status: 403 });
        }
        return net.fetch(pathToFileURL(customFile).toString());
      }
      const root = path.resolve(app.getAppPath(), app.isPackaged ? "out" : "public");
      const file = path.resolve(root, `.${pathname}`);
      if (!file.startsWith(root + path.sep)) return new Response("Forbidden", { status: 403 });
      return net.fetch(pathToFileURL(file).toString());
    });

    const appIconPath = path.join(
      app.getAppPath(),
      app.isPackaged ? "out" : "public",
      "icon.png"
    );
    const appIcon = nativeImage.createFromPath(appIconPath);

    const mainWindow = new BrowserWindow({
      width: 1440,
      height: 920,
      minWidth: 960,
      minHeight: 650,
      backgroundColor: "#f6f2e9",
      title: "SpriteLab",
      icon: appIcon,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    mainWindow.setIcon(appIcon);
    mainWindow.setMenuBarVisibility(false);
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    mainWindow.webContents.on("will-navigate", (event, destination) => {
      const allowed = app.isPackaged ? "spritelab://app/" : "http://127.0.0.1:3001/";
      if (!destination.startsWith(allowed)) event.preventDefault();
    });

    registerHandlers(mainWindow);
    createTray(mainWindow);

    // Ensure pets always stay visibly above Studio whenever Studio is clicked/focused
    mainWindow.on("focus", () => keepPetsOnTop());
    mainWindow.on("show", () => keepPetsOnTop());

    // Keep desktop pet alive in System Tray when user closes Studio while a pet is running
    mainWindow.on("close", event => {
      if (!isQuitting && petState().count > 0) {
        event.preventDefault();
        mainWindow.hide();
      }
    });

    mainWindow.on("closed", () => {
      closePet();
      tray?.destroy();
      tray = null;
      app.quit();
    });

    void mainWindow.loadURL(app.isPackaged ? "spritelab://app/" : "http://127.0.0.1:3001/");
  })
  .catch(error => {
    console.error(error);
    app.quit();
  });
