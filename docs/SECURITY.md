# Keamanan Aplikasi — Gleh Laundry POS

## Kontrol Keamanan yang Diterapkan
1. **Autentikasi & Otorisasi**:
   - Supabase Auth dengan pendaftaran publik dinonaktifkan.
   - Setiap endpoint Vercel API memverifikasi JWT Supabase, memuat profil aktif, dan menegakkan peran (`OWNER` vs `CASHIER`) di sisi server.
   - Row Level Security (RLS) aktif pada seluruh 13 tabel PostgreSQL.
   - Trigger database `prevent_self_role_change` dan pengecekan API mencegah pengguna mengubah perannya sendiri atau menonaktifkan akunnya sendiri.
2. **Integritas Finansial & Idempotency**:
   - Seluruh perhitungan subtotal, diskon, total, sisa, dan status pembayaran dihitung di server/database menggunakan harga layanan otoritatif.
   - Snapshot harga disimpan di `order_items` sehingga perubahan harga layanan tidak mengubah riwayat lama.
   - `idempotency_key` unik pada `orders` dan `payments` mencegah transaksi ganda akibat klik ulang atau gangguan jaringan.
   - Penomoran invoice (`GL-YYYYMMDD-0001`) menggunakan counter atomik di PostgreSQL.
   - Catatan keuangan tidak pernah dihapus permanen; pembatalan menggunakan workflow `CANCELLED`, `VOIDED`, dan `REFUNDED` dengan alasan wajib dan log audit.
3. **Keamanan Webhook & Secret**:
   - Secret server (`SUPABASE_SERVICE_ROLE_KEY`, `N8N_WEBHOOK_SECRET`, `N8N_CALLBACK_SECRET`, `META_APP_SECRET`) tidak pernah memakai prefix `VITE_` dan tidak pernah diekspos ke frontend.
   - Perbandingan token menggunakan `crypto.timingSafeEqual`.
   - Verifikasi webhook Meta menggunakan HMAC-SHA256 (`X-Hub-Signature-256`) pada raw request body.
   - Token WhatsApp Cloud API hanya disimpan di n8n Credentials.
4. **Rate Limiting & Safe Errors**:
   - Pembatasan permintaan per pengguna pada API server.
   - Penanganan error terstandar yang tidak pernah membocorkan stack trace internal.
