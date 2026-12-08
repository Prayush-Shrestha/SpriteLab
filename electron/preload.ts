import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("spriteLab", {
  showPet: (id: string) => ipcRenderer.invoke("pet:show", id),
  addPet: (id: string) => ipcRenderer.invoke("pet:add", id),
  replacePet: (id: string) => ipcRenderer.invoke("pet:replace", id),
  setMuted: (muted: boolean) => ipcRenderer.invoke("pet:mute", muted),
  setVoiceEnabled: (enabled: boolean) => ipcRenderer.invoke("pet:voice", enabled),
  sayPet: (text?: string) => ipcRenderer.invoke("pet:say", text),
  hidePet: () => ipcRenderer.invoke("pet:hide"),
  clearAllPets: () => ipcRenderer.invoke("pet:clear"),
  setChaseMouse: (enabled: boolean) => ipcRenderer.invoke("pet:chase", enabled),
  toggleSleep: () => ipcRenderer.invoke("pet:sleep"),
  setPetSize: (size: "small" | "medium" | "large") => ipcRenderer.invoke("pet:size", size),
  triggerReact: () => ipcRenderer.invoke("pet:react"),
  downloadSprite: (id: string) => ipcRenderer.invoke("sprite:download", id),
  getPetState: () => ipcRenderer.invoke("pet:state"),
  onPetStateChanged: (callback: (state: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: unknown) => callback(state);
    ipcRenderer.on("pet:state-changed", listener);
    return () => ipcRenderer.removeListener("pet:state-changed", listener);
  },
});
