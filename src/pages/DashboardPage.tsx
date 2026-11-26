import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Clock, Plus } from 'lucide-react';
import { Button, EmptyState, StatusBadge } from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiFetch } from '@/lib/api';
import {
  formatDateTimeID,
  formatRupiah,
  getOrderStatusLabel,
  getPaymentStatusLabel,
} from '@/lib/format';
import type { Order } from '@/types';

interface DashboardResponse {
  role: 'OWNER' | 'CASHIER';
  business_date: string;
  metrics: {
    today_revenue: number | null;
    in_progress_count: number;
    ready_count: number;
  };
  recent_orders: Order[];
  approaching_orders: Order[];
}

export function DashboardPage() {
  const { profile } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await apiFetch<DashboardResponse>('/dashboard')).data,
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-brand-emerald">Beranda</h1>
          <p className="text-[14px] text-muted-foreground">
            Pantau aktivitas laundry hari ini.
          </p>
        </div>

        <Link to="/kasir">
          <Button size="lg" className="w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Transaksi Baru
          </Button>
        </Link>
      </div>

      {/* Three Primary Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-md border border-border bg-surface p-5">
          <p className="text-[13px] font-medium text-muted-foreground">Pendapatan Hari Ini</p>
          {profile?.role === 'OWNER' ? (
            <p className="mt-2 text-[26px] font-semibold tabular-nums text-brand-emerald">
              {isLoading ? '...' : formatRupiah(data?.metrics.today_revenue ?? 0)}
            </p>
          ) : (
            <p className="mt-2 text-[14px] text-muted-foreground">
              Khusus akun pemilik usaha
            </p>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface p-5">
          <p className="text-[13px] font-medium text-muted-foreground">Sedang Diproses</p>
          <p className="mt-2 text-[26px] font-semibold tabular-nums text-foreground">
            {isLoading ? '...' : data?.metrics.in_progress_count ?? 0}
          </p>
        </div>

        <div className="rounded-md border border-border bg-surface p-5">
          <p className="text-[13px] font-medium text-muted-foreground">Siap Diambil</p>
          <p className="mt-2 text-[26px] font-semibold tabular-nums text-brand-teal">
            {isLoading ? '...' : data?.metrics.ready_count ?? 0}
          </p>
        </div>
      </div>

      {isError && (
        <div className="flex items-center justify-between rounded-md border border-[#f2d0d0] bg-[#fceeee] px-4 py-3 text-[13px] text-danger">
          <span>Gagal memuat ringkasan aktivitas hari ini.</span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Coba Lagi
          </Button>
        </div>
      )}

      {/* Orders Approaching Completion */}
      {data && data.approaching_orders.length > 0 && (
        <section className="rounded-md border border-border bg-surface p-4">
          <div className="mb-3 flex items-center gap-2">
            <Clock className="h-4 w-4 text-warning" />
            <h2 className="text-[15px] font-semibold text-brand-emerald">
              Mendekati Estimasi Selesai
            </h2>
          </div>
          <div className="divide-y divide-border">
            {data.approaching_orders.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]"
              >
                <div>
                  <Link
                    to={`/pesanan?detail=${ord.id}`}
                    className="font-medium text-brand-teal hover:underline"
                  >
                    {ord.invoice_number}
                  </Link>
                  <span className="mx-2 text-muted-foreground">·</span>
                  <span>{ord.customer?.name}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span>Target: {formatDateTimeID(ord.estimated_finish_at)}</span>
                  <StatusBadge tone="warning">{getOrderStatusLabel(ord.status)}</StatusBadge>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Orders Table */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-brand-emerald">Pesanan Terbaru</h2>
          <Link to="/pesanan" className="text-[13px] font-medium text-brand-teal hover:underline">
            Lihat Semua
          </Link>
        </div>

        {isLoading ? (
          <div className="rounded-md border border-border bg-surface p-6 text-[13px] text-muted-foreground">
            Memuat pesanan terbaru...
          </div>
        ) : !data || data.recent_orders.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi hari ini."
            description="Mulai catat pesanan laundry pertama dari halaman Kasir."
            action={
              <Link to="/kasir">
                <Button>+ Transaksi Baru</Button>
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border bg-background text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">No. Pesanan</th>
                  <th className="px-4 py-3 font-medium">Pelanggan</th>
                  <th className="px-4 py-3 font-medium">Layanan</th>
                  <th className="px-4 py-3 font-medium text-right">Total</th>
                  <th className="px-4 py-3 font-medium">Pembayaran</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.recent_orders.map((order) => {
                  const firstItem = order.items?.[0];
                  const extraCount = (order.items?.length ?? 0) - 1;
                  const summary = firstItem
                    ? `${firstItem.service_name_snapshot} (${firstItem.quantity} ${firstItem.unit_snapshot})${extraCount > 0 ? ` +${extraCount} lainnya` : ''}`
                    : '-';

                  return (
                    <tr key={order.id} className="hover:bg-background/60">
                      <td className="px-4 py-3 font-medium text-brand-emerald whitespace-nowrap">
                        {order.invoice_number}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{order.customer?.name ?? '-'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{summary}</td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums whitespace-nowrap">
                        {formatRupiah(order.total)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          tone={
                            order.payment_status === 'PAID'
                              ? 'success'
                              : order.payment_status === 'PARTIAL'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {getPaymentStatusLabel(order.payment_status)}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          tone={
                            order.status === 'READY'
                              ? 'teal'
                              : order.status === 'COLLECTED'
                                ? 'success'
                                : order.status === 'CANCELLED'
                                  ? 'danger'
                                  : 'neutral'
                          }
                        >
                          {getOrderStatusLabel(order.status)}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          to={`/pesanan?detail=${order.id}`}
                          className="font-medium text-brand-teal hover:underline"
                        >
                          Detail
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
