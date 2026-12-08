export type AuditEventType =
  | "login_success"
  | "login_failed"
  | "account_locked"
  | "signup"
  | "logout"
  | "pet_launched"
  | "pet_replaced"
  | "pet_spoke"
  | "admin_action";

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  type: AuditEventType;
  email: string;
  name?: string;
  provider?: "email" | "google";
  status: "success" | "warning" | "error";
  detail: string;
  petId?: string;
}

const LOGS_KEY = "spritelab-audit-logs-v1";
const MAX_LOGS = 300;

export function getAuditLogs(): AuditLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuditLogEntry[]) : [];
  } catch {
    return [];
  }
}

export function logAuditEvent(
  entry: Omit<AuditLogEntry, "id" | "timestamp">
): AuditLogEntry | null {
  if (typeof window === "undefined") return null;
  const full: AuditLogEntry = {
    id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  const current = getAuditLogs();
  const next = [full, ...current].slice(0, MAX_LOGS);
  try {
    localStorage.setItem(LOGS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("spritelab-analytics-change"));
  } catch {
    // ignore quota errors
  }
  return full;
}

export function clearAuditLogs() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(LOGS_KEY);
  window.dispatchEvent(new Event("spritelab-analytics-change"));
}

export interface AnalyticsSummary {
  totalLogins: number;
  loginsToday: number;
  failedLogins: number;
  lockouts: number;
  petLaunches: number;
  petSpeaks: number;
  dailyLogins: Array<{ label: string; dateKey: string; count: number; failed: number }>;
  topPets: Array<{ petId: string; count: number }>;
}

export function getAnalyticsSummary(): AnalyticsSummary {
  const logs = getAuditLogs();
  const todayKey = new Date().toISOString().slice(0, 10);

  let totalLogins = 0;
  let loginsToday = 0;
  let failedLogins = 0;
  let lockouts = 0;
  let petLaunches = 0;
  let petSpeaks = 0;

  const petCounts = new Map<string, number>();

  // Prepare last 7 days buckets
  const dailyMap = new Map<string, { label: string; dateKey: string; count: number; failed: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString([], { weekday: "short" });
    dailyMap.set(key, { label, dateKey: key, count: 0, failed: 0 });
  }

  for (const log of logs) {
    const dayKey = log.timestamp.slice(0, 10);
    const bucket = dailyMap.get(dayKey);

    if (log.type === "login_success" || log.type === "signup") {
      totalLogins += 1;
      if (dayKey === todayKey) loginsToday += 1;
      if (bucket) bucket.count += 1;
    } else if (log.type === "login_failed") {
      failedLogins += 1;
      if (bucket) bucket.failed += 1;
    } else if (log.type === "account_locked") {
      lockouts += 1;
      if (bucket) bucket.failed += 1;
    } else if (log.type === "pet_launched" || log.type === "pet_replaced") {
      petLaunches += 1;
      if (log.petId) {
        petCounts.set(log.petId, (petCounts.get(log.petId) ?? 0) + 1);
      }
    } else if (log.type === "pet_spoke") {
      petSpeaks += 1;
    }
  }

  const topPets = [...petCounts.entries()]
    .map(([petId, count]) => ({ petId, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    totalLogins,
    loginsToday,
    failedLogins,
    lockouts,
    petLaunches,
    petSpeaks,
    dailyLogins: [...dailyMap.values()],
    topPets,
  };
}
