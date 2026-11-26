import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});

// Customers
export const createCustomerSchema = z.object({
  name: z.string().trim().min(2, 'Nama pelanggan minimal 2 karakter').max(120),
  phone: z.string().trim().min(8, 'Nomor WhatsApp minimal 8 digit').max(25),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  whatsapp_consent: z.boolean().default(true),
});

export const updateCustomerSchema = createCustomerSchema.partial();

// Services
export const createServiceSchema = z.object({
  name: z.string().trim().min(2, 'Nama layanan minimal 2 karakter').max(120),
  unit: z.enum(['kg', 'pcs', 'pasang']),
  price: z.coerce.number().min(0, 'Harga tidak boleh negatif').max(100_000_000),
  duration_hours: z.coerce.number().int().min(1, 'Estimasi minimal 1 jam').max(720),
  is_active: z.boolean().optional().default(true),
});

export const updateServiceSchema = createServiceSchema.partial();

// Orders
export const orderItemInputSchema = z.object({
  service_id: z.string().uuid('Layanan tidak valid'),
  quantity: z.coerce.number().positive('Jumlah harus lebih dari 0').max(10_000),
});

export const createOrderSchema = z.object({
  customer_id: z.string().uuid('Pelanggan wajib dipilih'),
  items: z.array(orderItemInputSchema).min(1, 'Minimal pilih satu layanan'),
  discount: z.coerce.number().min(0).default(0),
  payment_method: z.enum(['CASH', 'QRIS', 'TRANSFER', 'PAY_LATER']).default('PAY_LATER'),
  amount_paid: z.coerce.number().min(0).default(0),
  cash_received: z.coerce.number().min(0).optional().nullable(),
  payment_reference: z.string().trim().max(120).optional().nullable(),
  estimated_finish_at: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  send_whatsapp: z.boolean().default(true),
  idempotency_key: z.string().trim().min(8).max(120),
});

export const updateOrderSchema = z.object({
  notes: z.string().trim().max(500).optional().nullable(),
  estimated_finish_at: z.string().datetime().optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['RECEIVED', 'PROCESSING', 'READY', 'COLLECTED']),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Alasan pembatalan minimal 3 karakter').max(300),
});

// Payments
export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive('Jumlah pembayaran harus lebih dari 0'),
  method: z.enum(['CASH', 'QRIS', 'TRANSFER']),
  cash_received: z.coerce.number().min(0).optional().nullable(),
  reference: z.string().trim().max(120).optional().nullable(),
  send_whatsapp: z.boolean().default(false),
  idempotency_key: z.string().trim().min(8).max(120),
});

export const paymentCorrectionSchema = z.object({
  reason: z.string().trim().min(3, 'Alasan koreksi minimal 3 karakter').max(300),
});

// Expenses
export const EXPENSE_CATEGORIES = [
  'Deterjen',
  'Pewangi',
  'Listrik',
  'Air',
  'Gaji',
  'Kemasan',
  'Perawatan mesin',
  'Transportasi',
  'Lainnya',
] as const;

export const createExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.coerce.number().positive('Nominal pengeluaran harus lebih dari 0'),
  description: z.string().trim().min(2, 'Keterangan minimal 2 karakter').max(300),
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD'),
});

export const updateExpenseSchema = createExpenseSchema.partial();

// Employees
export const inviteEmployeeSchema = z.object({
  full_name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter').max(120),
  email: z.string().trim().email('Format email tidak valid'),
  role: z.enum(['OWNER', 'CASHIER']).default('CASHIER'),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(72).optional(),
});

export const updateEmployeeSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['OWNER', 'CASHIER']).optional(),
  is_active: z.boolean().optional(),
});

// Settings
export const updateSettingsSchema = z.object({
  business_name: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().min(2).max(160).optional(),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(25).optional(),
  operating_hours: z.string().trim().max(120).optional(),
  allow_unpaid_collection: z.boolean().optional(),
  receipt_footer: z.string().trim().max(300).optional(),
  test_whatsapp_phone: z.string().trim().max(25).optional().nullable(),
});

// Notifications & Webhooks
export const sendOrderWhatsAppSchema = z.object({
  event_type: z.enum(['ORDER_CREATED', 'ORDER_READY', 'PAYMENT_RECEIVED']).default('ORDER_CREATED'),
});

export const claimNotificationsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  lease_seconds: z.coerce.number().int().min(30).max(900).default(300),
});

export const n8nStatusCallbackSchema = z.object({
  event_id: z.string().uuid(),
  status: z.enum(['SENT', 'DELIVERED', 'READ', 'FAILED']),
  provider_message_id: z.string().max(200).optional().nullable(),
  error_message: z.string().max(500).optional().nullable(),
  timestamp: z.string().optional(),
});
