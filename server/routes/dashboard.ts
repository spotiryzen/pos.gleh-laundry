import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { AuthContext } from '../middleware/auth.js';
import { getJakartaDateString } from '../utils/format.js';
import { sendSuccess } from '../utils/response.js';

export async function handleDashboard(
  _req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  const todayStr = getJakartaDateString();
  const startOfDay = `${todayStr}T00:00:00+07:00`;
  const endOfDay = `${todayStr}T23:59:59.999+07:00`;
  const soonThreshold = new Date(Date.now() + 6 * 3600_000).toISOString();

  // Parallel reads using user-scoped RLS client
  const [processingRes, readyRes, recentRes, approachingRes, todayPaymentsRes] = await Promise.all([
    auth.userClient
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .in('status', ['RECEIVED', 'PROCESSING']),
    auth.userClient
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'READY'),
    auth.userClient
      .from('orders')
      .select(
        'id, invoice_number, total, status, payment_status, estimated_finish_at, created_at, customer:customers(id, name, phone), items:order_items(service_name_snapshot, quantity, unit_snapshot)'
      )
      .order('created_at', { ascending: false })
      .limit(10),
    auth.userClient
      .from('orders')
      .select(
        'id, invoice_number, status, payment_status, estimated_finish_at, customer:customers(id, name, phone)'
      )
      .in('status', ['RECEIVED', 'PROCESSING'])
      .lte('estimated_finish_at', soonThreshold)
      .order('estimated_finish_at', { ascending: true })
      .limit(5),
    auth.role === 'OWNER'
      ? auth.userClient
          .from('payments')
          .select('amount, status')
          .eq('status', 'VALID')
          .gte('paid_at', startOfDay)
          .lte('paid_at', endOfDay)
      : Promise.resolve({ data: null, error: null }),
  ]);

  let todayRevenue: number | null = null;
  if (auth.role === 'OWNER' && todayPaymentsRes.data) {
    todayRevenue = todayPaymentsRes.data.reduce(
      (sum, row) => sum + Number((row as { amount: number }).amount || 0),
      0
    );
  }

  sendSuccess(res, {
    role: auth.role,
    business_date: todayStr,
    metrics: {
      today_revenue: todayRevenue,
      in_progress_count: processingRes.count ?? 0,
      ready_count: readyRes.count ?? 0,
    },
    recent_orders: recentRes.data ?? [],
    approaching_orders: approachingRes.data ?? [],
  });
}
