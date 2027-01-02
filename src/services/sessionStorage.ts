import AsyncStorage from '@react-native-async-storage/async-storage';
import { ENV } from '../config/env';
import { User } from '../types';

export const AUTH_SESSION_KEY = '@mobilecrm/auth_session_v1';
export const REMEMBER_ME_DURATION_MS =
  ENV.REMEMBER_ME_DAYS * 24 * 60 * 60 * 1000;

export interface StoredSession {
  user: User;
  token: string;
  refreshToken: string;
  rememberMe: boolean;
  savedAt: number;
  expiresAt: number;
}

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(
    normalized.length + ((4 - (normalized.length % 4)) % 4),
    '=',
  );

  let output = '';
  for (let i = 0; i < padded.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(padded[i]);
    const c2 = BASE64_CHARS.indexOf(padded[i + 1]);
    const c3 = padded[i + 2] === '=' ? -1 : BASE64_CHARS.indexOf(padded[i + 2]);
    const c4 = padded[i + 3] === '=' ? -1 : BASE64_CHARS.indexOf(padded[i + 3]);

    if (c1 < 0 || c2 < 0) {
      break;
    }

    // eslint-disable-next-line no-bitwise
    const b1 = (c1 << 2) | (c2 >> 4);
    output += String.fromCharCode(b1);

    if (c3 >= 0) {
      // eslint-disable-next-line no-bitwise
      const b2 = ((c2 & 15) << 4) | (c3 >> 2);
      output += String.fromCharCode(b2);
    }

    if (c4 >= 0) {
      // eslint-disable-next-line no-bitwise
      const b3 = ((c3 & 3) << 6) | c4;
      output += String.fromCharCode(b3);
    }
  }
  return output;
}

/**
 * Checks whether a JWT access token is expired (with optional safety buffer).
 * Returns false for non-JWT / opaque tokens so the backend can validate them.
 */
export function isJwtExpired(
  token: string,
  bufferSeconds: number = 60,
): boolean {
  if (!token) {
    return true;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }
  try {
    const payloadStr = decodeBase64Url(parts[1]);
    const payload = JSON.parse(payloadStr) as { exp?: number };
    if (typeof payload.exp !== 'number') {
      return false;
    }
    const nowSeconds = Math.floor(Date.now() / 1000);
    return payload.exp <= nowSeconds + bufferSeconds;
  } catch {
    return false;
  }
}

export async function saveSession(session: StoredSession): Promise<void> {
  try {
    await AsyncStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Non-fatal: storage failures should not break active login
  }
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    const raw = await AsyncStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      !parsed ||
      !parsed.user ||
      typeof parsed.token !== 'string' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      await AsyncStorage.removeItem(AUTH_SESSION_KEY);
      return null;
    }
    if (Date.now() > parsed.expiresAt) {
      await AsyncStorage.removeItem(AUTH_SESSION_KEY);
      return null;
    }
    return {
      user: parsed.user,
      token: parsed.token,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : '',
      rememberMe: Boolean(parsed.rememberMe),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      expiresAt: parsed.expiresAt,
    };
  } catch {
    try {
      await AsyncStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export async function updateStoredSession(
  patch: Partial<Pick<StoredSession, 'user' | 'token' | 'refreshToken'>>,
): Promise<void> {
  try {
    const existing = await loadSession();
    if (!existing) {
      return;
    }
    const updated: StoredSession = {
      ...existing,
      ...patch,
      expiresAt: existing.expiresAt,
      savedAt: existing.savedAt,
      rememberMe: existing.rememberMe,
    };
    await AsyncStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(updated));
  } catch {
    // Non-fatal
  }
}

export async function clearSession(): Promise<void> {
  try {
    await AsyncStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // Non-fatal
  }
}
