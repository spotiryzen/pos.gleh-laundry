import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireRole, type AuthContext } from '../middleware/auth.js';
import { AppError, sendSuccess } from '../utils/response.js';
import {
  createExpenseSchema,
  paginationQuerySchema,
  updateExpenseSchema,
} from '../validators/schemas.js';

export async function listExpenses(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const query = paginationQuerySchema.parse(req.query);
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const dateFrom = typeof req.query.date_from === 'string' ? req.query.date_from : undefined;
  const dateTo = typeof req.query.date_to === 'string' ? req.query.date_to : undefined;
  const includeArchived = req.query.archived === 'true';

  const from = (query.page - 1) * query.limit;
  const to = from + query.limit - 1;

  let builder = auth.userClient
    .from('expenses')
    .select('*', { count: 'exact' })
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (!includeArchived) {
    builder = builder.eq('status', 'ACTIVE');
  }
  if (category && category !== 'ALL') {
    builder = builder.eq('category', category);
  }
  if (dateFrom) {
    builder = builder.gte('expense_date', dateFrom);
  }
  if (dateTo) {
    builder = builder.lte('expense_date', dateTo);
  }
  if (query.search) {
    const q = query.search.replace(/[%_]/g, '');
    builder = builder.ilike('description', `%${q}%`);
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

export async function createExpense(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = createExpenseSchema.parse(req.body);

  const { data, error } = await auth.userClient
    .from('expenses')
    .insert({
      category: input.category,
      amount: input.amount,
      description: input.description,
      expense_date: input.expense_date,
      status: 'ACTIVE',
      created_by: auth.userId,
    })
    .select('*')
    .single();

  if (error) throw error;

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'EXPENSE_CREATED',
    entity_type: 'expenses',
    entity_id: String(data.id),
    new_data: data,
  });

  sendSuccess(res, data, 'Pengeluaran berhasil dicatat.', 201);
}

export async function getExpense(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const { data, error } = await auth.userClient
    .from('expenses')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    throw new AppError(404, 'NOT_FOUND', 'Data pengeluaran tidak ditemukan.');
  }

  sendSuccess(res, data);
}

export async function updateExpense(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = updateExpenseSchema.parse(req.body);

  const { data: oldData } = await auth.userClient
    .from('expenses')
    .select('*')
    .eq('id', id)
    .single();

  if (!oldData) {
    throw new AppError(404, 'NOT_FOUND', 'Data pengeluaran tidak ditemukan.');
  }

  const { data, error } = await auth.userClient
    .from('expenses')
    .update(input)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'EXPENSE_UPDATED',
    entity_type: 'expenses',
    entity_id: id,
    old_data: oldData,
    new_data: data,
  });

  sendSuccess(res, data, 'Pengeluaran berhasil diperbarui.');
}

export async function archiveExpense(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  requireRole(auth, ['OWNER']);

  const { data, error } = await auth.userClient
    .from('expenses')
    .update({ status: 'ARCHIVED' })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  if (!data) throw new AppError(404, 'NOT_FOUND', 'Data pengeluaran tidak ditemukan.');

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'EXPENSE_ARCHIVED',
    entity_type: 'expenses',
    entity_id: id,
    new_data: { status: 'ARCHIVED' },
  });

  sendSuccess(res, data, 'Pengeluaran berhasil diarsipkan.');
}
