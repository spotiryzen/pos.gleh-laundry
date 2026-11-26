import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireRole, type AuthContext } from '../middleware/auth.js';
import { AppError, sendSuccess } from '../utils/response.js';
import { inviteEmployeeSchema, updateEmployeeSchema } from '../validators/schemas.js';

export async function listEmployees(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  requireRole(auth, ['OWNER']);

  const { data: profiles, error } = await auth.userClient
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) throw error;

  // Enrich with emails from Supabase Auth via adminClient (OWNER-only)
  const { data: usersPage } = await auth.adminClient.auth.admin.listUsers({ perPage: 200 });
  const emailMap = new Map<string, string>();
  for (const u of usersPage?.users ?? []) {
    if (u.email) emailMap.set(u.id, u.email);
  }

  const items = (profiles ?? []).map((p) => ({
    ...p,
    email: emailMap.get(p.id as string) ?? '',
  }));

  sendSuccess(res, { items });
}

export async function createEmployee(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = inviteEmployeeSchema.parse(req.body);

  let createdUserId: string;
  if (input.password) {
    const { data, error } = await auth.adminClient.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { full_name: input.full_name },
    });
    if (error || !data.user) {
      throw new AppError(400, 'EMPLOYEE_CREATE_FAILED', error?.message ?? 'Gagal membuat akun karyawan.');
    }
    createdUserId = data.user.id;
  } else {
    const { data, error } = await auth.adminClient.auth.admin.inviteUserByEmail(input.email, {
      data: { full_name: input.full_name },
    });
    if (error || !data.user) {
      throw new AppError(400, 'EMPLOYEE_INVITE_FAILED', error?.message ?? 'Gagal mengundang karyawan.');
    }
    createdUserId = data.user.id;
  }

  const { data: profile, error: profileErr } = await auth.adminClient
    .from('profiles')
    .upsert({
      id: createdUserId,
      full_name: input.full_name,
      role: input.role,
      is_active: true,
    })
    .select('*')
    .single();

  if (profileErr) throw profileErr;

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'EMPLOYEE_CREATED',
    entity_type: 'profiles',
    entity_id: createdUserId,
    new_data: { full_name: input.full_name, email: input.email, role: input.role },
  });

  sendSuccess(res, { ...profile, email: input.email }, 'Akun karyawan berhasil dibuat.', 201);
}

export async function updateEmployee(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  requireRole(auth, ['OWNER']);
  const input = updateEmployeeSchema.parse(req.body);

  if (id === auth.userId) {
    if (input.role !== undefined && input.role !== auth.role) {
      throw new AppError(400, 'SELF_ROLE_CHANGE', 'Anda tidak dapat mengubah peran akun Anda sendiri.');
    }
    if (input.is_active === false) {
      throw new AppError(400, 'SELF_DEACTIVATE', 'Anda tidak dapat menonaktifkan akun Anda sendiri.');
    }
  }

  const { data: oldData } = await auth.adminClient
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single();

  if (!oldData) {
    throw new AppError(404, 'NOT_FOUND', 'Akun karyawan tidak ditemukan.');
  }

  const { data, error } = await auth.adminClient
    .from('profiles')
    .update(input)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'EMPLOYEE_UPDATED',
    entity_type: 'profiles',
    entity_id: id,
    old_data: oldData,
    new_data: data,
  });

  sendSuccess(res, data, 'Data karyawan berhasil diperbarui.');
}

export async function deactivateEmployee(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext,
  id: string
): Promise<void> {
  requireRole(auth, ['OWNER']);

  if (id === auth.userId) {
    throw new AppError(400, 'SELF_DEACTIVATE', 'Anda tidak dapat menonaktifkan akun Anda sendiri.');
  }

  const { data, error } = await auth.adminClient
    .from('profiles')
    .update({ is_active: false })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  if (!data) throw new AppError(404, 'NOT_FOUND', 'Akun karyawan tidak ditemukan.');

  await auth.adminClient.from('audit_logs').insert({
    user_id: auth.userId,
    action: 'EMPLOYEE_DEACTIVATED',
    entity_type: 'profiles',
    entity_id: id,
    new_data: { is_active: false },
  });

  sendSuccess(res, data, 'Akun karyawan berhasil dinonaktifkan.');
}
