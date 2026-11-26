# Gleh Laundry POS

> **Bersih, Harum dan Cepat.**  
> *Bersih Terlihat, Segar Terasa, Cepat Terpercaya.*

Aplikasi **Point of Sale (POS)** berbasis web untuk operasional harian **Gleh Laundry** di Banda Aceh, Indonesia. Dirancang sederhana, cepat dipelajari kasir baru, responsif di HP maupun desktop, serta terhubung langsung dengan database **Supabase** dan otomatisasi struk **WhatsApp via n8n Cloud**.

---

## Daftar Isi

1. [Apa yang Diselesaikan Aplikasi Ini?](#1-apa-yang-diselesaikan-aplikasi-ini)
2. [Fitur Utama & Pembagian Peran](#2-fitur-utama--pembagian-peran)
3. [Arsitektur & Tech Stack](#3-arsitektur--tech-stack)
4. [Prasyarat Sebelum Memulai](#4-prasyarat-sebelum-memulai)
5. [How-To: Panduan Instalasi Runtut (Langkah demi Langkah)](#5-how-to-panduan-instalasi-runtut-langkah-demi-langkah)
   - [Langkah 1 — Instalasi Dependensi Lokal](#langkah-1--instalasi-dependensi-lokal)
   - [Langkah 2 — Setup Proyek Supabase & Migrasi Database](#langkah-2--setup-proyek-supabase--migrasi-database)
   - [Langkah 3 — Membuat Akun Pemilik (OWNER) Pertama](#langkah-3--membuat-akun-pemilik-owner-pertama)
   - [Langkah 4 — Konfigurasi File `.env`](#langkah-4--konfigurasi-file-env)
   - [Langkah 5 — Menjalankan Aplikasi di Lokal](#langkah-5--menjalankan-aplikasi-di-lokal)
   - [Langkah 6 — Setup Otomatisasi WhatsApp (n8n Cloud)](#langkah-6--setup-otomatisasi-whatsapp-n8n-cloud)
   - [Langkah 7 — Deploy ke Produksi (GitHub & Vercel)](#langkah-7--deploy-ke-produksi-github--vercel)
6. [How-To: Panduan Operasional Harian (Kasir & Pemilik)](#6-how-to-panduan-operasional-harian-kasir--pemilik)
7. [Verifikasi, Pengujian & Build](#7-verifikasi-pengujian--build)
8. [Struktur Proyek](#8-struktur-proyek)
9. [Troubleshooting (Kendala Umum & Solusinya)](#9-troubleshooting-kendala-umum--solusinya)
10. [Dokumentasi Teknis Lengkap](#10-dokumentasi-teknis-lengkap)

---

## 1. Apa yang Diselesaikan Aplikasi Ini?

Operasional laundry harian sering terhambat oleh nota kertas yang hilang, salah hitung berat/diskon, lupa menagih sisa DP, dan repot mengabari pelanggan satu per satu saat cucian selesai.

**Gleh Laundry POS** menyederhanakan semuanya ke dalam satu alur kasir yang sangat singkat:

```text
Pilih Pelanggan  →  Pilih Layanan  →  Simpan & Kirim Struk
```

- **Tanpa nota hilang**: Nomor pesanan (`GL-YYYYMMDD-0001`) dibuat otomatis dan aman dari duplikasi.
- **Tanpa salah hitung**: Subtotal, diskon, sisa bayar, kembalian, dan status lunas/DP dihitung di server.
- **Pelanggan langsung terinfo**: Struk transaksi dan notifikasi *"Laundry siap diambil"* terkirim otomatis ke WhatsApp (atau via tombol **Buka WhatsApp** manual jika n8n belum diaktifkan).
- **Keuangan terkontrol**: Pemilik dapat memantau kas masuk, piutang pelanggan, dan pengeluaran operasional kapan saja.

---

## 2. Fitur Utama & Pembagian Peran

Aplikasi memiliki 2 peran pengguna dengan hak akses yang dijaga di sisi server API dan Row Level Security (RLS) database:

| Menu / Kemampuan | Kasir (`CASHIER`) | Pemilik (`OWNER`) |
|---|:---:|:---:|
| **Beranda** — Pantau pesanan diproses, siap diambil & mendekati estimasi | Ya *(tanpa omzet)* | Ya *(termasuk pendapatan hari ini)* |
| **Kasir POS** — Buat transaksi, tambah pelanggan cepat, bayar penuh/DP/nanti | Ya | Ya |
| **Pesanan** — Ubah status (`Masuk → Diproses → Siap Diambil → Diambil`), catat pelunasan, cetak struk 80mm, kirim ulang WA | Ya | Ya |
| **Koreksi Transaksi** — Batalkan pesanan, Void pembayaran, Refund | Tidak | Ya *(wajib alasan + tercatat di audit log)* |
| **Pelanggan** — Tambah, ubah, arsipkan, cek riwayat & sisa tagihan | Ya | Ya |
| **Layanan** — Lihat daftar layanan & estimasi | Lihat saja | Tambah, ubah harga, nonaktifkan |
| **Laporan & Pengeluaran** — Penjualan, kas diterima, piutang, pengeluaran, ekspor CSV | Tidak | Ya |
| **Pengaturan** — Profil usaha, kelola akun karyawan, status & uji integrasi WhatsApp | Tidak | Ya |

> **Catatan Penting**: Harga layanan bawaan di database (`seed.sql`) adalah **harga demonstrasi**, bukan harga resmi Gleh Laundry. Pemilik wajib menyesuaikan harga di menu **Layanan** sebelum mulai berjualan. Mengubah harga layanan tidak akan memengaruhi nota transaksi lama.

---

## 3. Arsitektur & Tech Stack

- **Frontend**: React 18, Vite, TypeScript (strict), Tailwind CSS, Lucide React, React Router, TanStack Query, React Hook Form, Zod.
- **Backend & Database**: Supabase PostgreSQL (RLS + Transactional RPCs), Supabase Auth, Vercel Functions (`api/[...route].ts`).
- **Otomatisasi WhatsApp**: n8n Cloud + Meta WhatsApp Business Cloud API (dengan persistent outbox, delivery callback, retry otomatis, dan fallback manual `wa.me`).
- **Pengujian**: Vitest, Testing Library, Playwright, ESLint, Prettier.

Alur pengiriman notifikasi WhatsApp:

```text
Frontend (React)
  → Vercel Server API
  → Supabase (Atomic DB Transaction + Outbox)
  → n8n Cloud Webhook (Header Auth)
  → Meta WhatsApp Cloud API
  → WhatsApp Pelanggan
  → Meta Delivery Webhook → Vercel HMAC Proxy → n8n → Callback Status → Supabase
```

---

## 4. Prasyarat Sebelum Memulai

Pastikan Anda sudah menyiapkan:

1. **Node.js LTS (v20 atau v22)** dan **npm** — unduh di [nodejs.org](https://nodejs.org).
2. **Akun Supabase** — untuk database PostgreSQL & autentikasi ([supabase.com](https://supabase.com)).
3. **Akun GitHub & Vercel** — untuk deployment produksi ([vercel.com](https://vercel.com)).
4. **Akun n8n Cloud & Meta WhatsApp Cloud API** *(opsional di awal — aplikasi tetap bisa berjalan penuh dengan tombol WhatsApp manual meskipun n8n belum dikonfigurasi)*.

---

## 5. How-To: Panduan Instalasi Runtut (Langkah demi Langkah)

### Langkah 1 — Instalasi Dependensi Lokal

Buka terminal di folder proyek ini, lalu pasang seluruh paket:

```bash
npm install
```

Perintah ini juga akan menghasilkan `package-lock.json` secara otomatis.

---

### Langkah 2 — Setup Proyek Supabase & Migrasi Database

1. Masuk ke [Supabase Dashboard](https://supabase.com/dashboard) dan buat proyek baru (pilih region `ap-southeast-1 / Singapore` agar akses dari Banda Aceh cepat).
2. Matikan pendaftaran publik agar orang luar tidak bisa membuat akun sendiri:
   - Buka **Authentication → Providers → Email**.
   - Nonaktifkan **Allow new users to sign up**, lalu klik **Save**.
3. Buka menu **SQL Editor**, lalu jalankan 4 file SQL berikut **secara berurutan** (copy-paste isi file lalu klik **Run**):
   1. `supabase/migrations/0001_initial_schema.sql` — Membuat 13 tabel, constraint, dan index.
   2. `supabase/migrations/0002_rls_policies.sql` — Mengaktifkan Row Level Security & proteksi peran.
   3. `supabase/migrations/0003_transactional_rpcs.sql` — Membuat fungsi RPC atomik (invoice, order, payment, status, retry claim).
   4. `supabase/seed.sql` — Mengisi profil awal Gleh Laundry & 7 layanan demonstrasi.

---

### Langkah 3 — Membuat Akun Pemilik (`OWNER`) Pertama

Karena pendaftaran publik dinonaktifkan demi keamanan, akun Pemilik pertama dibuat lewat Supabase Dashboard:

1. Buka **Supabase Dashboard → Authentication → Users**.
2. Klik **Add user → Create new user**.
3. Masukkan email dan kata sandi kuat untuk Pemilik, centang **Auto Confirm User**, lalu klik **Create user**.
4. Salin **User UID** dari akun yang baru dibuat.
5. Buka **SQL Editor** dan jalankan query berikut (ganti `<USER_UID_PEMILIK>` dengan UID yang disalin):

```sql
INSERT INTO public.profiles (id, full_name, role, is_active)
VALUES ('<USER_UID_PEMILIK>', 'Pemilik Gleh Laundry', 'OWNER', TRUE)
ON CONFLICT (id) DO UPDATE SET role = 'OWNER', is_active = TRUE;
```

> Setelah akun Pemilik aktif, Anda **tidak perlu lagi menggunakan SQL** untuk menambah kasir. Cukup masuk ke aplikasi lalu buka menu **Pengaturan → Akun Karyawan → Tambah Karyawan**.

---

### Langkah 4 — Konfigurasi File `.env`

1. Salin file template `.env.example` menjadi `.env`:

   ```bash
   # PowerShell (Windows)
   Copy-Item .env.example .env

   # macOS / Linux
   cp .env.example .env
   ```

2. Ambil kredensial dari **Supabase Dashboard → Project Settings → API**, lalu isi `.env`:

   ```env
   # Public frontend (boleh dibaca browser)
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<supabase-anon-key>
   VITE_APP_NAME="Gleh Laundry"

   # Server only (JANGAN pernah diberi prefix VITE_)
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_ANON_KEY=<supabase-anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>

   # n8n integration (boleh dikosongkan dulu jika belum setup n8n)
   N8N_WEBHOOK_URL=
   N8N_WEBHOOK_SECRET=
   N8N_CALLBACK_SECRET=

   # Opsional: Verifikasi webhook Meta WhatsApp
   META_WEBHOOK_VERIFY_TOKEN=
   META_APP_SECRET=
   N8N_DELIVERY_FORWARD_URL=

   # URL Aplikasi
   APP_URL=http://localhost:5173
   ```

> **Keamanan**: Jangan pernah meng-commit file `.env` ke GitHub (sudah otomatis diabaikan oleh `.gitignore`).

---

### Langkah 5 — Menjalankan Aplikasi di Lokal

Untuk menjalankan frontend dan API Vercel Functions secara bersamaan di lokal, gunakan **Vercel CLI** (disarankan) atau Vite dev server:

```bash
# Opsi A (Disarankan): Menjalankan Frontend + /api Vercel Functions sekaligus
npx vercel dev

# Opsi B: Menjalankan Frontend Vite saja
npm run dev
```

Buka browser ke `http://localhost:3000` (jika pakai `vercel dev`) atau `http://localhost:5173`, lalu masuk menggunakan akun `OWNER` yang dibuat di Langkah 3.

---

### Langkah 6 — Setup Otomatisasi WhatsApp (n8n Cloud)

Langkah ini bisa dilakukan kapan saja. Jika belum diaktifkan, transaksi tetap tersimpan aman dan kasir bisa mengirim struk lewat tombol **Buka WhatsApp**.

1. Masuk ke akun **n8n Cloud** Anda dan impor 3 file workflow dari folder `automation/n8n/`:
   - `gleh-whatsapp-notifications.json` *(kirim struk, siap diambil, konfirmasi bayar)*
   - `gleh-whatsapp-delivery-status.json` *(terima status terkirim/dibaca dari Meta)*
   - `gleh-whatsapp-retry.json` *(coba ulang otomatis tiap 5 menit jika gagal)*
2. Buat 3 kredensial **Header Auth** di n8n (detail lengkap ada di [automation/n8n/README.md](automation/n8n/README.md)):
   - `Gleh Webhook Bearer Auth` → `Authorization: Bearer <N8N_WEBHOOK_SECRET>`
   - `Gleh Callback Bearer Auth` → `Authorization: Bearer <N8N_CALLBACK_SECRET>`
   - `Meta WhatsApp Cloud API Token` → `Authorization: Bearer <META_ACCESS_TOKEN>`
3. Isi variabel environment di n8n (`GLEH_APP_URL`, `WHATSAPP_PHONE_NUMBER_ID`, `GLEH_N8N_NOTIFICATION_WEBHOOK_URL`) dan aktifkan ketiga workflow.
4. Uji koneksi melalui menu **Pengaturan → Integrasi WhatsApp → Uji Integrasi**.

---

### Langkah 7 — Deploy ke Produksi (GitHub & Vercel)

1. Push proyek ini ke repositori **GitHub** Anda.
2. Masuk ke [Vercel](https://vercel.com), klik **Add New Project**, lalu pilih repositori tersebut.
3. Konfigurasi build sudah otomatis terbaca dari `vercel.json` (Framework: Vite, Output: `dist`, API: `api/[...route].ts`).
4. Masukkan seluruh variabel dari `.env` ke **Vercel → Project Settings → Environment Variables** (ubah `APP_URL` menjadi domain produksi Anda, misalnya `https://pos.glehlaundry.id`).
5. Klik **Deploy**.
6. Setelah live, lakukan checklist pra-operasional:
   - Login sebagai **Pemilik**.
   - Lengkapi alamat, nomor WhatsApp usaha, dan jam operasional di menu **Pengaturan**.
   - Perbarui harga resmi seluruh layanan di menu **Layanan**.
   - Buat akun kasir di **Pengaturan → Akun Karyawan**.
   - Lakukan 1 transaksi uji coba di **Kasir** dan tes cetak struk 80mm.

---

## 6. How-To: Panduan Operasional Harian (Kasir & Pemilik)

### A. Mencatat Transaksi Baru (Kasir)
1. Buka menu **Kasir** (atau klik **+ Transaksi Baru** dari Beranda).
2. **Pilih Pelanggan**: Cari berdasarkan nama atau nomor WhatsApp. Jika pelanggan baru, klik **Tambah Pelanggan** langsung dari halaman Kasir (format nomor `08...` otomatis diubah ke `+62...`).
3. **Pilih Layanan**: Klik layanan yang dipesan (bisa lebih dari satu layanan dalam satu nota). Masukkan berat (`kg`, boleh desimal seperti `2.5`) atau jumlah (`pcs`/`pasang`, bilangan bulat).
4. **Pembayaran**: Pilih **Tunai**, **QRIS**, **Transfer**, atau **Bayar Nanti**. Masukkan nominal DP/Lunas (kembalian dihitung otomatis untuk Tunai).
5. Klik **Simpan & Kirim Struk** (atau **Simpan Saja**).
6. Setelah tersimpan, kasir bisa langsung klik **Cetak Struk** (thermal 80mm / PDF) atau mulai **Transaksi Baru**.

### B. Memperbarui Status Cucian & Pelunasan (Kasir)
1. Buka menu **Pesanan**, pilih tab status (`Masuk`, `Diproses`, `Siap Diambil`, `Diambil`) atau cari nomor nota/nama pelanggan.
2. Klik pesanan untuk membuka detail:
   - Klik **Mulai Proses** saat cucian mulai dicuci.
   - Klik **Tandai Siap Diambil** saat cucian selesai → sistem otomatis mengirim notifikasi WhatsApp *"Laundry siap diambil"* (maksimal 1 kali otomatis agar tidak spam).
   - Jika masih ada sisa tagihan (DP / Bayar Nanti), klik **Catat Pembayaran** hingga status menjadi **Lunas**.
   - Klik **Tandai Diambil** saat pelanggan mengambil cucian.

### C. Memantau Keuangan & Pengeluaran (Pemilik)
1. Buka menu **Laporan**, pilih periode (**Hari ini**, **Minggu ini**, **Bulan ini**, atau **Rentang tanggal**).
2. Pantau 5 angka utama: **Penjualan**, **Pembayaran Diterima**, **Piutang Pelanggan**, **Pengeluaran**, dan **Selisih Kas Operasional**.
3. Catat biaya harian (deterjen, pewangi, listrik, air, gaji, dll.) melalui tombol **Catat Pengeluaran**.
4. Klik **Ekspor CSV** jika ingin mengunduh rekap transaksi ke Excel/Google Sheets.

---

## 7. Verifikasi, Pengujian & Build

Jalankan perintah berikut untuk memastikan kode bersih, lolos typecheck, lint, test, dan siap deploy:

```bash
npm run typecheck   # Cek strict TypeScript
npm run lint        # Cek aturan ESLint
npm run test        # Jalankan unit & API validation tests (Vitest)
npm run build       # Build produksi Vite ke folder dist/
npm run test:e2e    # Jalankan pengujian responsif & auth Playwright
```

---

## 8. Struktur Proyek

```text
gleh-laundry-pos/
├── api/
│   └── [...route].ts               # Entry point Vercel Serverless API
├── server/
│   ├── middleware/auth.ts          # Verifikasi JWT Supabase, RBAC, rate limit
│   ├── routes/                     # Handler modular (dashboard, orders, customers, dll.)
│   ├── services/n8n.ts             # Pengiriman outbox & template WhatsApp
│   ├── validators/schemas.ts       # Skema validasi Zod
│   └── utils/                      # Normalisasi telepon E.164, format Rupiah, response
├── src/
│   ├── components/ui/              # Komponen UI (Button, Input, Modal, Toast, dll.)
│   ├── features/
│   │   ├── auth/                   # AuthContext & ProtectedRoute
│   │   └── receipts/               # Modal cetak struk thermal 80mm / PDF
│   ├── layouts/AppLayout.tsx       # Sidebar desktop & bottom navigation seluler
│   ├── pages/                      # Beranda, Kasir, Pesanan, Pelanggan, Layanan, Laporan, Pengaturan
│   ├── lib/                        # Supabase client, API fetcher, formatter
│   ├── styles/globals.css          # Design tokens warna resmi & CSS print 80mm
│   └── types/                      # Definisi tipe TypeScript
├── public/
│   ├── brand/                      # Aset logo resmi Gleh Laundry (ekstraksi non-generatif)
│   └── favicon.png
├── supabase/
│   ├── migrations/                 # 0001_initial_schema, 0002_rls, 0003_rpcs
│   └── seed.sql                    # Pengaturan awal & 7 layanan demonstrasi
├── automation/n8n/                 # 3 workflow n8n JSON siap impor + README
├── tests/                          # Unit tests, API tests, Playwright E2E
├── docs/                           # PRD, Design System, Database, API, n8n, Security, Deployment
├── .env.example
├── vercel.json
└── PROJECT_STATUS.md
```

---

## 9. Troubleshooting (Kendala Umum & Solusinya)

| Kendala | Penyebab Umum | Solusi |
|---|---|---|
| `node` atau `npm` tidak dikenali di terminal | Node.js belum terpasang di komputer | Pasang **Node.js LTS** dari [nodejs.org](https://nodejs.org), lalu tutup dan buka ulang terminal. |
| Gagal login: *"Profil pengguna tidak ditemukan"* | User sudah dibuat di Supabase Auth, tapi belum dimasukkan ke tabel `public.profiles` | Jalankan query `INSERT INTO public.profiles` pada [Langkah 3](#langkah-3--membuat-akun-pemilik-owner-pertama). |
| Pesan *"Pesanan tersimpan. Struk belum terkirim."* | `N8N_WEBHOOK_URL` / `N8N_WEBHOOK_SECRET` belum diisi atau workflow n8n sedang nonaktif | Pesanan **tetap aman tersimpan**. Klik tombol **Buka WhatsApp** untuk kirim manual, atau cek status di **Pengaturan → Integrasi WhatsApp**. |
| Tidak bisa menandai pesanan sebagai **Diambil** | Pesanan masih berstatus **Belum Bayar** atau **DP** | Catat pelunasan terlebih dahulu lewat tombol **Catat Pembayaran** (atau aktifkan opsi override khusus Pemilik di **Pengaturan**). |
| API mengembalikan error `401` atau `403` | Sesi habis, akun dinonaktifkan, atau Kasir mengakses menu khusus Pemilik | Logout lalu login kembali. Pastikan `is_active = true` dan peran sesuai di **Pengaturan → Akun Karyawan**. |
| Nomor WhatsApp ditolak saat tambah pelanggan | Nomor sudah terdaftar pada pelanggan lain atau format terlalu pendek | Cari pelanggan yang sudah ada di kotak pencarian, atau masukkan nomor valid (contoh: `081234567890`). |

---

## 10. Dokumentasi Teknis Lengkap

- **Spesifikasi Produk**: [docs/PRD.md](docs/PRD.md)
- **Identitas & Design System**: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
- **Skema Database & RPC**: [docs/DATABASE.md](docs/DATABASE.md)
- **Kontrak Server API**: [docs/API.md](docs/API.md)
- **Setup n8n & WhatsApp**: [docs/N8N_SETUP.md](docs/N8N_SETUP.md) & [automation/n8n/README.md](automation/n8n/README.md)
- **Keamanan Aplikasi**: [docs/SECURITY.md](docs/SECURITY.md)
- **Panduan Deployment**: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **Status Proyek**: [PROJECT_STATUS.md](PROJECT_STATUS.md)
#   p o s . g l e h - l a u n d r y  
 