import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireRole, type AuthContext } from '../middleware/auth.js';
import { AppError, sendSuccess } from '../utils/response.js';
import { createServiceSchema, updateServiceSchema } from '../validators/schemas.js';

export async function listServices(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  const statusFilter = req.query.status as string | undefined; // 'active' | 'inactive' | 'all'
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  let builder = auth.userClient
    .from('services')
    .select('*')
    .order('is_active', { ascending: false })
    .order('name', { ascending: true });

  if (statusFilter === 'active') {
    builder = builder.eq('is_active', true);
  } else if (statusFilter === 'inactive') {
    builder = builder.eq('is_active', false);
  }

  if (search) {
    const q = search.replace(/[%_]/g, '');
    builder = builder.ilike('name', `%${q}%`);
  }

  const { data, error } = await builder;
  if (error) throw error;

  sendSuccess(res, { items: data ?? [] });
}

export async function createService(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = createServiceSchema.parse(req.body);

  const { data, error } = await auth.userClient
    .from('services')
    .insert({
      name: input.name,
      unit: input.unit,
      price: input.price,
      duration_hours: input.duration_hours,
      is_active: input.is_active ?? true,
    })
    .select('*')
    .single();

  if (error) throw error;

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'SERVICE_CREATED',
    entity_type: 'services',
    entity_id: String(data.id),
    new_data: data,
  });

  sendSuccess(res, data, 'Layanan berhasil ditambahkan.', 201);
}

export async function getService(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  const { data, error } = await auth.userClient
    .from('services')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    throw new AppError(404, 'NOT_FOUND', 'Layanan tidak ditemukan.');
  }

  sendSuccess(res, data);
}

export async function updateService(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = updateServiceSchema.parse(req.body);

  const { data: oldData } = await auth.userClient
    .from('services')
    .select('*')
    .eq('id', id)
    .single();

  if (!oldData) {
    throw new AppError(404, 'NOT_FOUND', 'Layanan tidak ditemukan.');
  }

  const { data, error } = await auth.userClient
    .from('services')
    .update(input)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'SERVICE_UPDATED',
    entity_type: 'services',
    entity_id: id,
    old_data: oldData,
    new_data: data,
  });

  sendSuccess(res, data, 'Layanan berhasil diperbarui.');
}

export async function deactivateService(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  requireRole(auth, ['OWNER']);

  const { data, error } = await auth.userClient
    .from('services')
    .update({ is_active: false })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  if (!data) throw new AppError(404, 'NOT_FOUND', 'Layanan tidak ditemukan.');

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'SERVICE_DEACTIVATED',
    entity_type: 'services',
    entity_id: id,
    new_data: { is_active: false },
  });

  sendSuccess(res, data, 'Layanan berhasil dinonaktifkan.');
}
