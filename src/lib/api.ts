import { supabase } from './supabase';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: Record<string, string[]>;

  constructor(message: string, code: string, status: number, details?: Record<string, string[]>) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    params?: Record<string, string | number | boolean | undefined | null>;
  } = {}
): Promise<{ data: T; message?: string }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;

  let url = path.startsWith('/api') ? path : `/api${path}`;
  if (options.params) {
    const searchParams = new URLSearchParams();
    for (const [k, v] of Object.entries(options.params)) {
      if (v !== undefined && v !== null && v !== '') {
        searchParams.set(k, String(v));
      }
    }
    const qs = searchParams.toString();
    if (qs) url += (url.includes('?') ? '&' : '?') + qs;
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const json = (await response.json().catch(() => null)) as
    | { success: true; data: T; message?: string }
    | { success: false; error?: { code?: string; message?: string; details?: Record<string, string[]> } }
    | null;

  if (!response.ok || !json || !json.success) {
    const errObj = json && !json.success ? json.error : undefined;
    throw new ApiClientError(
      errObj?.message || 'Terjadi kendala saat menghubungi server.',
      errObj?.code || 'REQUEST_FAILED',
      response.status,
      errObj?.details
    );
  }

  return { data: json.data, message: json.message };
}
