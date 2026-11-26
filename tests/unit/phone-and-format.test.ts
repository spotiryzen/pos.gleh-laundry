import { describe, expect, it } from 'vitest';
import { normalizeIndonesianPhone } from '@server/utils/phone';
import { formatRupiah, paymentStatusLabel } from '@server/utils/format';
import { renderWhatsAppText, webhookPayloadSchema } from '@server/services/n8n';

describe('Indonesian Phone Normalization (E.164)', () => {
  it('normalizes leading 0 to +62', () => {
    expect(normalizeIndonesianPhone('081234567890')).toBe('+6281234567890');
  });

  it('strips spaces and hyphens', () => {
    expect(normalizeIndonesianPhone('0812-3456-7890')).toBe('+6281234567890');
  });

  it('preserves valid +62 format', () => {
    expect(normalizeIndonesianPhone('+6281234567890')).toBe('+6281234567890');
  });

  it('normalizes leading 62 without plus', () => {
    expect(normalizeIndonesianPhone('6281234567890')).toBe('+6281234567890');
  });

  it('rejects invalid short numbers', () => {
    expect(() => normalizeIndonesianPhone('0812')).toThrow();
  });
});

describe('Formatting & WhatsApp Templates', () => {
  it('formats Rupiah without decimals', () => {
    expect(formatRupiah(45000)).toBe('Rp45.000');
    expect(formatRupiah(0)).toBe('Rp0');
  });

  it('maps payment statuses to Bahasa Indonesia', () => {
    expect(paymentStatusLabel('UNPAID')).toBe('Belum Bayar');
    expect(paymentStatusLabel('PARTIAL')).toBe('DP');
    expect(paymentStatusLabel('PAID')).toBe('Lunas');
    expect(paymentStatusLabel('REFUNDED')).toBe('Dikembalikan');
  });

  it('validates and renders ORDER_CREATED WhatsApp receipt template', () => {
    const payload = webhookPayloadSchema.parse({
      schema_version: '1.0',
      event_id: '550e8400-e29b-41d4-a716-446655440000',
      event_type: 'ORDER_CREATED',
      business: { name: 'Gleh Laundry', tagline: 'Bersih, Harum dan Cepat.' },
      customer: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        name: 'Ahmad',
        phone: '+6281234567890',
        whatsapp_consent: true,
      },
      order: {
        id: '550e8400-e29b-41d4-a716-446655440002',
        invoice_number: 'GL-20261126-0001',
        date: '2026-11-26',
        items: [
          {
            service: 'Cuci Setrika',
            quantity: 5,
            unit: 'kg',
            unit_price: 9000,
            subtotal: 45000,
          },
        ],
        subtotal: 45000,
        discount: 5000,
        total: 40000,
        paid: 20000,
        remaining: 20000,
        payment_status: 'PARTIAL',
        estimated_finish: '2026-11-28',
        status: 'RECEIVED',
      },
    });

    const text = renderWhatsAppText(payload);
    expect(text).toContain('*GLEH LAUNDRY*');
    expect(text).toContain('GL-20261126-0001');
    expect(text).toContain('Cuci Setrika');
    expect(text).toContain('*Total: Rp40.000*');
    expect(text).toContain('Status: DP');
  });

  it('renders ORDER_READY notification text', () => {
    const payload = webhookPayloadSchema.parse({
      schema_version: '1.0',
      event_id: '550e8400-e29b-41d4-a716-446655440010',
      event_type: 'ORDER_READY',
      business: { name: 'Gleh Laundry', tagline: 'Bersih, Harum dan Cepat.' },
      customer: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        name: 'Ahmad',
        phone: '+6281234567890',
        whatsapp_consent: true,
      },
      order: {
        id: '550e8400-e29b-41d4-a716-446655440002',
        invoice_number: 'GL-20261126-0001',
        date: '2026-11-26',
        items: [],
        subtotal: 45000,
        discount: 5000,
        total: 40000,
        paid: 20000,
        remaining: 20000,
        payment_status: 'PARTIAL',
        estimated_finish: '2026-11-28',
        status: 'READY',
      },
    });

    const text = renderWhatsAppText(payload);
    expect(text).toContain('siap diambil');
    expect(text).toContain('Rp20.000');
  });
});
