import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("petOverlay", {
  onState: (callback: (payload: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: unknown) => callback(payload);
    ipcRenderer.on("pet:render-state", listener);
    return () => ipcRenderer.removeListener("pet:render-state", listener);
  },
  ready: () => ipcRenderer.send("pet:overlay-ready"),
  click: () => ipcRenderer.send("pet:overlay-click"),
  dblclick: () => ipcRenderer.send("pet:overlay-dblclick"),
  contextMenu: () => ipcRenderer.send("pet:overlay-context-menu"),
  dragStart: (offsetX: number, offsetY: number) =>
    ipcRenderer.send("pet:overlay-drag-start", { offsetX, offsetY }),
  dragMove: (screenX: number, screenY: number) =>
    ipcRenderer.send("pet:overlay-drag-move", { screenX, screenY }),
  dragEnd: () => ipcRenderer.send("pet:overlay-drag-end"),
  setPassThrough: (ignore: boolean) => ipcRenderer.send("pet:overlay-passthrough", Boolean(ignore)),
});
