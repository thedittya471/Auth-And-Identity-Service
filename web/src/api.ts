const AUTH_URL = import.meta.env.VITE_AUTH_URL ?? 'http://localhost:4000';

// ---------- Types returned by the auth service ----------

export type User = {
  id: string;
  email: string;
  roles: string[];
  totpEnabled: boolean;
};

export type TokenResponse = { accessToken: string; expiresIn: number };

export type LoginResponse = TokenResponse | { mfaRequired: true; mfaToken: string };

export type MessageResponse = { message: string };

// ---------- Access token (memory only, never localStorage) ----------

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

// ---------- Errors ----------

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

// ---------- Requests ----------

function send(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  return fetch(`${AUTH_URL}${path}`, { ...init, headers, credentials: 'include' });
}

async function readResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    // For validation errors, show the first field message (e.g. "Password must be...").
    const message = data.details?.[0]?.message ?? data.error ?? 'Something went wrong';
    throw new ApiError(response.status, message);
  }

  return data as T;
}

/**
 * Gets a new access token with the refresh cookie.
 * The Web Lock makes tabs take turns, so the same refresh token is never sent twice.
 */
export function refreshAccessToken(): Promise<boolean> {
  return navigator.locks.request('club-auth-refresh', async () => {
    const response = await fetch(`${AUTH_URL}/token/refresh`, {
      method: 'POST',
      credentials: 'include',
    });

    if (!response.ok) {
      accessToken = null;
      return false;
    }

    const data: TokenResponse = await response.json();
    accessToken = data.accessToken;
    return true;
  });
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const hadToken = accessToken !== null;
  let response = await send(path, init);

  // Access token expired: refresh once and retry.
  if (response.status === 401 && hadToken && (await refreshAccessToken())) {
    response = await send(path, init);
  }

  return readResponse<T>(response);
}

export function get<T>(path: string): Promise<T> {
  return request<T>(path);
}

export function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function del<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'DELETE' });
}
