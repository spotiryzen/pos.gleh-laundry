import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { getServerEnv, isN8nConfigured } from '../utils/env.js';
import {
  buildManualWhatsAppLink,
  formatIndonesianDate,
  formatRupiah,
  paymentStatusLabel,
} from '../utils/format.js';

export const webhookPayloadSchema = z.object({
  schema_version: z.literal('1.0'),
  event_id: z.string().uuid(),
  event_type: z.enum(['ORDER_CREATED', 'ORDER_READY', 'PAYMENT_RECEIVED']),
  business: z.object({
    name: z.string(),
    tagline: z.string(),
  }),
  customer: z.object({
    id: z.string().uuid(),
    name: z.string(),
    phone: z.string().regex(/^\+[1-9]\d{8,14}$/),
    whatsapp_consent: z.boolean(),
  }),
  order: z.object({
    id: z.string().uuid(),
    invoice_number: z.string(),
    date: z.string(),
    items: z.array(
      z.object({
        service: z.string(),
        quantity: z.coerce.number(),
        unit: z.string(),
        unit_price: z.coerce.number(),
        subtotal: z.coerce.number(),
      })
    ),
    subtotal: z.coerce.number(),
    discount: z.coerce.number(),
    total: z.coerce.number(),
    paid: z.coerce.number(),
    remaining: z.coerce.number(),
    payment_amount: z.coerce.number().nullable().optional(),
    payment_status: z.string(),
    estimated_finish: z.string(),
    status: z.string(),
  }),
});

export type NotificationPayload = z.infer<typeof webhookPayloadSchema>;

export function renderWhatsAppText(payload: NotificationPayload): string {
  const { business, customer, order, event_type } = payload;

  if (event_type === 'ORDER_READY') {
    return [
      `Halo, Kak ${customer.name}!`,
      '',
      `Laundry Anda dengan nomor pesanan *${order.invoice_number}* sudah selesai dan siap diambil.`,
      '',
      `Sisa pembayaran: ${formatRupiah(order.remaining)}`,
      '',
      `Terima kasih telah mempercayakan cucian Anda kepada ${business.name}.`,
      `*${business.tagline}*`,
    ].join('\n');
  }

  if (event_type === 'PAYMENT_RECEIVED') {
    const payAmt = order.payment_amount ?? order.paid;
    return [
      `Halo, Kak ${customer.name}.`,
      '',
      `Pembayaran untuk pesanan ${order.invoice_number} telah kami terima.`,
      '',
      `Pembayaran: ${formatRupiah(payAmt)}`,
      `Total dibayar: ${formatRupiah(order.paid)}`,
      `Sisa pembayaran: ${formatRupiah(order.remaining)}`,
      `Status: ${paymentStatusLabel(order.payment_status)}`,
      '',
      'Terima kasih.',
      `${business.name}.`,
    ].join('\n');
  }

  const itemLines = order.items
    .map(
      (i) =>
        `${i.service}\n${i.quantity} ${i.unit} x ${formatRupiah(i.unit_price)} = ${formatRupiah(i.subtotal)}`
    )
    .join('\n\n');

  return [
    `*${business.name.toUpperCase()}*`,
    business.tagline,
    '',
    `Halo, Kak ${customer.name}.`,
    'Pesanan laundry Anda telah kami terima.',
    '',
    '*STRUK TRANSAKSI*',
    `No. Pesanan: ${order.invoice_number}`,
    `Tanggal: ${formatIndonesianDate(order.date)}`,
    '',
    itemLines,
    '',
    `Subtotal: ${formatRupiah(order.subtotal)}`,
    `Diskon: ${formatRupiah(order.discount)}`,
    `*Total: ${formatRupiah(order.total)}*`,
    `Dibayar: ${formatRupiah(order.paid)}`,
    `Sisa pembayaran: ${formatRupiah(order.remaining)}`,
    `Status: ${paymentStatusLabel(order.payment_status)}`,
    `Estimasi selesai: ${formatIndonesianDate(order.estimated_finish)}`,
    '',
    `Terima kasih telah memilih ${business.name}.`,
  ].join('\n');
}

export interface DispatchResult {
  dispatched: boolean;
  configured: boolean;
  status: 'PENDING' | 'PROCESSING' | 'FAILED';
  message: string;
  manual_whatsapp_url?: string;
}

export async function dispatchOutboxEvent(
  adminClient: SupabaseClient,
  eventId: string
): Promise<DispatchResult> {
  const { data: outbox, error } = await adminClient
    .from('notification_outbox')
    .select('*')
    .eq('event_id', eventId)
    .single();

  if (error || !outbox) {
    return {
      dispatched: false,
      configured: isN8nConfigured(),
      status: 'FAILED',
      message: 'Event notifikasi tidak ditemukan.',
    };
  }

  const parsed = webhookPayloadSchema.safeParse(outbox.payload);
  if (!parsed.success) {
    await adminClient
      .from('notification_outbox')
      .update({ status: 'FAILED', last_error: 'Payload notifikasi tidak valid.' })
      .eq('event_id', eventId);
    return {
      dispatched: false,
      configured: isN8nConfigured(),
      status: 'FAILED',
      message: 'Payload notifikasi tidak valid.',
    };
  }

  const payload = parsed.data;
  const fallbackText = renderWhatsAppText(payload);
  const manualUrl = buildManualWhatsAppLink(payload.customer.phone, fallbackText);

  if (!payload.customer.whatsapp_consent) {
    await adminClient
      .from('notification_outbox')
      .update({ status: 'FAILED', last_error: 'Pelanggan belum memberikan persetujuan WhatsApp.' })
      .eq('event_id', eventId);
    return {
      dispatched: false,
      configured: isN8nConfigured(),
      status: 'FAILED',
      message: 'Pelanggan belum memberikan persetujuan WhatsApp.',
    };
  }

  const env = getServerEnv();
  if (!env.N8N_WEBHOOK_URL || !env.N8N_WEBHOOK_SECRET) {
    await adminClient
      .from('notification_outbox')
      .update({
        status: 'FAILED',
        last_error: 'Integrasi n8n belum dikonfigurasi.',
      })
      .eq('event_id', eventId);

    await adminClient.from('whatsapp_logs').insert({
      event_id: eventId,
      order_id: outbox.order_id,
      status: 'FAILED',
      error_message: 'Integrasi n8n belum dikonfigurasi. Gunakan tautan WhatsApp manual.',
    });

    return {
      dispatched: false,
      configured: false,
      status: 'FAILED',
      message: 'Integrasi WhatsApp otomatis belum aktif. Gunakan tombol Buka WhatsApp.',
      manual_whatsapp_url: manualUrl,
    };
  }

  // Mark PROCESSING with lease before network call so duplicate workers do not resend
  const leaseUntil = new Date(Date.now() + 5 * 60_000).toISOString();
  await adminClient
    .from('notification_outbox')
    .update({
      status: 'PROCESSING',
      attempts: (outbox.attempts ?? 0) + 1,
      processing_until: leaseUntil,
    })
    .eq('event_id', eventId);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(env.N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.N8N_WEBHOOK_SECRET}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      const errText = `Webhook n8n merespons HTTP ${response.status}`;
      const nextAttempt = new Date(Date.now() + 60_000).toISOString();
      await adminClient
        .from('notification_outbox')
        .update({
          status: 'PENDING',
          last_error: errText,
          next_attempt_at: nextAttempt,
          processing_until: null,
        })
        .eq('event_id', eventId);

      await adminClient.from('whatsapp_logs').insert({
        event_id: eventId,
        order_id: outbox.order_id,
        status: 'FAILED',
        error_message: errText,
      });

      return {
        dispatched: false,
        configured: true,
        status: 'PENDING',
        message: 'Pesanan tersimpan. Struk belum terkirim dan akan dicoba ulang otomatis.',
        manual_whatsapp_url: manualUrl,
      };
    }

    // IMPORTANT: A 200 response from n8n only means queued/accepted by workflow,
    // NOT delivered by WhatsApp. Keep status PROCESSING until n8n callback reports SENT/DELIVERED.
    await adminClient.from('whatsapp_logs').insert({
      event_id: eventId,
      order_id: outbox.order_id,
      status: 'PROCESSING',
    });

    return {
      dispatched: true,
      configured: true,
      status: 'PROCESSING',
      message: 'Struk sedang dikirim.',
      manual_whatsapp_url: manualUrl,
    };
  } catch (err) {
    const errMsg =
      err instanceof Error ? `Kendala jaringan n8n: ${err.message}` : 'Kendala jaringan n8n.';
    // Keep lease/PROCESSING on uncertain timeout so retry workflow checks safely after lease expiry
    await adminClient
      .from('notification_outbox')
      .update({
        last_error: errMsg,
        next_attempt_at: new Date(Date.now() + 120_000).toISOString(),
      })
      .eq('event_id', eventId);

    await adminClient.from('whatsapp_logs').insert({
      event_id: eventId,
      order_id: outbox.order_id,
      status: 'FAILED',
      error_message: errMsg,
    });

    return {
      dispatched: false,
      configured: true,
      status: 'FAILED',
      message: 'Pesanan tersimpan. Struk belum terkirim.',
      manual_whatsapp_url: manualUrl,
    };
  }
}
