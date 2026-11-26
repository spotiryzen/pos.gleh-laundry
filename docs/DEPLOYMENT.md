# Panduan Instalasi & Deployment — Gleh Laundry POS

## 1. Setup Lokal
```bash
npm install
cp .env.example .env
# Isi nilai Supabase dan (opsional) n8n di .env
npm run dev
```

## 2. Pembuatan Proyek Supabase & Migrasi SQL
1. Buat proyek baru di [Supabase](https://supabase.com) (pilih region terdekat, misal `ap-southeast-1` Singapura).
2. Di menu **Authentication → Providers → Email**, nonaktifkan **Allow new users to sign up** agar publik tidak bisa mendaftar sendiri.
3. Jalankan migrasi SQL secara berurutan di **SQL Editor**:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
   - `supabase/migrations/0003_transactional_rpcs.sql`
   - `supabase/seed.sql`

## 3. Membuat Akun Pemilik (OWNER) Pertama Secara Aman
1. Di **Supabase Dashboard → Authentication → Users**, klik **Add user → Create new user** (isi email dan kata sandi kuat milik Pemilik Gleh Laundry, centang *Auto Confirm User*).
2. Salin `User UID` yang baru dibuat.
3. Jalankan query berikut di **SQL Editor**:
```sql
INSERT INTO public.profiles (id, full_name, role, is_active)
VALUES ('<USER_UID_PEMILIK>', 'Pemilik Gleh Laundry', 'OWNER', TRUE)
ON CONFLICT (id) DO UPDATE SET role = 'OWNER', is_active = TRUE;
```
4. Setelah itu, Pemilik dapat masuk ke aplikasi dan menambahkan akun Kasir langsung melalui menu **Pengaturan → Akun Karyawan**.

## 4. Konfigurasi Variabel Environment di Vercel
Salin seluruh variabel dari `.env.example` ke **Vercel Project Settings → Environment Variables**:
- Frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_NAME`
- Server: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- n8n: `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`, `N8N_CALLBACK_SECRET`
- Meta Proxy (opsional): `META_WEBHOOK_VERIFY_TOKEN`, `META_APP_SECRET`, `N8N_DELIVERY_FORWARD_URL`
- App: `APP_URL`

## 5. Impor Workflow n8n & Kredensial WhatsApp
Ikuti langkah pada `automation/n8n/README.md` dan `docs/N8N_SETUP.md`.

## 6. Setup GitHub & Deployment Vercel
1. Push repositori ke GitHub (pastikan `.env` tidak ikut ter-commit).
2. Hubungkan repositori ke Vercel. `vercel.json` sudah mengonfigurasi build Vite (`dist`), serverless API `/api/[...route].ts`, dan SPA fallback.
3. Lakukan pengujian produksi: login sebagai Owner, verifikasi harga layanan resmi di menu **Layanan**, buat 1 transaksi uji coba di **Kasir**, cetak struk 80mm, dan uji pengiriman WhatsApp.
