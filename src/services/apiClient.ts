import { makeTimestamp } from '../types';

// Hold optional Bearer tokens strictly in JS memory (never localStorage/sessionStorage).
// Primary cross-reload persistence is handled by server-set HttpOnly; Secure; SameSite=None; Partitioned cookies.
let memoryUserToken: string | null = null;
let memoryAdminToken: string | null = null;

export function setMemoryUserToken(token: string | null): void {
  memoryUserToken = token;
}

export function setMemoryAdminToken(token: string | null): void {
  memoryAdminToken = token;
}

export class ApiError extends Error {
  status: number;
  code: string;
  retryAfterSec?: number;

  constructor(status: number, code: string, message?: string, retryAfterSec?: number) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  admin?: boolean;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, admin = false } = options;
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (admin && memoryAdminToken) {
    headers['X-Admin-Token'] = memoryAdminToken;
  } else if (!admin && memoryUserToken) {
    headers.Authorization = `Bearer ${memoryUserToken}`;
  }

  const targetUrl = API_BASE_URL && path.startsWith('/') ? `${API_BASE_URL}${path}` : path;
  const response = await fetch(targetUrl, {
    method,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    code?: string;
    message?: string;
    retryAfterSec?: number;
  };

  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload.code || 'REQUEST_FAILED',
      payload.message,
      payload.retryAfterSec
    );
  }

  return payload as T;
}

export function hydrateTimestamps<T extends Record<string, unknown>>(raw: T): T {
  const out: Record<string, unknown> = { ...raw };
  if ('createdAtMs' in out) {
    out.createdAt = makeTimestamp(out.createdAtMs as number | null | undefined);
  }
  if ('updatedAtMs' in out) {
    out.updatedAt = makeTimestamp(out.updatedAtMs as number | null | undefined);
  }
  if ('expiresAtMs' in out) {
    out.expiresAt = makeTimestamp(out.expiresAtMs as number | null | undefined);
  }
  return out as T;
}
