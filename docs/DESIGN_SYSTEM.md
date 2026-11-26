# Design System — Gleh Laundry POS

## 1. Aset Merek Resmi
Aset diekstrak secara non-generatif dari file referensi resmi `logo gleh.png` (tersimpan utuh di `public/brand/logo-reference.png`):
- `public/brand/logo-primary.png` — Logo utama transparan (mesin cuci + gelombang air + kilauan bintang + wordmark `Gleh LAUNDRY`). Digunakan pada sidebar dan halaman masuk.
- `public/brand/logo-icon.png` — Ikon mesin cuci + gelombang air + kilauan bintang untuk header seluler.
- `public/brand/logo-monochrome.png` — Versi monokrom.
- `public/brand/receipt-logo.png` — Versi kontras tinggi ramah cetak thermal 80mm.
- `public/favicon.png` — Favicon 64×64px.

> **Catatan**: Apabila pemilik usaha memiliki file vektor asli (`.svg`/`.ai`/`.eps`) dari desainer logo, file tersebut dapat langsung menggantikan PNG hasil ekstraksi untuk kualitas cetak resolusi sangat tinggi.

## 2. Token Warna Resmi
| Token | Nilai | Penggunaan |
|---|---|---|
| `--brand-emerald` | `#00545F` | Judul utama, identitas merek, nilai penting |
| `--brand-teal` | `#007D80` | Tombol utama, navigasi aktif, kontrol terpilih |
| `--brand-teal-hover` | `#009C95` | Hover tombol utama |
| `--brand-aqua` | `#00C1DE` | Indikator fokus (`focus-visible`), aksen halus |
| `--brand-ocean` | `#00A8C8` | Aksen sekunder merek |
| `--background` | `#F6FAFA` | Latar halaman (Mist White) |
| `--surface` | `#FFFFFF` | Formulir, tabel, panel konten |
| `--surface-muted` | `#E8F7F8` | Menu aktif, info box, empty state |
| `--foreground` | `#123B43` | Teks utama |
| `--muted-foreground` | `#647C80` | Teks pendukung |
| `--border` | `#DCE8EA` | Garis pemisah tipis |
| `--success` | `#21865D` | Lunas, terkirim, aktif |
| `--warning` | `#B7791F` | DP, mendekati estimasi, menunggu |
| `--danger` | `#C54B4B` | Batal, gagal, pengeluaran |

## 3. Tipografi & Prinsip UI
- Font: **Plus Jakarta Sans** dengan `tabular-nums` pada seluruh nominal Rupiah.
- Border radius: `8px`.
- Tanpa gradien dekoratif, tanpa glassmorphism, tanpa ilustrasi generik, tanpa bayangan berlebihan (bayangan hanya untuk dialog, menu mengambang, dan bottom sheet).
- Target sentuh seluler minimal `44px` tanpa overflow horizontal (diuji untuk 360px–1440px).
