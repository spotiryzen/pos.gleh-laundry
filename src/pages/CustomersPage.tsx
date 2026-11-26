import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Edit2, Eye, Plus, Search } from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Label,
  Modal,
  StatusBadge,
  Textarea,
  useToast,
} from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';
import { formatDateID, formatRupiah, getOrderStatusLabel, getPaymentStatusLabel } from '@/lib/format';
import type { Customer, Pagination } from '@/types';

export function CustomersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Customer | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [consent, setConsent] = useState(true);

  const { data, isLoading } = useQuery({
    queryKey: ['customers', search, page],
    queryFn: async () =>
      (
        await apiFetch<{ items: Customer[]; pagination: Pagination }>('/customers', {
          params: { search, page, limit: 15 },
        })
      ).data,
  });

  const { data: detail, isLoading: loadingDetail } = useQuery({
    queryKey: ['customer-detail', detailId],
    enabled: Boolean(detailId),
    queryFn: async () => (await apiFetch<Customer>(`/customers/${detailId}`)).data,
  });

  function openCreate() {
    setEditing(null);
    setName('');
    setPhone('');
    setAddress('');
    setNotes('');
    setConsent(true);
    setFormOpen(true);
  }

  function openEdit(c: Customer) {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setAddress(c.address ?? '');
    setNotes(c.notes ?? '');
    setConsent(c.whatsapp_consent);
    setFormOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim() || null,
        notes: notes.trim() || null,
        whatsapp_consent: consent,
      };
      if (editing) {
        return apiFetch(`/customers/${editing.id}`, { method: 'PATCH', body: payload });
      }
      return apiFetch('/customers', { method: 'POST', body: payload });
    },
    onSuccess: (res) => {
      toast(res.message || 'Data pelanggan disimpan.');
      setFormOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: async (id: string) => apiFetch(`/customers/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast(res.message || 'Pelanggan diarsipkan.');
      setArchiveTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-brand-emerald">Pelanggan</h1>
          <p className="text-[14px] text-muted-foreground">
            Kelola data pelanggan, nomor WhatsApp, dan riwayat cucian.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Tambah Pelanggan
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Cari nama atau nomor WhatsApp"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="pl-9"
        />
      </div>

      {isLoading ? (
        <div className="rounded-md border border-border bg-surface p-6 text-[13px] text-muted-foreground">
          Memuat data pelanggan...
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="Belum ada pelanggan terdaftar."
          description="Tambahkan pelanggan pertama untuk mulai mencatat pesanan."
          action={<Button onClick={openCreate}>Tambah Pelanggan</Button>}
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border bg-background text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Nama</th>
                  <th className="px-4 py-3 font-medium">Nomor WhatsApp</th>
                  <th className="px-4 py-3 font-medium">Alamat</th>
                  <th className="px-4 py-3 font-medium">Persetujuan WA</th>
                  <th className="px-4 py-3 font-medium">Terdaftar</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((c) => (
                  <tr key={c.id} className="hover:bg-background/60">
                    <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">
                      {c.name}
                    </td>
                    <td className="px-4 py-3 tabular-nums whitespace-nowrap">{c.phone}</td>
                    <td className="px-4 py-3 text-muted-foreground max-w-[220px] truncate">
                      {c.address || '-'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge tone={c.whatsapp_consent ? 'success' : 'neutral'}>
                        {c.whatsapp_consent ? 'Aktif' : 'Tidak'}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                      {formatDateID(c.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailId(c.id)}
                          aria-label={`Lihat ${c.name}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(c)}
                          aria-label={`Ubah ${c.name}`}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setArchiveTarget(c)}
                          aria-label={`Arsipkan ${c.name}`}
                        >
                          <Archive className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.pagination.total_pages > 1 && (
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-muted-foreground">
                Halaman {data.pagination.page} dari {data.pagination.total_pages}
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
                  disabled={page >= data.pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Ubah Data Pelanggan' : 'Tambah Pelanggan'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="cust-name">Nama Pelanggan</Label>
            <Input
              id="cust-name"
              placeholder="Contoh: Ahmad"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="cust-phone">Nomor WhatsApp</Label>
            <Input
              id="cust-phone"
              placeholder="081234567890"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <p className="mt-1 text-[12px] text-muted-foreground">
              Otomatis diubah ke format internasional (+62).
            </p>
          </div>
          <div>
            <Label htmlFor="cust-address">Alamat (Opsional)</Label>
            <Input
              id="cust-address"
              placeholder="Alamat rumah atau kost"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cust-notes">Catatan (Opsional)</Label>
            <Textarea
              id="cust-notes"
              rows={2}
              placeholder="Preferensi pewangi atau catatan khusus"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2.5 text-[13px] cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="h-4 w-4 accent-brand-teal"
            />
            <span>Pelanggan menyetujui pengiriman struk & notifikasi WhatsApp</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Customer Detail Modal */}
      <Modal
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title={detail ? detail.name : 'Detail Pelanggan'}
        maxWidth="max-w-xl"
      >
        {loadingDetail || !detail ? (
          <p className="py-6 text-center text-[13px] text-muted-foreground">Memuat detail...</p>
        ) : (
          <div className="space-y-4 text-[13px]">
            <div className="grid grid-cols-2 gap-3 rounded-md border border-border bg-background p-3.5">
              <div>
                <p className="text-[12px] text-muted-foreground">WhatsApp</p>
                <p className="font-medium tabular-nums">{detail.phone}</p>
              </div>
              <div>
                <p className="text-[12px] text-muted-foreground">Sisa Tagihan Aktif</p>
                <p className="font-semibold tabular-nums text-brand-emerald">
                  {formatRupiah(detail.outstanding_balance ?? 0)}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[12px] text-muted-foreground">Alamat</p>
                <p>{detail.address || '-'}</p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 font-semibold text-brand-emerald">Riwayat Transaksi</h3>
              {(detail.orders ?? []).length === 0 ? (
                <p className="text-muted-foreground">Belum ada riwayat pesanan.</p>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {(detail.orders ?? []).map((ord) => (
                    <div key={ord.id} className="flex items-center justify-between px-3 py-2.5">
                      <div>
                        <Link
                          to={`/pesanan?detail=${ord.id}`}
                          className="font-medium text-brand-teal hover:underline"
                        >
                          {ord.invoice_number}
                        </Link>
                        <p className="text-[12px] text-muted-foreground">
                          {formatDateID(ord.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium tabular-nums">{formatRupiah(ord.total)}</span>
                        <StatusBadge tone={ord.payment_status === 'PAID' ? 'success' : 'warning'}>
                          {getPaymentStatusLabel(ord.payment_status)}
                        </StatusBadge>
                        <StatusBadge>{getOrderStatusLabel(ord.status)}</StatusBadge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => archiveTarget && archiveMutation.mutate(archiveTarget.id)}
        title="Arsipkan Pelanggan"
        message={`Arsipkan pelanggan "${archiveTarget?.name}"? Riwayat transaksi lama tetap tersimpan dengan aman.`}
        confirmLabel="Arsipkan"
        loading={archiveMutation.isPending}
      />
    </div>
  );
}
