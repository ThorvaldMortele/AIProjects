/**
 * localStorage that never throws. Private browsing, blocked cookies and
 * embedded iframes can all make localStorage fail; then values live in
 * memory for the session and the game keeps working.
 */
const memory = new Map<string, string>();
let cached: Storage | null | undefined;

function store(): Storage | null {
  if (cached !== undefined) return cached;
  try {
    const s = globalThis.localStorage;
    const probe = "__ship_probe__";
    s.setItem(probe, probe);
    s.removeItem(probe);
    cached = s;
  } catch {
    cached = null;
  }
  return cached;
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = store()?.getItem(key) ?? memory.get(key) ?? null;
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  try {
    const s = store();
    if (s) {
      s.setItem(key, raw);
      return;
    }
  } catch {
    // Quota or access error: fall through to memory.
  }
  memory.set(key, raw);
}

/** Test helper: forget everything, including which backend was picked. */
export function resetStorageForTests(): void {
  memory.clear();
  cached = undefined;
}
