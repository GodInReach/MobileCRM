import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { User, AuthContextType, GeoLocationOption } from '../types';
import {
  loginApi,
  getCurrentUserApi,
  fetchGeoLocationsApi,
  getGeoLocationId,
  getGeoLocationDisplayName,
  resolveCountryFromMap,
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

export function resolveAuthorizedAgentsForLocation(
  locationAgentMap: string | undefined,
  geoLocationId: number | undefined,
  agentIds: number[],
): { agentId: number | undefined; authorizedAgentIds: number[] } {
  if (geoLocationId === undefined) {
    return { agentId: undefined, authorizedAgentIds: [] };
  }

  if (locationAgentMap && locationAgentMap.trim()) {
    const matchedForLocation: number[] = [];
    const seen = new Set<number>();
    const pairs = locationAgentMap.split(',');

    for (const pair of pairs) {
      const [locStr, agStr] = pair.split(':');
      if (parseInt(locStr, 10) !== geoLocationId || !agStr) {
        continue;
      }
      const agentParts = agStr.split(/[|;]/);
      for (const part of agentParts) {
        const parsed = parseInt(part.trim(), 10);
        if (!Number.isNaN(parsed) && !seen.has(parsed)) {
          seen.add(parsed);
          matchedForLocation.push(parsed);
        }
      }
    }

    const authorized =
      agentIds.length > 0
        ? matchedForLocation.filter(id => agentIds.includes(id))
        : matchedForLocation;

    return {
      agentId: authorized.length > 0 ? authorized[0] : undefined,
      authorizedAgentIds: authorized,
    };
  }

  return {
    agentId: agentIds.length > 0 ? agentIds[0] : undefined,
    authorizedAgentIds: [...agentIds],
  };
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
  const userRef = useRef<User | null>(null);
  userRef.current = user;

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
      const { agentId, authorizedAgentIds } = resolveAuthorizedAgentsForLocation(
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
        countryName ||
        (resUser.role ? String(resUser.role).toUpperCase() : 'GREEN GLOBAL');

      // Resolve actual GeoLocation name from backend if tenantId is available
      if (tenantId && geoLocationId !== undefined) {
        try {
          const locations = await fetchGeoLocationsApi(tenantId, authToken);
          const match = locations.find(
            loc => getGeoLocationId(loc) === geoLocationId,
          );
          if (match) {
            locationName = getGeoLocationDisplayName(match, geoLocationId);
            if (match.CountryName) {
              branchName = String(match.CountryName);
            }
          }
        } catch {
          // Non-fatal if geo-location lookup fails during login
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
        authorizedAgentIds,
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

  const setActiveGeoLocation = useCallback(
    (
      newGeoLocationId: number,
      locationOption?: GeoLocationOption | string,
    ): boolean => {
      const current = userRef.current;
      if (!current || !isLoggedIn || Number.isNaN(newGeoLocationId)) {
        return false;
      }

      const allowedIds = current.geoLocationIds || [];
      if (!allowedIds.includes(newGeoLocationId)) {
        return false;
      }

      const { agentId: nextAgentId, authorizedAgentIds } =
        resolveAuthorizedAgentsForLocation(
          current.locationAgentMap,
          newGeoLocationId,
          current.agentIds || [],
        );

      const resolvedCountryFromMap = resolveCountryFromMap(
        current.geoLocationCountryMap,
        newGeoLocationId,
      );
      const optionCountry =
        typeof locationOption === 'object' && locationOption?.countryName
          ? locationOption.countryName
          : undefined;
      const nextCountry = resolvedCountryFromMap || optionCountry;

      const explicitName =
        typeof locationOption === 'string'
          ? locationOption.trim()
          : typeof locationOption === 'object'
          ? locationOption?.name?.trim()
          : undefined;

      const nextLocationName =
        explicitName ||
        nextCountry ||
        `Location #${newGeoLocationId}`;

      const nextUser: User = {
        ...current,
        geoLocationId: newGeoLocationId,
        agentId: nextAgentId,
        authorizedAgentIds,
        location: nextLocationName,
        branch:
          nextCountry ||
          (current.role ? String(current.role).toUpperCase() : current.branch),
      };

      userRef.current = nextUser;
      setUser(nextUser);
      return true;
    },
    [isLoggedIn],
  );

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
