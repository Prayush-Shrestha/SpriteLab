export interface SpriteLabUser {
  id: string;
  name: string;
  email: string;
  provider: "email" | "google";
  avatar?: string;
  createdAt: string;
}

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

const SESSION_KEY = "spritelab-auth-session";
const ACCOUNTS_KEY = "spritelab-auth-accounts";

function simpleHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function readAccounts(): StoredAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: StoredAccount[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getCurrentUser(): SpriteLabUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SpriteLabUser;
  } catch {
    return null;
  }
}

export function saveSession(user: SpriteLabUser) {
  if (typeof window === "undefined") return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event("spritelab-auth-change"));
}

export function logoutUser() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event("spritelab-auth-change"));
}

export function signUpWithEmail(
  name: string,
  email: string,
  password: string
): { ok: true; user: SpriteLabUser } | { ok: false; error: string } {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (cleanName.length < 2) {
    return { ok: false, error: "Please enter your name (at least 2 characters)." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters." };
  }

  const accounts = readAccounts();
  if (accounts.some(a => a.email === cleanEmail)) {
    return { ok: false, error: "An account with this email already exists. Please log in." };
  }

  const createdAt = new Date().toISOString();
  const id = `usr-${Date.now().toString(36)}`;
  accounts.push({
    id,
    name: cleanName,
    email: cleanEmail,
    passwordHash: simpleHash(password),
    createdAt,
  });
  saveAccounts(accounts);

  const user: SpriteLabUser = {
    id,
    name: cleanName,
    email: cleanEmail,
    provider: "email",
    createdAt,
  };
  saveSession(user);
  return { ok: true, user };
}

export function loginWithEmail(
  email: string,
  password: string
): { ok: true; user: SpriteLabUser } | { ok: false; error: string } {
  const cleanEmail = email.trim().toLowerCase();
  const accounts = readAccounts();
  const match = accounts.find(a => a.email === cleanEmail);

  if (!match || match.passwordHash !== simpleHash(password)) {
    return { ok: false, error: "Incorrect email or password." };
  }

  const user: SpriteLabUser = {
    id: match.id,
    name: match.name,
    email: match.email,
    provider: "email",
    createdAt: match.createdAt,
  };
  saveSession(user);
  return { ok: true, user };
}

export function signInWithGoogleProfile(profile: {
  name: string;
  email: string;
  avatar?: string;
}): SpriteLabUser {
  const cleanEmail = profile.email.trim().toLowerCase();
  const cleanName = profile.name.trim() || cleanEmail.split("@")[0] || "Google User";
  const user: SpriteLabUser = {
    id: `google-${simpleHash(cleanEmail)}`,
    name: cleanName,
    email: cleanEmail,
    provider: "google",
    avatar: profile.avatar,
    createdAt: new Date().toISOString(),
  };
  saveSession(user);
  return user;
}
