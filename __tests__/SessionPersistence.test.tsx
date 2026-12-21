import 'react-native';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import {
  AUTH_SESSION_KEY,
  REMEMBER_ME_DURATION_MS,
  loadSession,
  saveSession,
  isJwtExpired,
} from '../src/services/sessionStorage';
import { AuthContextType } from '../src/types';

function makeJwt(expOffsetSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const payload = Buffer.from(JSON.stringify({ sub: 'user@test.com', exp })).toString('base64url');
  return `${header}.${payload}.signature`;
}

const AuthHarness: React.FC<{ onAuth: (auth: AuthContextType) => void }> = ({
  onAuth,
}) => {
  const auth = useAuth();
  onAuth(auth);
  return null;
};

describe('Cross-Platform Session Persistence (Android / iOS / Web)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await AsyncStorage.clear();
    globalThis.fetch = jest.fn(async (url: string) => {
      if (url.includes('/api/auth/login')) {
        return {
          ok: true,
          json: async () => ({
            access_token: makeJwt(3600),
            refresh_token: 'refresh-tok-1',
            user: {
              id: 109,
              displayName: 'Giridharan',
              email: 'giri@greenglobal.com',
              tenant_id: 'tenant-1',
              role: 'user',
              role_id: 7,
              geo_location_ids: '7,26',
              geo_location_country_map: '7:114:THAILAND,26:53:INDIA',
              agent_ids: '11,4',
              location_agent_map: '26:11,7:4',
            },
          }),
        };
      }
      if (url.includes('/api/auth/me')) {
        return {
          ok: true,
          json: async () => ({
            id: '109',
            displayName: 'Giridharan',
            email: 'giri@greenglobal.com',
            tenant_id: 'tenant-1',
            role: 'user',
            role_id: 7,
            geo_location_ids: '7,26',
            geo_location_country_map: '7:114:THAILAND,26:53:INDIA',
            agent_ids: '11,4',
            location_agent_map: '26:11,7:4',
          }),
        };
      }
      if (url.includes('/api/shared/getActiveGeoLocations')) {
        return {
          ok: true,
          json: async () => [
            { Id: 7, GeoLocationName: 'BANGKOK', CountryName: 'THAILAND' },
            { Id: 26, GeoLocationName: 'CHENNAI', CountryName: 'INDIA' },
          ],
        };
      }
      return { ok: true, json: async () => ({}) };
    }) as jest.Mock;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('persists session for 30 days when Remember Me is true and restores on reopen', async () => {
    const authRef1: { current: AuthContextType | null } = { current: null };
    await act(async () => {
      ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef1.current = a; }} />
        </AuthProvider>,
      );
    });

    await act(async () => {
      await authRef1.current!.login('giri@greenglobal.com', 'pass123', true);
    });

    const saved = await loadSession();
    expect(saved).not.toBeNull();
    expect(saved!.rememberMe).toBe(true);
    const duration = saved!.expiresAt - saved!.savedAt;
    expect(duration).toBe(REMEMBER_ME_DURATION_MS);

    // Switch location before closing app
    await act(async () => {
      authRef1.current!.setActiveGeoLocation!(26, {
        id: 26,
        name: 'CHENNAI',
        countryName: 'INDIA',
      });
    });

    // Simulate closing and reopening the app (fresh AuthProvider mount)
    const authRef2: { current: AuthContextType | null } = { current: null };
    await act(async () => {
      ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef2.current = a; }} />
        </AuthProvider>,
      );
    });

    expect(authRef2.current!.isInitializing).toBe(false);
    expect(authRef2.current!.isLoggedIn).toBe(true);
    expect(authRef2.current!.user?.email).toBe('giri@greenglobal.com');
    // Last selected location & agent preserved across reopen!
    expect(authRef2.current!.user?.geoLocationId).toBe(26);
    expect(authRef2.current!.user?.agentId).toBe(11);
  });

  it('does NOT persist session when Remember Me is false', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    await act(async () => {
      ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }} />
        </AuthProvider>,
      );
    });

    await act(async () => {
      await authRef.current!.login('giri@greenglobal.com', 'pass123', false);
    });

    expect(authRef.current!.isLoggedIn).toBe(true);
    expect(await AsyncStorage.getItem(AUTH_SESSION_KEY)).toBeNull();
  });

  it('silently refreshes expired access token using New-Access-Token header', async () => {
    const expiredToken = makeJwt(-300);
    const freshToken = makeJwt(3600);
    expect(isJwtExpired(expiredToken)).toBe(true);
    expect(isJwtExpired(freshToken)).toBe(false);

    const now = Date.now();
    await saveSession({
      user: {
        id: '109',
        name: 'Giridharan',
        email: 'giri@greenglobal.com',
        location: 'CHENNAI',
        branch: 'INDIA',
        tenantId: 'tenant-1',
        geoLocationId: 26,
        geoLocationIds: [7, 26],
        agentId: 11,
        agentIds: [11, 4],
        locationAgentMap: '26:11,7:4',
        token: expiredToken,
      },
      token: expiredToken,
      refreshToken: 'valid-refresh-tok',
      rememberMe: true,
      savedAt: now,
      expiresAt: now + REMEMBER_ME_DURATION_MS,
    });

    globalThis.fetch = jest.fn(async (url: string) => {
      if (url.includes('/api/auth/refresh')) {
        return {
          ok: true,
          headers: {
            get: (name: string) =>
              name.toLowerCase() === 'new-access-token' ? freshToken : null,
          },
          json: async () => ({ message: 'Token refreshed' }),
        };
      }
      if (url.includes('/api/auth/me')) {
        return {
          ok: true,
          json: async () => ({
            id: '109',
            displayName: 'Giridharan',
            email: 'giri@greenglobal.com',
            tenant_id: 'tenant-1',
            geo_location_ids: '7,26',
            agent_ids: '11,4',
            location_agent_map: '26:11,7:4',
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    }) as jest.Mock;

    const authRef: { current: AuthContextType | null } = { current: null };
    await act(async () => {
      ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }} />
        </AuthProvider>,
      );
    });

    expect(authRef.current!.isLoggedIn).toBe(true);
    expect(authRef.current!.token).toBe(freshToken);
    const updated = await loadSession();
    expect(updated?.token).toBe(freshToken);
  });

  it('clears expired (>30 days) session and prompts login again', async () => {
    const past = Date.now() - REMEMBER_ME_DURATION_MS - 1000;
    await saveSession({
      user: {
        id: '109',
        name: 'Giridharan',
        email: 'giri@greenglobal.com',
        location: 'CHENNAI',
        branch: 'INDIA',
      },
      token: makeJwt(3600),
      refreshToken: 'refresh-tok',
      rememberMe: true,
      savedAt: past,
      expiresAt: past + REMEMBER_ME_DURATION_MS,
    });

    const authRef: { current: AuthContextType | null } = { current: null };
    await act(async () => {
      ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }} />
        </AuthProvider>,
      );
    });

    expect(authRef.current!.isLoggedIn).toBe(false);
    expect(await AsyncStorage.getItem(AUTH_SESSION_KEY)).toBeNull();
  });

  it('clears persisted session on logout', async () => {
    const authRef: { current: AuthContextType | null } = { current: null };
    await act(async () => {
      ReactTestRenderer.create(
        <AuthProvider>
          <AuthHarness onAuth={a => { authRef.current = a; }} />
        </AuthProvider>,
      );
    });

    await act(async () => {
      await authRef.current!.login('giri@greenglobal.com', 'pass123', true);
    });
    expect(await loadSession()).not.toBeNull();

    await act(async () => {
      authRef.current!.logout();
    });
    expect(await AsyncStorage.getItem(AUTH_SESSION_KEY)).toBeNull();
    expect(authRef.current!.isLoggedIn).toBe(false);
  });
});
