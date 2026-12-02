import React, { createContext, useContext, useState, useCallback } from 'react';
import { User, AuthContextType } from '../types';
import {
  loginApi,
  getCurrentUserApi,
  fetchGeoLocationsApi,
  LoginResponse,
} from '../services/api';

function parseNumericCsv(raw?: unknown): number[] {
  if (typeof raw !== 'string' || !raw.trim()) {
    return [];
  }
  return raw
    .split(',')
    .map(part => parseInt(part.trim(), 10))
    .filter(num => !Number.isNaN(num));
}

function resolveAgentForLocation(
  locationAgentMap: string | undefined,
  geoLocationId: number | undefined,
  agentIds: number[],
): number | undefined {
  if (locationAgentMap && geoLocationId !== undefined) {
    const pairs = locationAgentMap.split(',');
    for (const pair of pairs) {
      const [locStr, agStr] = pair.split(':');
      if (parseInt(locStr, 10) === geoLocationId) {
        const parsed = parseInt(agStr, 10);
        if (!Number.isNaN(parsed)) {
          return parsed;
        }
      }
    }
  }
  return agentIds.length > 0 ? agentIds[0] : undefined;
}

function resolveCountryFromMap(
  countryMap: string | undefined,
  geoLocationId: number | undefined,
): string | undefined {
  if (!countryMap || geoLocationId === undefined) {
    return undefined;
  }
  const entries = countryMap.split(',');
  for (const entry of entries) {
    const parts = entry.split(':');
    if (parseInt(parts[0], 10) === geoLocationId && parts[2]) {
      return parts[2].trim();
    }
  }
  return undefined;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      const msg = 'Email address is required.';
      setError(msg);
      throw new Error(msg);
    }
    if (!password) {
      const msg = 'Password is required.';
      setError(msg);
      throw new Error(msg);
    }

    setIsLoading(true);
    setError(null);

    try {
      const res: LoginResponse = await loginApi(trimmedEmail, password);

      const authToken = (res.access_token || res.token || '') as string;
      const refreshToken = (res.refresh_token || '') as string;
      let resUser: Record<string, unknown> = (res.user as Record<string, unknown>) || {};

      if (authToken) {
        try {
          const profile = await getCurrentUserApi(authToken);
          if (profile && typeof profile === 'object') {
            resUser = { ...resUser, ...profile };
          }
        } catch {
          // Non-fatal if /api/auth/me fails when login succeeded
        }
      }

      const tenantId = (resUser.tenant_id ||
        resUser.tenantId ||
        res.tenant_id ||
        res.tenantId) as string | undefined;

      const geoLocationIds = parseNumericCsv(
        resUser.geo_location_ids || resUser.geoLocationIds,
      );
      const geoLocationId =
        geoLocationIds.length > 0 ? geoLocationIds[0] : undefined;

      const agentIds = parseNumericCsv(
        resUser.agent_ids || resUser.agentIds,
      );
      const locationAgentMap = (resUser.location_agent_map ||
        resUser.locationAgentMap) as string | undefined;
      const agentId = resolveAgentForLocation(
        locationAgentMap,
        geoLocationId,
        agentIds,
      );

      const geoLocationCountryMap = (resUser.geo_location_country_map ||
        resUser.geoLocationCountryMap) as string | undefined;
      const countryName = resolveCountryFromMap(
        geoLocationCountryMap,
        geoLocationId,
      );

      let locationName =
        (resUser.location as string) ||
        countryName ||
        (geoLocationId ? `Location #${geoLocationId}` : 'N/A');
      let branchName =
        (resUser.branch as string) ||
        (resUser.role ? String(resUser.role).toUpperCase() : 'GREEN GLOBAL');

      // Resolve actual GeoLocation name from backend if tenantId is available
      if (tenantId && geoLocationId !== undefined) {
        const locations = await fetchGeoLocationsApi(tenantId, authToken);
        const match = locations.find(
          loc => (loc.Id ?? loc.id) === geoLocationId,
        );
        if (match) {
          locationName = String(
            match.LocationName ||
              match.Name ||
              match.name ||
              match.Description ||
              match.Code ||
              locationName,
          );
          if (match.CountryName) {
            branchName = String(match.CountryName);
          }
        }
      }

      const loggedInUser: User = {
        id: resUser.id !== undefined ? String(resUser.id) : undefined,
        name: String(
          resUser.displayName ||
            resUser.name ||
            resUser.username ||
            res.name ||
            trimmedEmail.split('@')[0] ||
            'User',
        ),
        email: String(resUser.email || res.email || trimmedEmail),
        location: locationName,
        branch: branchName,
        token: authToken,
        refreshToken,
        tenantId,
        geoLocationId,
        geoLocationIds,
        geoLocationCountryMap,
        agentId,
        agentIds,
        locationAgentMap,
        role: resUser.role as string | undefined,
        roleId: (resUser.role_id ?? resUser.roleId ?? res.roleId) as
          | number
          | undefined,
        username: (resUser.username || res.username) as string | undefined,
      };

      setUser(loggedInUser);
      setToken(authToken || null);
      setIsLoggedIn(true);
      setError(null);
      return true;
    } catch (err: any) {
      const message =
        err?.message ||
        'Login failed. Please check your credentials and try again.';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const setActiveGeoLocation = useCallback((newGeoLocationId: number) => {
    setUser(prev => {
      if (!prev) {
        return prev;
      }
      const nextAgentId = resolveAgentForLocation(
        prev.locationAgentMap,
        newGeoLocationId,
        prev.agentIds || [],
      );
      const nextCountry = resolveCountryFromMap(
        prev.geoLocationCountryMap,
        newGeoLocationId,
      );
      return {
        ...prev,
        geoLocationId: newGeoLocationId,
        agentId: nextAgentId,
        location: nextCountry || prev.location,
      };
    });
  }, []);

  const logout = () => {
    setUser(null);
    setToken(null);
    setIsLoggedIn(false);
    setError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoggedIn,
        isLoading,
        error,
        login,
        logout,
        clearError,
        setActiveGeoLocation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
