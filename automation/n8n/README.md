# Gleh Laundry POS — Panduan Konfigurasi n8n Cloud

Folder ini berisi 3 workflow n8n siap impor untuk mengotomatisasi pengiriman struk transaksi, notifikasi laundry siap diambil, dan konfirmasi pembayaran melalui **WhatsApp Business Cloud API**.

## Daftar Workflow

1. `gleh-whatsapp-notifications.json` — Menerima event (`ORDER_CREATED`, `ORDER_READY`, `PAYMENT_RECEIVED`) dari Vercel API, memformat pesan Bahasa Indonesia, mengirim via Meta WhatsApp Cloud API, dan mengirim callback status (`SENT` / `FAILED`) ke aplikasi.
2. `gleh-whatsapp-delivery-status.json` — Menerima event status pengiriman (`DELIVERED`, `READ`, `FAILED`) yang telah diverifikasi HMAC-SHA256 oleh endpoint Vercel `/api/webhooks/meta/whatsapp`, lalu memperbarui status notifikasi di Supabase.
3. `gleh-whatsapp-retry.json` — Berjalan setiap 5 menit, mengklaim event `PENDING` atau lease-expired secara atomik melalui `POST /api/internal/notifications/claim`, memeriksa kelayakan retry (tidak mengirim ulang jika `provider_message_id` sudah tercatat), dan mengirim ulang dengan exponential backoff.

## Kredensial yang Harus Dibuat di n8n Cloud (Tanpa Hardcoding)

Buat 3 kredensial **Header Auth** di n8n:

1. **Gleh Webhook Bearer Auth**
   - Header Name: `Authorization`
   - Header Value: `Bearer <N8N_WEBHOOK_SECRET>` (harus sama dengan env Vercel)
2. **Gleh Callback Bearer Auth**
   - Header Name: `Authorization`
   - Header Value: `Bearer <N8N_CALLBACK_SECRET>` (harus sama dengan env Vercel)
3. **Meta WhatsApp Cloud API Token**
   - Header Name: `Authorization`
   - Header Value: `Bearer <META_PERMANENT_SYSTEM_USER_TOKEN>`

## Variabel Environment di n8n Cloud

- `GLEH_APP_URL`: URL produksi Vercel, contoh `https://pos.glehlaundry.id`
- `WHATSAPP_PHONE_NUMBER_ID`: Phone Number ID dari Meta WhatsApp Business Manager
- `GLEH_N8N_NOTIFICATION_WEBHOOK_URL`: Production Webhook URL dari Workflow 1

## Template Utility WhatsApp (Penting)

Meta WhatsApp Cloud API mewajibkan **Utility Template** yang sudah disetujui untuk pesan keluar di luar jendela layanan pelanggan 24 jam.

Daftarkan 3 Utility Template Bahasa Indonesia di Meta Business Manager:
- `gleh_order_created`
- `gleh_order_ready`
- `gleh_payment_received`

Jika mengirim di luar jendela 24 jam, ubah body node `Send WhatsApp Message` dari `type: "text"` ke `type: "template"` dengan nama template tersebut.

## Verifikasi Webhook Meta (Keamanan Signature)

Karena beberapa runtime n8n tidak selalu menyediakan raw request body untuk verifikasi HMAC, arahkan **Meta Webhook Callback URL** ke endpoint Vercel:

`https://<domain-anda>/api/webhooks/meta/whatsapp`

Endpoint Vercel akan memverifikasi `hub.verify_token` (GET) dan `X-Hub-Signature-256` menggunakan `META_APP_SECRET` (POST), lalu meneruskan event yang terverifikasi ke Workflow 2 (`N8N_DELIVERY_FORWARD_URL`).
