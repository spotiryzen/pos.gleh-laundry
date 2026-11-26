import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { AuthContext } from '../middleware/auth.js';
import { normalizeIndonesianPhone } from '../utils/phone.js';
import { AppError, sendSuccess } from '../utils/response.js';
import {
  createCustomerSchema,
  paginationQuerySchema,
  updateCustomerSchema,
} from '../validators/schemas.js';

export async function listCustomers(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  const query = paginationQuerySchema.parse(req.query);
  const includeArchived = req.query.archived === 'true';
  const from = (query.page - 1) * query.limit;
  const to = from + query.limit - 1;

  let builder = auth.userClient
    .from('customers')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (!includeArchived) {
    builder = builder.is('archived_at', null);
  }

  if (query.search) {
    const q = query.search.replace(/[%_]/g, '');
    builder = builder.or(`name.ilike.%${q}%,phone.ilike.%${q}%`);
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

export async function createCustomer(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  const input = createCustomerSchema.parse(req.body);
  let normalizedPhone: string;
  try {
    normalizedPhone = normalizeIndonesianPhone(input.phone);
  } catch (err) {
    throw new AppError(
      400,
      'INVALID_PHONE',
      err instanceof Error ? err.message : 'Format nomor WhatsApp tidak valid.'
    );
  }

  const { data: existing } = await auth.userClient
    .from('customers')
    .select('id, name')
    .eq('phone', normalizedPhone)
    .maybeSingle();

  if (existing) {
    throw new AppError(
      409,
      'DUPLICATE_PHONE',
      `Nomor WhatsApp sudah terdaftar atas nama ${existing.name}.`
    );
  }

  const { data, error } = await auth.userClient
    .from('customers')
    .insert({
      name: input.name,
      phone: normalizedPhone,
      address: input.address || null,
      notes: input.notes || null,
      whatsapp_consent: input.whatsapp_consent,
      consent_at: input.whatsapp_consent ? new Date().toISOString() : null,
    })
    .select('*')
    .single();

  if (error) throw error;
  sendSuccess(res, data, 'Pelanggan berhasil ditambahkan.', 201);
}

export async function getCustomer(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  const { data: customer, error } = await auth.userClient
    .from('customers')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !customer) {
    throw new AppError(404, 'NOT_FOUND', 'Pelanggan tidak ditemukan.');
  }

  const { data: orders } = await auth.userClient
    .from('orders')
    .select(
      'id, invoice_number, total, status, payment_status, created_at, estimated_finish_at, payments(amount, status)'
    )
    .eq('customer_id', id)
    .order('created_at', { ascending: false })
    .limit(50);

  let outstandingBalance = 0;
  for (const order of orders ?? []) {
    if (order.status === 'CANCELLED') continue;
    const validPaid = ((order.payments as Array<{ amount: number; status: string }>) ?? [])
      .filter((p) => p.status === 'VALID')
      .reduce((sum, p) => sum + Number(p.amount), 0);
    outstandingBalance += Math.max(Number(order.total) - validPaid, 0);
  }

  sendSuccess(res, {
    ...customer,
    outstanding_balance: outstandingBalance,
    orders: orders ?? [],
  });
}

export async function updateCustomer(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  const input = updateCustomerSchema.parse(req.body);
  const updates: Record<string, unknown> = {};

  if (input.name !== undefined) updates.name = input.name;
  if (input.address !== undefined) updates.address = input.address || null;
  if (input.notes !== undefined) updates.notes = input.notes || null;
  if (input.whatsapp_consent !== undefined) {
    updates.whatsapp_consent = input.whatsapp_consent;
    if (input.whatsapp_consent) updates.consent_at = new Date().toISOString();
  }
  if (input.phone !== undefined) {
    try {
      updates.phone = normalizeIndonesianPhone(input.phone);
    } catch (err) {
      throw new AppError(
        400,
        'INVALID_PHONE',
        err instanceof Error ? err.message : 'Format nomor WhatsApp tidak valid.'
      );
    }
  }

  const { data, error } = await auth.userClient
    .from('customers')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  if (!data) throw new AppError(404, 'NOT_FOUND', 'Pelanggan tidak ditemukan.');

  sendSuccess(res, data, 'Data pelanggan berhasil diperbarui.');
}

export async function archiveCustomer(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  // Never permanently delete customers with historical orders; archive safely
  const { data, error } = await auth.userClient
    .from('customers')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  if (!data) throw new AppError(404, 'NOT_FOUND', 'Pelanggan tidak ditemukan.');

  sendSuccess(res, data, 'Pelanggan berhasil diarsipkan.');
}
