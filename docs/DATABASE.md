# Dokumentasi Database — Supabase PostgreSQL

## 1. Migrasi SQL
Jalankan file migrasi secara berurutan di Supabase SQL Editor atau melalui Supabase CLI:
1. `supabase/migrations/0001_initial_schema.sql` — 13 tabel inti, constraint, index, dan trigger `updated_at`.
2. `supabase/migrations/0002_rls_policies.sql` — Row Level Security (RLS) dan proteksi peran (mencegah pengguna mengubah perannya sendiri).
3. `supabase/migrations/0003_transactional_rpcs.sql` — Fungsi RPC transaksional `SECURITY DEFINER` dengan `SET search_path = public`.
4. `supabase/seed.sql` — Pengaturan awal Gleh Laundry dan 7 layanan demonstrasi (wajib diverifikasi oleh pemilik).

## 2. Daftar Tabel
- `profiles`: Profil staf (`OWNER` / `CASHIER`, status aktif) terhubung ke `auth.users`.
- `customers`: Data pelanggan, nomor WhatsApp E.164 unik, persetujuan WhatsApp, arsip (`archived_at`).
- `services`: Daftar layanan, satuan (`kg`, `pcs`, `pasang`), harga `numeric(14,2)`, durasi jam.
- `invoice_counters`: Penghitung harian aman konkurensi (`Asia/Jakarta`) untuk format `GL-YYYYMMDD-0001`.
- `orders`: Pesanan laundry, subtotal, diskon, total, status cucian, status pembayaran, idempotency key.
- `order_items`: Snapshot harga & nama layanan historis yang tidak berubah saat harga master diedit.
- `payments`: Catatan pembayaran (`VALID`, `VOIDED`, `REFUNDED`), kembalian tunai, idempotency key.
- `expenses`: Pengeluaran operasional per kategori (khusus Owner).
- `settings`: Konfigurasi outlet tunggal.
- `order_status_history`: Riwayat perpindahan status pesanan.
- `notification_outbox`: Antrean persisten pengiriman WhatsApp + lease + exponential backoff.
- `whatsapp_logs`: Log audit setiap percobaan dan callback penyedia WhatsApp.
- `audit_logs`: Log audit append-only untuk transaksi dan perubahan penting.

## 3. Fungsi RPC Transaksional
- `generate_invoice_number(p_business_date)`
- `create_order_tx(...)`
- `record_payment_tx(...)`
- `void_payment_tx(...)`
- `refund_payment_tx(...)`
- `update_order_status_tx(...)`
- `cancel_order_tx(...)`
- `claim_notification_events(p_limit, p_lease_seconds)`
