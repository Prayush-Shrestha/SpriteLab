import { BrowserWindow, ipcMain, Menu, screen } from "electron";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spriteBehaviors, spriteFiles } from "./sprites.js";

export type PetSize = "small" | "medium" | "large";
type Motion = "idle" | "walk" | "sleep" | "happy" | "boost" | "drag" | "fall";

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
  small: { width: 160, height: 185 },
  medium: { width: 225, height: 250 },
  large: { width: 290, height: 320 },
};

const pets = new Map<number, Pet>();
let currentSize: PetSize = "medium";
let chaseMouse = false;
let sleeping = false;
let muted = false;
let voiceEnabled = true;
let timer: ReturnType<typeof setInterval> | null = null;
let listener: ((state: ReturnType<typeof petState>) => void) | null = null;
let overlayHandlersRegistered = false;

export function petState() {
  const list = [...pets.values()].filter(p => !p.window.isDestroyed());
  const first = list[0];
  return {
    visible: list.some(p => p.window.isVisible()),
    spriteId: first?.spriteId ?? null,
    activeName: first ? (spriteBehaviors[first.spriteId]?.name ?? null) : null,
    count: list.length,
    chaseMouse,
    sleeping,
    muted,
    voiceEnabled,
    size: currentSize,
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

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validSprite(id: string) {
  return Object.hasOwn(spriteFiles, id) && Object.hasOwn(spriteBehaviors, id);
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
  const m = spriteBehaviors[spriteId]?.movement;
  return m === "fly" || m === "float";
}

function realTimeLine(spriteId: string): string {
  const behavior = spriteBehaviors[spriteId];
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
  const behavior = spriteBehaviors[pet.spriteId];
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
  const behavior = spriteBehaviors[pet.spriteId];
  const boostAction = behavior.clickAction === "turbo" || behavior.clickAction === "blast";
  pet.state = boostAction ? "boost" : "happy";
  pet.reactionUntil = Date.now() + (boostAction ? 1150 : 950);

  if (boostAction) {
    pet.vx = pet.facing * behavior.speed * 1.9;
    if (isFlying(pet.spriteId)) pet.vy = -3.8;
  } else if (!isFlying(pet.spriteId)) {
    pet.vy = -10.5; // real-time joyful jump!
  }

  speak(pet, undefined, 3400);
  notify();
}

function closeOne(pet: Pet) {
  if (!pet.window.isDestroyed()) pet.window.close();
}

function contextMenu(pet: Pet) {
  Menu.buildFromTemplate([
    { label: "Play / Talk ✨", click: () => react(pet) },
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

  ipcMain.on("pet:overlay-drag-start", (event, value: unknown) => {
    const pet = senderPet(event);
    if (!pet || !value || typeof value !== "object") return;
    const point = value as { offsetX?: unknown; offsetY?: unknown };
    const bounds = pet.window.getBounds();
    if (
      !finite(point.offsetX) ||
      !finite(point.offsetY) ||
      point.offsetX < 0 ||
      point.offsetY < 0 ||
      point.offsetX > bounds.width ||
      point.offsetY > bounds.height
    ) {
      return;
    }
    pet.dragOffset = { x: point.offsetX, y: point.offsetY };
    pet.lastDragX = pet.x;
    pet.lastDragY = pet.y;
    pet.lastDragTime = Date.now();
    pet.vx = 0;
    pet.vy = 0;
    pet.state = "drag";
    render(pet, true);
    notify();
  });

  ipcMain.on("pet:overlay-drag-move", (event, value: unknown) => {
    const pet = senderPet(event);
    if (!pet?.dragOffset || !value || typeof value !== "object") return;
    const point = value as { screenX?: unknown; screenY?: unknown };
    if (!finite(point.screenX) || !finite(point.screenY)) return;
    const area = screen.getDisplayNearestPoint({
      x: Math.round(point.screenX),
      y: Math.round(point.screenY),
    }).workArea;
    const bounds = pet.window.getBounds();
    const nx = Math.max(area.x, Math.min(area.x + area.width - bounds.width, point.screenX - pet.dragOffset.x));
    const ny = Math.max(area.y, Math.min(area.y + area.height - bounds.height, point.screenY - pet.dragOffset.y));

    const now = Date.now();
    const dt = Math.max(12, now - pet.lastDragTime);
    pet.vx = Math.max(-14, Math.min(14, ((nx - pet.lastDragX) / dt) * 16));
    pet.vy = Math.max(-14, Math.min(14, ((ny - pet.lastDragY) / dt) * 16));
    if (Math.abs(nx - pet.x) > 1.5) pet.facing = nx > pet.x ? 1 : -1;

    pet.x = nx;
    pet.y = ny;
    pet.lastDragX = nx;
    pet.lastDragY = ny;
    pet.lastDragTime = now;
    pet.window.setPosition(Math.round(nx), Math.round(ny), false);
  });

  ipcMain.on("pet:overlay-drag-end", event => {
    const pet = senderPet(event);
    if (!pet?.dragOffset) return;
    pet.dragOffset = null;
    if (isFlying(pet.spriteId)) {
      pet.targetY = pet.y;
      pet.state = "walk";
    } else {
      pet.state = "fall";
    }
    render(pet, true);
    notify();
  });
}

// 60 FPS smooth real-time physics & AI loop
function tick() {
  const now = Date.now();
  const cursor = screen.getCursorScreenPoint();

  for (const pet of pets.values()) {
    if (pet.window.isDestroyed() || !pet.window.isVisible() || pet.dragOffset) continue;

    const area = areaFor(pet);
    const dim = sizes[currentSize];
    const minX = area.x;
    const maxX = Math.max(area.x, area.x + area.width - dim.width);
    const minY = area.y + 8;
    const floor = Math.max(area.y, area.y + area.height - dim.height + 6);
    pet.groundY = floor;

    const behavior = spriteBehaviors[pet.spriteId];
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

    // Spontaneous real-time chatter
    if (!sleeping && now >= pet.nextChatAt && now >= pet.bubbleUntil) {
      speak(pet, undefined, 3400);
    }

    const inReaction = now < pet.reactionUntil;

    if (sleeping) {
      pet.state = "sleep";
      pet.vx *= 0.82;
      if (flying) pet.vy *= 0.85;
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
      if (now < pet.idleUntil) {
        pet.vx *= 0.82;
        if (flying) pet.vy *= 0.88;
        pet.state = "idle";
        // Look toward mouse cursor when nearby!
        if (distCursor < 210 && Math.abs(dxCursor) > 16) {
          pet.facing = dxCursor >= 0 ? 1 : -1;
        }
      } else {
        if (now >= pet.directionChangeAt) {
          if (Math.random() < 0.5) pet.facing = pet.facing === 1 ? -1 : 1;
          pet.directionChangeAt = now + 3200 + Math.random() * 4500;
          pet.idleUntil = now + 700 + Math.random() * 1400;
          if (flying) {
            pet.targetY = minY + 40 + Math.random() * Math.max(80, floor - minY - 140);
          }
        }
        const targetVx = pet.facing * baseSpeed;
        pet.vx += (targetVx - pet.vx) * 0.12;
        pet.state = "walk";

        // Real hopping physics for hoppers!
        if (behavior.movement === "hop" && pet.y >= floor - 1 && pet.vy >= 0 && Math.random() < 0.045) {
          pet.vy = -7.2;
        }
      }
    }

    // Physics integration
    pet.x += pet.vx;

    if (flying) {
      if (!chaseMouse && !inReaction) {
        const dyTarget = pet.targetY - pet.y;
        pet.vy += (Math.max(-2.2, Math.min(2.2, dyTarget * 0.015)) - pet.vy) * 0.08;
      }
      const hoverBob = Math.sin(now / 420) * 0.45;
      pet.y += pet.vy + hoverBob;
      const maxFlyY = Math.max(minY + 40, floor - 35);
      if (pet.y < minY) {
        pet.y = minY;
        pet.vy = Math.abs(pet.vy) * 0.6;
      } else if (pet.y > maxFlyY) {
        pet.y = maxFlyY;
        pet.vy = -Math.abs(pet.vy) * 0.6;
      }
    } else {
      if (pet.y < floor || pet.vy < 0) {
        pet.vy += 0.55; // smooth 60fps gravity
        pet.y += pet.vy;
        if (pet.y >= floor) {
          pet.y = floor;
          if (Math.abs(pet.vy) > 4.2) {
            pet.vy = -pet.vy * 0.28; // elastic landing bounce!
            pet.vx *= 0.72;
          } else {
            pet.vy = 0;
            if (pet.state === "fall") {
              pet.state = "idle";
              pet.idleUntil = now + 450;
            }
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

    pet.window.setPosition(Math.round(pet.x), Math.round(pet.y), false);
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
  if (!validSprite(id)) throw new Error("Unknown sprite");
  registerOverlayHandlers();
  const area = screen.getPrimaryDisplay().workArea;
  const dimensions = sizes[currentSize];
  const flying = isFlying(id);
  const x = Math.max(area.x, area.x + area.width - dimensions.width - 48);
  const floor = Math.max(area.y, area.y + area.height - dimensions.height + 6);
  const y = flying ? Math.max(area.y + 80, floor - 160) : floor;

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

  const behavior = spriteBehaviors[id];
  const greeting = behavior.phrases[0] ?? "Hello!";
  const pet: Pet = {
    instanceId: randomUUID(),
    spriteId: id,
    window,
    state: "happy",
    facing: -1,
    x,
    y,
    vx: -behavior.speed * 0.4,
    vy: flying ? 0 : -8,
    targetY: y,
    dragOffset: null,
    lastDragX: x,
    lastDragY: y,
    lastDragTime: Date.now(),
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
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.on("closed", () => {
    pets.delete(contentsId);
    stopTimerIfEmpty();
    notify();
  });
  void window.loadURL(
    `spritelab://app/desktop-overlay.html?sprite=${encodeURIComponent(spriteFiles[id])}`
  );
  window.showInactive();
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
    const existingName = spriteBehaviors[existing.spriteId]?.name ?? "a character";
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
    const existingName = spriteBehaviors[existing.spriteId]?.name ?? "a character";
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
  for (const pet of pets.values()) render(pet, true);
  notify();
  return petState();
}

export function setVoiceEnabled(value: boolean) {
  voiceEnabled = Boolean(value);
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

export function hidePet() {
  for (const pet of pets.values()) {
    if (!pet.window.isDestroyed()) pet.window.hide();
  }
  notify();
  return petState();
}

export function clearAllPets() {
  for (const pet of [...pets.values()]) closeOne(pet);
  return petState();
}

export function closePet() {
  for (const pet of [...pets.values()]) {
    if (!pet.window.isDestroyed()) pet.window.destroy();
  }
  pets.clear();
  stopTimerIfEmpty();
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

export function setPetSizeAll(size: PetSize) {
  if (!Object.hasOwn(sizes, size)) throw new Error("Invalid size");
  currentSize = size;
  for (const pet of pets.values()) {
    const area = areaFor(pet);
    const next = sizes[size];
    const floor = Math.max(area.y, area.y + area.height - next.height + 6);
    pet.groundY = floor;
    pet.x = Math.max(area.x, Math.min(pet.x, area.x + area.width - next.width));
    if (!isFlying(pet.spriteId)) pet.y = floor;
    pet.window.setBounds({ ...next, x: Math.round(pet.x), y: Math.round(pet.y) });
  }
  notify();
  return petState();
}
