import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireRole, type AuthContext } from '../middleware/auth.js';
import { getJakartaDateString } from '../utils/format.js';
import { sendSuccess } from '../utils/response.js';

export async function getReports(
  req: VercelRequest,
  res: VercelResponse,
  auth: AuthContext
): Promise<void> {
  requireRole(auth, ['OWNER']);

  const today = getJakartaDateString();
  const dateFrom =
    typeof req.query.date_from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date_from)
      ? req.query.date_from
      : today;
  const dateTo =
    typeof req.query.date_to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date_to)
      ? req.query.date_to
      : today;

  const startTs = `${dateFrom}T00:00:00+07:00`;
  const endTs = `${dateTo}T23:59:59.999+07:00`;

  const [ordersRes, paymentsRes, expensesRes, receivablesRes] = await Promise.all([
    auth.userClient
      .from('orders')
      .select(
        'id, invoice_number, subtotal, discount, total, status, payment_status, created_at, customer:customers(name, phone), payments(amount, status, method, paid_at)'
      )
      .gte('created_at', startTs)
      .lte('created_at', endTs)
      .order('created_at', { ascending: false }),
    auth.userClient
      .from('payments')
      .select('id, amount, method, status, paid_at')
      .gte('paid_at', startTs)
      .lte('paid_at', endTs),
    auth.userClient
      .from('expenses')
      .select('id, category, amount, description, expense_date, status')
      .eq('status', 'ACTIVE')
      .gte('expense_date', dateFrom)
      .lte('expense_date', dateTo)
      .order('expense_date', { ascending: false }),
    auth.userClient
      .from('orders')
      .select('id, total, status, payment_status, payments(amount, status)')
      .neq('status', 'CANCELLED')
      .in('payment_status', ['UNPAID', 'PARTIAL']),
  ]);

  if (ordersRes.error) throw ordersRes.error;
  if (paymentsRes.error) throw paymentsRes.error;
  if (expensesRes.error) throw expensesRes.error;
  if (receivablesRes.error) throw receivablesRes.error;

  const orders = ordersRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const expenses = expensesRes.data ?? [];
  const openOrders = receivablesRes.data ?? [];

  // Sales value (excluding cancelled orders)
  const totalSales = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  // Actual valid payments received in period
  const paymentsReceived = payments
    .filter((p) => p.status === 'VALID')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  // Refunds in period
  const totalRefunds = payments
    .filter((p) => p.status === 'REFUNDED')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  // Total active expenses in period
  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  // Current outstanding customer receivables across active non-cancelled orders
  let customerReceivables = 0;
  for (const ord of openOrders) {
    const paid = ((ord.payments as Array<{ amount: number; status: string }>) ?? [])
      .filter((p) => p.status === 'VALID')
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    customerReceivables += Math.max(Number(ord.total || 0) - paid, 0);
  }

  // Operational cash difference (explicitly NOT formal accounting net profit)
  const operationalCashDiff = paymentsReceived - totalExpenses;

  // Daily trend for simple revenue chart
  const dailyMap = new Map<string, { date: string; sales: number; cash_in: number; expenses: number }>();

  for (const ord of orders) {
    if (ord.status === 'CANCELLED') continue;
    const d = getJakartaDateString(new Date(ord.created_at as string));
    const bucket = dailyMap.get(d) ?? { date: d, sales: 0, cash_in: 0, expenses: 0 };
    bucket.sales += Number(ord.total || 0);
    dailyMap.set(d, bucket);
  }

  for (const pay of payments) {
    if (pay.status !== 'VALID') continue;
    const d = getJakartaDateString(new Date(pay.paid_at as string));
    const bucket = dailyMap.get(d) ?? { date: d, sales: 0, cash_in: 0, expenses: 0 };
    bucket.cash_in += Number(pay.amount || 0);
    dailyMap.set(d, bucket);
  }

  for (const exp of expenses) {
    const d = exp.expense_date as string;
    const bucket = dailyMap.get(d) ?? { date: d, sales: 0, cash_in: 0, expenses: 0 };
    bucket.expenses += Number(exp.amount || 0);
    dailyMap.set(d, bucket);
  }

  const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const transactions = orders.map((o) => {
    const paid = ((o.payments as Array<{ amount: number; status: string }>) ?? [])
      .filter((p) => p.status === 'VALID')
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    return {
      id: o.id,
      invoice_number: o.invoice_number,
      created_at: o.created_at,
      customer_name: (o.customer as { name?: string } | null)?.name ?? '-',
      customer_phone: (o.customer as { phone?: string } | null)?.phone ?? '-',
      subtotal: Number(o.subtotal || 0),
      discount: Number(o.discount || 0),
      total: Number(o.total || 0),
      paid,
      remaining: Math.max(Number(o.total || 0) - paid, 0),
      status: o.status,
      payment_status: o.payment_status,
    };
  });

  sendSuccess(res, {
    period: { date_from: dateFrom, date_to: dateTo },
    summary: {
      penjualan: totalSales,
      pembayaran_diterima: paymentsReceived,
      piutang_pelanggan: customerReceivables,
      pengembalian_dana: totalRefunds,
      pengeluaran: totalExpenses,
      selisih_kas_operasional: operationalCashDiff,
    },
    daily_trend: dailyTrend,
    transactions,
    expenses,
  });
}
