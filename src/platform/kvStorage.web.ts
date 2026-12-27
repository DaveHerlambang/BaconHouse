export function kvGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

export function kvSet(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore quota / private mode errors
  }
}

export function kvDelete(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore errors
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
