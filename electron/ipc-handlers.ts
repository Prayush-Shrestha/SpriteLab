import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { copyFile } from "node:fs/promises";
import path from "node:path";
import { spriteFiles } from "./sprites.js";
import {
  addPet,
  clearAllPets,
  hidePet,
  petState,
  replacePet,
  sayPet,
  setChaseMouse,
  setMuted,
  setPetSizeAll,
  setPetStateChangeListener,
  setVoiceEnabled,
  showPet,
  toggleSleepAll,
  triggerReactAll,
  type PetSize,
} from "./pet-window.js";

const VALID_SIZES = new Set<PetSize>(["small", "medium", "large"]);

export function registerHandlers(mainWindow: BrowserWindow) {
  const authorize = (event: Electron.IpcMainInvokeEvent) => {
    if (
      event.sender !== mainWindow.webContents ||
      event.senderFrame !== mainWindow.webContents.mainFrame
    ) {
      throw new Error("Unauthorized sender");
    }
  };
  const validId = (id: unknown): id is string =>
    typeof id === "string" && Object.hasOwn(spriteFiles, id);

  setPetStateChangeListener(state => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send("pet:state-changed", state);
    }
  });

  mainWindow.on("closed", () => setPetStateChangeListener(null));

  ipcMain.handle("pet:show", (event, id: unknown) => {
    authorize(event);
    if (!validId(id)) throw new Error("Unknown sprite");
    return showPet(id);
  });

  ipcMain.handle("pet:add", (event, id: unknown) => {
    authorize(event);
    if (!validId(id)) throw new Error("Unknown sprite");
    return addPet(id);
  });

  ipcMain.handle("pet:replace", (event, id: unknown) => {
    authorize(event);
    if (!validId(id)) throw new Error("Unknown sprite");
    return replacePet(id);
  });

  ipcMain.handle("pet:mute", (event, value: unknown) => {
    authorize(event);
    return setMuted(Boolean(value));
  });

  ipcMain.handle("pet:voice", (event, value: unknown) => {
    authorize(event);
    return setVoiceEnabled(Boolean(value));
  });

  ipcMain.handle("pet:say", (event, text: unknown) => {
    authorize(event);
    return sayPet(typeof text === "string" ? text : undefined);
  });

  ipcMain.handle("pet:hide", event => {
    authorize(event);
    return hidePet();
  });

  ipcMain.handle("pet:clear", event => {
    authorize(event);
    return clearAllPets();
  });

  ipcMain.handle("pet:chase", (event, enabled: unknown) => {
    authorize(event);
    return setChaseMouse(Boolean(enabled));
  });

  ipcMain.handle("pet:sleep", event => {
    authorize(event);
    return toggleSleepAll();
  });

  ipcMain.handle("pet:size", (event, size: unknown) => {
    authorize(event);
    if (typeof size !== "string" || !VALID_SIZES.has(size as PetSize)) {
      throw new Error("Invalid size");
    }
    return setPetSizeAll(size as PetSize);
  });

  ipcMain.handle("pet:react", event => {
    authorize(event);
    return triggerReactAll();
  });

  ipcMain.handle("pet:state", event => {
    authorize(event);
    return petState();
  });

  ipcMain.handle("sprite:download", async (event, id: unknown) => {
    authorize(event);
    if (!validId(id)) throw new Error("Unknown sprite");
    const filename = spriteFiles[id];
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: filename,
      filters: [{ name: "PNG image", extensions: ["png"] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };
    await copyFile(
      path.join(app.getAppPath(), app.isPackaged ? "out" : "public", "sprites", filename),
      result.filePath
    );
    return { saved: true };
  });
}
