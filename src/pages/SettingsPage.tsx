import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Send, UserPlus } from 'lucide-react';
import {
  Button,
  Input,
  Label,
  Modal,
  Select,
  StatusBadge,
  Textarea,
  useToast,
} from '@/components/ui/primitives';
import { useAuth } from '@/features/auth/AuthContext';
import { apiFetch } from '@/lib/api';
import { formatDateTimeID, getNotificationStatusLabel } from '@/lib/format';
import type {
  BusinessSettings,
  IntegrationStatus,
  NotificationOutbox,
  Profile,
  UserRole,
} from '@/types';

export function SettingsPage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: settingsRes } = useQuery({
    queryKey: ['settings-full'],
    queryFn: async () =>
      (
        await apiFetch<{ settings: BusinessSettings; integration: IntegrationStatus }>('/settings')
      ).data,
  });

  const { data: employees } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => (await apiFetch<{ items: Profile[] }>('/employees')).data.items,
  });

  const { data: notifications } = useQuery({
    queryKey: ['notifications-settings'],
    queryFn: async () =>
      (await apiFetch<{ items: NotificationOutbox[] }>('/notifications', { params: { limit: 15 } }))
        .data.items,
  });

  const [businessName, setBusinessName] = useState('Gleh Laundry');
  const [tagline, setTagline] = useState('Bersih, Harum dan Cepat.');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [operatingHours, setOperatingHours] = useState('');
  const [receiptFooter, setReceiptFooter] = useState('');
  const [allowUnpaid, setAllowUnpaid] = useState(false);
  const [testWaPhone, setTestWaPhone] = useState('');

  // Invite employee modal
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empRole, setEmpRole] = useState<UserRole>('CASHIER');
  const [empPassword, setEmpPassword] = useState('');

  useEffect(() => {
    if (!settingsRes?.settings) return;
    const s = settingsRes.settings;
    setBusinessName(s.business_name);
    setTagline(s.tagline);
    setAddress(s.address);
    setPhone(s.phone);
    setOperatingHours(s.operating_hours);
    setReceiptFooter(s.receipt_footer);
    setAllowUnpaid(s.allow_unpaid_collection);
    setTestWaPhone(s.test_whatsapp_phone ?? '');
  }, [settingsRes]);

  const saveSettingsMutation = useMutation({
    mutationFn: async () =>
      apiFetch('/settings', {
        method: 'PATCH',
        body: {
          business_name: businessName.trim(),
          tagline: tagline.trim(),
          address: address.trim(),
          phone: phone.trim(),
          operating_hours: operatingHours.trim(),
          receipt_footer: receiptFooter.trim(),
          allow_unpaid_collection: allowUnpaid,
          test_whatsapp_phone: testWaPhone.trim() || null,
        },
      }),
    onSuccess: (res) => {
      toast(res.message || 'Pengaturan disimpan.');
      void queryClient.invalidateQueries({ queryKey: ['settings-full'] });
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const inviteEmployeeMutation = useMutation({
    mutationFn: async () =>
      apiFetch('/employees', {
        method: 'POST',
        body: {
          full_name: empName.trim(),
          email: empEmail.trim(),
          role: empRole,
          password: empPassword.trim() || undefined,
        },
      }),
    onSuccess: (res) => {
      toast(res.message || 'Karyawan berhasil ditambahkan.');
      setEmpModalOpen(false);
      setEmpName('');
      setEmpEmail('');
      setEmpPassword('');
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const updateEmployeeMutation = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Partial<Profile> }) =>
      apiFetch(`/employees/${id}`, { method: 'PATCH', body }),
    onSuccess: (res) => {
      toast(res.message || 'Akun karyawan diperbarui.');
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const testWaMutation = useMutation({
    mutationFn: async () => apiFetch('/settings/test-whatsapp', { method: 'POST' }),
    onSuccess: (res) => toast(res.message || 'Uji coba terkirim.'),
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const retryNotifMutation = useMutation({
    mutationFn: async (id: string) => apiFetch(`/notifications/${id}/retry`, { method: 'POST' }),
    onSuccess: (res) => {
      toast(res.message || 'Notifikasi dikirim ulang.');
      void queryClient.invalidateQueries({ queryKey: ['notifications-settings'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight text-brand-emerald">Pengaturan</h1>
        <p className="text-[14px] text-muted-foreground">
          Kelola profil usaha, akun karyawan, integrasi WhatsApp, dan preferensi operasional.
        </p>
      </div>

      {/* 1. Profil Usaha & Preferensi */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveSettingsMutation.mutate();
        }}
        className="space-y-6 rounded-md border border-border bg-surface p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2 className="text-[17px] font-semibold text-brand-emerald">Profil Usaha</h2>
            <p className="text-[13px] text-muted-foreground">
              Informasi ini tampil pada struk cetak dan pesan WhatsApp pelanggan.
            </p>
          </div>
          <img
            src="/brand/logo-primary.png"
            alt="Logo Gleh Laundry"
            className="h-11 w-auto object-contain"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="set-name">Nama Usaha</Label>
            <Input
              id="set-name"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="set-tagline">Tagline Resmi</Label>
            <Input
              id="set-tagline"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="set-phone">Nomor WhatsApp Usaha</Label>
            <Input
              id="set-phone"
              placeholder="081234567890"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="set-hours">Jam Operasional</Label>
            <Input
              id="set-hours"
              value={operatingHours}
              onChange={(e) => setOperatingHours(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="set-address">Alamat Outlet</Label>
            <Input
              id="set-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
        </div>

        <div className="border-t border-border pt-5">
          <h3 className="text-[15px] font-semibold text-brand-emerald">Preferensi Operasional</h3>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Mata Uang & Zona Waktu</Label>
              <Input value="IDR (Rupiah) · Asia/Jakarta (WIB)" disabled />
            </div>
            <div>
              <Label htmlFor="set-test-wa">Nomor WhatsApp Uji Coba Integrasi</Label>
              <Input
                id="set-test-wa"
                placeholder="081234567890"
                value={testWaPhone}
                onChange={(e) => setTestWaPhone(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="set-footer">Catatan Kaki Struk</Label>
              <Textarea
                id="set-footer"
                rows={2}
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
              />
            </div>
            <label className="sm:col-span-2 flex items-center gap-2.5 text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={allowUnpaid}
                onChange={(e) => setAllowUnpaid(e.target.checked)}
                className="h-4 w-4 accent-brand-teal"
              />
              <span>
                Izinkan pemilik menandai pesanan sebagai Diambil meskipun belum lunas (override)
              </span>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={saveSettingsMutation.isPending}>
            {saveSettingsMutation.isPending ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </Button>
        </div>
      </form>

      {/* 2. Akun Karyawan */}
      <section className="rounded-md border border-border bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold text-brand-emerald">Akun Karyawan</h2>
            <p className="text-[13px] text-muted-foreground">
              Kelola akses kasir dan pemilik usaha. Pendaftaran publik dinonaktifkan.
            </p>
          </div>
          <Button variant="secondary" onClick={() => setEmpModalOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Tambah Karyawan
          </Button>
        </div>

        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-background text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Peran</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(employees ?? []).map((emp) => {
                const isSelf = emp.id === profile?.id;
                return (
                  <tr key={emp.id}>
                    <td className="px-4 py-3 font-medium">
                      {emp.full_name} {isSelf && <span className="text-muted-foreground">(Anda)</span>}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{emp.email || '-'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={emp.role === 'OWNER' ? 'teal' : 'neutral'}>
                        {emp.role === 'OWNER' ? 'Pemilik' : 'Kasir'}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={emp.is_active ? 'success' : 'danger'}>
                        {emp.is_active ? 'Aktif' : 'Nonaktif'}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {!isSelf && (
                        <div className="inline-flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateEmployeeMutation.mutate({
                                id: emp.id,
                                body: { role: emp.role === 'OWNER' ? 'CASHIER' : 'OWNER' },
                              })
                            }
                          >
                            Ubah ke {emp.role === 'OWNER' ? 'Kasir' : 'Pemilik'}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateEmployeeMutation.mutate({
                                id: emp.id,
                                body: { is_active: !emp.is_active },
                              })
                            }
                          >
                            {emp.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Integrasi WhatsApp (n8n) */}
      <section className="rounded-md border border-border bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold text-brand-emerald">Integrasi WhatsApp (n8n)</h2>
            <p className="text-[13px] text-muted-foreground">
              Status pengiriman otomatis via n8n Cloud dan WhatsApp Business Cloud API.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => testWaMutation.mutate()}
            disabled={!settingsRes?.integration.n8n_configured || testWaMutation.isPending}
          >
            <Send className="h-4 w-4" />
            {testWaMutation.isPending ? 'Menguji...' : 'Uji Integrasi'}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-[13px]">
          <div className="rounded-md border border-border bg-background p-3">
            <p className="text-[12px] text-muted-foreground">Status Koneksi</p>
            <div className="mt-1.5">
              <StatusBadge tone={settingsRes?.integration.n8n_configured ? 'success' : 'warning'}>
                {settingsRes?.integration.n8n_configured ? 'Terkonfigurasi' : 'Belum Aktif'}
              </StatusBadge>
            </div>
          </div>
          <div className="rounded-md border border-border bg-background p-3">
            <p className="text-[12px] text-muted-foreground">Webhook Terakhir</p>
            <p className="mt-1 font-medium">
              {formatDateTimeID(settingsRes?.integration.last_successful_webhook_at)}
            </p>
          </div>
          <div className="rounded-md border border-border bg-background p-3">
            <p className="text-[12px] text-muted-foreground">Terkirim Terakhir</p>
            <p className="mt-1 font-medium">
              {formatDateTimeID(settingsRes?.integration.last_successful_delivery_at)}
            </p>
          </div>
          <div className="rounded-md border border-border bg-background p-3">
            <p className="text-[12px] text-muted-foreground">Notifikasi Gagal</p>
            <p className="mt-1 text-[18px] font-semibold tabular-nums text-danger">
              {settingsRes?.integration.failed_notification_count ?? 0}
            </p>
          </div>
        </div>

        {(notifications ?? []).length > 0 && (
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border bg-background text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Pesanan</th>
                  <th className="px-3 py-2.5 font-medium">Jenis</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Percobaan</th>
                  <th className="px-3 py-2.5 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(notifications ?? []).map((n) => (
                  <tr key={n.id}>
                    <td className="px-3 py-2.5 font-medium">
                      {n.order?.invoice_number ?? '-'} · {n.order?.customer?.name ?? ''}
                    </td>
                    <td className="px-3 py-2.5">{n.event_type}</td>
                    <td className="px-3 py-2.5">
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
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {n.attempts} / {n.max_attempts}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {n.status === 'FAILED' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => retryNotifMutation.mutate(n.id)}
                          disabled={retryNotifMutation.isPending}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Kirim Ulang
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Invite Employee Modal */}
      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title="Tambah Akun Karyawan"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            inviteEmployeeMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="emp-name">Nama Lengkap</Label>
            <Input
              id="emp-name"
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="emp-email">Email</Label>
            <Input
              id="emp-email"
              type="email"
              value={empEmail}
              onChange={(e) => setEmpEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="emp-role">Peran</Label>
            <Select
              id="emp-role"
              value={empRole}
              onChange={(e) => setEmpRole(e.target.value as UserRole)}
            >
              <option value="CASHIER">Kasir</option>
              <option value="OWNER">Pemilik</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="emp-pass">Kata Sandi Awal (Opsional — kosongkan untuk kirim undangan email)</Label>
            <Input
              id="emp-pass"
              type="password"
              minLength={8}
              value={empPassword}
              onChange={(e) => setEmpPassword(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEmpModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={inviteEmployeeMutation.isPending}>
              {inviteEmployeeMutation.isPending ? 'Membuat...' : 'Buat Akun'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
