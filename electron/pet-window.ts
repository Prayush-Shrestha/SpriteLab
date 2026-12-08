import { app, BrowserWindow, ipcMain, Menu, screen } from "electron";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spriteBehaviors, type SpriteBehavior } from "./sprites.js";
import {
  customPetToBehavior,
  loadCustomPets,
  loadPreferences,
  savePreferences,
} from "./custom-pets.js";

export type PetSize = "small" | "medium" | "large";
type Motion = "idle" | "walk" | "sleep" | "happy" | "boost" | "drag" | "fall";

interface PetProgress {
  xp: number;
  level: number;
  happiness: number;
  feeds: number;
}

const PET_SNACKS: Record<string, { icon: string; name: string }> = {
  robot: { icon: "⚡", name: "Energy Cell" },
  dog: { icon: "🦴", name: "Crunchy Bone" },
  shiba: { icon: "🦴", name: "Golden Treat" },
  cat: { icon: "🐟", name: "Tuna Snack" },
  car: { icon: "⛽", name: "Turbo Fuel" },
  coffee: { icon: "🫘", name: "Espresso Bean" },
  panda: { icon: "🎋", name: "Bamboo Roll" },
  bunny: { icon: "🥕", name: "Sweet Carrot" },
  astronaut: { icon: "⭐", name: "Star Candy" },
  rocket: { icon: "🔥", name: "Plasma Boost" },
  controller: { icon: "🍕", name: "Gamer Pizza" },
  dragon: { icon: "🌶️", name: "Fire Pepper" },
  ghost: { icon: "🍬", name: "Moon Candy" },
  fox: { icon: "🫐", name: "Cyber Berry" },
};

let progressCache: Record<string, PetProgress> | null = null;
let focusEndsAt: number | null = null;
let focusLabel: string | null = null;

interface BallToy {
  window: BrowserWindow;
  x: number;
  y: number;
  vx: number;
  vy: number;
  catches: number;
  lastCatchAt: number;
  expiresAt: number;
}
let activeBall: BallToy | null = null;

function resolveBehavior(id: string): SpriteBehavior | null {
  if (Object.hasOwn(spriteBehaviors, id)) return spriteBehaviors[id];
  const custom = loadCustomPets().find(c => c.id === id);
  return custom ? customPetToBehavior(custom) : null;
}

export function isValidPetId(id: string): boolean {
  return resolveBehavior(id) !== null;
}

function destroyBall() {
  if (!activeBall) return;
  if (!activeBall.window.isDestroyed()) activeBall.window.destroy();
  activeBall = null;
}

function progressFile(): string {
  return path.join(app.getPath("userData"), "pet-progress.json");
}

function loadAllProgress(): Record<string, PetProgress> {
  if (progressCache) return progressCache;
  try {
    const file = progressFile();
    if (fs.existsSync(file)) {
      progressCache = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, PetProgress>;
      return progressCache;
    }
  } catch {
    // ignore corrupt progress file
  }
  progressCache = {};
  return progressCache;
}

function saveAllProgress() {
  if (!progressCache) return;
  try {
    const file = progressFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(progressCache, null, 2), "utf8");
  } catch {
    // ignore write error
  }
}

function getProgress(spriteId: string): PetProgress {
  const all = loadAllProgress();
  if (!all[spriteId]) {
    all[spriteId] = { xp: 0, level: 1, happiness: 85, feeds: 0 };
  }
  return all[spriteId];
}

function xpNeededForLevel(level: number): number {
  return 100 + (level - 1) * 40;
}

function grantXp(spriteId: string, amount: number, happyBoost = 8): { leveledUp: boolean; level: number } {
  const p = getProgress(spriteId);
  p.xp += amount;
  p.happiness = Math.min(100, p.happiness + happyBoost);
  let leveledUp = false;
  while (p.xp >= xpNeededForLevel(p.level)) {
    p.xp -= xpNeededForLevel(p.level);
    p.level += 1;
    leveledUp = true;
  }
  saveAllProgress();
  return { leveledUp, level: p.level };
}

interface Pet {
  instanceId: string;
  spriteId: string;
  window: BrowserWindow;
  state: Motion;
  facing: 1 | -1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  dragOffset: { x: number; y: number } | null;
  lastDragX: number;
  lastDragY: number;
  lastDragTime: number;
  lastWinX: number;
  lastWinY: number;
  petRubScore: number;
  lastPetRubAt: number;
  reactionUntil: number;
  reactionId: number;
  bubbleUntil: number;
  bubble: string;
  lastRender: string;
  lastNotifyState: Motion;
  directionChangeAt: number;
  idleUntil: number;
  nextChatAt: number;
  groundY: number;
}

const sizes: Record<PetSize, { width: number; height: number }> = {
  small: { width: 110, height: 145 },
  medium: { width: 145, height: 180 },
  large: { width: 185, height: 225 },
};

// Strict safe margins inside Windows workArea so pets NEVER sink below the taskbar or clip off-screen
const SAFE_PAD_X = 24;
const SAFE_PAD_TOP = 36;
const SAFE_PAD_BOTTOM = 68;

const pets = new Map<number, Pet>();
let prefsLoaded = false;
let currentSize: PetSize = "medium";
let chaseMouse = false;
let sleeping = false;
let muted = false;
let voiceEnabled = true;

function ensurePrefsLoaded() {
  if (prefsLoaded) return;
  prefsLoaded = true;
  const p = loadPreferences();
  currentSize = p.size;
  muted = p.muted;
  voiceEnabled = p.voiceEnabled;
}
let timer: ReturnType<typeof setInterval> | null = null;
let listener: ((state: ReturnType<typeof petState>) => void) | null = null;
let overlayHandlersRegistered = false;

export function petState() {
  ensurePrefsLoaded();
  const list = [...pets.values()].filter(p => !p.window.isDestroyed());
  const first = list[0];
  const firstBehavior = first ? resolveBehavior(first.spriteId) : null;
  const prog = first ? getProgress(first.spriteId) : null;
  const snack = first ? (PET_SNACKS[first.spriteId] ?? { icon: "🍪", name: "Snack" }) : null;
  const focusRemainingSec =
    focusEndsAt !== null ? Math.max(0, Math.ceil((focusEndsAt - Date.now()) / 1000)) : 0;

  return {
    visible: list.some(p => p.window.isVisible()),
    spriteId: first?.spriteId ?? null,
    activeName: firstBehavior?.name ?? null,
    count: list.length,
    chaseMouse,
    sleeping,
    muted,
    voiceEnabled,
    size: currentSize,
    ballActive: Boolean(activeBall && !activeBall.window.isDestroyed()),
    level: prog?.level ?? 1,
    xp: prog?.xp ?? 0,
    xpMax: prog ? xpNeededForLevel(prog.level) : 100,
    happiness: prog?.happiness ?? 85,
    snackIcon: snack?.icon ?? "🍪",
    snackName: snack?.name ?? "Snack",
    focusActive: focusEndsAt !== null && focusRemainingSec > 0,
    focusRemainingSec,
    focusLabel: focusLabel ?? "",
    pets: list.map(p => ({
      instanceId: p.instanceId,
      spriteId: p.spriteId,
      state: p.state,
      chaseMouse,
      size: currentSize,
    })),
  };
}

export function setPetStateChangeListener(
  callback: ((state: ReturnType<typeof petState>) => void) | null
) {
  listener = callback;
}

function notify() {
  listener?.(petState());
}

function validSprite(id: string) {
  return isValidPetId(id);
}

function senderPet(event: Electron.IpcMainEvent) {
  const pet = pets.get(event.sender.id);
  return pet && !pet.window.isDestroyed() && event.senderFrame === pet.window.webContents.mainFrame
    ? pet
    : null;
}

function areaFor(pet: Pet) {
  return screen.getDisplayNearestPoint({ x: Math.round(pet.x), y: Math.round(pet.y) }).workArea;
}

function isFlying(spriteId: string) {
  const m = resolveBehavior(spriteId)?.movement;
  return m === "fly" || m === "float";
}

function realTimeLine(spriteId: string): string {
  const behavior = resolveBehavior(spriteId) ?? spriteBehaviors.robot;
  const now = new Date();
  const hour = now.getHours();
  const timeStr = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  // 30% chance to say a real-time aware line!
  if (Math.random() < 0.3) {
    if (hour >= 5 && hour < 12) return `Good morning! It's ${timeStr}, let's shine!`;
    if (hour >= 12 && hour < 17) return `It's ${timeStr}! How's your afternoon going?`;
    if (hour >= 17 && hour < 21) return `Good evening! Already ${timeStr}, great work today!`;
    return `It's ${timeStr} — late night session? Don't forget to rest!`;
  }

  return behavior.phrases[Math.floor(Math.random() * behavior.phrases.length)] ?? "Hello!";
}

function render(pet: Pet, force = false) {
  const behavior = resolveBehavior(pet.spriteId) ?? spriteBehaviors.robot;
  const airborneRatio = Math.max(0, Math.min(1, (pet.groundY - pet.y) / 260));
  const payload = {
    filename: behavior.filename,
    state: pet.state,
    facing: pet.facing,
    movement: behavior.movement,
    accent: behavior.accent,
    particles: behavior.particles,
    voicePitch: behavior.voicePitch,
    voiceRate: behavior.voiceRate,
    bubble: Date.now() < pet.bubbleUntil ? pet.bubble : "",
    reactionId: pet.reactionId,
    airborneRatio: Number(airborneRatio.toFixed(2)),
    size: currentSize,
    muted,
    voiceEnabled,
  };
  const json = JSON.stringify(payload);
  if (!force && json === pet.lastRender) return;
  pet.lastRender = json;
  if (!pet.window.isDestroyed()) pet.window.webContents.send("pet:render-state", payload);
}

function speak(pet: Pet, customText?: string, durationMs = 3400) {
  const text =
    customText && customText.trim()
      ? customText.trim().slice(0, 110)
      : realTimeLine(pet.spriteId);
  pet.bubble = text;
  pet.bubbleUntil = Date.now() + durationMs;
  pet.reactionId += 1;
  pet.nextChatAt = Date.now() + 10000 + Math.random() * 8000;
  render(pet, true);
}

function react(pet: Pet) {
  if (sleeping) sleeping = false;
  const behavior = resolveBehavior(pet.spriteId) ?? spriteBehaviors.robot;
  const boostAction = behavior.clickAction === "turbo" || behavior.clickAction === "blast";
  pet.state = boostAction ? "boost" : "happy";
  pet.reactionUntil = Date.now() + (boostAction ? 1150 : 950);

  // Joyful in-place hop so the pet always stays right where you placed it!
  if (!isFlying(pet.spriteId)) {
    pet.vy = -8.5;
  }

  const { leveledUp, level } = grantXp(pet.spriteId, 8, 5);
  speak(
    pet,
    leveledUp ? `🎉 LEVEL UP! I'm now Level ${level}!` : undefined,
    leveledUp ? 4200 : 3400
  );
  notify();
}

function closeOne(pet: Pet) {
  if (!pet.window.isDestroyed()) pet.window.close();
}

function contextMenu(pet: Pet) {
  Menu.buildFromTemplate([
    { label: "Play / Talk ✨", click: () => react(pet) },
    {
      label: `Feed ${(PET_SNACKS[pet.spriteId]?.icon ?? "🍪")} ${(PET_SNACKS[pet.spriteId]?.name ?? "Snack")}`,
      click: () => feedPetAll(),
    },
    { label: "Throw Ball 🎾", click: () => throwBall() },
    {
      label: focusEndsAt ? "Stop Focus Timer ⏱" : "Start 25m Focus Timer ⏱",
      click: () => (focusEndsAt ? stopFocusTimer() : startFocusTimer(25, "Focus")),
    },
    { type: "separator" },
    { label: chaseMouse ? "Stop chasing mouse" : "Chase mouse", click: () => setChaseMouse(!chaseMouse) },
    { label: sleeping ? "Wake up" : "Take a nap", click: () => toggleSleepAll() },
    { label: voiceEnabled ? "Voice Talking: ON 🗣" : "Voice Talking: OFF", click: () => setVoiceEnabled(!voiceEnabled) },
    { label: muted ? "Unmute sounds 🔊" : "Mute sounds 🔇", click: () => setMuted(!muted) },
    { type: "separator" },
    { label: "Hide character", click: () => { pet.window.hide(); notify(); } },
    { label: "Remove character", click: () => closeOne(pet) },
  ]).popup({ window: pet.window });
}

function registerOverlayHandlers() {
  if (overlayHandlersRegistered) return;
  overlayHandlersRegistered = true;

  ipcMain.on("pet:overlay-ready", event => {
    const pet = senderPet(event);
    if (pet) render(pet, true);
  });

  ipcMain.on("pet:overlay-click", event => {
    const pet = senderPet(event);
    if (pet) react(pet);
  });

  ipcMain.on("pet:overlay-dblclick", event => {
    const pet = senderPet(event);
    if (!pet) return;
    if (sleeping) sleeping = false;
    pet.state = "boost";
    pet.reactionUntil = Date.now() + 1400;
    if (!isFlying(pet.spriteId)) pet.vy = -13;
    speak(pet, "★ SUPER TRICK! ★", 2800);
    notify();
  });

  ipcMain.on("pet:overlay-context-menu", event => {
    const pet = senderPet(event);
    if (pet) contextMenu(pet);
  });

  ipcMain.on("pet:overlay-passthrough", (event, ignore: unknown) => {
    const pet = senderPet(event);
    if (!pet || pet.dragOffset) return;
    pet.window.setIgnoreMouseEvents(Boolean(ignore), { forward: true });
  });

  ipcMain.on("pet:overlay-drag-start", event => {
    const pet = senderPet(event);
    if (!pet) return;
    // Use Electron's DIP cursor point so 125%/150% Windows DPI never causes position jumps!
    const cursor = screen.getCursorScreenPoint();
    const bounds = pet.window.getBounds();
    pet.dragOffset = {
      x: Math.max(0, Math.min(bounds.width, cursor.x - bounds.x)),
      y: Math.max(0, Math.min(bounds.height, cursor.y - bounds.y)),
    };
    pet.lastDragX = bounds.x;
    pet.lastDragY = bounds.y;
    pet.lastDragTime = Date.now();
    pet.vx = 0;
    pet.vy = 0;
    pet.state = "drag";
    render(pet, true);
    notify();
  });

  ipcMain.on("pet:overlay-drag-move", event => {
    const pet = senderPet(event);
    if (!pet?.dragOffset) return;
    const cursor = screen.getCursorScreenPoint();
    const area = screen.getDisplayNearestPoint(cursor).workArea;
    const bounds = pet.window.getBounds();
    const minX = area.x + SAFE_PAD_X;
    const maxX = Math.max(minX, area.x + area.width - bounds.width - SAFE_PAD_X);
    const minY = area.y + SAFE_PAD_TOP;
    const maxY = Math.max(minY, area.y + area.height - bounds.height - SAFE_PAD_BOTTOM);
    const nx = Math.max(minX, Math.min(maxX, cursor.x - pet.dragOffset.x));
    const ny = Math.max(minY, Math.min(maxY, cursor.y - pet.dragOffset.y));

    if (Math.abs(nx - pet.x) > 1.5) pet.facing = nx > pet.x ? 1 : -1;

    pet.x = nx;
    pet.y = ny;
    pet.groundY = ny;
    pet.targetY = ny;
    pet.vx = 0;
    pet.vy = 0;
    pet.lastDragX = nx;
    pet.lastDragY = ny;
    pet.lastDragTime = Date.now();
    const rx = Math.round(nx);
    const ry = Math.round(ny);
    const dim = sizes[currentSize];
    pet.lastWinX = rx;
    pet.lastWinY = ry;
    pet.window.setBounds({ x: rx, y: ry, width: dim.width, height: dim.height });
  });

  ipcMain.on("pet:overlay-drag-end", event => {
    const pet = senderPet(event);
    if (!pet?.dragOffset) return;
    pet.dragOffset = null;
    // Stay right at the exact spot where the user dropped the pet!
    pet.groundY = pet.y;
    pet.targetY = pet.y;
    pet.vx = 0;
    pet.vy = 0;
    pet.state = "idle";
    pet.idleUntil = Date.now() + 600;
    render(pet, true);
    notify();
  });
}

// 60 FPS smooth real-time physics & AI loop
function tick() {
  const now = Date.now();
  const cursor = screen.getCursorScreenPoint();

  // Update interactive bouncy desktop ball if active
  if (activeBall) {
    if (activeBall.window.isDestroyed() || now > activeBall.expiresAt) {
      destroyBall();
      notify();
    } else {
      const bArea = screen.getDisplayNearestPoint({
        x: Math.round(activeBall.x),
        y: Math.round(activeBall.y),
      }).workArea;
      const bFloor = bArea.y + bArea.height - 48 - SAFE_PAD_BOTTOM;
      activeBall.vy += 0.45;
      activeBall.x += activeBall.vx;
      activeBall.y += activeBall.vy;
      if (activeBall.y >= bFloor) {
        activeBall.y = bFloor;
        activeBall.vy = Math.abs(activeBall.vy) > 2.2 ? -activeBall.vy * 0.72 : 0;
        activeBall.vx *= 0.94;
      }
      if (activeBall.x <= bArea.x) {
        activeBall.x = bArea.x;
        activeBall.vx = Math.abs(activeBall.vx) * 0.85;
      } else if (activeBall.x >= bArea.x + bArea.width - 48) {
        activeBall.x = bArea.x + bArea.width - 48;
        activeBall.vx = -Math.abs(activeBall.vx) * 0.85;
      }
      activeBall.window.setBounds({
        x: Math.round(activeBall.x),
        y: Math.round(activeBall.y),
        width: 48,
        height: 48,
      });
    }
  }

  for (const pet of pets.values()) {
    if (pet.window.isDestroyed() || !pet.window.isVisible() || pet.dragOffset) continue;

    const area = areaFor(pet);
    const dim = sizes[currentSize];
    const minX = area.x + SAFE_PAD_X;
    const maxX = Math.max(minX, area.x + area.width - dim.width - SAFE_PAD_X);
    const minY = area.y + SAFE_PAD_TOP;
    // Keep pet strictly inside the visible screen, well above the taskbar & bottom controls
    const maxFloor = Math.max(minY, area.y + area.height - dim.height - SAFE_PAD_BOTTOM);
    pet.groundY = Math.max(minY, Math.min(maxFloor, pet.groundY));
    const floor = pet.groundY;

    const behavior = resolveBehavior(pet.spriteId) ?? spriteBehaviors.robot;
    const flying = isFlying(pet.spriteId);
    const baseSpeed = behavior.speed * 0.55; // smooth 60fps per-frame step

    // Real-time mouse awareness (petting / looking at cursor)
    const centerX = pet.x + dim.width / 2;
    const centerY = pet.y + dim.height * 0.62;
    const dxCursor = cursor.x - centerX;
    const dyCursor = cursor.y - centerY;
    const distCursor = Math.hypot(dxCursor, dyCursor);

    // Gentle real-time petting: hovering/rubbing cursor directly over the pet makes it happy!
    if (!sleeping && distCursor < 46 && now - pet.lastPetRubAt > 2600) {
      pet.petRubScore += 1;
      if (pet.petRubScore >= 18) {
        pet.petRubScore = 0;
        pet.lastPetRubAt = now;
        pet.state = "happy";
        pet.reactionUntil = now + 800;
        speak(pet, "Hehe, that tickles! ♥", 2400);
      }
    } else if (distCursor > 80) {
      pet.petRubScore = Math.max(0, pet.petRubScore - 1);
    }

    // Focus timer completion check!
    if (focusEndsAt !== null && now >= focusEndsAt) {
      const doneLabel = focusLabel ?? "Focus";
      focusEndsAt = null;
      focusLabel = null;
      const { leveledUp, level } = grantXp(pet.spriteId, 50, 20);
      pet.state = "boost";
      pet.reactionUntil = now + 1600;
      if (!flying) pet.vy = -12;
      speak(
        pet,
        leveledUp
          ? `🎉 ${doneLabel} done! LEVEL ${level} unlocked!`
          : `⏱ ${doneLabel} complete! Great job — take a break!`,
        5000
      );
      notify();
    }

    // Spontaneous real-time chatter (paused during Focus mode so pet doesn't distract you)
    if (!sleeping && focusEndsAt === null && now >= pet.nextChatAt && now >= pet.bubbleUntil) {
      speak(pet, undefined, 3400);
    }

    const inReaction = now < pet.reactionUntil;

    if (sleeping) {
      pet.state = "sleep";
      pet.vx *= 0.82;
      if (flying) pet.vy *= 0.85;
    } else if (activeBall && !activeBall.window.isDestroyed()) {
      // Chase & catch the bouncy ball!
      const bdx = activeBall.x + 24 - centerX;
      const bdy = activeBall.y + 24 - centerY;
      const bDist = Math.hypot(bdx, bdy);
      if (bDist < 60 && now - activeBall.lastCatchAt > 650) {
        activeBall.lastCatchAt = now;
        activeBall.catches += 1;
        activeBall.vy = -12.5;
        activeBall.vx = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4);
        pet.state = "happy";
        pet.reactionUntil = now + 750;
        if (!flying) pet.vy = -9.5;
        const { leveledUp, level } = grantXp(pet.spriteId, 15, 12);
        speak(
          pet,
          leveledUp
            ? `🎉 LEVEL ${level}! Nice catch! 🎾`
            : `Got it! 🎾 (+15 XP)`,
          2400
        );
        if (activeBall.catches >= 3) {
          setTimeout(() => {
            destroyBall();
            notify();
          }, 900);
        }
        notify();
      } else {
        const desiredVx = (bdx / Math.max(1, bDist)) * baseSpeed * 1.75;
        pet.vx += (desiredVx - pet.vx) * 0.2;
        if (flying) {
          const desiredVy = (bdy / Math.max(1, bDist)) * baseSpeed * 1.65;
          pet.vy += (desiredVy - pet.vy) * 0.18;
        } else if (pet.y >= floor - 1 && pet.vy >= 0 && Math.abs(bdx) < 120) {
          pet.vy = -8.2;
        }
        if (Math.abs(bdx) > 4) pet.facing = bdx >= 0 ? 1 : -1;
        pet.state = "walk";
      }
    } else if (chaseMouse && !inReaction) {
      // Real-time cursor tracking (2D for flyers, horizontal + hop for ground)
      if (distCursor > 72) {
        const desiredVx = (dxCursor / distCursor) * baseSpeed * 1.45;
        pet.vx += (desiredVx - pet.vx) * 0.16;
        if (flying) {
          const desiredVy = (dyCursor / distCursor) * baseSpeed * 1.35;
          pet.vy += (desiredVy - pet.vy) * 0.14;
        } else if (behavior.movement === "hop" && pet.y >= floor - 1 && pet.vy >= 0) {
          pet.vy = -7.8;
        }
        if (Math.abs(dxCursor) > 6) pet.facing = dxCursor >= 0 ? 1 : -1;
        pet.state = "walk";
      } else {
        pet.vx *= 0.78;
        if (flying) pet.vy *= 0.82;
        pet.state = "idle";
      }
    } else if (!inReaction) {
      // Stay right where the user placed the pet (breathe, blink, talk, look toward cursor)
      pet.vx *= 0.72;
      if (Math.abs(pet.vx) < 0.08) pet.vx = 0;
      if (flying) {
        pet.vy *= 0.78;
        if (Math.abs(pet.vy) < 0.08) pet.vy = 0;
      }
      pet.state = "idle";
      if (distCursor < 260 && Math.abs(dxCursor) > 16) {
        pet.facing = dxCursor >= 0 ? 1 : -1;
      }
    }

    // Physics integration
    pet.x += pet.vx;

    if (flying) {
      if (chaseMouse || (activeBall && !activeBall.window.isDestroyed())) {
        pet.y += pet.vy;
        pet.targetY = pet.y;
        pet.groundY = pet.y;
      } else {
        // Gentle tiny hover right around where the user placed the pet
        const dyTarget = pet.targetY - pet.y;
        pet.y += dyTarget * 0.14;
      }
      if (pet.y < minY) {
        pet.y = minY;
        pet.vy = 0;
      } else if (pet.y > maxFloor) {
        pet.y = maxFloor;
        pet.vy = 0;
      }
    } else {
      if (pet.y < floor || pet.vy < 0) {
        pet.vy += 0.55; // smooth 60fps hop gravity back to its anchored height
        pet.y += pet.vy;
        if (pet.y >= floor) {
          pet.y = floor;
          pet.vy = 0;
          if (pet.state === "fall") {
            pet.state = "idle";
          }
        }
      } else {
        pet.y = floor;
        pet.vy = 0;
      }
    }

    // Smooth edge bounce
    if (pet.x <= minX) {
      pet.x = minX;
      pet.facing = 1;
      pet.vx = Math.abs(pet.vx) * 0.7 + 0.5;
    } else if (pet.x >= maxX) {
      pet.x = maxX;
      pet.facing = -1;
      pet.vx = -Math.abs(pet.vx) * 0.7 - 0.5;
    }

    // Strictly clamp inside visible workArea so pet NEVER sinks below taskbar or goes off-screen
    pet.x = Math.max(minX, Math.min(maxX, pet.x));
    pet.y = Math.max(minY, Math.min(maxFloor, pet.y));

    const rx = Math.round(pet.x);
    const ry = Math.round(pet.y);
    if (rx !== pet.lastWinX || ry !== pet.lastWinY) {
      pet.lastWinX = rx;
      pet.lastWinY = ry;
      pet.window.setBounds({ x: rx, y: ry, width: dim.width, height: dim.height });
    }
    render(pet);

    if (pet.state !== pet.lastNotifyState) {
      pet.lastNotifyState = pet.state;
      notify();
    }
  }
}

function ensureTimer() {
  if (!timer) timer = setInterval(tick, 16); // smooth 60 FPS!
}

function stopTimerIfEmpty() {
  if (pets.size === 0 && timer) {
    clearInterval(timer);
    timer = null;
  }
}

function createPet(id: string) {
  ensurePrefsLoaded();
  const behavior = resolveBehavior(id);
  if (!behavior) throw new Error("Unknown sprite");
  registerOverlayHandlers();
  savePreferences({ lastPetId: id });
  const area = screen.getPrimaryDisplay().workArea;
  const dimensions = sizes[currentSize];
  const flying = isFlying(id);
  // Spawn right in the visible upper-middle of the screen (never down at the bottom!)
  const maxFloor = Math.max(area.y + SAFE_PAD_TOP, area.y + area.height - dimensions.height - SAFE_PAD_BOTTOM);
  const x = Math.max(area.x + SAFE_PAD_X + 40, area.x + Math.round(area.width * 0.24));
  const y = Math.min(
    maxFloor,
    Math.max(area.y + SAFE_PAD_TOP + 24, area.y + Math.round(area.height * (flying ? 0.26 : 0.42)))
  );
  const floor = y;

  const window = new BrowserWindow({
    ...dimensions,
    x: Math.round(x),
    y: Math.round(y),
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "pet-preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  const greeting = behavior.phrases[0] ?? "Hello!";
  const pet: Pet = {
    instanceId: randomUUID(),
    spriteId: id,
    window,
    state: "happy",
    facing: -1,
    x,
    y,
    vx: 0,
    vy: 0,
    targetY: y,
    dragOffset: null,
    lastDragX: x,
    lastDragY: y,
    lastDragTime: Date.now(),
    lastWinX: Math.round(x),
    lastWinY: Math.round(y),
    petRubScore: 0,
    lastPetRubAt: 0,
    reactionUntil: Date.now() + 900,
    reactionId: 1,
    bubbleUntil: Date.now() + 3400,
    bubble: greeting,
    lastRender: "",
    lastNotifyState: "happy",
    directionChangeAt: Date.now() + 3500,
    idleUntil: Date.now() + 600,
    nextChatAt: Date.now() + 10000,
    groundY: floor,
  };

  const contentsId = window.webContents.id;
  pets.set(contentsId, pet);
  window.setMenuBarVisibility(false);
  window.setAlwaysOnTop(true, "screen-saver");
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.on("closed", () => {
    pets.delete(contentsId);
    stopTimerIfEmpty();
    notify();
  });
  window.once("ready-to-show", () => {
    if (window.isDestroyed()) return;
    window.setAlwaysOnTop(true, "screen-saver");
    window.showInactive();
    window.moveTop();
    render(pet, true);
    notify();
  });
  void window.loadURL(
    `spritelab://app/desktop-overlay.html?sprite=${encodeURIComponent(behavior.filename)}`
  );
  ensureTimer();
  notify();
}

export function showPet(id: string) {
  if (!validSprite(id)) throw new Error("Unknown sprite");
  const existing = [...pets.values()].find(p => !p.window.isDestroyed());
  if (existing) {
    if (!existing.window.isVisible() && existing.spriteId === id) {
      existing.window.showInactive();
      render(existing, true);
      notify();
      return petState();
    }
    const existingName = resolveBehavior(existing.spriteId)?.name ?? "a character";
    return {
      ...petState(),
      blocked: true,
      reason: `Another pet (${existingName}) is already there, so you cannot add another one. Remove it first!`,
    };
  }
  createPet(id);
  return petState();
}

export function addPet(id: string) {
  if (!validSprite(id)) throw new Error("Unknown sprite");
  const existing = [...pets.values()].find(p => !p.window.isDestroyed());
  if (existing) {
    const existingName = resolveBehavior(existing.spriteId)?.name ?? "a character";
    return {
      ...petState(),
      blocked: true,
      reason: `Another pet (${existingName}) is already there, so you cannot add another one. Remove it first!`,
    };
  }
  createPet(id);
  return petState();
}

export function replacePet(id: string) {
  if (!validSprite(id)) throw new Error("Unknown sprite");
  const existing = [...pets.values()].find(p => !p.window.isDestroyed());
  if (existing) {
    existing.spriteId = id;
    savePreferences({ lastPetId: id });
    const area = areaFor(existing);
    const dim = sizes[currentSize];
    const floor = Math.max(area.y + SAFE_PAD_TOP, area.y + area.height - dim.height - SAFE_PAD_BOTTOM);
    existing.groundY = Math.min(existing.groundY, floor);
    if (isFlying(id)) {
      const flyY = Math.max(area.y + SAFE_PAD_TOP + 24, area.y + Math.round(area.height * 0.26));
      existing.targetY = flyY;
      existing.vy = -2.5;
    } else {
      existing.y = Math.min(existing.y, floor);
      existing.groundY = existing.y;
    }
    existing.window.showInactive();
    existing.lastRender = "";
    react(existing);
    return petState();
  }
  createPet(id);
  return petState();
}

export function setMuted(value: boolean) {
  muted = Boolean(value);
  savePreferences({ muted });
  for (const pet of pets.values()) render(pet, true);
  notify();
  return petState();
}

export function setVoiceEnabled(value: boolean) {
  voiceEnabled = Boolean(value);
  savePreferences({ voiceEnabled });
  for (const pet of pets.values()) render(pet, true);
  notify();
  return petState();
}

export function sayPet(text?: string) {
  for (const pet of pets.values()) {
    if (sleeping) sleeping = false;
    pet.state = "happy";
    pet.reactionUntil = Date.now() + 950;
    speak(pet, text, 3800);
  }
  notify();
  return petState();
}

export function keepPetsOnTop() {
  for (const pet of pets.values()) {
    if (!pet.window.isDestroyed() && pet.window.isVisible()) {
      pet.window.setAlwaysOnTop(true, "screen-saver");
      pet.window.moveTop();
    }
  }
}

export function hidePet() {
  for (const pet of pets.values()) {
    if (!pet.window.isDestroyed()) pet.window.hide();
  }
  notify();
  return petState();
}

export function clearAllPets() {
  destroyBall();
  for (const pet of [...pets.values()]) closeOne(pet);
  return petState();
}

export function closePet() {
  destroyBall();
  for (const pet of [...pets.values()]) {
    if (!pet.window.isDestroyed()) pet.window.destroy();
  }
  pets.clear();
  stopTimerIfEmpty();
}

export function throwBall() {
  if (pets.size === 0) return petState();
  destroyBall();
  if (sleeping) sleeping = false;

  const first = [...pets.values()][0];
  const area = first ? areaFor(first) : screen.getPrimaryDisplay().workArea;
  const startX = area.x + Math.round(area.width * (0.22 + Math.random() * 0.56));
  const startY = area.y + 80;

  const ballWin = new BrowserWindow({
    width: 48,
    height: 48,
    x: startX,
    y: startY,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: false,
    hasShadow: false,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  ballWin.setIgnoreMouseEvents(true);
  ballWin.setAlwaysOnTop(true, "screen-saver");
  void ballWin.loadURL("spritelab://app/ball-overlay.html");
  ballWin.showInactive();

  activeBall = {
    window: ballWin,
    x: startX,
    y: startY,
    vx: (Math.random() < 0.5 ? -1 : 1) * (4.5 + Math.random() * 3.5),
    vy: -4,
    catches: 0,
    lastCatchAt: 0,
    expiresAt: Date.now() + 14_000,
  };

  for (const pet of pets.values()) {
    speak(pet, "Ooh, a ball! I'll catch it! 🎾", 2200);
  }
  ensureTimer();
  notify();
  return petState();
}

export function setChaseMouse(enabled: boolean) {
  chaseMouse = enabled;
  sleeping = false;
  for (const pet of pets.values()) {
    speak(pet, enabled ? "Following your cursor! 👀" : "Roaming freely again!", 2200);
  }
  notify();
  return petState();
}

export function toggleSleepAll() {
  sleeping = !sleeping;
  for (const pet of pets.values()) {
    if (!sleeping) speak(pet, "Good morning! Ready to play!", 2400);
    else {
      pet.bubble = "";
      pet.bubbleUntil = 0;
      render(pet, true);
    }
  }
  notify();
  return petState();
}

export function triggerReactAll() {
  for (const pet of pets.values()) react(pet);
  return petState();
}

export function feedPetAll() {
  for (const pet of pets.values()) {
    if (sleeping) sleeping = false;
    const snack = PET_SNACKS[pet.spriteId] ?? { icon: "🍪", name: "Snack" };
    const prog = getProgress(pet.spriteId);
    prog.feeds += 1;
    const { leveledUp, level } = grantXp(pet.spriteId, 25, 25);
    pet.state = "happy";
    pet.reactionUntil = Date.now() + 1200;
    if (!isFlying(pet.spriteId)) pet.vy = -11;
    speak(
      pet,
      leveledUp
        ? `🎉 LEVEL ${level}! That ${snack.name} was delicious! ${snack.icon}`
        : `Yum! Loved the ${snack.name}! ${snack.icon} (+25 XP)`,
      3800
    );
  }
  notify();
  return petState();
}

export function startFocusTimer(minutes: number, label = "Focus") {
  const safeMins = Math.max(1, Math.min(120, Math.round(minutes)));
  focusEndsAt = Date.now() + safeMins * 60 * 1000;
  focusLabel = label;
  for (const pet of pets.values()) {
    if (sleeping) sleeping = false;
    speak(pet, `⏱ ${label} timer set for ${safeMins}m! I'll stay quiet and cheer you on.`, 3400);
  }
  notify();
  return petState();
}

export function stopFocusTimer() {
  focusEndsAt = null;
  focusLabel = null;
  for (const pet of pets.values()) {
    speak(pet, "Focus timer stopped! Ready to play!", 2400);
  }
  notify();
  return petState();
}

export function setPetSizeAll(size: PetSize) {
  if (!Object.hasOwn(sizes, size)) throw new Error("Invalid size");
  currentSize = size;
  savePreferences({ size });
  for (const pet of pets.values()) {
    const area = areaFor(pet);
    const next = sizes[size];
    const maxFloor = Math.max(area.y + SAFE_PAD_TOP, area.y + area.height - next.height - SAFE_PAD_BOTTOM);
    pet.groundY = Math.max(area.y + SAFE_PAD_TOP, Math.min(pet.groundY, maxFloor));
    pet.x = Math.max(area.x + SAFE_PAD_X, Math.min(pet.x, area.x + area.width - next.width - SAFE_PAD_X));
    pet.y = Math.max(area.y + SAFE_PAD_TOP, Math.min(pet.y, maxFloor));
    pet.window.setBounds({ ...next, x: Math.round(pet.x), y: Math.round(pet.y) });
  }
  notify();
  return petState();
}
