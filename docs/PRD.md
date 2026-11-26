# Product Requirements Document (PRD) — Gleh Laundry POS

## 1. Identitas Produk
- **Nama Aplikasi**: Gleh Laundry POS
- **Nama Usaha**: Gleh Laundry (Banda Aceh, Indonesia)
- **Tagline Resmi**: *Bersih, Harum dan Cepat.*
- **Hook Utama**: *Bersih Terlihat, Segar Terasa, Cepat Terpercaya.*
- **Target Pengguna**: Pemilik usaha (`OWNER`) dan Kasir (`CASHIER`) pada 1 outlet laundry yang melayani keluarga dan anak kost di Banda Aceh.

## 2. Alur Utama Kasir
`Pilih Pelanggan → Pilih Layanan → Simpan & Kirim Struk`

Kasir baru harus dapat menyelesaikan satu transaksi penuh dari satu halaman (`Kasir`) tanpa berpindah-pindah halaman.

## 3. Ruang Lingkup Versi 1
- Outlet tunggal dengan 2 peran pengguna (`OWNER`, `CASHIER`).
- 7 menu utama: Beranda, Kasir, Pesanan, Pelanggan, Layanan, Laporan (Owner), Pengaturan (Owner).
- 4 status utama cucian: `Masuk` → `Diproses` → `Siap Diambil` → `Diambil` (+ `Dibatalkan` khusus Owner).
- Pembayaran: Tunai (dengan kembalian), QRIS (manual), Transfer (manual), Bayar Nanti, DP/parsial, void, dan refund.
- Struk digital via WhatsApp (n8n Cloud + WhatsApp Business Cloud API) dengan fallback tautan manual `wa.me` + cetak struk thermal 80mm / PDF.
- Laporan operasional dan pencatatan pengeluaran (khusus Owner).

## 4. Di Luar Ruang Lingkup Versi 1
Manajemen inventaris, poin loyalitas, membership, chatbot AI, manajemen multi-cabang, integrasi payment gateway otomatis, dan akuntansi buku besar kompleks.
