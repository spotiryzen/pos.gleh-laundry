import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireRole, type AuthContext } from '../middleware/auth.js';
import { dispatchOutboxEvent } from '../services/n8n.js';
import { AppError, sendSuccess } from '../utils/response.js';
import {
  cancelOrderSchema,
  createOrderSchema,
  paginationQuerySchema,
  paymentCorrectionSchema,
  recordPaymentSchema,
  sendOrderWhatsAppSchema,
  updateOrderSchema,
  updateOrderStatusSchema,
} from '../validators/schemas.js';

export async function listOrders(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  const query = paginationQuerySchema.parse(req.query);
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const paymentStatus =
    typeof req.query.payment_status === 'string' ? req.query.payment_status : undefined;
  const dateFrom = typeof req.query.date_from === 'string' ? req.query.date_from : undefined;
  const dateTo = typeof req.query.date_to === 'string' ? req.query.date_to : undefined;

  const from = (query.page - 1) * query.limit;
  const to = from + query.limit - 1;

  let builder = auth.userClient
    .from('orders')
    .select(
      '*, customer:customers!inner(id, name, phone, whatsapp_consent), items:order_items(id, service_name_snapshot, unit_snapshot, quantity, unit_price_snapshot, subtotal), payments(id, amount, method, status, paid_at)',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (status && status !== 'ALL') {
    builder = builder.eq('status', status);
  }
  if (paymentStatus && paymentStatus !== 'ALL') {
    builder = builder.eq('payment_status', paymentStatus);
  }
  if (dateFrom) {
    builder = builder.gte('created_at', `${dateFrom}T00:00:00+07:00`);
  }
  if (dateTo) {
    builder = builder.lte('created_at', `${dateTo}T23:59:59.999+07:00`);
  }
  if (query.search) {
    const q = query.search.replace(/[%_]/g, '');
    // Filter by invoice number or matching customer IDs
    const { data: matchedCustomers } = await auth.userClient
      .from('customers')
      .select('id')
      .or(`name.ilike.%${q}%,phone.ilike.%${q}%`)
      .limit(50);

    const customerIds = (matchedCustomers ?? []).map((c) => c.id as string);
    if (customerIds.length > 0) {
      builder = builder.or(
        `invoice_number.ilike.%${q}%,customer_id.in.(${customerIds.join(',')})`
      );
    } else {
      builder = builder.ilike('invoice_number', `%${q}%`);
    }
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

export async function createOrder(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  const input = createOrderSchema.parse(req.body);

  const method = input.payment_method === 'PAY_LATER' ? null : input.payment_method;
  const amountPaid = input.payment_method === 'PAY_LATER' ? 0 : input.amount_paid;

  const { data, error } = await auth.adminClient.rpc('create_order_tx', {
    p_customer_id: input.customer_id,
    p_items: input.items,
    p_discount: input.discount,
    p_payment_method: method,
    p_amount_paid: amountPaid,
    p_cash_received: input.cash_received ?? null,
    p_payment_reference: input.payment_reference ?? null,
    p_estimated_finish_at: input.estimated_finish_at ?? null,
    p_notes: input.notes ?? null,
    p_send_whatsapp: input.send_whatsapp,
    p_idempotency_key: input.idempotency_key,
    p_actor_id: auth.userId,
  });

  if (error) throw error;

  const result = data as {
    order_id: string;
    invoice_number: string;
    total: number;
    paid: number;
    remaining: number;
    cash_change: number;
    payment_status: string;
    notification_event_id?: string | null;
    idempotent_replay?: boolean;
  };

  let whatsappStatus: {
    dispatched: boolean;
    configured: boolean;
    status: string;
    message: string;
    manual_whatsapp_url?: string;
  } | null = null;

  if (result.notification_event_id && !result.idempotent_replay) {
    whatsappStatus = await dispatchOutboxEvent(auth.adminClient, result.notification_event_id);
  }

  sendSuccess(
    res,
    {
      ...result,
      whatsapp: whatsappStatus,
    },
    'Transaksi berhasil disimpan.',
    201
  );
}

export async function getOrder(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  const { data: order, error } = await auth.userClient
    .from('orders')
    .select(
      '*, customer:customers(*), items:order_items(*), payments(*), status_history:order_status_history(*), notifications:notification_outbox(id, event_id, event_type, status, attempts, last_error, provider_message_id, created_at, updated_at), whatsapp_logs(*)'
    )
    .eq('id', id)
    .single();

  if (error || !order) {
    throw new AppError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan.');
  }

  sendSuccess(res, order);
}

export async function updateOrder(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  const input = updateOrderSchema.parse(req.body);
  const { data, error } = await auth.userClient
    .from('orders')
    .update(input)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  if (!data) throw new AppError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan.');

  sendSuccess(res, data, 'Pesanan berhasil diperbarui.');
}

export async function updateOrderStatus(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  const input = updateOrderStatusSchema.parse(req.body);

  const { data, error } = await auth.adminClient.rpc('update_order_status_tx', {
    p_order_id: id,
    p_new_status: input.status,
    p_actor_id: auth.userId,
  });

  if (error) throw error;

  const result = data as {
    order_id: string;
    status: string;
    notification_event_id?: string | null;
  };

  let whatsapp = null;
  if (result.notification_event_id) {
    whatsapp = await dispatchOutboxEvent(auth.adminClient, result.notification_event_id);
  }

  sendSuccess(
    res,
    { ...result, whatsapp },
    input.status === 'READY'
      ? 'Pesanan siap diambil.'
      : 'Status pesanan berhasil diperbarui.'
  );
}

export async function cancelOrder(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = cancelOrderSchema.parse(req.body);

  const { data, error } = await auth.adminClient.rpc('cancel_order_tx', {
    p_order_id: id,
    p_reason: input.reason,
    p_actor_id: auth.userId,
  });

  if (error) throw error;
  sendSuccess(res, data, 'Pesanan berhasil dibatalkan.');
}

export async function listOrderPayments(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  orderId: string
): Promise<void> {
  const { data, error } = await auth.userClient
    .from('payments')
    .select('*')
    .eq('order_id', orderId)
    .order('paid_at', { ascending: false });

  if (error) throw error;
  sendSuccess(res, { items: data ?? [] });
}

export async function recordOrderPayment(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  orderId: string
): Promise<void> {
  const input = recordPaymentSchema.parse(req.body);

  const { data, error } = await auth.adminClient.rpc('record_payment_tx', {
    p_order_id: orderId,
    p_amount: input.amount,
    p_method: input.method,
    p_cash_received: input.cash_received ?? null,
    p_reference: input.reference ?? null,
    p_send_whatsapp: input.send_whatsapp,
    p_idempotency_key: input.idempotency_key,
    p_actor_id: auth.userId,
  });

  if (error) throw error;

  const result = data as {
    payment_id: string;
    notification_event_id?: string | null;
    idempotent_replay?: boolean;
  };

  let whatsapp = null;
  if (result.notification_event_id && !result.idempotent_replay) {
    whatsapp = await dispatchOutboxEvent(auth.adminClient, result.notification_event_id);
  }

  sendSuccess(res, { ...result, whatsapp }, 'Pembayaran berhasil dicatat.', 201);
}

export async function voidPayment(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  paymentId: string
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = paymentCorrectionSchema.parse(req.body);

  const { data, error } = await auth.adminClient.rpc('void_payment_tx', {
    p_payment_id: paymentId,
    p_reason: input.reason,
    p_actor_id: auth.userId,
  });

  if (error) throw error;
  sendSuccess(res, data, 'Pembayaran berhasil dibatalkan (void).');
}

export async function refundPayment(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  paymentId: string
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = paymentCorrectionSchema.parse(req.body);

  const { data, error } = await auth.adminClient.rpc('refund_payment_tx', {
    p_payment_id: paymentId,
    p_reason: input.reason,
    p_actor_id: auth.userId,
  });

  if (error) throw error;
  sendSuccess(res, data, 'Pengembalian dana berhasil dicatat.');
}

export async function sendOrderWhatsApp(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  orderId: string
): Promise<void> {
  const input = sendOrderWhatsAppSchema.parse(req.body ?? {});

  const eventId = crypto.randomUUID();
  const { data: payload, error: payloadErr } = await auth.adminClient.rpc(
    'build_order_notification_payload',
    {
      p_order_id: orderId,
      p_event_id: eventId,
      p_event_type: input.event_type,
      p_payment_amount: null,
    }
  );

  if (payloadErr || !payload) {
    throw new AppError(404, 'NOT_FOUND', 'Pesanan tidak ditemukan.');
  }

  // For manual resend of ORDER_READY when unique index already has one, reuse/reset that outbox row
  if (input.event_type === 'ORDER_READY') {
    const { data: existingReady } = await auth.adminClient
      .from('notification_outbox')
      .select('event_id')
      .eq('order_id', orderId)
      .eq('event_type', 'ORDER_READY')
      .maybeSingle();

    if (existingReady) {
      const dispatch = await dispatchOutboxEvent(
        auth.adminClient,
        existingReady.event_id as string
      );
      sendSuccess(res, { event_id: existingReady.event_id, ...dispatch }, dispatch.message);
      return;
    }
  }

  const { error: insertErr } = await auth.adminClient.from('notification_outbox').insert({
    event_id: eventId,
    event_type: input.event_type,
    order_id: orderId,
    payload,
    status: 'PENDING',
  });

  if (insertErr) throw insertErr;

  const dispatch = await dispatchOutboxEvent(auth.adminClient, eventId);
  sendSuccess(res, { event_id: eventId, ...dispatch }, dispatch.message);
}
