-- Gleh Laundry POS — Seed Data
-- CATATAN PENTING: Harga layanan di bawah ini adalah harga demonstrasi,
-- BUKAN harga resmi Gleh Laundry. Pemilik usaha wajib memeriksa dan
-- memperbarui harga layanan melalui menu Layanan sebelum operasional.

INSERT INTO public.settings (
  id,
  business_name,
  tagline,
  address,
  phone,
  logo_path,
  currency,
  timezone,
  operating_hours,
  allow_unpaid_collection,
  receipt_footer
)
VALUES (
  1,
  'Gleh Laundry',
  'Bersih, Harum dan Cepat.',
  'Banda Aceh, Aceh',
  '',
  '/brand/logo-primary.png',
  'IDR',
  'Asia/Jakarta',
  'Setiap hari, 08.00 - 21.00 WIB',
  FALSE,
  'Terima kasih telah memilih Gleh Laundry. Bersih Terlihat, Segar Terasa, Cepat Terpercaya.'
)
ON CONFLICT (id) DO NOTHING;

-- Demonstration services (editable by OWNER)
INSERT INTO public.services (name, unit, price, duration_hours, is_active)
SELECT v.name, v.unit, v.price, v.duration_hours, TRUE
FROM (
  VALUES
    ('Cuci Kering Lipat', 'kg',     7000.00, 48),
    ('Cuci Setrika',      'kg',     9000.00, 48),
    ('Express',           'kg',    15000.00,  6),
    ('Setrika Saja',      'kg',     5000.00, 24),
    ('Bed Cover',         'pcs',   25000.00, 48),
    ('Selimut',           'pcs',   20000.00, 48),
    ('Cuci Sepatu',       'pasang',35000.00, 72)
) AS v(name, unit, price, duration_hours)
WHERE NOT EXISTS (
  SELECT 1 FROM public.services s WHERE lower(s.name) = lower(v.name)
);
