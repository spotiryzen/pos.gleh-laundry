import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { VercelRequest } from '@vercel/node';
import { getServerEnv } from '../utils/env.js';
import { AppError } from '../utils/response.js';

export type UserRole = 'OWNER' | 'CASHIER';

export interface AuthContext {
  userId: string;
  email: string;
  role: UserRole;
  fullName: string;
  userClient: SupabaseClient;
  adminClient: SupabaseClient;
}

const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests = 120, windowMs = 60_000): void {
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (!entry || entry.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count > maxRequests) {
    throw new AppError(429, 'RATE_LIMITED', 'Terlalu banyak permintaan. Coba lagi sebentar.');
  }
}

export function getAdminClient(): SupabaseClient {
  const env = getServerEnv();
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new AppError(500, 'CONFIG_ERROR', 'Konfigurasi Supabase server belum lengkap.');
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function authenticateRequest(req: VercelRequest): Promise<AuthContext> {
  const env = getServerEnv();
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new AppError(500, 'CONFIG_ERROR', 'Konfigurasi Supabase belum lengkap.');
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'UNAUTHORIZED', 'Sesi Anda telah berakhir. Silakan masuk kembali.');
  }

  const accessToken = authHeader.slice(7).trim();
  if (!accessToken) {
    throw new AppError(401, 'UNAUTHORIZED', 'Token autentikasi tidak ditemukan.');
  }

  const userClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(accessToken);
  if (userErr || !userData.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Sesi tidak valid. Silakan masuk kembali.');
  }

  const adminClient = getAdminClient();
  const { data: profile, error: profileErr } = await adminClient
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('id', userData.user.id)
    .single();

  if (profileErr || !profile) {
    throw new AppError(403, 'FORBIDDEN', 'Profil pengguna tidak ditemukan.');
  }

  if (!profile.is_active) {
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'Akun Anda sedang dinonaktifkan. Hubungi pemilik usaha.');
  }

  checkRateLimit(`user:${profile.id}`, 180, 60_000);

  return {
    userId: profile.id as string,
    email: userData.user.email ?? '',
    role: profile.role as UserRole,
    fullName: profile.full_name as string,
    userClient,
    adminClient,
  };
}

export function requireRole(auth: AuthContext, allowed: UserRole[]): void {
  if (!allowed.includes(auth.role)) {
    throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki izin untuk mengakses fitur ini.');
  }
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifySharedSecret(req: VercelRequest, expectedSecret: string | undefined): void {
  if (!expectedSecret) {
    throw new AppError(503, 'INTEGRATION_NOT_CONFIGURED', 'Secret integrasi belum dikonfigurasi.');
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'UNAUTHORIZED', 'Otorisasi webhook tidak valid.');
  }
  const provided = authHeader.slice(7).trim();
  if (!timingSafeEqualStr(provided, expectedSecret)) {
    throw new AppError(401, 'UNAUTHORIZED', 'Token otorisasi webhook tidak cocok.');
  }
}
