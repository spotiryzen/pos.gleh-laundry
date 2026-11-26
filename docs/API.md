# Dokumentasi Server API (Vercel Functions)

Semua endpoint API disajikan melalui `api/[...route].ts` dengan format respons standar:
- Sukses: `{ "success": true, "data": ..., "message": "..." }`
- Gagal: `{ "success": false, "error": { "code": "...", "message": "..." } }`

Semua endpoint staf memerlukan header `Authorization: Bearer <supabase_access_token>`.

## Daftar Endpoint

| Method | Path | Peran | Deskripsi |
|---|---|---|---|
| GET | `/api/dashboard` | OWNER, CASHIER | Ringkasan hari ini, pesanan terbaru, mendekati estimasi |
| GET / POST | `/api/customers` | OWNER, CASHIER | Daftar & tambah pelanggan (normalisasi E.164) |
| GET / PATCH / DELETE | `/api/customers/:id` | OWNER, CASHIER | Detail + piutang, ubah, arsipkan pelanggan |
| GET | `/api/services` | OWNER, CASHIER | Daftar layanan |
| POST / PATCH / DELETE | `/api/services/:id` | OWNER | Tambah, ubah harga, nonaktifkan layanan |
| GET / POST | `/api/orders` | OWNER, CASHIER | Daftar & buat pesanan atomik (idempotent) |
| GET / PATCH | `/api/orders/:id` | OWNER, CASHIER | Detail lengkap & ubah catatan/estimasi |
| PATCH | `/api/orders/:id/status` | OWNER, CASHIER | Ubah status cucian + auto-antre `ORDER_READY` |
| POST | `/api/orders/:id/cancel` | OWNER | Batalkan pesanan dengan alasan audit |
| GET / POST | `/api/orders/:id/payments` | OWNER, CASHIER | Riwayat & catat pembayaran (idempotent) |
| POST | `/api/payments/:id/void` | OWNER | Batalkan pembayaran (void) |
| POST | `/api/payments/:id/refund` | OWNER | Catat pengembalian dana (refund) |
| POST | `/api/orders/:id/whatsapp` | OWNER, CASHIER | Kirim / kirim ulang notifikasi WhatsApp |
| GET / POST / PATCH / DELETE | `/api/expenses` | OWNER | CRUD pengeluaran operasional (arsip) |
| GET | `/api/reports` | OWNER | Laporan penjualan, kas masuk, piutang, pengeluaran |
| GET / POST / PATCH / DELETE | `/api/employees` | OWNER | Manajemen akun karyawan |
| GET | `/api/settings` | OWNER, CASHIER | Profil usaha & status integrasi |
| PATCH | `/api/settings` | OWNER | Ubah profil usaha & preferensi |
| POST | `/api/settings/test-whatsapp` | OWNER | Uji koneksi webhook n8n |
| GET | `/api/notifications` | OWNER, CASHIER | Daftar antrean notifikasi |
| POST | `/api/notifications/:id/retry` | OWNER, CASHIER | Kirim ulang notifikasi gagal |
| POST | `/api/internal/notifications/claim` | n8n (`N8N_CALLBACK_SECRET`) | Klaim atomik notifikasi jatuh tempo |
| POST | `/api/webhooks/n8n/status` | n8n (`N8N_CALLBACK_SECRET`) | Callback status `SENT`/`DELIVERED`/`READ`/`FAILED` |
| GET / POST | `/api/webhooks/meta/whatsapp` | Meta (`META_APP_SECRET`) | Verifikasi webhook & HMAC-SHA256 raw body |
