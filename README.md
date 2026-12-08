# SpriteLab

An interactive Windows desktop pet studio built with **Next.js 15**, **React 19**, and **Electron 45**. Choose from **14 animated, blinking, talking pixel-art companions**—or upload your own transparent PNG—and bring one alive directly on your Windows desktop.

---

## Features

- **14 Built-In Companions + Custom PNG Pets** — Walkers, Hoppers, Cruisers, Flyers, and Floaters, plus a built-in Custom Pet Uploader to turn any transparent `.png` into a roaming, talking desktop buddy.
- **60 FPS Desktop Physics & Smart Click-Through** — Pets roam smoothly above your Windows taskbar, fly across the upper screen, react to cursor petting, jump on click, perform super tricks on double-click, and support drag-and-drop with momentum. Transparent pixels pass clicks straight through so your pet never blocks apps or buttons behind it.
- **Real Blinking Frames & Character Audio** — Pixel-aligned blink PNGs, per-character synthesized sound effects (bark, meow, turbo rev, rocket thruster, dragon rawr, droid chirp, retro arcade coin, espresso steam, theremin, and more), and natural Windows voice speech (`speechSynthesis`) with typewriter speech bubbles.
- **Cozy Background Website Music** — Built-in offline WebAudio player with 3 chill tracks (**Cozy Lo-Fi**, **Pixel Meadow**, **Starlight Chill**), 1-click mute, and volume control.
- **Tamagotchi Care & Mini-Games** — Feed your pet its favorite snack to earn **XP**, **Level Up**, and boost **Happiness ♥**, or **Throw a Bouncy Ball** onto your desktop for your pet to chase and catch.
- **Study Buddy Focus Timer** — Built-in 25m Focus / 5m Break timer that quiets spontaneous pet chatter while you work and celebrates with bonus XP when time is up.
- **Single-Pet Focus & Quick Replace** — Keeps one active pet on your desktop at a time to stay distraction-free, with a 1-click **Replace** banner when switching companions.
- **Windows System Tray & Auto-Start** — Closing the Studio window keeps your pet alive in the Windows System Tray, with an optional **Start with Windows** toggle.
- **Local Account Gate & Google Sign-In** — Salted PBKDF2-SHA256 authentication, password strength meter, lockout protection, and a Google Account Chooser (with optional real Google PKCE OAuth via `.env.local`).
- **Self-Contained `D:` Drive Storage** — App data, preferences, custom pets, progress (`pet-progress.json`), and downloaded PNGs stay inside `D:\DesktopPets\SpriteLab\data\` and `D:\DesktopPets\SpriteLab\downloads\`.

---

## Built-In Companions

| Companion | Style | Collection |
| :--- | :--- | :--- |
| **Baby Dragon** | Flyer | New Drops |
| **Cozy Shiba** | Walker | New Drops |
| **Ghost Buddy** | Floater | New Drops |
| **Cyber Fox** | Hopper | New Drops |
| **Terminal Robot** | Walker | Blue Core |
| **Blue Puppy** | Walker | Blue Core |
| **Headphone Cat** | Walker | Blue Core |
| **Turbo Cruiser** | Cruiser | Blue Core |
| **Coffee Buddy** | Hopper | Blue Core |
| **Hoodie Panda** | Walker | Color Pop |
| **Scarf Bunny** | Hopper | Color Pop |
| **Solar Explorer** | Floater | Color Pop |
| **Star Rocket** | Flyer | Color Pop |
| **Retro Pad** | Floater | Color Pop |

---

## Tech Stack

- **Frontend**: Next.js 15 (static export), React 19, TypeScript, CSS
- **Desktop Runtime**: Electron 45 (transparent always-on-top overlay windows, custom `spritelab://` protocol, Windows System Tray, IPC)
- **Packaging**: `electron-builder` (Windows NSIS installer)

---

## Quick Start

```powershell
cd D:\DesktopPets\SpriteLab
npm install
npm run dev
```

`npm run dev` compiles the Electron TypeScript code, starts the Next.js dev server on `http://127.0.0.1:3001`, and launches the SpriteLab Electron desktop app.

### Desktop Pet Controls
- **Click** — Trigger a joyful jump/boost reaction, sound effect, and spoken line
- **Double-Click** — Perform a **Super Trick**
- **Drag & Drop** — Move or gently toss your pet around the screen
- **Hover / Rub Cursor** — Pet your companion to make it happy
- **Right-Click** — Open quick context menu (Play, Feed, Throw Ball, Focus Timer, Chase Mouse, Nap, Voice/Mute, Hide/Remove)

---

## Optional: Real Google OAuth Setup

By default, **Continue with Google** works locally with a built-in account chooser. To connect your real Google Account login via loopback PKCE OAuth:

1. Copy `.env.local.example` to `.env.local`.
2. Create a **Desktop app** OAuth 2.0 Client ID in Google Cloud Console.
3. Add your credentials to `D:\DesktopPets\SpriteLab\.env.local`:

```env
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

4. Restart `npm run dev`.

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Compile Electron and launch Next.js + Electron together |
| `npm run electron:compile` | Compile `electron/*.ts` to `electron-dist/` |
| `npm run lint` | Run ESLint across the project |
| `npm run build` | Build static Next.js production export into `out/` |
| `npm run dist` | Build production app and create the Windows installer in `release/` |

---

## Project Structure

```text
SpriteLab/
├── electron/                 # Electron main process, IPC, 60 FPS pet physics, custom pets, OAuth
├── public/
│   ├── desktop-overlay.html  # Transparent pet overlay window
│   ├── desktop-overlay.js    # Blinking, audio synthesizer, voice speech, click-through & drag
│   ├── ball-overlay.html     # Interactive desktop bouncy ball window
│   └── sprites/              # Transparent pixel-art sprites & blink frames
├── src/
│   ├── app/                  # Next.js App Router pages (/, /studio, /login, /signup)
│   ├── components/           # Studio UI, LivePreview, DesktopPetControls, BackgroundMusic, AuthCard
│   ├── data/                 # Sprite catalog & collection metadata
│   ├── lib/                  # Local auth (PBKDF2-SHA256) & lightweight event logging
│   └── types/                # TypeScript definitions for Electron preload bridge
├── data/                     # Local Electron userData, preferences, progress & custom pets
└── downloads/                # Default save folder for downloaded PNG sprites
```
