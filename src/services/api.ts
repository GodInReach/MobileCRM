import { cipherService } from './cipherService';
import {
  GeoLocationOption,
  FeatureRoleAccessItem,
  ActiveAgentItem,
} from '../types';

export const API_BASE_URL =
  'https://ggt-api.icyforest-a77494ac.southeastasia.azurecontainerapps.io';

export interface SessionConfig {
  timeout_minutes: number;
  warning_before_seconds: number;
}

export interface LoginResponse {
  access_token?: string;
  token?: string;
  token_type?: string;
  refresh_token?: string;
  user?: {
    id?: number | string;
    name?: string;
    username?: string;
    email?: string;
    location?: string;
    branch?: string;
    role?: string;
    roleId?: number;
    tenantId?: string;
    [key: string]: unknown;
  };
  name?: string;
  email?: string;
  location?: string;
  branch?: string;
  tenantId?: string;
  roleId?: number;
  [key: string]: unknown;
}

/**
 * Logs in the user with email and password using POST /api/auth/login.
 */
export async function loginApi(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const trimmedEmail = email.trim();
  const encryptedPassword = cipherService.encrypt(password);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: trimmedEmail, password: encryptedPassword }),
    });
  } catch {
    throw new Error(
      'Unable to reach the server. Please check your internet connection and try again.',
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(
        `Request failed (HTTP ${response.status}). Please try again later.`,
      );
    }
    throw new Error('Received an unexpected response from the server.');
  }

  if (!response.ok) {
    const errData = data as Record<string, unknown>;
    let message: string | undefined;
    if (typeof errData?.error === 'string') {
      message = errData.error;
    } else if (typeof errData?.Message === 'string') {
      message = errData.Message;
    } else if (typeof errData?.message === 'string') {
      message = errData.message;
    } else if (typeof errData?.detail === 'string') {
      message = errData.detail;
    } else if (Array.isArray(errData?.detail) && errData.detail.length > 0) {
      message = errData.detail
        .map((d: any) => d?.msg || JSON.stringify(d))
        .join(', ');
    }
    throw new Error(
      message || `Request failed (HTTP ${response.status}). Please try again later.`,
    );
  }

  return (data as LoginResponse) || {};
}

/**
 * Fetches the currently authenticated user profile using GET /api/auth/me.
 */
export async function getCurrentUserApi(
  token: string,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/me`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw new Error(
      'Unable to reach the server. Please check your internet connection and try again.',
    );
  }

  if (!response.ok) {
    const err = new Error(
      `Failed to fetch current user (HTTP ${response.status}).`,
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  return (await response.json()) as Record<string, unknown>;
}

/**
 * Refreshes the auth token using POST /api/auth/refresh.
 * Reads the new access token from the New-Access-Token response header
 * (falling back to JSON body fields if present).
 */
export async function refreshTokenApi(
  refreshToken: string,
): Promise<LoginResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  } catch {
    throw new Error(
      'Unable to reach the server. Please check your internet connection and try again.',
    );
  }

  if (!response.ok) {
    const err = new Error(
      `Failed to refresh token (HTTP ${response.status}).`,
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  let data: LoginResponse = {};
  try {
    data = (await response.json()) as LoginResponse;
  } catch {
    data = {};
  }

  const headerToken =
    response.headers?.get?.('New-Access-Token') ||
    response.headers?.get?.('new-access-token') ||
    undefined;

  const accessToken =
    headerToken ||
    (typeof data.access_token === 'string' && data.access_token) ||
    (typeof data.token === 'string' && data.token) ||
    undefined;

  return {
    ...data,
    access_token: accessToken,
    token: accessToken,
  };
}

export interface GeoLocationItem {
  Id?: number;
  id?: number;
  GeoLocationId?: number;
  geoLocationId?: number;
  GeoLocationName?: string;
  GeoLocationCode?: string;
  Name?: string;
  name?: string;
  LocationName?: string;
  Description?: string;
  Code?: string;
  CountryName?: string;
  CountryDescription?: string;
  countryName?: string;
  Country?: string;
  [key: string]: unknown;
}

export function getGeoLocationId(item: GeoLocationItem): number | undefined {
  const raw: unknown =
    item.Id ?? item.id ?? item.GeoLocationId ?? item.geoLocationId;
  if (typeof raw === 'number' && !Number.isNaN(raw)) {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = parseInt(raw.trim(), 10);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

export function getGeoLocationDisplayName(
  item: GeoLocationItem,
  fallbackId?: number,
): string {
  const rawName =
    item.GeoLocationName ||
    item.LocationName ||
    item.Name ||
    item.name ||
    item.Description ||
    item.GeoLocationCode ||
    item.Code;
  if (typeof rawName === 'string' && rawName.trim()) {
    return rawName.trim();
  }
  return fallbackId !== undefined ? `Location #${fallbackId}` : 'Unknown Location';
}

export function resolveCountryFromMap(
  countryMap: string | undefined,
  geoLocationId: number | undefined,
): string | undefined {
  if (!countryMap || geoLocationId === undefined) {
    return undefined;
  }
  const entries = countryMap.split(',');
  for (const entry of entries) {
    const parts = entry.split(':');
    if (parseInt(parts[0], 10) !== geoLocationId) {
      continue;
    }
    if (parts[2] && parts[2].trim()) {
      return parts[2].trim();
    }
    if (
      parts.length === 2 &&
      parts[1] &&
      parts[1].trim() &&
      Number.isNaN(Number(parts[1].trim()))
    ) {
      return parts[1].trim();
    }
  }
  return undefined;
}

/**
 * Fetches active geo-locations for the given tenant using POST /api/shared/getActiveGeoLocations.
 * Throws an Error on network or HTTP failures so callers can render error states.
 */
export async function fetchGeoLocationsApi(
  tenantId: string,
  token?: string | null,
): Promise<GeoLocationItem[]> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}/api/shared/getActiveGeoLocations`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ tenantId, page: 1, pageSize: 50000 }),
      },
    );
  } catch {
    throw new Error(
      'Unable to reach the server. Please check your internet connection and try again.',
    );
  }

  if (!response.ok) {
    throw new Error(`Failed to load locations (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (Array.isArray(data)) {
    return data as GeoLocationItem[];
  }
  if (data && Array.isArray((data as Record<string, unknown>).data)) {
    return (data as Record<string, unknown>).data as GeoLocationItem[];
  }
  return [];
}

/**
 * Fetches locations assigned to a user via GET /api/users/locations/{userId}.
 */
export async function fetchUserLocationsApi(
  userId: string,
  token?: string | null,
): Promise<GeoLocationItem[]> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}/api/users/locations/${encodeURIComponent(userId)}`,
      { method: 'GET', headers },
    );
  } catch {
    throw new Error(
      'Unable to reach the server. Please check your internet connection and try again.',
    );
  }

  if (!response.ok) {
    throw new Error(`Failed to load locations (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (Array.isArray(data)) {
    return data as GeoLocationItem[];
  }
  if (data && Array.isArray((data as Record<string, unknown>).Locations)) {
    return (data as Record<string, unknown>).Locations as GeoLocationItem[];
  }
  if (data && Array.isArray((data as Record<string, unknown>).data)) {
    return (data as Record<string, unknown>).data as GeoLocationItem[];
  }
  return [];
}

/**
 * Fetches user-accessible geo-locations and strictly filters them against the
 * authenticated user's assigned geo_location_ids.
 */
export async function fetchAuthorizedUserLocationsApi(params: {
  tenantId: string;
  userId?: string;
  geoLocationIds: number[];
  token?: string | null;
  geoLocationCountryMap?: string;
}): Promise<GeoLocationOption[]> {
  const { tenantId, userId, geoLocationIds, token, geoLocationCountryMap } = params;
  if (!tenantId || !Array.isArray(geoLocationIds) || geoLocationIds.length === 0) {
    return [];
  }

  let rawLocations: GeoLocationItem[] = [];
  if (userId) {
    rawLocations = await fetchUserLocationsApi(userId, token);
  }
  if (rawLocations.length === 0) {
    rawLocations = await fetchGeoLocationsApi(tenantId, token);
  }

  const allowedIds = new Set(geoLocationIds);
  const seen = new Set<number>();
  const authorized: GeoLocationOption[] = [];

  for (const item of rawLocations) {
    const id = getGeoLocationId(item);
    if (id === undefined || !allowedIds.has(id) || seen.has(id)) {
      continue;
    }
    seen.add(id);
    const countryFromItem =
      item.CountryName ||
      item.CountryDescription ||
      item.countryName ||
      item.Country;
    const countryName =
      (typeof countryFromItem === 'string' && countryFromItem.trim()) ||
      resolveCountryFromMap(geoLocationCountryMap, id);

    const codeVal = item.GeoLocationCode || item.Code;
    authorized.push({
      id,
      name: getGeoLocationDisplayName(item, id),
      code: typeof codeVal === 'string' && codeVal.trim() ? codeVal.trim() : undefined,
      countryName,
    });
  }

  return authorized;
}

export async function fetchSessionConfig(): Promise<SessionConfig> {
  const response = await fetch(
    `${API_BASE_URL}/api/auth/session-config`,
  );

  if (!response.ok) {
    throw new Error(
      `Failed to fetch session config: HTTP ${response.status}`,
    );
  }

  return response.json() as Promise<SessionConfig>;
}

export interface ForgotPasswordResponse {
  Status: boolean;
  Message: string;
}

/**
 * Requests a password-reset email for the given address.
 * Only calls POST /api/auth/forgot-password — does not reset any password.
 */
export async function forgotPasswordApi(
  email: string,
): Promise<ForgotPasswordResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ Email: email.trim() }),
    });
  } catch {
    throw new Error(
      'Unable to reach the server. Please check your internet connection and try again.',
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(
        `Request failed (HTTP ${response.status}). Please try again later.`,
      );
    }
    throw new Error('Received an unexpected response from the server.');
  }

  if (!response.ok) {
    const errData = data as Record<string, unknown>;
    const message =
      (typeof errData?.Message === 'string' && errData.Message) ||
      (typeof errData?.detail === 'string' && errData.detail) ||
      (typeof errData?.error === 'string' && errData.error) ||
      `Request failed (HTTP ${response.status}). Please try again later.`;
    throw new Error(message);
  }

  const result = data as Record<string, unknown>;
  if (typeof result?.Status !== 'boolean' || typeof result?.Message !== 'string') {
    throw new Error('Received an unexpected response from the server.');
  }

  return { Status: result.Status as boolean, Message: result.Message as string };
}

function buildAuthHeaders(token?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export interface PresenceResponse {
  Status: boolean;
  Message: string;
  Data?: unknown;
}

/**
 * Updates the user's active working location on the backend.
 * Calls POST /api/auth/presence/location
 */
export async function updatePresenceLocationApi(params: {
  userId: string | number;
  tenantId: string;
  geoLocationId: number;
  token?: string | null;
}): Promise<PresenceResponse> {
  const numericUserId =
    typeof params.userId === 'number'
      ? params.userId
      : parseInt(params.userId, 10);

  const response = await fetch(`${API_BASE_URL}/api/auth/presence/location`, {
    method: 'POST',
    headers: buildAuthHeaders(params.token),
    body: JSON.stringify({
      UserId: Number.isNaN(numericUserId) ? params.userId : numericUserId,
      TenantId: params.tenantId,
      GeoLocationId: params.geoLocationId,
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to update presence location (HTTP ${response.status}).`);
  }

  return (await response.json()) as PresenceResponse;
}

/**
 * Records user activity heartbeat on the backend.
 * Calls POST /api/auth/presence/activity
 */
export async function recordPresenceActivityApi(params: {
  token?: string | null;
}): Promise<PresenceResponse> {
  const response = await fetch(`${API_BASE_URL}/api/auth/presence/activity`, {
    method: 'POST',
    headers: buildAuthHeaders(params.token),
    body: JSON.stringify({}),
  });

  if (!response.ok) {
    throw new Error(`Failed to record presence activity (HTTP ${response.status}).`);
  }

  return (await response.json()) as PresenceResponse;
}

/**
 * Fetches the feature/role access matrix for the active location.
 * Calls POST /api/settings/feature-role-access?mode=MATRIX
 */
export async function fetchFeatureRoleAccessApi(params: {
  geoLocationId: number;
  tenantId: string;
  userId?: string | number;
  token?: string | null;
  timeZone?: string | null;
}): Promise<FeatureRoleAccessItem[]> {
  const userIdStr =
    params.userId !== undefined && params.userId !== null
      ? String(params.userId)
      : '';

  const response = await fetch(
    `${API_BASE_URL}/api/settings/feature-role-access?mode=MATRIX`,
    {
      method: 'POST',
      headers: buildAuthHeaders(params.token),
      body: JSON.stringify({
        geoLocationId: String(params.geoLocationId),
        tenantId: params.tenantId,
        createdBy: userIdStr,
        modifiedBy: userIdStr,
        timeZone: params.timeZone ?? null,
      }),
    },
  );

  if (!response.ok) {
    throw new Error(
      `Failed to fetch feature role access (HTTP ${response.status}).`,
    );
  }

  const data = await response.json();
  if (Array.isArray(data)) {
    return data as FeatureRoleAccessItem[];
  }
  if (data && Array.isArray((data as Record<string, unknown>).data)) {
    return (data as Record<string, unknown>).data as FeatureRoleAccessItem[];
  }
  return [];
}

/**
 * Fetches active agents for the given tenant.
 * Calls POST /api/shared/getActiveAgents
 */
export async function fetchActiveAgentsApi(params: {
  tenantId: string;
  token?: string | null;
  page?: number;
  pageSize?: number;
}): Promise<ActiveAgentItem[]> {
  const response = await fetch(`${API_BASE_URL}/api/shared/getActiveAgents`, {
    method: 'POST',
    headers: buildAuthHeaders(params.token),
    body: JSON.stringify({
      tenantId: params.tenantId,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 50000,
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch active agents (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (Array.isArray(data)) {
    return data as ActiveAgentItem[];
  }
  if (data && Array.isArray((data as Record<string, unknown>).data)) {
    return (data as Record<string, unknown>).data as ActiveAgentItem[];
  }
  return [];
}
