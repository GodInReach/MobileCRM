import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
} from 'react';
import { ENV } from '../config/env';
import {
  User,
  AuthContextType,
  GeoLocationOption,
  AgentOption,
  FeatureRoleAccessItem,
  ActiveAgentItem,
} from '../types';
import {
  loginApi,
  getCurrentUserApi,
  refreshTokenApi,
  fetchGeoLocationsApi,
  updatePresenceLocationApi,
  recordPresenceActivityApi,
  fetchFeatureRoleAccessApi,
  fetchActiveAgentsApi,
  getGeoLocationId,
  getGeoLocationDisplayName,
  resolveCountryFromMap,
  LoginResponse,
} from '../services/api';
import {
  REMEMBER_ME_DURATION_MS,
  saveSession,
  loadSession,
  updateStoredSession,
  clearSession,
  isJwtExpired,
} from '../services/sessionStorage';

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

function isAuthRejectedError(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  return status === 401 || status === 403;
}

export function getAgentDisplayFields(
  agentId: number | undefined,
  agents: ActiveAgentItem[],
): { agentName?: string; agentCode?: string } {
  if (agentId === undefined || !Array.isArray(agents) || agents.length === 0) {
    return {};
  }
  const match = agents.find(item => item.Id === agentId);
  if (!match) {
    return {};
  }
  const name =
    typeof match.Description === 'string' && match.Description.trim()
      ? match.Description.trim()
      : typeof match.Code === 'string' && match.Code.trim()
      ? match.Code.trim()
      : undefined;
  const code =
    typeof match.Code === 'string' && match.Code.trim()
      ? match.Code.trim()
      : undefined;
  return { agentName: name, agentCode: code };
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [featureRoleAccess, setFeatureRoleAccess] = useState<
    FeatureRoleAccessItem[]
  >([]);
  const [activeAgents, setActiveAgents] = useState<ActiveAgentItem[]>([]);
  const userRef = useRef<User | null>(null);
  const tokenRef = useRef<string | null>(null);
  const activeAgentsRef = useRef<ActiveAgentItem[]>([]);
  const syncRequestIdRef = useRef(0);
  userRef.current = user;
  tokenRef.current = token;
  activeAgentsRef.current = activeAgents;

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const syncLocationContext = useCallback(
    async (params: {
      userId?: string;
      tenantId?: string;
      geoLocationId?: number;
      authToken?: string | null;
      updatePresence: boolean;
    }) => {
      const { userId, tenantId, geoLocationId, authToken, updatePresence } =
        params;
      if (!tenantId || geoLocationId === undefined) {
        return;
      }

      const currentSyncId = ++syncRequestIdRef.current;

      const presenceTask =
        updatePresence && userId
          ? updatePresenceLocationApi({
              userId,
              tenantId,
              geoLocationId,
              token: authToken,
            })
              .then(() => recordPresenceActivityApi({ token: authToken }))
              .catch(() => {
                // Non-fatal: presence updates should not block location switching
              })
          : recordPresenceActivityApi({ token: authToken }).catch(() => {
              // Non-fatal heartbeat
            });

      const featureTask = fetchFeatureRoleAccessApi({
        geoLocationId,
        tenantId,
        userId,
        token: authToken,
      })
        .then(items => {
          if (syncRequestIdRef.current === currentSyncId) {
            setFeatureRoleAccess(items);
          }
        })
        .catch(() => {
          // Non-fatal: keep previous feature flags if refresh fails
        });

      const agentsTask = fetchActiveAgentsApi({
        tenantId,
        token: authToken,
      })
        .then(items => {
          if (syncRequestIdRef.current !== currentSyncId) {
            return;
          }
          activeAgentsRef.current = items;
          setActiveAgents(items);

          // Backfill human-readable agentName / agentCode on the active user
          const current = userRef.current;
          if (current && current.agentId !== undefined) {
            const { agentName, agentCode } = getAgentDisplayFields(
              current.agentId,
              items,
            );
            if (
              (agentName && agentName !== current.agentName) ||
              (agentCode && agentCode !== current.agentCode)
            ) {
              const enriched: User = {
                ...current,
                agentName: agentName ?? current.agentName,
                agentCode: agentCode ?? current.agentCode,
              };
              userRef.current = enriched;
              setUser(enriched);
              updateStoredSession({ user: enriched });
            }
          }
        })
        .catch(() => {
          // Non-fatal: keep previous agent list if refresh fails
        });

      await Promise.all([presenceTask, featureTask, agentsTask]);
    },
    [],
  );

  // Restore persisted session on app start (Android, iOS, and Web)
  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const stored = await loadSession();
        if (!stored || !stored.token || !stored.user) {
          return;
        }

        let activeToken = stored.token;
        let restoredUser: User = stored.user;
        let verifiedWithServer = false;

        const tryRefresh = async (): Promise<boolean> => {
          if (!stored.refreshToken) {
            await clearSession();
            return false;
          }
          try {
            const refreshed = await refreshTokenApi(stored.refreshToken);
            const newToken = refreshed.access_token || refreshed.token;
            if (!newToken) {
              await clearSession();
              return false;
            }
            activeToken = newToken;
            restoredUser = { ...restoredUser, token: newToken };
            await updateStoredSession({
              token: newToken,
              user: restoredUser,
              refreshToken: refreshed.refresh_token || stored.refreshToken,
            });
            try {
              const profile = await getCurrentUserApi(newToken);
              if (profile && typeof profile === 'object') {
                const updatedGeoIds = parseNumericCsv(
                  profile.geo_location_ids || profile.geoLocationIds,
                );
                const keepGeoId =
                  restoredUser.geoLocationId !== undefined &&
                  (updatedGeoIds.length === 0 ||
                    updatedGeoIds.includes(restoredUser.geoLocationId))
                    ? restoredUser.geoLocationId
                    : updatedGeoIds[0];
                const updatedAgentIds = parseNumericCsv(
                  profile.agent_ids || profile.agentIds,
                );
                const updatedMap = (profile.location_agent_map ||
                  profile.locationAgentMap ||
                  restoredUser.locationAgentMap) as string | undefined;
                const { agentId, authorizedAgentIds } =
                  resolveAuthorizedAgentsForLocation(
                    updatedMap,
                    keepGeoId,
                    updatedAgentIds.length > 0
                      ? updatedAgentIds
                      : restoredUser.agentIds || [],
                  );
                restoredUser = {
                  ...restoredUser,
                  id:
                    profile.id !== undefined
                      ? String(profile.id)
                      : restoredUser.id,
                  name: String(
                    profile.displayName || profile.name || restoredUser.name,
                  ),
                  email: String(profile.email || restoredUser.email),
                  tenantId: String(
                    profile.tenant_id ||
                      profile.tenantId ||
                      restoredUser.tenantId ||
                      '',
                  ) || undefined,
                  geoLocationIds:
                    updatedGeoIds.length > 0
                      ? updatedGeoIds
                      : restoredUser.geoLocationIds,
                  geoLocationId: keepGeoId,
                  geoLocationCountryMap: (profile.geo_location_country_map ||
                    profile.geoLocationCountryMap ||
                    restoredUser.geoLocationCountryMap) as string | undefined,
                  agentIds:
                    updatedAgentIds.length > 0
                      ? updatedAgentIds
                      : restoredUser.agentIds,
                  agentId,
                  authorizedAgentIds,
                  locationAgentMap: updatedMap,
                  role: (profile.role as string) || restoredUser.role,
                  roleId:
                    (profile.role_id as number | undefined) ??
                    (profile.roleId as number | undefined) ??
                    restoredUser.roleId,
                };
                await updateStoredSession({ user: restoredUser });
              }
            } catch {
              // Non-fatal: refreshed access token is already valid
            }
            verifiedWithServer = true;
            return true;
          } catch (refreshErr) {
            if (isAuthRejectedError(refreshErr)) {
              await clearSession();
              return false;
            }
            // Temporary network/server error — keep cached session while within 30 days
            return true;
          }
        };

        if (isJwtExpired(activeToken)) {
          const ok = await tryRefresh();
          if (!ok) {
            return;
          }
        } else {
          try {
            const profile = await getCurrentUserApi(activeToken);
            if (profile && typeof profile === 'object') {
              const updatedGeoIds = parseNumericCsv(
                profile.geo_location_ids || profile.geoLocationIds,
              );
              const keepGeoId =
                restoredUser.geoLocationId !== undefined &&
                (updatedGeoIds.length === 0 ||
                  updatedGeoIds.includes(restoredUser.geoLocationId))
                  ? restoredUser.geoLocationId
                  : updatedGeoIds[0];
              const updatedAgentIds = parseNumericCsv(
                profile.agent_ids || profile.agentIds,
              );
              const updatedMap = (profile.location_agent_map ||
                profile.locationAgentMap ||
                restoredUser.locationAgentMap) as string | undefined;
              const { agentId, authorizedAgentIds } =
                resolveAuthorizedAgentsForLocation(
                  updatedMap,
                  keepGeoId,
                  updatedAgentIds.length > 0
                    ? updatedAgentIds
                    : restoredUser.agentIds || [],
                );
              restoredUser = {
                ...restoredUser,
                id:
                  profile.id !== undefined
                    ? String(profile.id)
                    : restoredUser.id,
                name: String(
                  profile.displayName || profile.name || restoredUser.name,
                ),
                email: String(profile.email || restoredUser.email),
                tenantId: String(
                  profile.tenant_id ||
                    profile.tenantId ||
                    restoredUser.tenantId ||
                    '',
                ) || undefined,
                geoLocationIds:
                  updatedGeoIds.length > 0
                    ? updatedGeoIds
                    : restoredUser.geoLocationIds,
                geoLocationId: keepGeoId,
                geoLocationCountryMap: (profile.geo_location_country_map ||
                  profile.geoLocationCountryMap ||
                  restoredUser.geoLocationCountryMap) as string | undefined,
                agentIds:
                  updatedAgentIds.length > 0
                    ? updatedAgentIds
                    : restoredUser.agentIds,
                agentId,
                authorizedAgentIds,
                locationAgentMap: updatedMap,
                role: (profile.role as string) || restoredUser.role,
                roleId:
                  (profile.role_id as number | undefined) ??
                  (profile.roleId as number | undefined) ??
                  restoredUser.roleId,
                token: activeToken,
              };
              await updateStoredSession({ user: restoredUser });
            }
            verifiedWithServer = true;
          } catch (meErr) {
            if (isAuthRejectedError(meErr)) {
              const ok = await tryRefresh();
              if (!ok) {
                return;
              }
            }
            // Otherwise offline/5xx — keep cached session while within 30 days
          }
        }

        if (!isMounted) {
          return;
        }

        userRef.current = restoredUser;
        tokenRef.current = activeToken;
        setUser(restoredUser);
        setToken(activeToken);
        setIsLoggedIn(true);

        if (verifiedWithServer) {
          syncLocationContext({
            userId: restoredUser.id,
            tenantId: restoredUser.tenantId,
            geoLocationId: restoredUser.geoLocationId,
            authToken: activeToken,
            updatePresence: false,
          });
        }
      } finally {
        if (isMounted) {
          setIsInitializing(false);
        }
      }
    };

    restoreSession();
    return () => {
      isMounted = false;
    };
  }, [syncLocationContext]);

  const login = async (
    email: string,
    password: string,
    rememberMe: boolean = true,
  ): Promise<boolean> => {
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
      let resUser: Record<string, unknown> =
        (res.user as Record<string, unknown>) || {};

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
        (resUser.role ? String(resUser.role).toUpperCase() : ENV.APP_NAME);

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

      if (rememberMe && authToken) {
        const now = Date.now();
        await saveSession({
          user: loggedInUser,
          token: authToken,
          refreshToken,
          rememberMe: true,
          savedAt: now,
          expiresAt: now + REMEMBER_ME_DURATION_MS,
        });
      } else {
        await clearSession();
      }

      setUser(loggedInUser);
      setToken(authToken || null);
      userRef.current = loggedInUser;
      tokenRef.current = authToken || null;
      setIsLoggedIn(true);
      setError(null);

      // Sync feature-role access, active agents, and presence activity (non-blocking)
      syncLocationContext({
        userId: loggedInUser.id,
        tenantId: loggedInUser.tenantId,
        geoLocationId: loggedInUser.geoLocationId,
        authToken: authToken || null,
        updatePresence: false,
      });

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
      agentOption?: AgentOption,
    ): boolean => {
      const current = userRef.current;
      if (!current || !isLoggedIn || Number.isNaN(newGeoLocationId)) {
        return false;
      }

      const allowedIds = current.geoLocationIds || [];
      if (!allowedIds.includes(newGeoLocationId)) {
        return false;
      }

      const { agentId: defaultAgentId, authorizedAgentIds } =
        resolveAuthorizedAgentsForLocation(
          current.locationAgentMap,
          newGeoLocationId,
          current.agentIds || [],
        );

      let nextAgentId = defaultAgentId;
      if (agentOption) {
        if (!authorizedAgentIds.includes(agentOption.id)) {
          return false;
        }
        nextAgentId = agentOption.id;
      }

      const lookupFields = getAgentDisplayFields(
        nextAgentId,
        activeAgentsRef.current,
      );
      const nextAgentName = agentOption?.name?.trim() || lookupFields.agentName;
      const nextAgentCode = agentOption?.code?.trim() || lookupFields.agentCode;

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
        agentName: nextAgentName,
        agentCode: nextAgentCode,
        authorizedAgentIds,
        location: nextLocationName,
        branch:
          nextCountry ||
          (current.role ? String(current.role).toUpperCase() : current.branch),
      };

      userRef.current = nextUser;
      setUser(nextUser);

      // Persist active location choice if a session is stored
      updateStoredSession({ user: nextUser });

      // Notify backend presence and refresh location-scoped data (non-blocking)
      syncLocationContext({
        userId: nextUser.id,
        tenantId: nextUser.tenantId,
        geoLocationId: newGeoLocationId,
        authToken: tokenRef.current ?? nextUser.token ?? null,
        updatePresence: true,
      });

      return true;
    },
    [isLoggedIn, syncLocationContext],
  );

  const logout = () => {
    syncRequestIdRef.current += 1;
    clearSession();
    setUser(null);
    setToken(null);
    userRef.current = null;
    tokenRef.current = null;
    setFeatureRoleAccess([]);
    setActiveAgents([]);
    setIsLoggedIn(false);
    setError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoggedIn,
        isInitializing,
        isLoading,
        error,
        featureRoleAccess,
        activeAgents,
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
