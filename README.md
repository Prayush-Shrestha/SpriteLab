# SpriteLab

A standalone Next.js and Electron Windows application for selecting original pixel-art sprites and displaying them on the desktop. Selection is stored locally; no account, API, or database is required.

```powershell
cd D:\DesktopPets\SpriteLab
npm.cmd install
npm.cmd run dev
```

`npm.cmd run dev` starts Next.js and the Electron application together. The selected character can be shown as a draggable transparent desktop overlay. Run `npm.cmd run lint` and `npm.cmd run build` to check the web project, and `npm.cmd run dist` to build the Windows NSIS installer under `release/`. The ten transparent sprite files live in `public/sprites/`; their labels and paths are defined in `src/data/sprites.ts`.

Characters roam automatically inside the current display's work area. Click a character for a reaction, drag to reposition it, or right-click for its menu. The studio also offers Play, Chase, Nap, size and hide controls. The terminal robot has an extra PNG step frame; the other characters use motion effects applied to their original still images.
