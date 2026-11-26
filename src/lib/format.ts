import type { NotificationStatus, Order, OrderStatus, PaymentMethod, PaymentStatus } from '@/types';

export function formatRupiah(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return 'Rp0';
  const rounded = Math.round(num);
  const formatted = new Intl.NumberFormat('id-ID').format(Math.abs(rounded));
  return `${rounded < 0 ? '-' : ''}Rp${formatted}`;
}

export function formatDateID(iso: string | Date | null | undefined): string {
  if (!iso) return '-';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

export function formatDateTimeID(iso: string | Date | null | undefined): string {
  if (!iso) return '-';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'RECEIVED':
      return 'Masuk';
    case 'PROCESSING':
      return 'Diproses';
    case 'READY':
      return 'Siap Diambil';
    case 'COLLECTED':
      return 'Diambil';
    case 'CANCELLED':
      return 'Dibatalkan';
  }
}

export function getPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'UNPAID':
      return 'Belum Bayar';
    case 'PARTIAL':
      return 'DP';
    case 'PAID':
      return 'Lunas';
    case 'REFUNDED':
      return 'Dikembalikan';
  }
}

export function getPaymentMethodLabel(method: PaymentMethod | 'PAY_LATER'): string {
  switch (method) {
    case 'CASH':
      return 'Tunai';
    case 'QRIS':
      return 'QRIS';
    case 'TRANSFER':
      return 'Transfer';
    case 'PAY_LATER':
      return 'Bayar Nanti';
  }
}

export function getNotificationStatusLabel(status: NotificationStatus): string {
  switch (status) {
    case 'PENDING':
      return 'Menunggu';
    case 'PROCESSING':
      return 'Mengirim';
    case 'SENT':
      return 'Terkirim';
    case 'DELIVERED':
      return 'Diterima';
    case 'READ':
      return 'Dibaca';
    case 'FAILED':
      return 'Gagal';
  }
}

export function getOrderPaidTotal(order: Pick<Order, 'payments'>): number {
  return (order.payments ?? [])
    .filter((p) => p.status === 'VALID')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
}

export function buildManualWhatsAppUrl(order: Order, businessName = 'Gleh Laundry'): string {
  const phone = (order.customer?.phone ?? '').replace(/[^\d]/g, '');
  const paid = getOrderPaidTotal(order);
  const remaining = Math.max(Number(order.total) - paid, 0);
  const itemLines = (order.items ?? [])
    .map(
      (i) =>
        `${i.service_name_snapshot}\n${i.quantity} ${i.unit_snapshot} x ${formatRupiah(i.unit_price_snapshot)} = ${formatRupiah(i.subtotal)}`
    )
    .join('\n\n');

  const text = [
    `*${businessName.toUpperCase()}*`,
    'Bersih, Harum dan Cepat.',
    '',
    `Halo, Kak ${order.customer?.name ?? 'Pelanggan'}.`,
    'Pesanan laundry Anda telah kami terima.',
    '',
    '*STRUK TRANSAKSI*',
    `No. Pesanan: ${order.invoice_number}`,
    `Tanggal: ${formatDateID(order.created_at)}`,
    '',
    itemLines,
    '',
    `Subtotal: ${formatRupiah(order.subtotal)}`,
    `Diskon: ${formatRupiah(order.discount)}`,
    `*Total: ${formatRupiah(order.total)}*`,
    `Dibayar: ${formatRupiah(paid)}`,
    `Sisa pembayaran: ${formatRupiah(remaining)}`,
    `Status: ${getPaymentStatusLabel(order.payment_status)}`,
    `Estimasi selesai: ${formatDateID(order.estimated_finish_at)}`,
    '',
    `Terima kasih telah memilih ${businessName}.`,
  ].join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
