import type { VercelResponse } from '@vercel/node';
import { ZodError } from 'zod';

export interface ApiSuccess<T = unknown> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function sendSuccess<T>(
  res: VercelResponse,
  data: T,
  message?: string,
  statusCode = 200
): void {
  const body: ApiSuccess<T> = { success: true, data };
  if (message) body.message = message;
  res.status(statusCode).json(body);
}

export function sendError(
  res: VercelResponse,
  statusCode: number,
  code: string,
  message: string,
  details?: Record<string, string[]>
): void {
  const body: ApiError = {
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  };
  res.status(statusCode).json(body);
}

export function handleApiError(res: VercelResponse, err: unknown): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message);
    return;
  }

  if (err instanceof ZodError) {
    const details: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'form';
      if (!details[key]) details[key] = [];
      details[key].push(issue.message);
    }
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Periksa kembali data yang Anda masukkan.',
      details
    );
    return;
  }

  // Handle PostgreSQL / Supabase error shapes safely without leaking stack traces
  if (err && typeof err === 'object' && 'code' in err && 'message' in err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr.code === '23505') {
      sendError(res, 409, 'DUPLICATE_RECORD', 'Data sudah terdaftar sebelumnya.');
      return;
    }
    if (pgErr.code === '23503') {
      sendError(res, 409, 'REFERENCE_CONFLICT', 'Data masih terkait dengan transaksi lain.');
      return;
    }
    if (pgErr.code === 'P0001' && pgErr.message) {
      sendError(res, 400, 'BUSINESS_RULE_ERROR', pgErr.message);
      return;
    }
  }

  sendError(
    res,
    500,
    'INTERNAL_ERROR',
    'Terjadi kendala pada server. Silakan coba beberapa saat lagi.'
  );
}
