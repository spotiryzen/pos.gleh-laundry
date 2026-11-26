import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Plus, PowerOff, Search } from 'lucide-react';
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
import { useAuth } from '@/features/auth/AuthContext';
import { apiFetch } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import type { Service, ServiceUnit } from '@/types';

export function ServicesPage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isOwner = profile?.role === 'OWNER';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Service | null>(null);

  const [name, setName] = useState('');
  const [unit, setUnit] = useState<ServiceUnit>('kg');
  const [price, setPrice] = useState('');
  const [durationHours, setDurationHours] = useState('48');
  const [isActive, setIsActive] = useState(true);

  const { data, isLoading } = useQuery({
    queryKey: ['services', search, statusFilter],
    queryFn: async () =>
      (
        await apiFetch<{ items: Service[] }>('/services', {
          params: { search, status: statusFilter },
        })
      ).data.items,
  });

  function openCreate() {
    setEditing(null);
    setName('');
    setUnit('kg');
    setPrice('');
    setDurationHours('48');
    setIsActive(true);
    setFormOpen(true);
  }

  function openEdit(s: Service) {
    setEditing(s);
    setName(s.name);
    setUnit(s.unit);
    setPrice(String(s.price));
    setDurationHours(String(s.duration_hours));
    setIsActive(s.is_active);
    setFormOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        unit,
        price: Number(price),
        duration_hours: Number(durationHours),
        is_active: isActive,
      };
      if (editing) {
        return apiFetch(`/services/${editing.id}`, { method: 'PATCH', body: payload });
      }
      return apiFetch('/services', { method: 'POST', body: payload });
    },
    onSuccess: (res) => {
      toast(res.message || 'Layanan berhasil disimpan.');
      setFormOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['services'] });
      void queryClient.invalidateQueries({ queryKey: ['services-active'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const deactivateMutation = useMutation({
    mutationFn: async (id: string) => apiFetch(`/services/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast(res.message || 'Layanan dinonaktifkan.');
      setDeactivateTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['services'] });
      void queryClient.invalidateQueries({ queryKey: ['services-active'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-brand-emerald">Layanan</h1>
          <p className="text-[14px] text-muted-foreground">
            Daftar layanan laundry, satuan, harga, dan estimasi pengerjaan.
          </p>
        </div>
        {isOwner && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Tambah Layanan
          </Button>
        )}
      </div>

      {isOwner && (
        <div className="rounded-md border border-border bg-surface-muted/60 px-4 py-3 text-[13px] text-brand-emerald">
          Catatan: Harga awal bawaan adalah harga demonstrasi. Pastikan Anda menyesuaikan harga
          resmi Gleh Laundry. Perubahan harga tidak akan memengaruhi transaksi yang sudah tersimpan.
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Cari layanan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          className="w-full sm:w-44"
          aria-label="Filter status layanan"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </Select>
      </div>

      {isLoading ? (
        <div className="rounded-md border border-border bg-surface p-6 text-[13px] text-muted-foreground">
          Memuat daftar layanan...
        </div>
      ) : !data || data.length === 0 ? (
        <EmptyState
          title="Belum ada layanan."
          description="Tambahkan layanan laundry agar dapat dipilih di halaman Kasir."
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-background text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Nama Layanan</th>
                <th className="px-4 py-3 font-medium">Satuan</th>
                <th className="px-4 py-3 font-medium text-right">Harga</th>
                <th className="px-4 py-3 font-medium">Estimasi</th>
                <th className="px-4 py-3 font-medium">Status</th>
                {isOwner && <th className="px-4 py-3 font-medium text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((s) => (
                <tr key={s.id} className="hover:bg-background/60">
                  <td className="px-4 py-3 font-medium text-foreground">{s.name}</td>
                  <td className="px-4 py-3">{s.unit}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-brand-emerald">
                    {formatRupiah(s.price)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{s.duration_hours} jam</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={s.is_active ? 'success' : 'neutral'}>
                      {s.is_active ? 'Aktif' : 'Nonaktif'}
                    </StatusBadge>
                  </td>
                  {isOwner && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(s)}
                          aria-label={`Ubah ${s.name}`}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        {s.is_active && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeactivateTarget(s)}
                            aria-label={`Nonaktifkan ${s.name}`}
                          >
                            <PowerOff className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Ubah Layanan' : 'Tambah Layanan'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="svc-name">Nama Layanan</Label>
            <Input
              id="svc-name"
              placeholder="Contoh: Cuci Setrika"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="svc-unit">Satuan</Label>
              <Select
                id="svc-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as ServiceUnit)}
              >
                <option value="kg">Kilogram (kg)</option>
                <option value="pcs">Pcs</option>
                <option value="pasang">Pasang</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="svc-duration">Estimasi (Jam)</Label>
              <Input
                id="svc-duration"
                type="number"
                min="1"
                max="720"
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <Label htmlFor="svc-price">Harga per Satuan (Rp)</Label>
            <Input
              id="svc-price"
              type="number"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
          </div>
          {editing && (
            <label className="flex items-center gap-2 text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-brand-teal"
              />
              <span>Layanan aktif di halaman Kasir</span>
            </label>
          )}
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

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => deactivateTarget && deactivateMutation.mutate(deactivateTarget.id)}
        title="Nonaktifkan Layanan"
        message={`Nonaktifkan layanan "${deactivateTarget?.name}"? Layanan tidak akan tampil di Kasir, tetapi riwayat pesanan lama tetap utuh.`}
        confirmLabel="Nonaktifkan"
        loading={deactivateMutation.isPending}
      />
    </div>
  );
}
