# Panduan Setup Integrasi n8n & WhatsApp Business Cloud API

Lihat juga `automation/n8n/README.md` untuk detail teknis setiap node.

## Alur Arsitektur
`Frontend (React) → Vercel API → Supabase (Atomic Tx + Outbox) → n8n Cloud Webhook → Meta WhatsApp Cloud API → Pelanggan → Meta Webhook → Vercel HMAC Proxy → n8n Delivery Status → Callback Vercel → Supabase`

## Langkah Konfigurasi
1. Impor 3 file JSON dari `automation/n8n/` ke akun n8n Cloud Anda.
2. Buat 3 kredensial **Header Auth** di n8n (jangan tulis token secara langsung di JSON):
   - `Gleh Webhook Bearer Auth`: `Authorization: Bearer <N8N_WEBHOOK_SECRET>`
   - `Gleh Callback Bearer Auth`: `Authorization: Bearer <N8N_CALLBACK_SECRET>`
   - `Meta WhatsApp Cloud API Token`: `Authorization: Bearer <META_ACCESS_TOKEN>`
3. Isi variabel environment di Vercel:
   - `N8N_WEBHOOK_URL`
   - `N8N_WEBHOOK_SECRET`
   - `N8N_CALLBACK_SECRET`
   - `META_WEBHOOK_VERIFY_TOKEN`, `META_APP_SECRET`, `N8N_DELIVERY_FORWARD_URL`
4. Aktifkan ketiga workflow di n8n.
5. Uji integrasi melalui menu **Pengaturan → Integrasi WhatsApp → Uji Integrasi**.
6. Jika n8n belum dikonfigurasi, aplikasi tetap berjalan normal: transaksi tetap tersimpan dan kasir mendapatkan tombol **Buka WhatsApp** berisi teks struk siap kirim secara manual.
