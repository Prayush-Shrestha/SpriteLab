import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import type { SpriteBehavior } from "./sprites.js";

export interface CustomPetRecord {
  id: string;
  name: string;
  filename: string;
  movement: SpriteBehavior["movement"];
  accent: string;
  quote: string;
}

export interface AppPreferences {
  autoStart: boolean;
  size: "small" | "medium" | "large";
  muted: boolean;
  voiceEnabled: boolean;
  lastPetId: string | null;
}

const DEFAULT_PREFS: AppPreferences = {
  autoStart: false,
  size: "medium",
  muted: false,
  voiceEnabled: true,
  lastPetId: null,
};

export function customPetsDir(): string {
  const dir = path.join(app.getPath("userData"), "custom-pets");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function customPetsMetaFile(): string {
  return path.join(app.getPath("userData"), "custom-pets.json");
}

function prefsFile(): string {
  return path.join(app.getPath("userData"), "preferences.json");
}

export function loadCustomPets(): CustomPetRecord[] {
  try {
    const file = customPetsMetaFile();
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? (parsed as CustomPetRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomPets(list: CustomPetRecord[]) {
  const file = customPetsMetaFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(list, null, 2), "utf8");
}

export function customPetToBehavior(rec: CustomPetRecord): SpriteBehavior {
  const speedMap: Record<SpriteBehavior["movement"], number> = {
    walk: 3.1,
    hop: 3.3,
    cruise: 4.8,
    fly: 3.8,
    float: 2.5,
  };
  return {
    filename: `custom:${rec.filename}`,
    name: rec.name,
    movement: rec.movement,
    speed: speedMap[rec.movement] ?? 3.1,
    clickAction: rec.movement === "cruise" ? "turbo" : rec.movement === "fly" ? "blast" : "jump",
    accent: rec.accent || "#ff5a36",
    voicePitch: 1.35,
    voiceRate: 1.06,
    particles: ["✦", "♥", "★", "✨"],
    phrases: [
      rec.quote || `Hi! I'm ${rec.name}!`,
      `Hanging out on your desktop!`,
      `Click me anytime to play!`,
      `You're doing awesome today!`,
    ],
  };
}

export function listCustomPetsWithPreviews(): Array<CustomPetRecord & { dataUrl: string }> {
  const dir = customPetsDir();
  const list = loadCustomPets();
  const out: Array<CustomPetRecord & { dataUrl: string }> = [];
  for (const rec of list) {
    const filePath = path.join(dir, rec.filename);
    if (!fs.existsSync(filePath)) continue;
    try {
      const b64 = fs.readFileSync(filePath).toString("base64");
      out.push({ ...rec, dataUrl: `data:image/png;base64,${b64}` });
    } catch {
      // skip unreadable image
    }
  }
  return out;
}

export function addCustomPetFromFile(
  sourcePngPath: string,
  meta: { name: string; movement: SpriteBehavior["movement"]; accent: string; quote: string }
): CustomPetRecord {
  const id = `custom-${Date.now().toString(36)}`;
  const filename = `${id}.png`;
  const dest = path.join(customPetsDir(), filename);
  fs.copyFileSync(sourcePngPath, dest);

  const rec: CustomPetRecord = {
    id,
    name: meta.name.trim().slice(0, 28) || "My Pet",
    filename,
    movement: meta.movement,
    accent: /^#[0-9a-fA-F]{6}$/.test(meta.accent) ? meta.accent : "#ff5a36",
    quote: meta.quote.trim().slice(0, 80) || "Hello from your desktop!",
  };

  const list = loadCustomPets();
  list.push(rec);
  saveCustomPets(list);
  return rec;
}

export function deleteCustomPet(id: string): boolean {
  const list = loadCustomPets();
  const target = list.find(p => p.id === id);
  if (!target) return false;
  saveCustomPets(list.filter(p => p.id !== id));
  try {
    const filePath = path.join(customPetsDir(), target.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore unlink error
  }
  return true;
}

export function loadPreferences(): AppPreferences {
  try {
    const file = prefsFile();
    if (!fs.existsSync(file)) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<AppPreferences>;
    return {
      autoStart: Boolean(parsed.autoStart),
      size:
        parsed.size === "small" || parsed.size === "medium" || parsed.size === "large"
          ? parsed.size
          : "medium",
      muted: Boolean(parsed.muted),
      voiceEnabled: parsed.voiceEnabled !== false,
      lastPetId: typeof parsed.lastPetId === "string" ? parsed.lastPetId : null,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePreferences(patch: Partial<AppPreferences>): AppPreferences {
  const next: AppPreferences = { ...loadPreferences(), ...patch };
  try {
    const file = prefsFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(next, null, 2), "utf8");
  } catch {
    // ignore write error
  }
  return next;
}

export function setWindowsAutoStart(enabled: boolean): AppPreferences {
  try {
    app.setLoginItemSettings({ openAtLogin: enabled });
  } catch {
    // non-fatal in dev mode
  }
  return savePreferences({ autoStart: enabled });
}
