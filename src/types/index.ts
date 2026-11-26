export type UserRole = 'OWNER' | 'CASHIER';
export type ServiceUnit = 'kg' | 'pcs' | 'pasang';
export type OrderStatus = 'RECEIVED' | 'PROCESSING' | 'READY' | 'COLLECTED' | 'CANCELLED';
export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED';
export type PaymentMethod = 'CASH' | 'QRIS' | 'TRANSFER';
export type NotificationStatus = 'PENDING' | 'PROCESSING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  email?: string;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string | null;
  notes: string | null;
  whatsapp_consent: boolean;
  consent_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  outstanding_balance?: number;
  orders?: Order[];
}

export interface Service {
  id: string;
  name: string;
  unit: ServiceUnit;
  price: number;
  duration_hours: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  service_id: string;
  service_name_snapshot: string;
  unit_snapshot: ServiceUnit;
  quantity: number;
  unit_price_snapshot: number;
  subtotal: number;
}

export interface Payment {
  id: string;
  order_id: string;
  amount: number;
  method: PaymentMethod;
  status: 'VALID' | 'VOIDED' | 'REFUNDED';
  reference: string | null;
  cash_received: number | null;
  cash_change: number | null;
  paid_at: string;
  voided_at: string | null;
  void_reason: string | null;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  previous_status: OrderStatus | null;
  new_status: OrderStatus;
  changed_by: string;
  created_at: string;
}

export interface NotificationOutbox {
  id: string;
  event_id: string;
  event_type: 'ORDER_CREATED' | 'ORDER_READY' | 'PAYMENT_RECEIVED';
  order_id: string;
  status: NotificationStatus;
  attempts: number;
  max_attempts: number;
  next_attempt_at: string;
  provider_message_id: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  order?: {
    invoice_number: string;
    customer?: { name: string; phone: string };
  };
}

export interface Order {
  id: string;
  invoice_number: string;
  customer_id: string;
  subtotal: number;
  discount: number;
  total: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  estimated_finish_at: string;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  customer?: Customer;
  items?: OrderItem[];
  payments?: Payment[];
  status_history?: OrderStatusHistory[];
  notifications?: NotificationOutbox[];
}

export interface Expense {
  id: string;
  category: string;
  amount: number;
  description: string;
  expense_date: string;
  status: 'ACTIVE' | 'ARCHIVED';
  created_at: string;
}

export interface BusinessSettings {
  id: number;
  business_name: string;
  tagline: string;
  address: string;
  phone: string;
  logo_path: string;
  currency: string;
  timezone: string;
  operating_hours: string;
  allow_unpaid_collection: boolean;
  receipt_footer: string;
  test_whatsapp_phone: string | null;
  updated_at: string;
}

export interface IntegrationStatus {
  n8n_configured: boolean;
  last_successful_webhook_at: string | null;
  last_successful_delivery_at: string | null;
  failed_notification_count: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}
