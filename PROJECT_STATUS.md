# PROJECT STATUS — Gleh Laundry POS

Terakhir diperbarui: 2026-11-26

## Tugas Selesai
- [x] **Phase 1 — Aset Merek & Fondasi**:
  - Ekstraksi non-generatif logo resmi dari `logo gleh.png` (referensi utuh disimpan di `public/brand/logo-reference.png`).
  - Dihasilkan `public/brand/logo-primary.png`, `public/brand/logo-icon.png`, `public/brand/logo-monochrome.png`, `public/brand/receipt-logo.png`, dan `public/favicon.png`.
  - Inisialisasi konfigurasi React 18, Vite, TypeScript strict mode, Tailwind CSS dengan token warna resmi Gleh Laundry, ESLint, Prettier, Vitest, Playwright, dan `vercel.json`.
- [x] **Phase 2 — Database Supabase**:
  - `supabase/migrations/0001_initial_schema.sql` (13 tabel, constraint, index, trigger `updated_at`).
  - `supabase/migrations/0002_rls_policies.sql` (RLS penuh + proteksi perubahan peran sendiri).
  - `supabase/migrations/0003_transactional_rpcs.sql` (RPC atomik: `generate_invoice_number`, `create_order_tx`, `record_payment_tx`, `void_payment_tx`, `refund_payment_tx`, `update_order_status_tx`, `cancel_order_tx`, `claim_notification_events`).
  - `supabase/seed.sql` (pengaturan outlet + 7 layanan demonstrasi).
- [x] **Phase 3 — Server API (Vercel Functions)**:
  - Router modular `api/[...route].ts` dan seluruh handler pada `server/routes/`, `server/services/`, `server/middleware/`, `server/validators/`, `server/utils/`.
  - Mendukung autentikasi JWT Supabase, otorisasi peran (`OWNER`/`CASHIER`), validasi Zod, idempotency, rate limit, dan proxy verifikasi HMAC-SHA256 webhook Meta.
- [x] **Phase 4 — Layout, Auth, Navigasi, Beranda**:
  - Halaman masuk + lupa/atur ulang kata sandi (`src/pages/LoginPage.tsx`).
  - Layout desktop sidebar 220px + mobile bottom navigation dengan sheet `Lainnya` (`src/layouts/AppLayout.tsx`).
  - Dashboard operasional (`src/pages/DashboardPage.tsx`).
- [x] **Phase 5 — Kasir POS, Pesanan, Pembayaran, Struk 80mm**:
  - Kasir POS 1-halaman desktop 60/40 + mobile sticky bar & bottom sheet (`src/pages/PosPage.tsx`).
  - Manajemen Pesanan lengkap dengan tab status, riwayat pembayaran, void/refund, pembatalan, dan riwayat WhatsApp (`src/pages/OrdersPage.tsx`).
  - Cetak struk 80mm / PDF + fallback manual `wa.me` (`src/features/receipts/ReceiptModal.tsx`).
- [x] **Phase 6 — Pelanggan, Layanan, Laporan, Pengaturan**:
  - CRUD Pelanggan (`src/pages/CustomersPage.tsx`), CRUD Layanan (`src/pages/ServicesPage.tsx`), Laporan & Pengeluaran + ekspor CSV (`src/pages/ReportsPage.tsx`), Pengaturan & Akun Karyawan & Status Integrasi (`src/pages/SettingsPage.tsx`).
- [x] **Phase 7 — Otomatisasi n8n & Dokumentasi**:
  - 3 workflow siap impor: `automation/n8n/gleh-whatsapp-notifications.json`, `gleh-whatsapp-delivery-status.json`, `gleh-whatsapp-retry.json`, serta `automation/n8n/README.md`.
  - Dokumentasi lengkap di `docs/` (`PRD.md`, `DESIGN_SYSTEM.md`, `DATABASE.md`, `API.md`, `N8N_SETUP.md`, `SECURITY.md`, `DEPLOYMENT.md`) dan `README.md`.
- [x] **Phase 8 — Automated Tests**:
  - Unit & API tests (`tests/unit/phone-and-format.test.ts`, `tests/api/validators-and-security.test.ts`) dan Playwright E2E (`tests/e2e/app.spec.ts`).

## Hasil Pengujian & Kendala Lingkungan (Blocker)
- **Node.js / npm belum terpasang di mesin ini**: Perintah `node -v` dan `npm -v` mengembalikan `ObjectNotFound`. Karena itu:
  - `package-lock.json` belum dapat digenerasi secara lokal.
  - `npm run build`, `npm run typecheck`, `npm run lint`, `npm run test`, dan `npx playwright test` **belum dapat dieksekusi** di lingkungan ini.
  - **Tindakan yang dibutuhkan**: Pasang Node.js LTS (v20 atau v22) dari https://nodejs.org, lalu jalankan:
    ```bash
    npm install
    npm run typecheck
    npm run lint
    npm run test
    npm run build
    ```

## Kebutuhan Konfigurasi Sebelum Go-Live
1. Buat proyek Supabase, nonaktifkan public signup, jalankan 3 migrasi SQL + `seed.sql`.
2. Buat akun `OWNER` pertama di Supabase Auth + tabel `profiles` (lihat `docs/DEPLOYMENT.md`).
3. Verifikasi dan perbarui harga resmi Gleh Laundry pada menu **Layanan** (harga seed adalah harga demonstrasi).
4. Isi variabel environment `.env` / Vercel sesuai `.env.example`.
5. Impor 3 workflow n8n ke n8n Cloud dan pasang kredensial WhatsApp Business Cloud API.

## Keterbatasan yang Diketahui
- Rate limiter server pada `server/middleware/auth.ts` bersifat in-memory per instance serverless; untuk skala trafik tinggi dapat ditingkatkan ke Upstash Redis.
- Aset logo transparan diekstrak secara non-generatif dari infografis JPG; jika file vektor asli (`.svg`/`.ai`) tersedia dari desainer, sangat disarankan untuk mengganti file PNG pada `public/brand/` untuk ketajaman cetak maksimal.
