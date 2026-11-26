import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  ExternalLink,
  MessageCircle,
  Printer,
  Search,
  XCircle,
} from 'lucide-react';
import {
  Button,
  EmptyState,
  Input,
  Label,
  Modal,
  Select,
  StatusBadge,
  Textarea,
  useToast,
} from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { ReceiptModal } from '@/features/receipts/ReceiptModal';
import { apiFetch } from '@/lib/api';
import {
  buildManualWhatsAppUrl,
  formatDateID,
  formatDateTimeID,
  formatRupiah,
  getNotificationStatusLabel,
  getOrderPaidTotal,
  getOrderStatusLabel,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BusinessSettings, Order, OrderStatus, Pagination, PaymentMethod } from '@/types';

const STATUS_TABS: Array<{ key: string; label: string }> = [
  { key: 'ALL', label: 'Semua' },
  { key: 'RECEIVED', label: 'Masuk' },
  { key: 'PROCESSING', label: 'Diproses' },
  { key: 'READY', label: 'Siap Diambil' },
  { key: 'COLLECTED', label: 'Diambil' },
];

const NEXT_STATUS: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  RECEIVED: { next: 'PROCESSING', label: 'Mulai Proses' },
  PROCESSING: { next: 'READY', label: 'Tandai Siap Diambil' },
  READY: { next: 'COLLECTED', label: 'Tandai Diambil' },
};

export function OrdersPage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [statusTab, setStatusTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    searchParams.get('detail')
  );
  const [receiptOpen, setReceiptOpen] = useState(false);

  // Payment modal state
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH');
  const [payCashReceived, setPayCashReceived] = useState('');
  const [payRef, setPayRef] = useState('');
  const [paySendWa, setPaySendWa] = useState(true);

  // Cancel / void / refund reason modal
  const [actionModal, setActionModal] = useState<{
    type: 'cancel' | 'void' | 'refund';
    targetId: string;
    title: string;
  } | null>(null);
  const [actionReason, setActionReason] = useState('');

  useEffect(() => {
    const detailParam = searchParams.get('detail');
    if (detailParam) setSelectedOrderId(detailParam);
  }, [searchParams]);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['orders', statusTab, search, dateFrom, dateTo, page],
    queryFn: async () =>
      (
        await apiFetch<{ items: Order[]; pagination: Pagination }>('/orders', {
          params: {
            status: statusTab,
            search,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            page,
            limit: 15,
          },
        })
      ).data,
  });

  const { data: orderDetail, isLoading: loadingDetail } = useQuery({
    queryKey: ['order-detail', selectedOrderId],
    enabled: Boolean(selectedOrderId),
    queryFn: async () => (await apiFetch<Order>(`/orders/${selectedOrderId}`)).data,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await apiFetch<{ settings: BusinessSettings }>('/settings')).data.settings,
  });

  function refreshAll() {
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    void queryClient.invalidateQueries({ queryKey: ['order-detail', selectedOrderId] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrderStatus }) =>
      apiFetch(`/orders/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: (res) => {
      toast(res.message || 'Status pesanan diperbarui.');
      refreshAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: async () => {
      if (!orderDetail) return;
      return apiFetch(`/orders/${orderDetail.id}/payments`, {
        method: 'POST',
        body: {
          amount: Number(payAmount),
          method: payMethod,
          cash_received: payMethod === 'CASH' && payCashReceived ? Number(payCashReceived) : null,
          reference: payRef.trim() || null,
          send_whatsapp: paySendWa,
          idempotency_key: `pay-${orderDetail.id}-${Date.now()}`,
        },
      });
    },
    onSuccess: () => {
      toast('Pembayaran berhasil dicatat.');
      setPayModalOpen(false);
      setPayAmount('');
      setPayCashReceived('');
      setPayRef('');
      refreshAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const resendWaMutation = useMutation({
    mutationFn: async ({ id, eventType }: { id: string; eventType: 'ORDER_CREATED' | 'ORDER_READY' }) =>
      apiFetch(`/orders/${id}/whatsapp`, {
        method: 'POST',
        body: { event_type: eventType },
      }),
    onSuccess: (res) => {
      toast(res.message || 'Struk sedang dikirim.');
      refreshAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const correctionMutation = useMutation({
    mutationFn: async () => {
      if (!actionModal) return;
      if (actionModal.type === 'cancel') {
        return apiFetch(`/orders/${actionModal.targetId}/cancel`, {
          method: 'POST',
          body: { reason: actionReason.trim() },
        });
      }
      if (actionModal.type === 'void') {
        return apiFetch(`/payments/${actionModal.targetId}/void`, {
          method: 'POST',
          body: { reason: actionReason.trim() },
        });
      }
      return apiFetch(`/payments/${actionModal.targetId}/refund`, {
        method: 'POST',
        body: { reason: actionReason.trim() },
      });
    },
    onSuccess: (res) => {
      toast(res?.message || 'Perubahan berhasil disimpan.');
      setActionModal(null);
      setActionReason('');
      refreshAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  function closeDetail() {
    setSelectedOrderId(null);
    searchParams.delete('detail');
    setSearchParams(searchParams, { replace: true });
  }

  const paidTotal = orderDetail ? getOrderPaidTotal(orderDetail) : 0;
  const remainingTotal = orderDetail ? Math.max(Number(orderDetail.total) - paidTotal, 0) : 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight text-brand-emerald">Pesanan</h1>
        <p className="text-[14px] text-muted-foreground">
          Kelola status cucian, pembayaran, dan pengiriman struk WhatsApp.
        </p>
      </div>

      {/* Status Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setStatusTab(tab.key);
              setPage(1);
            }}
            className={cn(
              'rounded-md px-3.5 py-2 text-[13px] font-medium transition-colors',
              statusTab === tab.key
                ? 'bg-surface-muted text-brand-teal'
                : 'text-muted-foreground hover:bg-surface hover:text-foreground'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Cari no. pesanan, nama pelanggan, atau WhatsApp..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <Input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          aria-label="Tanggal mulai"
        />
        <Input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          aria-label="Tanggal selesai"
        />
      </div>

      {/* Orders Table */}
      {isLoading ? (
        <div className="rounded-md border border-border bg-surface p-6 text-[13px] text-muted-foreground">
          Memuat daftar pesanan...
        </div>
      ) : !listData || listData.items.length === 0 ? (
        <EmptyState
          title="Pesanan tidak ditemukan."
          description="Ubah filter pencarian atau buat transaksi baru dari menu Kasir."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border bg-background text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">No. Pesanan</th>
                  <th className="px-4 py-3 font-medium">Pelanggan</th>
                  <th className="px-4 py-3 font-medium">Tanggal</th>
                  <th className="px-4 py-3 font-medium">Layanan</th>
                  <th className="px-4 py-3 font-medium text-right">Total</th>
                  <th className="px-4 py-3 font-medium">Pembayaran</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Estimasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {listData.items.map((ord) => {
                  const first = ord.items?.[0];
                  const more = (ord.items?.length ?? 0) - 1;
                  return (
                    <tr
                      key={ord.id}
                      onClick={() => setSelectedOrderId(ord.id)}
                      className="cursor-pointer hover:bg-surface-muted/40"
                    >
                      <td className="px-4 py-3 font-medium text-brand-teal whitespace-nowrap">
                        {ord.invoice_number}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-foreground">{ord.customer?.name}</p>
                        <p className="text-[12px] text-muted-foreground">{ord.customer?.phone}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {formatDateID(ord.created_at)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {first
                          ? `${first.service_name_snapshot} (${first.quantity} ${first.unit_snapshot})${more > 0 ? ` +${more}` : ''}`
                          : '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums whitespace-nowrap">
                        {formatRupiah(ord.total)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          tone={
                            ord.payment_status === 'PAID'
                              ? 'success'
                              : ord.payment_status === 'PARTIAL'
                                ? 'warning'
                                : ord.payment_status === 'REFUNDED'
                                  ? 'danger'
                                  : 'neutral'
                          }
                        >
                          {getPaymentStatusLabel(ord.payment_status)}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          tone={
                            ord.status === 'READY'
                              ? 'teal'
                              : ord.status === 'COLLECTED'
                                ? 'success'
                                : ord.status === 'CANCELLED'
                                  ? 'danger'
                                  : 'neutral'
                          }
                        >
                          {getOrderStatusLabel(ord.status)}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {formatDateID(ord.estimated_finish_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {listData.pagination.total_pages > 1 && (
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-muted-foreground">
                Halaman {listData.pagination.page} dari {listData.pagination.total_pages} (
                {listData.pagination.total} pesanan)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= listData.pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Order Detail Modal */}
      <Modal
        open={Boolean(selectedOrderId)}
        onClose={closeDetail}
        title={orderDetail ? `Detail Pesanan ${orderDetail.invoice_number}` : 'Memuat Pesanan...'}
        maxWidth="max-w-2xl"
      >
        {loadingDetail || !orderDetail ? (
          <p className="py-6 text-center text-[13px] text-muted-foreground">Memuat detail...</p>
        ) : (
          <div className="space-y-5 text-[13px]">
            {/* Top Status & Primary Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-background p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={orderDetail.status === 'READY' ? 'teal' : 'neutral'}>
                  {getOrderStatusLabel(orderDetail.status)}
                </StatusBadge>
                <StatusBadge
                  tone={
                    orderDetail.payment_status === 'PAID'
                      ? 'success'
                      : orderDetail.payment_status === 'PARTIAL'
                        ? 'warning'
                        : 'neutral'
                  }
                >
                  {getPaymentStatusLabel(orderDetail.payment_status)}
                </StatusBadge>
              </div>

              <div className="flex flex-wrap gap-2">
                {NEXT_STATUS[orderDetail.status] && (
                  <Button
                    size="sm"
                    onClick={() =>
                      updateStatusMutation.mutate({
                        id: orderDetail.id,
                        status: NEXT_STATUS[orderDetail.status]!.next,
                      })
                    }
                    disabled={updateStatusMutation.isPending}
                  >
                    {NEXT_STATUS[orderDetail.status]!.label}
                  </Button>
                )}

                {remainingTotal > 0 && orderDetail.status !== 'CANCELLED' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setPayAmount(String(remainingTotal));
                      setPayModalOpen(true);
                    }}
                  >
                    <Banknote className="h-4 w-4" />
                    Catat Pembayaran
                  </Button>
                )}
              </div>
            </div>

            {/* Customer & Estimate */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-border p-3">
                <p className="text-[12px] text-muted-foreground">Pelanggan</p>
                <p className="mt-0.5 font-semibold text-foreground">{orderDetail.customer?.name}</p>
                <p className="text-muted-foreground">{orderDetail.customer?.phone}</p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-[12px] text-muted-foreground">Waktu & Estimasi</p>
                <p className="mt-0.5">Masuk: {formatDateTimeID(orderDetail.created_at)}</p>
                <p className="font-medium text-brand-emerald">
                  Estimasi: {formatDateID(orderDetail.estimated_finish_at)}
                </p>
              </div>
            </div>

            {/* Items */}
            <div>
              <h3 className="mb-2 font-semibold text-brand-emerald">Rincian Layanan</h3>
              <div className="divide-y divide-border rounded-md border border-border">
                {(orderDetail.items ?? []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between px-3 py-2.5">
                    <div>
                      <p className="font-medium text-foreground">{item.service_name_snapshot}</p>
                      <p className="text-[12px] text-muted-foreground tabular-nums">
                        {item.quantity} {item.unit_snapshot} x {formatRupiah(item.unit_price_snapshot)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">{formatRupiah(item.subtotal)}</span>
                  </div>
                ))}
                <div className="space-y-1 bg-background px-3 py-2.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>{formatRupiah(orderDetail.subtotal)}</span>
                  </div>
                  {Number(orderDetail.discount) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Diskon</span>
                      <span>-{formatRupiah(orderDetail.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-brand-emerald">
                    <span>Total</span>
                    <span>{formatRupiah(orderDetail.total)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Dibayar</span>
                    <span>{formatRupiah(paidTotal)}</span>
                  </div>
                  <div className="flex justify-between font-medium">
                    <span>Sisa Tagihan</span>
                    <span>{formatRupiah(remainingTotal)}</span>
                  </div>
                </div>
              </div>
            </div>

            {orderDetail.notes && (
              <div className="rounded-md border border-border bg-background px-3 py-2">
                <span className="font-medium text-muted-foreground">Catatan: </span>
                <span>{orderDetail.notes}</span>
              </div>
            )}

            {/* Payment History */}
            <div>
              <h3 className="mb-2 font-semibold text-brand-emerald">Riwayat Pembayaran</h3>
              {(orderDetail.payments ?? []).length === 0 ? (
                <p className="text-muted-foreground">Belum ada pembayaran tercatat.</p>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {(orderDetail.payments ?? []).map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                      <div>
                        <p className="font-medium tabular-nums">
                          {formatRupiah(p.amount)} · {getPaymentMethodLabel(p.method)}
                        </p>
                        <p className="text-[12px] text-muted-foreground">
                          {formatDateTimeID(p.paid_at)}
                          {p.void_reason ? ` — ${p.void_reason}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          tone={p.status === 'VALID' ? 'success' : 'danger'}
                        >
                          {p.status === 'VALID' ? 'Sah' : p.status === 'VOIDED' ? 'Void' : 'Refund'}
                        </StatusBadge>
                        {profile?.role === 'OWNER' && p.status === 'VALID' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  type: 'void',
                                  targetId: p.id,
                                  title: 'Batalkan Pembayaran (Void)',
                                })
                              }
                              className="text-[12px] text-danger hover:underline"
                            >
                              Void
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  type: 'refund',
                                  targetId: p.id,
                                  title: 'Pengembalian Dana (Refund)',
                                })
                              }
                              className="text-[12px] text-warning hover:underline"
                            >
                              Refund
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* WhatsApp Delivery History */}
            <div>
              <h3 className="mb-2 font-semibold text-brand-emerald">Riwayat Pengiriman WhatsApp</h3>
              {(orderDetail.notifications ?? []).length === 0 ? (
                <p className="text-muted-foreground">Belum ada pengiriman otomatis.</p>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {(orderDetail.notifications ?? []).map((n) => (
                    <div key={n.id} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <p className="font-medium">{n.event_type}</p>
                        <p className="text-[12px] text-muted-foreground">
                          {formatDateTimeID(n.updated_at)}
                          {n.last_error ? ` · ${n.last_error}` : ''}
                        </p>
                      </div>
                      <StatusBadge
                        tone={
                          n.status === 'DELIVERED' || n.status === 'READ' || n.status === 'SENT'
                            ? 'success'
                            : n.status === 'FAILED'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {getNotificationStatusLabel(n.status)}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setReceiptOpen(true)}>
                  <Printer className="h-4 w-4" />
                  Cetak Struk
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    resendWaMutation.mutate({ id: orderDetail.id, eventType: 'ORDER_CREATED' })
                  }
                  disabled={resendWaMutation.isPending}
                >
                  <MessageCircle className="h-4 w-4" />
                  Kirim Ulang Struk
                </Button>
                <a
                  href={buildManualWhatsAppUrl(orderDetail, settingsData?.business_name)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button variant="secondary" size="sm">
                    <ExternalLink className="h-4 w-4" />
                    Buka WhatsApp
                  </Button>
                </a>
              </div>

              {profile?.role === 'OWNER' &&
                orderDetail.status !== 'CANCELLED' &&
                orderDetail.status !== 'COLLECTED' && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() =>
                      setActionModal({
                        type: 'cancel',
                        targetId: orderDetail.id,
                        title: 'Batalkan Pesanan',
                      })
                    }
                  >
                    <XCircle className="h-4 w-4" />
                    Batalkan Pesanan
                  </Button>
                )}
            </div>
          </div>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title="Catat Pembayaran"
        description={`Sisa tagihan: ${formatRupiah(remainingTotal)}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            recordPaymentMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="rec-pay-amount">Jumlah Dibayar (Rp)</Label>
            <Input
              id="rec-pay-amount"
              type="number"
              min="1"
              max={remainingTotal}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="rec-pay-method">Metode Pembayaran</Label>
            <Select
              id="rec-pay-method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
            >
              <option value="CASH">Tunai</option>
              <option value="QRIS">QRIS</option>
              <option value="TRANSFER">Transfer</option>
            </Select>
          </div>
          {payMethod === 'CASH' ? (
            <div>
              <Label htmlFor="rec-pay-cash">Uang Tunai Diterima (Opsional)</Label>
              <Input
                id="rec-pay-cash"
                type="number"
                value={payCashReceived}
                onChange={(e) => setPayCashReceived(e.target.value)}
              />
            </div>
          ) : (
            <div>
              <Label htmlFor="rec-pay-ref">Referensi (Opsional)</Label>
              <Input
                id="rec-pay-ref"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-[13px] cursor-pointer">
            <input
              type="checkbox"
              checked={paySendWa}
              onChange={(e) => setPaySendWa(e.target.checked)}
              className="h-4 w-4 accent-brand-teal"
            />
            <span>Kirim konfirmasi pembayaran via WhatsApp</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={recordPaymentMutation.isPending}>
              {recordPaymentMutation.isPending ? 'Menyimpan...' : 'Simpan Pembayaran'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel / Void / Refund Modal */}
      <Modal
        open={Boolean(actionModal)}
        onClose={() => {
          setActionModal(null);
          setActionReason('');
        }}
        title={actionModal?.title ?? 'Konfirmasi'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            correctionMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="corr-reason">Alasan (Wajib dicatat dalam log audit)</Label>
            <Textarea
              id="corr-reason"
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Tuliskan alasan secara singkat..."
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActionModal(null)}>
              Batal
            </Button>
            <Button type="submit" variant="danger" disabled={correctionMutation.isPending}>
              {correctionMutation.isPending ? 'Memproses...' : 'Konfirmasi'}
            </Button>
          </div>
        </form>
      </Modal>

      <ReceiptModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        order={orderDetail ?? null}
        settings={settingsData}
      />
    </div>
  );
}
