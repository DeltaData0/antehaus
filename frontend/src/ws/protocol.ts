export interface WSEnvelope<T = Record<string, unknown>> {
  type: string;
  payload: T;
  ts: number;
  seq?: number;
}

export const SESSION_STORAGE_KEY = 'antehaus_session';

export function loadStoredSession(): {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  displayName: string;
} | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.roomCode && parsed?.sessionToken && parsed?.playerId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  displayName: string;
}): void {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota issues
  }
}

export function clearStoredSession(): void {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

