import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getAdminClient,
  timingSafeEqualStr,
  verifySharedSecret,
  type AuthContext,
} from '../middleware/auth.js';
import { dispatchOutboxEvent } from '../services/n8n.js';
import { getServerEnv } from '../utils/env.js';
import { AppError, sendSuccess } from '../utils/response.js';
import {
  claimNotificationsSchema,
  n8nStatusCallbackSchema,
  paginationQuerySchema,
} from '../validators/schemas.js';

export async function listNotifications(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  const query = paginationQuerySchema.parse(req.query);
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const from = (query.page - 1) * query.limit;
  const to = from + query.limit - 1;

  let builder = auth.userClient
    .from('notification_outbox')
    .select(
      'id, event_id, event_type, order_id, status, attempts, max_attempts, next_attempt_at, provider_message_id, last_error, created_at, updated_at, order:orders(invoice_number, customer:customers(name, phone))',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (status && status !== 'ALL') {
    builder = builder.eq('status', status);
  }

  const { data, count, error } = await builder;
  if (error) throw error;

  sendSuccess(res, {
    items: data ?? [],
    pagination: {
      page: query.page,
      limit: query.limit,
      total: count ?? 0,
      total_pages: Math.ceil((count ?? 0) / query.limit),
    },
  });
}

export async function retryNotification(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  const { data: row, error } = await auth.adminClient
    .from('notification_outbox')
    .select('id, event_id, status, provider_message_id')
    .eq('id', id)
    .single();

  if (error || !row) {
    throw new AppError(404, 'NOT_FOUND', 'Notifikasi tidak ditemukan.');
  }

  // Do not blindly resend if provider already accepted/delivered
  if (row.status === 'SENT' || row.status === 'DELIVERED' || row.status === 'READ') {
    throw new AppError(
      409,
      'ALREADY_SENT',
      'Notifikasi ini sudah diterima oleh penyedia WhatsApp dan tidak perlu dikirim ulang.'
    );
  }

  await auth.adminClient
    .from('notification_outbox')
    .update({ status: 'PENDING', processing_until: null, next_attempt_at: new Date().toISOString() })
    .eq('id', id);

  const result = await dispatchOutboxEvent(auth.adminClient, row.event_id as string);
  sendSuccess(res, result, result.message);
}

/**
 * Protected internal endpoint called by n8n Retry Workflow.
 * Authenticated via Authorization: Bearer <N8N_CALLBACK_SECRET>.
 */
export async function claimPendingNotifications(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  const env = getServerEnv();
  verifySharedSecret(req, env.N8N_CALLBACK_SECRET);

  const input = claimNotificationsSchema.parse(req.body ?? {});
  const adminClient = getAdminClient();

  const { data, error } = await adminClient.rpc('claim_notification_events', {
    p_limit: input.limit,
    p_lease_seconds: input.lease_seconds,
  });

  if (error) throw error;
  sendSuccess(res, { items: data ?? [] });
}

/**
 * Protected callback endpoint called by n8n after WhatsApp provider acceptance or delivery status update.
 * Authenticated via Authorization: Bearer <N8N_CALLBACK_SECRET>.
 */
export async function handleN8nStatusCallback(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  const env = getServerEnv();
  verifySharedSecret(req, env.N8N_CALLBACK_SECRET);

  const input = n8nStatusCallbackSchema.parse(req.body);
  const adminClient = getAdminClient();

  const { data: existing, error: findErr } = await adminClient
    .from('notification_outbox')
    .select('id, event_id, order_id, status, attempts, max_attempts')
    .eq('event_id', input.event_id)
    .single();

  if (findErr || !existing) {
    throw new AppError(404, 'EVENT_NOT_FOUND', 'Event notifikasi tidak ditemukan.');
  }

  // Prevent regressing a terminal READ/DELIVERED state back to SENT
  const rank: Record<string, number> = {
    PENDING: 0,
    PROCESSING: 1,
    FAILED: 1,
    SENT: 2,
    DELIVERED: 3,
    READ: 4,
  };

  const currentRank = rank[existing.status as string] ?? 0;
  const nextRank = rank[input.status] ?? 0;

  const updates: Record<string, unknown> = {
    processing_until: null,
  };

  if (input.provider_message_id) {
    updates.provider_message_id = input.provider_message_id;
  }

  if (input.status === 'FAILED') {
    updates.last_error = input.error_message ?? 'Pengiriman gagal.';
    // If attempts exhausted, mark FAILED; otherwise allow retry backoff
    const exhausted = (existing.attempts ?? 0) >= (existing.max_attempts ?? 5);
    updates.status = exhausted ? 'FAILED' : 'PENDING';
    if (!exhausted) {
      const backoffSec = Math.min(3600, Math.pow(2, Math.min(existing.attempts ?? 1, 8)) * 30);
      updates.next_attempt_at = new Date(Date.now() + backoffSec * 1000).toISOString();
    }
  } else if (nextRank >= currentRank) {
    updates.status = input.status;
    updates.last_error = null;
  }

  await adminClient
    .from('notification_outbox')
    .update(updates)
    .eq('event_id', input.event_id);

  await adminClient.from('whatsapp_logs').insert({
    event_id: input.event_id,
    order_id: existing.order_id,
    provider_message_id: input.provider_message_id ?? null,
    status: input.status,
    error_message: input.error_message ?? null,
    sent_at: input.status === 'SENT' ? new Date().toISOString() : null,
    delivered_at:
      input.status === 'DELIVERED' || input.status === 'READ' ? new Date().toISOString() : null,
  });

  sendSuccess(res, { event_id: input.event_id, status: updates.status ?? existing.status });
}

/**
 * Optional Meta WhatsApp Cloud API webhook verification & raw-body HMAC-SHA256 signature verification proxy.
 * Verifies X-Hub-Signature-256 over the raw body before forwarding verified events to n8n.
 */
export async function handleMetaWebhookProxy(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  const env = getServerEnv();

  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (
      mode === 'subscribe' &&
      typeof token === 'string' &&
      env.META_WEBHOOK_VERIFY_TOKEN &&
      timingSafeEqualStr(token, env.META_WEBHOOK_VERIFY_TOKEN)
    ) {
      res.status(200).send(String(challenge ?? ''));
      return;
    }
    throw new AppError(403, 'WEBHOOK_VERIFY_FAILED', 'Verifikasi webhook Meta gagal.');
  }

  // POST: verify X-Hub-Signature-256
  if (!env.META_APP_SECRET) {
    throw new AppError(503, 'META_SECRET_MISSING', 'META_APP_SECRET belum dikonfigurasi.');
  }

  const signature = req.headers['x-hub-signature-256'];
  if (typeof signature !== 'string' || !signature.startsWith('sha256=')) {
    throw new AppError(401, 'INVALID_SIGNATURE', 'Signature webhook Meta tidak ditemukan.');
  }

  const rawBody =
    typeof req.body === 'string'
      ? req.body
      : Buffer.isBuffer(req.body)
        ? req.body.toString('utf8')
        : JSON.stringify(req.body ?? {});

  const expected =
    'sha256=' + crypto.createHmac('sha256', env.META_APP_SECRET).update(rawBody).digest('hex');

  if (!timingSafeEqualStr(signature, expected)) {
    throw new AppError(401, 'INVALID_SIGNATURE', 'Signature webhook Meta tidak valid.');
  }

  if (env.N8N_DELIVERY_FORWARD_URL && env.N8N_CALLBACK_SECRET) {
    await fetch(env.N8N_DELIVERY_FORWARD_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.N8N_CALLBACK_SECRET}`,
      },
      body: rawBody,
    });
  }

  sendSuccess(res, { verified: true });
}
