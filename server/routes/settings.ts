import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireRole, type AuthContext } from '../middleware/auth.js';
import { getServerEnv, isN8nConfigured } from '../utils/env.js';
import { normalizeIndonesianPhone } from '../utils/phone.js';
import { AppError, sendSuccess } from '../utils/response.js';
import { updateSettingsSchema } from '../validators/schemas.js';

export async function getSettings(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  const [settingsRes, lastWebhookRes, lastDeliveredRes, failedCountRes] = await Promise.all([
    auth.userClient.from('settings').select('*').eq('id', 1).single(),
    auth.userClient
      .from('whatsapp_logs')
      .select('created_at, status')
      .in('status', ['PROCESSING', 'SENT', 'DELIVERED', 'READ'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    auth.userClient
      .from('whatsapp_logs')
      .select('delivered_at, created_at')
      .in('status', ['DELIVERED', 'READ'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    auth.userClient
      .from('notification_outbox')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'FAILED'),
  ]);

  if (settingsRes.error) throw settingsRes.error;

  sendSuccess(res, {
    settings: settingsRes.data,
    integration: {
      n8n_configured: isN8nConfigured(),
      last_successful_webhook_at: lastWebhookRes.data?.created_at ?? null,
      last_successful_delivery_at:
        lastDeliveredRes.data?.delivered_at ?? lastDeliveredRes.data?.created_at ?? null,
      failed_notification_count: failedCountRes.count ?? 0,
    },
  });
}

export async function updateSettings(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = updateSettingsSchema.parse(req.body);

  const updates: Record<string, unknown> = { ...input };
  if (input.phone && input.phone.trim()) {
    try {
      updates.phone = normalizeIndonesianPhone(input.phone);
    } catch {
      throw new AppError(400, 'INVALID_PHONE', 'Format nomor WhatsApp usaha tidak valid.');
    }
  }
  if (input.test_whatsapp_phone && input.test_whatsapp_phone.trim()) {
    try {
      updates.test_whatsapp_phone = normalizeIndonesianPhone(input.test_whatsapp_phone);
    } catch {
      throw new AppError(400, 'INVALID_PHONE', 'Format nomor WhatsApp uji coba tidak valid.');
    }
  }

  const { data, error } = await auth.userClient
    .from('settings')
    .update(updates)
    .eq('id', 1)
    .select('*')
    .single();

  if (error) throw error;

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'SETTINGS_UPDATED',
    entity_type: 'settings',
    entity_id: '1',
    new_data: updates,
  });

  sendSuccess(res, data, 'Pengaturan usaha berhasil disimpan.');
}

export async function testWhatsAppIntegration(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const env = getServerEnv();
  if (!env.N8N_WEBHOOK_URL || !env.N8N_WEBHOOK_SECRET) {
    throw new AppError(
      503,
      'INTEGRATION_NOT_CONFIGURED',
      'Integrasi n8n belum dikonfigurasi pada environment server.'
    );
  }

  const { data: settings } = await auth.userClient
    .from('settings')
    .select('business_name, tagline, test_whatsapp_phone, phone')
    .eq('id', 1)
    .single();

  const recipient = settings?.test_whatsapp_phone || settings?.phone;
  if (!recipient) {
    throw new AppError(
      400,
      'MISSING_TEST_PHONE',
      'Atur nomor WhatsApp uji coba atau nomor WhatsApp usaha terlebih dahulu di Pengaturan.'
    );
  }

  const testPayload = {
    schema_version: '1.0',
    event_id: crypto.randomUUID(),
    event_type: 'ORDER_CREATED',
    is_test: true,
    business: {
      name: settings?.business_name ?? 'Gleh Laundry',
      tagline: settings?.tagline ?? 'Bersih, Harum dan Cepat.',
    },
    customer: {
      id: crypto.randomUUID(),
      name: 'Uji Coba Integrasi',
      phone: recipient,
      whatsapp_consent: true,
    },
    order: {
      id: crypto.randomUUID(),
      invoice_number: 'GL-TEST-0001',
      date: new Date().toISOString().slice(0, 10),
      items: [
        {
          service: 'Cuci Setrika (Uji Coba)',
          quantity: 1,
          unit: 'kg',
          unit_price: 9000,
          subtotal: 9000,
        },
      ],
      subtotal: 9000,
      discount: 0,
      total: 9000,
      paid: 9000,
      remaining: 0,
      payment_status: 'PAID',
      estimated_finish: new Date().toISOString().slice(0, 10),
      status: 'RECEIVED',
    },
  };

  const response = await fetch(env.N8N_WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.N8N_WEBHOOK_SECRET}`,
    },
    body: JSON.stringify(testPayload),
  });

  if (!response.ok) {
    throw new AppError(
      502,
      'WEBHOOK_TEST_FAILED',
      `Webhook n8n merespons dengan status HTTP ${response.status}.`
    );
  }

  sendSuccess(
    res,
    { tested_recipient: recipient, webhook_status: response.status },
    'Permintaan uji coba berhasil dikirim ke n8n.'
  );
}
