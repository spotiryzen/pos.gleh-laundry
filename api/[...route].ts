import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authenticateRequest } from '../server/middleware/auth.js';
import {
  archiveCustomer,
  createCustomer,
  getCustomer,
  listCustomers,
  updateCustomer,
} from '../server/routes/customers.js';
import { handleDashboard } from '../server/routes/dashboard.js';
import {
  createEmployee,
  deactivateEmployee,
  listEmployees,
  updateEmployee,
} from '../server/routes/employees.js';
import {
  archiveExpense,
  createExpense,
  getExpense,
  listExpenses,
  updateExpense,
} from '../server/routes/expenses.js';
import {
  claimPendingNotifications,
  handleMetaWebhookProxy,
  handleN8nStatusCallback,
  listNotifications,
  retryNotification,
} from '../server/routes/notifications.js';
import {
  cancelOrder,
  createOrder,
  getOrder,
  listOrderPayments,
  listOrders,
  recordOrderPayment,
  refundPayment,
  sendOrderWhatsApp,
  updateOrder,
  updateOrderStatus,
  voidPayment,
} from '../server/routes/orders.js';
import { getReports } from '../server/routes/reports.js';
import {
  createService,
  deactivateService,
  getService,
  listServices,
  updateService,
} from '../server/routes/services.js';
import {
  getSettings,
  testWhatsAppIntegration,
  updateSettings,
} from '../server/routes/settings.js';
import { AppError, handleApiError } from '../server/utils/response.js';

function getSegments(req: VercelRequest): string[] {
  const url = req.url ?? '';
  const pathname = url.split('?')[0] ?? '';
  const cleaned = pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
  return cleaned ? cleaned.split('/') : [];
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const method = (req.method ?? 'GET').toUpperCase();
    const seg = getSegments(req);

    // 1. Machine-to-machine / webhook endpoints (use dedicated secret / HMAC auth)
    if (seg[0] === 'internal' && seg[1] === 'notifications' && seg[2] === 'claim' && method === 'POST') {
      await claimPendingNotifications(req, res);
      return;
    }

    if (seg[0] === 'webhooks' && seg[1] === 'n8n' && seg[2] === 'status' && method === 'POST') {
      await handleN8nStatusCallback(req, res);
      return;
    }

    if (seg[0] === 'webhooks' && seg[1] === 'meta' && seg[2] === 'whatsapp' && (method === 'GET' || method === 'POST')) {
      await handleMetaWebhookProxy(req, res);
      return;
    }

    // 2. All staff-facing endpoints require verified Supabase Auth session + active profile
    const auth = await authenticateRequest(req);

    // Dashboard
    if (seg[0] === 'dashboard' && seg.length === 1 && method === 'GET') {
      await handleDashboard(req, res, auth);
      return;
    }

    // Customers
    if (seg[0] === 'customers') {
      if (seg.length === 1 && method === 'GET') return await listCustomers(req, res, auth);
      if (seg.length === 1 && method === 'POST') return await createCustomer(req, res, auth);
      if (seg.length === 2 && seg[1]) {
        if (method === 'GET') return await getCustomer(req, res, auth, seg[1]);
        if (method === 'PATCH') return await updateCustomer(req, res, auth, seg[1]);
        if (method === 'DELETE') return await archiveCustomer(req, res, auth, seg[1]);
      }
    }

    // Services
    if (seg[0] === 'services') {
      if (seg.length === 1 && method === 'GET') return await listServices(req, res, auth);
      if (seg.length === 1 && method === 'POST') return await createService(req, res, auth);
      if (seg.length === 2 && seg[1]) {
        if (method === 'GET') return await getService(req, res, auth, seg[1]);
        if (method === 'PATCH') return await updateService(req, res, auth, seg[1]);
        if (method === 'DELETE') return await deactivateService(req, res, auth, seg[1]);
      }
    }

    // Orders & nested sub-routes
    if (seg[0] === 'orders') {
      if (seg.length === 1 && method === 'GET') return await listOrders(req, res, auth);
      if (seg.length === 1 && method === 'POST') return await createOrder(req, res, auth);
      if (seg.length === 2 && seg[1]) {
        if (method === 'GET') return await getOrder(req, res, auth, seg[1]);
        if (method === 'PATCH') return await updateOrder(req, res, auth, seg[1]);
      }
      if (seg.length === 3 && seg[1]) {
        if (seg[2] === 'status' && method === 'PATCH') return await updateOrderStatus(req, res, auth, seg[1]);
        if (seg[2] === 'cancel' && method === 'POST') return await cancelOrder(req, res, auth, seg[1]);
        if (seg[2] === 'payments' && method === 'GET') return await listOrderPayments(req, res, auth, seg[1]);
        if (seg[2] === 'payments' && method === 'POST') return await recordOrderPayment(req, res, auth, seg[1]);
        if (seg[2] === 'whatsapp' && method === 'POST') return await sendOrderWhatsApp(req, res, auth, seg[1]);
      }
    }

    // Payments corrections
    if (seg[0] === 'payments' && seg.length === 3 && seg[1] && method === 'POST') {
      if (seg[2] === 'void') return await voidPayment(req, res, auth, seg[1]);
      if (seg[2] === 'refund') return await refundPayment(req, res, auth, seg[1]);
    }

    // Expenses
    if (seg[0] === 'expenses') {
      if (seg.length === 1 && method === 'GET') return await listExpenses(req, res, auth);
      if (seg.length === 1 && method === 'POST') return await createExpense(req, res, auth);
      if (seg.length === 2 && seg[1]) {
        if (method === 'GET') return await getExpense(req, res, auth, seg[1]);
        if (method === 'PATCH') return await updateExpense(req, res, auth, seg[1]);
        if (method === 'DELETE') return await archiveExpense(req, res, auth, seg[1]);
      }
    }

    // Reports
    if (seg[0] === 'reports' && seg.length === 1 && method === 'GET') {
      await getReports(req, res, auth);
      return;
    }

    // Employees
    if (seg[0] === 'employees') {
      if (seg.length === 1 && method === 'GET') return await listEmployees(req, res, auth);
      if (seg.length === 1 && method === 'POST') return await createEmployee(req, res, auth);
      if (seg.length === 2 && seg[1]) {
        if (method === 'PATCH') return await updateEmployee(req, res, auth, seg[1]);
        if (method === 'DELETE') return await deactivateEmployee(req, res, auth, seg[1]);
      }
    }

    // Settings
    if (seg[0] === 'settings') {
      if (seg.length === 1 && method === 'GET') return await getSettings(req, res, auth);
      if (seg.length === 1 && method === 'PATCH') return await updateSettings(req, res, auth);
      if (seg.length === 2 && seg[1] === 'test-whatsapp' && method === 'POST') {
        return await testWhatsAppIntegration(req, res, auth);
      }
    }

    // Notifications
    if (seg[0] === 'notifications') {
      if (seg.length === 1 && method === 'GET') return await listNotifications(req, res, auth);
      if (seg.length === 3 && seg[1] && seg[2] === 'retry' && method === 'POST') {
        return await retryNotification(req, res, auth, seg[1]);
      }
    }

    throw new AppError(404, 'ROUTE_NOT_FOUND', 'Endpoint API tidak ditemukan.');
  } catch (err) {
    handleApiError(res, err);
  }
}
