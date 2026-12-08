import { logAuditEvent } from "./analytics";

export type UserRole = "admin" | "user";
export type UserStatus = "active" | "suspended";

export interface SpriteLabUser {
  id: string;
  name: string;
  email: string;
  provider: "email" | "google";
  role: UserRole;
  avatar?: string;
  createdAt: string;
  sessionToken: string;
  expiresAt: number;
}

export interface ManagedUserRecord {
  id: string;
  name: string;
  email: string;
  provider: "email" | "google";
  role: UserRole;
  status: UserStatus;
  avatar?: string;
  createdAt: string;
  lastLoginAt: string;
  loginCount: number;
  locked?: boolean;
}

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  provider: "email" | "google";
  role: UserRole;
  status: UserStatus;
  avatar?: string;
  saltHex?: string;
  hashHex?: string;
  iterations?: number;
  createdAt: string;
  lastLoginAt: string;
  loginCount: number;
}

interface LockoutRecord {
  failures: number;
  lockedUntil: number;
}

const SESSION_KEY = "spritelab-auth-session-v2";
const ACCOUNTS_KEY = "spritelab-auth-accounts-v2";
const LOCKOUT_KEY = "spritelab-auth-lockouts";
const RECENT_EMAILS_KEY = "spritelab-recent-emails-v1";

export interface RecentEmailEntry {
  email: string;
  name: string;
  provider: "email" | "google";
}

export function getRecentEmails(): RecentEmailEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_EMAILS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentEmailEntry[]) : [];
  } catch {
    return [];
  }
}

function rememberEmail(entry: RecentEmailEntry) {
  if (typeof window === "undefined") return;
  const cleanEmail = entry.email.trim().toLowerCase();
  if (!cleanEmail) return;
  const existing = getRecentEmails().filter(e => e.email !== cleanEmail);
  const next = [{ ...entry, email: cleanEmail }, ...existing].slice(0, 6);
  localStorage.setItem(RECENT_EMAILS_KEY, JSON.stringify(next));
}

export function forgetRecentEmail(email: string) {
  if (typeof window === "undefined") return;
  const clean = email.trim().toLowerCase();
  const next = getRecentEmails().filter(e => e.email !== clean);
  localStorage.setItem(RECENT_EMAILS_KEY, JSON.stringify(next));
}

const PBKDF2_ITERATIONS = 120_000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;
const SESSION_SHORT_MS = 24 * 60 * 60 * 1000;
const SESSION_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomHex(byteLength: number): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function derivePasswordHash(
  password: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const saltBytes = hexToBytes(saltHex);
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
  hasMinLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const hasMinLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  let pts = 0;
  if (hasMinLength) pts += 1;
  if (hasUpper && hasLower) pts += 1;
  if (hasNumber) pts += 1;
  if (hasSymbol || password.length >= 12) pts += 1;

  if (!password.length) {
    return { score: 0, label: "Too short", hasMinLength, hasUpper, hasLower, hasNumber, hasSymbol };
  }
  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrength["label"]> = {
    0: "Too short",
    1: "Weak",
    2: "Fair",
    3: "Good",
    4: "Strong",
  };
  const score = Math.min(4, pts) as 0 | 1 | 2 | 3 | 4;
  return { score, label: labels[score], hasMinLength, hasUpper, hasLower, hasNumber, hasSymbol };
}

function readAccounts(): StoredAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((a, idx) => ({
      ...a,
      provider: a.provider ?? "email",
      role: a.role ?? (idx === 0 ? "admin" : "user"),
      status: a.status ?? "active",
      lastLoginAt: a.lastLoginAt ?? a.createdAt ?? new Date().toISOString(),
      loginCount: typeof a.loginCount === "number" ? a.loginCount : 1,
    }));
  } catch {
    return [];
  }
}

function saveAccounts(accounts: StoredAccount[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  window.dispatchEvent(new Event("spritelab-auth-change"));
}

function readLockouts(): Record<string, LockoutRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LockoutRecord>) : {};
  } catch {
    return {};
  }
}

function saveLockouts(map: Record<string, LockoutRecord>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LOCKOUT_KEY, JSON.stringify(map));
  window.dispatchEvent(new Event("spritelab-auth-change"));
}

function syncElectronAuth(user: SpriteLabUser | null) {
  if (typeof window === "undefined") return;
  if (user) {
    void window.spriteLab?.setAuthSession?.(user.sessionToken).catch(() => {});
  } else {
    void window.spriteLab?.clearAuthSession?.().catch(() => {});
  }
}

export function getCurrentUser(): SpriteLabUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw) as SpriteLabUser;
    if (!user.sessionToken || !user.expiresAt || Date.now() > user.expiresAt) {
      localStorage.removeItem(SESSION_KEY);
      syncElectronAuth(null);
      return null;
    }

    // Check if account was suspended or role changed by an admin
    const acct = readAccounts().find(a => a.email === user.email);
    if (acct?.status === "suspended") {
      localStorage.removeItem(SESSION_KEY);
      syncElectronAuth(null);
      return null;
    }
    const hydrated: SpriteLabUser = {
      ...user,
      role: acct?.role ?? user.role ?? "admin",
    };
    syncElectronAuth(hydrated);
    return hydrated;
  } catch {
    return null;
  }
}

export function saveSession(user: SpriteLabUser) {
  if (typeof window === "undefined") return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  rememberEmail({ email: user.email, name: user.name, provider: user.provider });
  syncElectronAuth(user);
  window.dispatchEvent(new Event("spritelab-auth-change"));
}

export function logoutUser() {
  if (typeof window === "undefined") return;
  const current = getCurrentUser();
  if (current) {
    logAuditEvent({
      type: "logout",
      email: current.email,
      name: current.name,
      provider: current.provider,
      status: "success",
      detail: "Signed out of SpriteLab",
    });
  }
  localStorage.removeItem(SESSION_KEY);
  syncElectronAuth(null);
  window.dispatchEvent(new Event("spritelab-auth-change"));
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string,
  confirmPassword: string
): Promise<{ ok: true; user: SpriteLabUser } | { ok: false; error: string }> {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (cleanName.length < 2) {
    return { ok: false, error: "Please enter your full name (at least 2 characters)." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const strength = evaluatePasswordStrength(password);
  if (!strength.hasMinLength || !strength.hasUpper || !strength.hasLower || !strength.hasNumber) {
    return {
      ok: false,
      error: "Password must be 8+ characters with uppercase, lowercase, and a number.",
    };
  }
  if (password !== confirmPassword) {
    return { ok: false, error: "Passwords do not match." };
  }

  const accounts = readAccounts();
  if (accounts.some(a => a.email === cleanEmail)) {
    return { ok: false, error: "An account with this email already exists. Please log in." };
  }

  const saltHex = randomHex(16);
  const hashHex = await derivePasswordHash(password, saltHex, PBKDF2_ITERATIONS);
  const nowIso = new Date().toISOString();
  const id = `usr-${randomHex(6)}`;
  // First registered account automatically becomes Admin
  const role: UserRole = accounts.length === 0 ? "admin" : "user";

  accounts.push({
    id,
    name: cleanName,
    email: cleanEmail,
    provider: "email",
    role,
    status: "active",
    saltHex,
    hashHex,
    iterations: PBKDF2_ITERATIONS,
    createdAt: nowIso,
    lastLoginAt: nowIso,
    loginCount: 1,
  });
  saveAccounts(accounts);

  const user: SpriteLabUser = {
    id,
    name: cleanName,
    email: cleanEmail,
    provider: "email",
    role,
    createdAt: nowIso,
    sessionToken: randomHex(32),
    expiresAt: Date.now() + SESSION_REMEMBER_MS,
  };
  saveSession(user);

  logAuditEvent({
    type: "signup",
    email: cleanEmail,
    name: cleanName,
    provider: "email",
    status: "success",
    detail: `New ${role} account registered via Email`,
  });

  return { ok: true, user };
}

export async function loginWithEmail(
  email: string,
  password: string,
  rememberMe = true
): Promise<{ ok: true; user: SpriteLabUser } | { ok: false; error: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const lockouts = readLockouts();
  const lock = lockouts[cleanEmail];
  if (lock && Date.now() < lock.lockedUntil) {
    const secs = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
    return {
      ok: false,
      error: `Too many failed attempts. Try again in ${secs}s.`,
    };
  }

  const accounts = readAccounts();
  const match = accounts.find(a => a.email === cleanEmail);

  if (match?.status === "suspended") {
    logAuditEvent({
      type: "login_failed",
      email: cleanEmail,
      name: match.name,
      provider: "email",
      status: "error",
      detail: "Blocked login attempt on suspended account",
    });
    return { ok: false, error: "This account has been suspended by an administrator." };
  }

  let valid = false;
  if (match && match.saltHex && match.hashHex) {
    const candidateHash = await derivePasswordHash(
      password,
      match.saltHex,
      match.iterations ?? PBKDF2_ITERATIONS
    );
    valid = constantTimeEqual(candidateHash, match.hashHex);
  } else {
    await derivePasswordHash(password, "00112233445566778899aabbccddeeff", 40_000);
  }

  if (!match || !valid) {
    const failures = (lock?.failures ?? 0) + 1;
    if (failures >= MAX_FAILED_ATTEMPTS) {
      lockouts[cleanEmail] = { failures: 0, lockedUntil: Date.now() + LOCKOUT_MS };
      saveLockouts(lockouts);
      logAuditEvent({
        type: "account_locked",
        email: cleanEmail,
        provider: "email",
        status: "error",
        detail: "Account locked for 60s after 5 failed password attempts",
      });
      return {
        ok: false,
        error: "Too many failed attempts. Account temporarily locked for 60 seconds.",
      };
    }
    lockouts[cleanEmail] = { failures, lockedUntil: 0 };
    saveLockouts(lockouts);
    logAuditEvent({
      type: "login_failed",
      email: cleanEmail,
      provider: "email",
      status: "warning",
      detail: `Failed password attempt (${failures}/${MAX_FAILED_ATTEMPTS})`,
    });
    const remaining = MAX_FAILED_ATTEMPTS - failures;
    return {
      ok: false,
      error: `Incorrect email or password (${remaining} attempt${remaining === 1 ? "" : "s"} left).`,
    };
  }

  if (lockouts[cleanEmail]) {
    delete lockouts[cleanEmail];
    saveLockouts(lockouts);
  }

  match.lastLoginAt = new Date().toISOString();
  match.loginCount += 1;
  saveAccounts(accounts);

  const user: SpriteLabUser = {
    id: match.id,
    name: match.name,
    email: match.email,
    provider: "email",
    role: match.role,
    createdAt: match.createdAt,
    sessionToken: randomHex(32),
    expiresAt: Date.now() + (rememberMe ? SESSION_REMEMBER_MS : SESSION_SHORT_MS),
  };
  saveSession(user);

  logAuditEvent({
    type: "login_success",
    email: match.email,
    name: match.name,
    provider: "email",
    status: "success",
    detail: `Logged in via Email (${rememberMe ? "7d session" : "24h session"})`,
  });

  return { ok: true, user };
}

export function signInWithGoogleProfile(profile: {
  name: string;
  email: string;
  avatar?: string;
}): { ok: true; user: SpriteLabUser } | { ok: false; error: string } {
  const cleanEmail = profile.email.trim().toLowerCase();
  const cleanName = profile.name.trim() || cleanEmail.split("@")[0] || "Google User";
  const nowIso = new Date().toISOString();

  const accounts = readAccounts();
  let existing = accounts.find(a => a.email === cleanEmail);

  if (existing?.status === "suspended") {
    logAuditEvent({
      type: "login_failed",
      email: cleanEmail,
      name: cleanName,
      provider: "google",
      status: "error",
      detail: "Blocked Google login on suspended account",
    });
    return { ok: false, error: "This account has been suspended by an administrator." };
  }

  if (existing) {
    existing.name = cleanName;
    existing.avatar = profile.avatar ?? existing.avatar;
    existing.lastLoginAt = nowIso;
    existing.loginCount += 1;
  } else {
    const role: UserRole = accounts.length === 0 ? "admin" : "user";
    existing = {
      id: `google-${randomHex(6)}`,
      name: cleanName,
      email: cleanEmail,
      provider: "google",
      role,
      status: "active",
      avatar: profile.avatar,
      createdAt: nowIso,
      lastLoginAt: nowIso,
      loginCount: 1,
    };
    accounts.push(existing);
  }
  saveAccounts(accounts);

  const user: SpriteLabUser = {
    id: existing.id,
    name: existing.name,
    email: existing.email,
    provider: "google",
    role: existing.role,
    avatar: existing.avatar,
    createdAt: existing.createdAt,
    sessionToken: randomHex(32),
    expiresAt: Date.now() + SESSION_REMEMBER_MS,
  };
  saveSession(user);

  logAuditEvent({
    type: "login_success",
    email: user.email,
    name: user.name,
    provider: "google",
    status: "success",
    detail: "Signed in with Google OAuth",
  });

  return { ok: true, user };
}

// ==================== ADMIN USER MANAGEMENT ====================

export function listAllUsers(): ManagedUserRecord[] {
  const lockouts = readLockouts();
  const now = Date.now();
  return readAccounts().map(a => ({
    id: a.id,
    name: a.name,
    email: a.email,
    provider: a.provider,
    role: a.role,
    status: a.status,
    avatar: a.avatar,
    createdAt: a.createdAt,
    lastLoginAt: a.lastLoginAt,
    loginCount: a.loginCount,
    locked: Boolean(lockouts[a.email] && lockouts[a.email].lockedUntil > now),
  }));
}

export function setUserRole(userId: string, role: UserRole) {
  const accounts = readAccounts();
  const target = accounts.find(a => a.id === userId);
  if (!target) return;
  target.role = role;
  saveAccounts(accounts);
  logAuditEvent({
    type: "admin_action",
    email: target.email,
    name: target.name,
    status: "success",
    detail: `Admin changed role to ${role}`,
  });
}

export function setUserStatus(userId: string, status: UserStatus) {
  const accounts = readAccounts();
  const target = accounts.find(a => a.id === userId);
  if (!target) return;
  target.status = status;
  saveAccounts(accounts);
  logAuditEvent({
    type: "admin_action",
    email: target.email,
    name: target.name,
    status: status === "suspended" ? "warning" : "success",
    detail: `Admin set account status to ${status}`,
  });
}

export function unlockUserEmail(email: string) {
  const lockouts = readLockouts();
  delete lockouts[email.toLowerCase()];
  saveLockouts(lockouts);
  logAuditEvent({
    type: "admin_action",
    email,
    status: "success",
    detail: "Admin unlocked rate-limited account",
  });
}

export function deleteUserAccount(userId: string) {
  const accounts = readAccounts();
  const target = accounts.find(a => a.id === userId);
  if (!target) return;
  saveAccounts(accounts.filter(a => a.id !== userId));
  logAuditEvent({
    type: "admin_action",
    email: target.email,
    name: target.name,
    status: "warning",
    detail: "Admin deleted user account",
  });
}
