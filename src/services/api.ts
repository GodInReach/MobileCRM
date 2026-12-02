import { cipherService } from './cipherService';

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
    throw new Error(`Failed to fetch current user (HTTP ${response.status}).`);
  }

  return (await response.json()) as Record<string, unknown>;
}

/**
 * Refreshes the auth token using POST /api/auth/refresh.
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
    throw new Error(`Failed to refresh token (HTTP ${response.status}).`);
  }

  return (await response.json()) as LoginResponse;
}

export interface GeoLocationItem {
  Id?: number;
  id?: number;
  Name?: string;
  name?: string;
  LocationName?: string;
  Description?: string;
  Code?: string;
  CountryName?: string;
  [key: string]: unknown;
}

/**
 * Fetches geo-locations for the given tenant using GET /api/geoLocation/getAll/{tenantId}.
 */
export async function fetchGeoLocationsApi(
  tenantId: string,
  token?: string | null,
): Promise<GeoLocationItem[]> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const response = await fetch(
      `${API_BASE_URL}/api/geoLocation/getAll/${encodeURIComponent(tenantId)}`,
      { method: 'GET', headers },
    );
    if (!response.ok) {
      return [];
    }
    const data = await response.json();
    return Array.isArray(data) ? (data as GeoLocationItem[]) : [];
  } catch {
    return [];
  }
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
