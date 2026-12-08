import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { spriteFiles, type SpriteBehavior } from "./sprites.js";
import { startGoogleOAuthLogin } from "./google-oauth.js";
import {
  addCustomPetFromFile,
  deleteCustomPet,
  listCustomPetsWithPreviews,
  loadPreferences,
  setWindowsAutoStart,
} from "./custom-pets.js";
import {
  addPet,
  clearAllPets,
  feedPetAll,
  hidePet,
  isValidPetId,
  petState,
  replacePet,
  sayPet,
  setChaseMouse,
  setMuted,
  setPetSizeAll,
  setPetStateChangeListener,
  setVoiceEnabled,
  showPet,
  startFocusTimer,
  stopFocusTimer,
  throwBall,
  toggleSleepAll,
  triggerReactAll,
  type PetSize,
} from "./pet-window.js";

const VALID_SIZES = new Set<PetSize>(["small", "medium", "large"]);
const VALID_MOVEMENTS = new Set<SpriteBehavior["movement"]>([
  "walk",
  "hop",
  "cruise",
  "fly",
  "float",
]);

let activeSessionToken: string | null = null;

export function registerHandlers(mainWindow: BrowserWindow) {
  const authorize = (event: Electron.IpcMainInvokeEvent) => {
    if (
      event.sender !== mainWindow.webContents ||
      event.senderFrame !== mainWindow.webContents.mainFrame
    ) {
      throw new Error("Unauthorized sender");
    }
  };
  const requireAuth = (event: Electron.IpcMainInvokeEvent) => {
    authorize(event);
    if (!activeSessionToken) {
      throw new Error("Authentication required");
    }
  };
  const validId = (id: unknown): id is string =>
    typeof id === "string" && isValidPetId(id);

  ipcMain.handle("auth:set-session", (event, token: unknown) => {
    authorize(event);
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
      throw new Error("Invalid session token");
    }
    activeSessionToken = token;
    return { authenticated: true };
  });

  ipcMain.handle("auth:clear-session", event => {
    authorize(event);
    activeSessionToken = null;
    clearAllPets();
    return { authenticated: false };
  });

  ipcMain.handle("auth:google-login", async event => {
    authorize(event);
    return startGoogleOAuthLogin(mainWindow);
  });

  setPetStateChangeListener(state => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send("pet:state-changed", state);
    }
  });

  mainWindow.on("closed", () => setPetStateChangeListener(null));

  ipcMain.handle("pet:show", (event, id: unknown) => {
    requireAuth(event);
    if (!validId(id)) throw new Error("Unknown sprite");
    return showPet(id);
  });

  ipcMain.handle("pet:add", (event, id: unknown) => {
    requireAuth(event);
    if (!validId(id)) throw new Error("Unknown sprite");
    return addPet(id);
  });

  ipcMain.handle("pet:replace", (event, id: unknown) => {
    requireAuth(event);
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

  ipcMain.handle("pet:feed", event => {
    authorize(event);
    return feedPetAll();
  });

  ipcMain.handle("pet:focus-start", (event, payload: unknown) => {
    authorize(event);
    const p = (payload && typeof payload === "object" ? payload : {}) as {
      minutes?: unknown;
      label?: unknown;
    };
    const mins = typeof p.minutes === "number" ? p.minutes : 25;
    const label = typeof p.label === "string" ? p.label.slice(0, 24) : "Focus";
    return startFocusTimer(mins, label);
  });

  ipcMain.handle("pet:focus-stop", event => {
    authorize(event);
    return stopFocusTimer();
  });

  ipcMain.handle("pet:throw-ball", event => {
    authorize(event);
    return throwBall();
  });

  ipcMain.handle("pet:custom-list", event => {
    authorize(event);
    return listCustomPetsWithPreviews();
  });

  ipcMain.handle("pet:custom-upload", async (event, payload: unknown) => {
    authorize(event);
    const meta = (payload && typeof payload === "object" ? payload : {}) as {
      name?: unknown;
      movement?: unknown;
      accent?: unknown;
      quote?: unknown;
    };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose a transparent PNG for your custom pet",
      properties: ["openFile"],
      filters: [{ name: "PNG image", extensions: ["png"] }],
    });
    if (result.canceled || !result.filePaths[0]) {
      return { canceled: true, pets: listCustomPetsWithPreviews() };
    }
    const mov =
      typeof meta.movement === "string" &&
      VALID_MOVEMENTS.has(meta.movement as SpriteBehavior["movement"])
        ? (meta.movement as SpriteBehavior["movement"])
        : "walk";
    const created = addCustomPetFromFile(result.filePaths[0], {
      name: typeof meta.name === "string" ? meta.name : "My Pet",
      movement: mov,
      accent: typeof meta.accent === "string" ? meta.accent : "#ff5a36",
      quote: typeof meta.quote === "string" ? meta.quote : "Hello from your desktop!",
    });
    return { canceled: false, created, pets: listCustomPetsWithPreviews() };
  });

  ipcMain.handle("pet:custom-delete", (event, id: unknown) => {
    authorize(event);
    if (typeof id !== "string" || !id.startsWith("custom-")) {
      throw new Error("Invalid custom pet id");
    }
    if (petState().spriteId === id) {
      clearAllPets();
    }
    deleteCustomPet(id);
    return listCustomPetsWithPreviews();
  });

  ipcMain.handle("prefs:get", event => {
    authorize(event);
    return loadPreferences();
  });

  ipcMain.handle("prefs:auto-start", (event, enabled: unknown) => {
    authorize(event);
    return setWindowsAutoStart(Boolean(enabled));
  });

  ipcMain.handle("pet:state", event => {
    authorize(event);
    return petState();
  });

  ipcMain.handle("sprite:download", async (event, id: unknown) => {
    authorize(event);
    if (typeof id !== "string" || !Object.hasOwn(spriteFiles, id)) {
      throw new Error("Unknown sprite");
    }
    const filename = spriteFiles[id];
    const downloadsDir = "D:\\DesktopPets\\SpriteLab\\downloads";
    await mkdir(downloadsDir, { recursive: true }).catch(() => {});
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.join(downloadsDir, filename),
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
