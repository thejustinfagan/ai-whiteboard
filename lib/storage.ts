/** localStorage helpers that never throw (private mode, quota exceeded, etc.). */
export function loadJSON<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveJSON(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const STORAGE_KEYS = {
  scene: 'ai-whiteboard:scene:v1',
  result: 'ai-whiteboard:result:v1',
  accessCode: 'ai-whiteboard:access-code',
  instructions: 'ai-whiteboard:instructions',
};
