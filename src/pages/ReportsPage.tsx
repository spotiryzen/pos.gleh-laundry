import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Download, Edit2, Plus } from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Label,
  Modal,
  Select,
  StatusBadge,
  useToast,
} from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';
import { formatDateID, formatRupiah, getOrderStatusLabel, getPaymentStatusLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Expense, OrderStatus, PaymentStatus } from '@/types';

const EXPENSE_CATEGORIES = [
  'Deterjen',
  'Pewangi',
  'Listrik',
  'Air',
  'Gaji',
  'Kemasan',
  'Perawatan mesin',
  'Transportasi',
  'Lainnya',
];

interface ReportData {
  period: { date_from: string; date_to: string };
  summary: {
    penjualan: number;
    pembayaran_diterima: number;
    piutang_pelanggan: number;
    pengembalian_dana: number;
    pengeluaran: number;
    selisih_kas_operasional: number;
  };
  daily_trend: Array<{ date: string; sales: number; cash_in: number; expenses: number }>;
  transactions: Array<{
    id: string;
    invoice_number: string;
    created_at: string;
    customer_name: string;
    customer_phone: string;
    total: number;
    paid: number;
    remaining: number;
    status: OrderStatus;
    payment_status: PaymentStatus;
  }>;
  expenses: Expense[];
}

function getTodayJakarta(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

function addDays(dateStr: string, delta: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function ReportsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const today = useMemo(getTodayJakarta, []);

  const [preset, setPreset] = useState<'today' | 'week' | 'month' | 'custom'>('month');
  const [dateFrom, setDateFrom] = useState(`${today.slice(0, 8)}01`);
  const [dateTo, setDateTo] = useState(today);
  const [sectionTab, setSectionTab] = useState<'transactions' | 'expenses'>('transactions');

  // Expense form modal
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExp, setEditingExp] = useState<Expense | null>(null);
  const [archiveExp, setArchiveExp] = useState<Expense | null>(null);
  const [expCategory, setExpCategory] = useState(EXPENSE_CATEGORIES[0]!);
  const [expAmount, setExpAmount] = useState('');
  const [expDescription, setExpDescription] = useState('');
  const [expDate, setExpDate] = useState(today);

  function applyPreset(next: 'today' | 'week' | 'month' | 'custom') {
    setPreset(next);
    if (next === 'today') {
      setDateFrom(today);
      setDateTo(today);
    } else if (next === 'week') {
      setDateFrom(addDays(today, -6));
      setDateTo(today);
    } else if (next === 'month') {
      setDateFrom(`${today.slice(0, 8)}01`);
      setDateTo(today);
    }
  }

  const { data, isLoading } = useQuery({
    queryKey: ['reports', dateFrom, dateTo],
    queryFn: async () =>
      (
        await apiFetch<ReportData>('/reports', {
          params: { date_from: dateFrom, date_to: dateTo },
        })
      ).data,
  });

  function openNewExpense() {
    setEditingExp(null);
    setExpCategory(EXPENSE_CATEGORIES[0]!);
    setExpAmount('');
    setExpDescription('');
    setExpDate(today);
    setExpModalOpen(true);
  }

  function openEditExpense(e: Expense) {
    setEditingExp(e);
    setExpCategory(e.category);
    setExpAmount(String(e.amount));
    setExpDescription(e.description);
    setExpDate(e.expense_date);
    setExpModalOpen(true);
  }

  const saveExpenseMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        category: expCategory,
        amount: Number(expAmount),
        description: expDescription.trim(),
        expense_date: expDate,
      };
      if (editingExp) {
        return apiFetch(`/expenses/${editingExp.id}`, { method: 'PATCH', body: payload });
      }
      return apiFetch('/expenses', { method: 'POST', body: payload });
    },
    onSuccess: (res) => {
      toast(res.message || 'Pengeluaran disimpan.');
      setExpModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const archiveExpenseMutation = useMutation({
    mutationFn: async (id: string) => apiFetch(`/expenses/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast(res.message || 'Pengeluaran diarsipkan.');
      setArchiveExp(null);
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  function exportCsv() {
    if (!data || data.transactions.length === 0) return;
    const headers = [
      'No Pesanan',
      'Tanggal',
      'Pelanggan',
      'WhatsApp',
      'Total',
      'Dibayar',
      'Sisa',
      'Status Pembayaran',
      'Status Cucian',
    ];
    const rows = data.transactions.map((t) => [
      t.invoice_number,
      t.created_at.slice(0, 10),
      `"${t.customer_name.replace(/"/g, '""')}"`,
      t.customer_phone,
      t.total,
      t.paid,
      t.remaining,
      getPaymentStatusLabel(t.payment_status),
      getOrderStatusLabel(t.status),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-gleh-laundry-${dateFrom}-${dateTo}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const maxChartVal = Math.max(
    1,
    ...(data?.daily_trend ?? []).map((d) => Math.max(d.sales, d.cash_in))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-brand-emerald">Laporan</h1>
          <p className="text-[14px] text-muted-foreground">
            Ringkasan penjualan, pembayaran diterima, piutang, dan pengeluaran operasional.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={!data?.transactions.length}>
            <Download className="h-4 w-4" />
            Ekspor CSV
          </Button>
          <Button onClick={openNewExpense}>
            <Plus className="h-4 w-4" />
            Catat Pengeluaran
          </Button>
        </div>
      </div>

      {/* Date Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['today', 'Hari ini'],
            ['week', 'Minggu ini'],
            ['month', 'Bulan ini'],
            ['custom', 'Rentang tanggal'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => applyPreset(key)}
            className={cn(
              'rounded-md border px-3 py-1.5 text-[13px] font-medium transition-colors',
              preset === key
                ? 'border-brand-teal bg-surface-muted text-brand-teal'
                : 'border-border bg-surface text-foreground hover:bg-background'
            )}
          >
            {label}
          </button>
        ))}

        <div className="flex items-center gap-2 ml-auto">
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPreset('custom');
              setDateFrom(e.target.value);
            }}
            className="h-9 w-36 text-[13px]"
          />
          <span className="text-[12px] text-muted-foreground">s/d</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPreset('custom');
              setDateTo(e.target.value);
            }}
            className="h-9 w-36 text-[13px]"
          />
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-md border border-border bg-surface p-4">
          <p className="text-[12px] font-medium text-muted-foreground">Penjualan</p>
          <p className="mt-1.5 text-[20px] font-semibold tabular-nums text-foreground">
            {isLoading ? '...' : formatRupiah(data?.summary.penjualan ?? 0)}
          </p>
        </div>
        <div className="rounded-md border border-border bg-surface p-4">
          <p className="text-[12px] font-medium text-muted-foreground">Pembayaran Diterima</p>
          <p className="mt-1.5 text-[20px] font-semibold tabular-nums text-brand-emerald">
            {isLoading ? '...' : formatRupiah(data?.summary.pembayaran_diterima ?? 0)}
          </p>
        </div>
        <div className="rounded-md border border-border bg-surface p-4">
          <p className="text-[12px] font-medium text-muted-foreground">Piutang Pelanggan</p>
          <p className="mt-1.5 text-[20px] font-semibold tabular-nums text-warning">
            {isLoading ? '...' : formatRupiah(data?.summary.piutang_pelanggan ?? 0)}
          </p>
        </div>
        <div className="rounded-md border border-border bg-surface p-4">
          <p className="text-[12px] font-medium text-muted-foreground">Pengeluaran</p>
          <p className="mt-1.5 text-[20px] font-semibold tabular-nums text-danger">
            {isLoading ? '...' : formatRupiah(data?.summary.pengeluaran ?? 0)}
          </p>
        </div>
        <div className="rounded-md border border-border bg-surface p-4">
          <p className="text-[12px] font-medium text-muted-foreground">Selisih Kas Operasional</p>
          <p className="mt-1.5 text-[20px] font-semibold tabular-nums text-brand-teal">
            {isLoading ? '...' : formatRupiah(data?.summary.selisih_kas_operasional ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Pembayaran diterima dikurangi pengeluaran
          </p>
        </div>
      </div>

      {/* Simple Revenue Trend Bar Chart */}
      {data && data.daily_trend.length > 0 && (
        <section className="rounded-md border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-brand-emerald">Tren Kas Masuk Harian</h2>
            <span className="text-[12px] text-muted-foreground">
              {formatDateID(data.period.date_from)} – {formatDateID(data.period.date_to)}
            </span>
          </div>
          <div className="flex h-36 items-end gap-2 overflow-x-auto pb-2">
            {data.daily_trend.map((d) => {
              const hPct = Math.max(4, Math.round((d.cash_in / maxChartVal) * 100));
              return (
                <div
                  key={d.date}
                  className="flex min-w-[36px] flex-1 flex-col items-center justify-end gap-1"
                  title={`${d.date}: Kas Masuk ${formatRupiah(d.cash_in)}`}
                >
                  <div
                    className="w-full max-w-[32px] rounded-t bg-brand-teal"
                    style={{ height: `${hPct}%` }}
                  />
                  <span className="text-[10px] text-muted-foreground">{d.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Sub-tabs: Transactions vs Expenses */}
      <div className="flex gap-2 border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setSectionTab('transactions')}
          className={cn(
            'rounded-md px-3.5 py-2 text-[13px] font-medium',
            sectionTab === 'transactions'
              ? 'bg-surface-muted text-brand-teal'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Laporan Transaksi ({data?.transactions.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('expenses')}
          className={cn(
            'rounded-md px-3.5 py-2 text-[13px] font-medium',
            sectionTab === 'expenses'
              ? 'bg-surface-muted text-brand-teal'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Pengeluaran Operasional ({data?.expenses.length ?? 0})
        </button>
      </div>

      {sectionTab === 'transactions' ? (
        !data || data.transactions.length === 0 ? (
          <EmptyState title="Belum ada transaksi pada periode ini." />
        ) : (
          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border bg-background text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">No. Pesanan</th>
                  <th className="px-4 py-3 font-medium">Tanggal</th>
                  <th className="px-4 py-3 font-medium">Pelanggan</th>
                  <th className="px-4 py-3 font-medium text-right">Total</th>
                  <th className="px-4 py-3 font-medium text-right">Dibayar</th>
                  <th className="px-4 py-3 font-medium text-right">Sisa</th>
                  <th className="px-4 py-3 font-medium">Pembayaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3 font-medium text-brand-emerald whitespace-nowrap">
                      {t.invoice_number}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                      {formatDateID(t.created_at)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{t.customer_name}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatRupiah(t.total)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatRupiah(t.paid)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatRupiah(t.remaining)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge tone={t.payment_status === 'PAID' ? 'success' : 'warning'}>
                        {getPaymentStatusLabel(t.payment_status)}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : !data || data.expenses.length === 0 ? (
        <EmptyState
          title="Belum ada pengeluaran tercatat pada periode ini."
          action={<Button onClick={openNewExpense}>Catat Pengeluaran</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-background text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Tanggal</th>
                <th className="px-4 py-3 font-medium">Kategori</th>
                <th className="px-4 py-3 font-medium">Keterangan</th>
                <th className="px-4 py-3 font-medium text-right">Nominal</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.expenses.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                    {formatDateID(e.expense_date)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <StatusBadge tone="teal">{e.category}</StatusBadge>
                  </td>
                  <td className="px-4 py-3">{e.description}</td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums text-danger whitespace-nowrap">
                    {formatRupiah(e.amount)}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEditExpense(e)}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setArchiveExp(e)}>
                        <Archive className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Expense Modal */}
      <Modal
        open={expModalOpen}
        onClose={() => setExpModalOpen(false)}
        title={editingExp ? 'Ubah Pengeluaran' : 'Catat Pengeluaran'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveExpenseMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="exp-cat">Kategori</Label>
              <Select
                id="exp-cat"
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="exp-date">Tanggal</Label>
              <Input
                id="exp-date"
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <Label htmlFor="exp-amt">Nominal (Rp)</Label>
            <Input
              id="exp-amt"
              type="number"
              min="1"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="exp-desc">Keterangan</Label>
            <Input
              id="exp-desc"
              placeholder="Contoh: Pembelian deterjen cair 5L"
              value={expDescription}
              onChange={(e) => setExpDescription(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setExpModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saveExpenseMutation.isPending}>
              {saveExpenseMutation.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveExp)}
        onClose={() => setArchiveExp(null)}
        onConfirm={() => archiveExp && archiveExpenseMutation.mutate(archiveExp.id)}
        title="Arsipkan Pengeluaran"
        message={`Arsipkan catatan pengeluaran "${archiveExp?.description}"?`}
        confirmLabel="Arsipkan"
        loading={archiveExpenseMutation.isPending}
      />
    </div>
  );
}
