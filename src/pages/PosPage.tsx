import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Button, Input, Label, Modal, StatusBadge, Textarea, useToast } from '@/components/ui/primitives';
import { ReceiptModal } from '@/features/receipts/ReceiptModal';
import { apiFetch } from '@/lib/api';
import { formatDateID, formatRupiah, getPaymentMethodLabel, getPaymentStatusLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BusinessSettings, Customer, Order, Service } from '@/types';

interface CartItem {
  service: Service;
  quantity: string; // kept as string for smooth decimal typing on kg
}

interface OrderCreateResponse {
  order_id: string;
  invoice_number: string;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  remaining: number;
  cash_change: number;
  payment_status: 'UNPAID' | 'PARTIAL' | 'PAID';
  notification_event_id?: string | null;
  whatsapp?: {
    dispatched: boolean;
    configured: boolean;
    status: string;
    message: string;
    manual_whatsapp_url?: string;
  } | null;
}

function createIdempotencyKey(): string {
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function PosPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Customer selection state
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickAddress, setQuickAddress] = useState('');
  const [quickConsent, setQuickConsent] = useState(true);

  // Service selection & cart state
  const [serviceSearch, setServiceSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'QRIS' | 'TRANSFER' | 'PAY_LATER'>('CASH');
  const [amountPaid, setAmountPaid] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [notes, setNotes] = useState('');
  const [sendConsent, setSendConsent] = useState(true);
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);

  // Mobile checkout sheet & post-save summary
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [savedSummary, setSavedSummary] = useState<OrderCreateResponse | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const { data: customersData } = useQuery({
    queryKey: ['customers-pos', customerSearch],
    queryFn: async () =>
      (
        await apiFetch<{ items: Customer[] }>('/customers', {
          params: { search: customerSearch, limit: 15 },
        })
      ).data.items,
  });

  const { data: servicesData, isLoading: loadingServices } = useQuery({
    queryKey: ['services-active'],
    queryFn: async () =>
      (await apiFetch<{ items: Service[] }>('/services', { params: { status: 'active' } })).data.items,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await apiFetch<{ settings: BusinessSettings }>('/settings')).data.settings,
  });

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    return (servicesData ?? []).filter((s) => !q || s.name.toLowerCase().includes(q));
  }, [servicesData, serviceSearch]);

  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const qty = parseFloat(item.quantity);
      if (!Number.isFinite(qty) || qty <= 0) return sum;
      return sum + Math.round(qty * Number(item.service.price));
    }, 0);
  }, [cart]);

  const discountNum = Math.max(0, Math.min(subtotal, Number(discount) || 0));
  const total = Math.max(0, subtotal - discountNum);

  const effectiveAmountPaid =
    paymentMethod === 'PAY_LATER'
      ? 0
      : amountPaid === ''
        ? total
        : Math.max(0, Math.min(total, Number(amountPaid) || 0));

  const remaining = Math.max(0, total - effectiveAmountPaid);
  const cashReceivedNum = Number(cashReceived) || effectiveAmountPaid;
  const cashChange =
    paymentMethod === 'CASH' && effectiveAmountPaid > 0
      ? Math.max(0, cashReceivedNum - effectiveAmountPaid)
      : 0;

  const estimatedFinishDate = useMemo(() => {
    const maxHours = cart.reduce((m, c) => Math.max(m, c.service.duration_hours), 24);
    return new Date(Date.now() + maxHours * 3600_000);
  }, [cart]);

  function addServiceToCart(service: Service) {
    setCart((prev) => {
      const existing = prev.find((i) => i.service.id === service.id);
      if (existing) {
        const nextQty = (parseFloat(existing.quantity) || 0) + 1;
        return prev.map((i) =>
          i.service.id === service.id ? { ...i, quantity: String(nextQty) } : i
        );
      }
      return [...prev, { service, quantity: '1' }];
    });
  }

  function updateItemQty(serviceId: string, raw: string) {
    setCart((prev) =>
      prev.map((i) => (i.service.id === serviceId ? { ...i, quantity: raw } : i))
    );
  }

  function removeCartItem(serviceId: string) {
    setCart((prev) => prev.filter((i) => i.service.id !== serviceId));
  }

  function resetPos() {
    setSelectedCustomer(null);
    setCustomerSearch('');
    setCart([]);
    setDiscount('0');
    setPaymentMethod('CASH');
    setAmountPaid('');
    setCashReceived('');
    setPaymentRef('');
    setNotes('');
    setSendConsent(true);
    setIdempotencyKey(createIdempotencyKey());
    setSavedSummary(null);
    setMobileSheetOpen(false);
  }

  const quickAddMutation = useMutation({
    mutationFn: async () =>
      (
        await apiFetch<Customer>('/customers', {
          method: 'POST',
          body: {
            name: quickName.trim(),
            phone: quickPhone.trim(),
            address: quickAddress.trim() || null,
            whatsapp_consent: quickConsent,
          },
        })
      ).data,
    onSuccess: (customer) => {
      setSelectedCustomer(customer);
      setSendConsent(customer.whatsapp_consent);
      setQuickAddOpen(false);
      setQuickName('');
      setQuickPhone('');
      setQuickAddress('');
      toast('Pelanggan berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['customers-pos'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const createOrderMutation = useMutation({
    mutationFn: async (sendWhatsapp: boolean) => {
      if (!selectedCustomer) throw new Error('Pilih pelanggan terlebih dahulu.');
      if (cart.length === 0) throw new Error('Pilih minimal satu layanan laundry.');

      const items = cart.map((item) => {
        const qty = parseFloat(item.quantity);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new Error(`Jumlah untuk ${item.service.name} harus lebih dari 0.`);
        }
        if (item.service.unit !== 'kg' && !Number.isInteger(qty)) {
          throw new Error(`Jumlah untuk ${item.service.name} (${item.service.unit}) harus bilangan bulat.`);
        }
        return { service_id: item.service.id, quantity: qty };
      });

      const res = await apiFetch<OrderCreateResponse>('/orders', {
        method: 'POST',
        body: {
          customer_id: selectedCustomer.id,
          items,
          discount: discountNum,
          payment_method: paymentMethod,
          amount_paid: effectiveAmountPaid,
          cash_received: paymentMethod === 'CASH' && effectiveAmountPaid > 0 ? cashReceivedNum : null,
          payment_reference: paymentRef.trim() || null,
          estimated_finish_at: estimatedFinishDate.toISOString(),
          notes: notes.trim() || null,
          send_whatsapp: sendWhatsapp && sendConsent && selectedCustomer.whatsapp_consent,
          idempotency_key: idempotencyKey,
        },
      });
      return res.data;
    },
    onSuccess: (result) => {
      setSavedSummary(result);
      setMobileSheetOpen(false);
      toast('Transaksi berhasil disimpan.');
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const resendMutation = useMutation({
    mutationFn: async (orderId: string) =>
      (
        await apiFetch<{ dispatched: boolean; status: string; message: string; manual_whatsapp_url?: string }>(
          `/orders/${orderId}/whatsapp`,
          { method: 'POST', body: { event_type: 'ORDER_CREATED' } }
        )
      ).data,
    onSuccess: (res) => {
      toast(res.message, res.dispatched ? 'success' : 'info');
      setSavedSummary((prev) =>
        prev
          ? {
              ...prev,
              whatsapp: {
                dispatched: res.dispatched,
                configured: true,
                status: res.status,
                message: res.message,
                manual_whatsapp_url: res.manual_whatsapp_url,
              },
            }
          : prev
      );
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  async function openReceipt(orderId: string) {
    try {
      const { data } = await apiFetch<Order>(`/orders/${orderId}`);
      setReceiptOrder(data);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memuat struk.', 'error');
    }
  }

  const checkoutPanel = (
    <div className="flex flex-col space-y-4">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <h2 className="text-[16px] font-semibold text-brand-emerald">Ringkasan Pesanan</h2>
        <span className="text-[12px] text-muted-foreground">{cart.length} layanan</span>
      </div>

      {/* Cart Items */}
      {cart.length === 0 ? (
        <div className="rounded-md border border-dashed border-border bg-surface-muted/40 p-5 text-center text-[13px] text-muted-foreground">
          Pilih layanan di sebelah kiri untuk mulai membuat pesanan.
        </div>
      ) : (
        <div className="divide-y divide-border rounded-md border border-border bg-background/40">
          {cart.map((item) => {
            const qtyNum = parseFloat(item.quantity) || 0;
            const lineTotal = Math.round(qtyNum * Number(item.service.price));
            return (
              <div key={item.service.id} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-medium text-foreground">{item.service.name}</p>
                    <p className="text-[12px] text-muted-foreground tabular-nums">
                      {formatRupiah(item.service.price)} / {item.service.unit}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCartItem(item.service.id)}
                    className="rounded p-1 text-muted-foreground hover:bg-surface-muted hover:text-danger"
                    aria-label={`Hapus ${item.service.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={item.service.unit === 'kg' ? '0.1' : '1'}
                      step={item.service.unit === 'kg' ? '0.1' : '1'}
                      value={item.quantity}
                      onChange={(e) => updateItemQty(item.service.id, e.target.value)}
                      className="h-9 w-24 tabular-nums"
                      aria-label={`Jumlah ${item.service.name}`}
                    />
                    <span className="text-[13px] text-muted-foreground">{item.service.unit}</span>
                  </div>
                  <span className="text-[14px] font-semibold tabular-nums text-foreground">
                    {formatRupiah(lineTotal)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Totals & Discount */}
      <div className="space-y-2 border-t border-border pt-3 text-[13px]">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="font-medium tabular-nums">{formatRupiah(subtotal)}</span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="pos-discount" className="text-muted-foreground">
            Diskon (Rp)
          </label>
          <Input
            id="pos-discount"
            type="number"
            min="0"
            max={subtotal}
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
            className="h-9 w-32 text-right tabular-nums"
          />
        </div>

        <div className="flex items-center justify-between border-t border-border pt-2">
          <span className="text-[15px] font-semibold text-brand-emerald">Total</span>
          <span className="text-[22px] font-semibold tabular-nums text-brand-emerald">
            {formatRupiah(total)}
          </span>
        </div>
      </div>

      {/* Payment Method */}
      <div className="space-y-3 border-t border-border pt-3">
        <Label className="mb-1">Metode Pembayaran</Label>
        <div className="grid grid-cols-2 gap-2">
          {(['CASH', 'QRIS', 'TRANSFER', 'PAY_LATER'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setPaymentMethod(m);
                if (m === 'PAY_LATER') {
                  setAmountPaid('0');
                  setCashReceived('');
                } else {
                  setAmountPaid(String(total));
                }
              }}
              className={cn(
                'h-10 rounded-md border text-[13px] font-medium transition-colors',
                paymentMethod === m
                  ? 'border-brand-teal bg-surface-muted text-brand-teal'
                  : 'border-border bg-surface text-foreground hover:bg-background'
              )}
            >
              {getPaymentMethodLabel(m)}
            </button>
          ))}
        </div>

        {paymentMethod !== 'PAY_LATER' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="pos-paid">Dibayar (DP / Lunas)</Label>
              <Input
                id="pos-paid"
                type="number"
                min="0"
                max={total}
                placeholder={String(total)}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="tabular-nums"
              />
            </div>

            {paymentMethod === 'CASH' ? (
              <div>
                <Label htmlFor="pos-cash-received">Uang Diterima</Label>
                <Input
                  id="pos-cash-received"
                  type="number"
                  min={effectiveAmountPaid}
                  placeholder={String(effectiveAmountPaid)}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            ) : (
              <div>
                <Label htmlFor="pos-ref">No. Referensi (Opsional)</Label>
                <Input
                  id="pos-ref"
                  placeholder="Ref transfer / QRIS"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-background px-3 py-2 text-[13px] tabular-nums">
          <span>
            Sisa: <strong className="text-foreground">{formatRupiah(remaining)}</strong>
          </span>
          {paymentMethod === 'CASH' && cashChange > 0 && (
            <span className="text-success font-medium">Kembalian: {formatRupiah(cashChange)}</span>
          )}
        </div>
      </div>

      {/* Estimate, Notes, WhatsApp consent */}
      <div className="space-y-3 border-t border-border pt-3">
        <div className="flex items-center justify-between text-[13px]">
          <span className="text-muted-foreground">Estimasi selesai</span>
          <span className="font-medium text-foreground">{formatDateID(estimatedFinishDate)}</span>
        </div>

        <div>
          <Label htmlFor="pos-notes">Catatan Pesanan (Opsional)</Label>
          <Textarea
            id="pos-notes"
            rows={2}
            placeholder="Misal: pisahkan pakaian putih, parfum lembut"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <label className="flex items-center gap-2.5 text-[13px] text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={sendConsent}
            onChange={(e) => setSendConsent(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-brand-teal"
          />
          <span>Pelanggan setuju menerima struk & notifikasi via WhatsApp</span>
        </label>
      </div>

      {/* Actions */}
      <div className="space-y-2 pt-2">
        <Button
          size="lg"
          className="w-full"
          disabled={createOrderMutation.isPending || !selectedCustomer || cart.length === 0}
          onClick={() => createOrderMutation.mutate(true)}
        >
          <MessageCircle className="h-4 w-4" />
          {createOrderMutation.isPending ? 'Menyimpan...' : 'Simpan & Kirim Struk'}
        </Button>

        <Button
          variant="outline"
          className="w-full"
          disabled={createOrderMutation.isPending || !selectedCustomer || cart.length === 0}
          onClick={() => createOrderMutation.mutate(false)}
        >
          Simpan Saja
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight text-brand-emerald">Kasir</h1>
        <p className="text-[13px] text-muted-foreground">
          Pilih Pelanggan → Pilih Layanan → Simpan & Kirim Struk
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Section ~60% (7 cols) */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Customer Selection */}
          <section className="rounded-md border border-border bg-surface p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-brand-emerald">1. Pilih Pelanggan</h2>
              <Button variant="secondary" size="sm" onClick={() => setQuickAddOpen(true)}>
                <UserPlus className="h-4 w-4" />
                Tambah Pelanggan
              </Button>
            </div>

            {selectedCustomer ? (
              <div className="flex items-center justify-between gap-3 rounded-md border border-brand-teal/40 bg-surface-muted/60 px-3.5 py-3">
                <div>
                  <p className="text-[14px] font-semibold text-brand-emerald">
                    {selectedCustomer.name}
                  </p>
                  <p className="text-[13px] text-muted-foreground">{selectedCustomer.phone}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setSelectedCustomer(null)}>
                  Ganti
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Cari nama atau nomor WhatsApp"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>

                <div className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border">
                  {(customersData ?? []).length === 0 ? (
                    <div className="p-3 text-center text-[13px] text-muted-foreground">
                      Pelanggan tidak ditemukan. Klik Tambah Pelanggan.
                    </div>
                  ) : (
                    (customersData ?? []).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomer(c);
                          setSendConsent(c.whatsapp_consent);
                        }}
                        className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-surface-muted/50"
                      >
                        <div>
                          <p className="text-[14px] font-medium text-foreground">{c.name}</p>
                          <p className="text-[12px] text-muted-foreground">{c.phone}</p>
                        </div>
                        <span className="text-[12px] font-medium text-brand-teal">Pilih</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 2. Service Selection */}
          <section className="rounded-md border border-border bg-surface p-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-[15px] font-semibold text-brand-emerald">2. Pilih Layanan</h2>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Cari layanan..."
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  className="h-9 pl-9 text-[13px]"
                />
              </div>
            </div>

            {loadingServices ? (
              <p className="py-6 text-center text-[13px] text-muted-foreground">
                Memuat daftar layanan...
              </p>
            ) : filteredServices.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted-foreground">
                Belum ada layanan aktif.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {filteredServices.map((service) => {
                  const inCart = cart.find((c) => c.service.id === service.id);
                  return (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => addServiceToCart(service)}
                      className={cn(
                        'flex flex-col justify-between rounded-md border p-3.5 text-left transition-colors',
                        inCart
                          ? 'border-brand-teal bg-surface-muted/60'
                          : 'border-border bg-surface hover:border-brand-teal/60 hover:bg-background'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[14px] font-semibold text-foreground">
                          {service.name}
                        </span>
                        {inCart && (
                          <StatusBadge tone="teal">
                            {inCart.quantity} {service.unit}
                          </StatusBadge>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[13px]">
                        <span className="font-semibold tabular-nums text-brand-emerald">
                          {formatRupiah(service.price)} / {service.unit}
                        </span>
                        <span className="text-[12px] text-muted-foreground">
                          ±{service.duration_hours} jam
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Section ~40% (5 cols) — Desktop */}
        <div className="hidden lg:col-span-5 lg:block">
          <div className="sticky top-20 rounded-md border border-border bg-surface p-5">
            {checkoutPanel}
          </div>
        </div>
      </div>

      {/* Mobile Sticky Checkout Bar */}
      <div className="fixed bottom-16 left-0 right-0 z-20 border-t border-border bg-surface px-4 py-3 shadow-md lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[12px] text-muted-foreground">
              {cart.length} layanan · {selectedCustomer?.name ?? 'Belum pilih pelanggan'}
            </p>
            <p className="text-[18px] font-semibold tabular-nums text-brand-emerald">
              {formatRupiah(total)}
            </p>
          </div>
          <Button onClick={() => setMobileSheetOpen(true)} className="min-h-[44px]">
            <ShoppingBag className="h-4 w-4" />
            Lanjut Bayar
          </Button>
        </div>
      </div>

      {/* Mobile Checkout Bottom Sheet */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-[#123B43]/35 lg:hidden"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="max-h-[88vh] w-full overflow-y-auto rounded-t-xl border-t border-border bg-surface p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-muted"
                aria-label="Tutup ringkasan"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {checkoutPanel}
          </div>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      <Modal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        title="Tambah Pelanggan Baru"
        description="Simpan data pelanggan cepat untuk langsung digunakan di kasir."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            quickAddMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="quick-name">Nama Pelanggan</Label>
            <Input
              id="quick-name"
              placeholder="Contoh: Ahmad"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="quick-phone">Nomor WhatsApp</Label>
            <Input
              id="quick-phone"
              placeholder="081234567890"
              value={quickPhone}
              onChange={(e) => setQuickPhone(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="quick-address">Alamat (Opsional)</Label>
            <Input
              id="quick-address"
              placeholder="Jl. Teuku Nyak Arief, Banda Aceh"
              value={quickAddress}
              onChange={(e) => setQuickAddress(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-[13px] cursor-pointer">
            <input
              type="checkbox"
              checked={quickConsent}
              onChange={(e) => setQuickConsent(e.target.checked)}
              className="h-4 w-4 accent-brand-teal"
            />
            <span>Setuju menerima struk via WhatsApp</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setQuickAddOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={quickAddMutation.isPending}>
              {quickAddMutation.isPending ? 'Menyimpan...' : 'Simpan Pelanggan'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Post-Save Success Summary Modal */}
      <Modal
        open={Boolean(savedSummary)}
        onClose={resetPos}
        title="Transaksi Berhasil Disimpan"
      >
        {savedSummary && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-md border border-[#cbe9d8] bg-[#ebf7f1] p-3.5 text-success">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div>
                <p className="text-[14px] font-semibold">{savedSummary.invoice_number}</p>
                <p className="text-[12px] text-foreground">
                  Pelanggan: {selectedCustomer?.name}
                </p>
              </div>
            </div>

            <div className="space-y-1.5 rounded-md border border-border bg-background p-3.5 text-[13px] tabular-nums">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="font-semibold">{formatRupiah(savedSummary.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Dibayar</span>
                <span>{formatRupiah(savedSummary.paid)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sisa</span>
                <span>{formatRupiah(savedSummary.remaining)}</span>
              </div>
              {savedSummary.cash_change > 0 && (
                <div className="flex justify-between text-success font-medium">
                  <span>Kembalian</span>
                  <span>{formatRupiah(savedSummary.cash_change)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1">
                <span className="text-muted-foreground">Status Pembayaran</span>
                <StatusBadge
                  tone={
                    savedSummary.payment_status === 'PAID'
                      ? 'success'
                      : savedSummary.payment_status === 'PARTIAL'
                        ? 'warning'
                        : 'neutral'
                  }
                >
                  {getPaymentStatusLabel(savedSummary.payment_status)}
                </StatusBadge>
              </div>
            </div>

            {savedSummary.whatsapp && (
              <div
                className={cn(
                  'rounded-md border p-3.5 text-[13px]',
                  savedSummary.whatsapp.dispatched
                    ? 'border-[#c5e6ea] bg-surface-muted/60 text-brand-emerald'
                    : 'border-[#f0dfb8] bg-[#fdf6e7] text-warning'
                )}
              >
                <p className="font-medium">
                  {savedSummary.whatsapp.dispatched
                    ? savedSummary.whatsapp.message
                    : 'Pesanan tersimpan. Struk belum terkirim.'}
                </p>
                {!savedSummary.whatsapp.dispatched && (
                  <p className="mt-0.5 text-[12px] text-foreground">
                    {savedSummary.whatsapp.message}
                  </p>
                )}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {!savedSummary.whatsapp.dispatched && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => resendMutation.mutate(savedSummary.order_id)}
                      disabled={resendMutation.isPending}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Kirim Ulang
                    </Button>
                  )}
                  {savedSummary.whatsapp.manual_whatsapp_url && (
                    <a
                      href={savedSummary.whatsapp.manual_whatsapp_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button size="sm" variant="secondary">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Buka WhatsApp
                      </Button>
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Link to={`/pesanan?detail=${savedSummary.order_id}`}>
                <Button variant="outline">Lihat Pesanan</Button>
              </Link>
              <Button variant="secondary" onClick={() => void openReceipt(savedSummary.order_id)}>
                <Printer className="h-4 w-4" />
                Cetak Struk
              </Button>
              <Button onClick={resetPos}>
                <Plus className="h-4 w-4" />
                Transaksi Baru
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ReceiptModal
        open={Boolean(receiptOrder)}
        onClose={() => setReceiptOrder(null)}
        order={receiptOrder}
        settings={settingsData}
      />
    </div>
  );
}
