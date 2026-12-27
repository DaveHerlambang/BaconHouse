import { File, Paths } from 'expo-file-system';

const STORE_FILENAME = 'baconhouse_kv_v2.json';

let hydrated = false;
const memoryStore = new Map<string, string>();

function getStoreFile(): File | null {
  try {
    return new File(Paths.document, STORE_FILENAME);
  } catch {
    return null;
  }
}

function ensureHydrated(): void {
  if (hydrated) return;
  hydrated = true;
  try {
    const file = getStoreFile();
    if (!file || !file.exists) return;
    const raw = file.textSync();
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') {
          memoryStore.set(k, v);
        }
      }
    }
  } catch {
    // Fallback to in-memory map if disk read fails
  }
}

function flushToDisk(): void {
  try {
    const file = getStoreFile();
    if (!file) return;
    if (!file.exists) {
      file.create({ overwrite: true });
    }
    const obj: Record<string, string> = {};
    for (const [k, v] of memoryStore.entries()) {
      obj[k] = v;
    }
    file.writeSync(JSON.stringify(obj));
  } catch {
    // Ignore transient filesystem write errors
  }
}

export function kvGet(key: string): string | null {
  ensureHydrated();
  return memoryStore.get(key) ?? null;
}

export function kvSet(key: string, value: string): void {
  ensureHydrated();
  memoryStore.set(key, value);
  flushToDisk();
}

export function kvDelete(key: string): void {
  ensureHydrated();
  if (memoryStore.delete(key)) {
    flushToDisk();
  }
}

export const kvAuthStorage = {
  getItem: async (key: string): Promise<string | null> => kvGet(key),
  setItem: async (key: string, value: string): Promise<void> => {
    kvSet(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    kvDelete(key);
  },
};
