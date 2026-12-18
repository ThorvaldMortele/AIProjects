import { readJson, writeJson } from "./storage";

const KEY = "ship:player";

/**
 * Anonymous player id, created on first visit and kept in localStorage.
 * No account, no personal data; it only lets the API count returning players.
 * Each subdomain has its own storage, so each game gets its own id.
 */
export function playerId(): string {
  const existing = readJson<string | null>(KEY, null);
  if (existing) return existing;
  const id = randomId();
  writeJson(KEY, id);
  return id;
}

function randomId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}
