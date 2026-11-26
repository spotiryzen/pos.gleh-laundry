import { describe, expect, it } from 'vitest';
import type { VercelRequest } from '@vercel/node';
import { requireRole, verifySharedSecret, type AuthContext } from '@server/middleware/auth';
import {
  cancelOrderSchema,
  createCustomerSchema,
  createOrderSchema,
  createServiceSchema,
  n8nStatusCallbackSchema,
  paymentCorrectionSchema,
  recordPaymentSchema,
  updateOrderStatusSchema,
} from '@server/validators/schemas';

describe('Zod Schema Validation', () => {
  it('validates customer input', () => {
    const parsed = createCustomerSchema.parse({
      name: 'Ahmad',
      phone: '081234567890',
      whatsapp_consent: true,
    });
    expect(parsed.name).toBe('Ahmad');
  });

  it('rejects negative service price', () => {
    const res = createServiceSchema.safeParse({
      name: 'Cuci Setrika',
      unit: 'kg',
      price: -1000,
      duration_hours: 48,
    });
    expect(res.success).toBe(false);
  });

  it('requires at least one item and idempotency_key on order creation', () => {
    const emptyItems = createOrderSchema.safeParse({
      customer_id: '550e8400-e29b-41d4-a716-446655440001',
      items: [],
      idempotency_key: 'ord-12345678',
    });
    expect(emptyItems.success).toBe(false);

    const valid = createOrderSchema.safeParse({
      customer_id: '550e8400-e29b-41d4-a716-446655440001',
      items: [{ service_id: '550e8400-e29b-41d4-a716-446655440002', quantity: 2.5 }],
      discount: 0,
      payment_method: 'CASH',
      amount_paid: 20000,
      idempotency_key: 'ord-12345678',
    });
    expect(valid.success).toBe(true);
  });

  it('rejects non-positive payment amounts and empty void/cancel reasons', () => {
    expect(
      recordPaymentSchema.safeParse({
        amount: 0,
        method: 'CASH',
        idempotency_key: 'pay-12345678',
      }).success
    ).toBe(false);

    expect(paymentCorrectionSchema.safeParse({ reason: 'a' }).success).toBe(false);
    expect(cancelOrderSchema.safeParse({ reason: '' }).success).toBe(false);
  });

  it('validates allowed order statuses and n8n status callbacks', () => {
    expect(updateOrderStatusSchema.safeParse({ status: 'READY' }).success).toBe(true);
    expect(updateOrderStatusSchema.safeParse({ status: 'INVALID' }).success).toBe(false);

    expect(
      n8nStatusCallbackSchema.safeParse({
        event_id: '550e8400-e29b-41d4-a716-446655440000',
        status: 'DELIVERED',
        provider_message_id: 'wamid.12345',
      }).success
    ).toBe(true);
  });
});

describe('Authorization & Callback Authentication', () => {
  const cashierAuth = { role: 'CASHIER' } as AuthContext;
  const ownerAuth = { role: 'OWNER' } as AuthContext;

  it('blocks CASHIER from OWNER-only routes', () => {
    expect(() => requireRole(cashierAuth, ['OWNER'])).toThrow();
    expect(() => requireRole(ownerAuth, ['OWNER'])).not.toThrow();
  });

  it('verifies Bearer shared secret using constant-time comparison', () => {
    const validReq = {
      headers: { authorization: 'Bearer super-secret-token' },
    } as unknown as VercelRequest;

    const badReq = {
      headers: { authorization: 'Bearer wrong-token' },
    } as unknown as VercelRequest;

    expect(() => verifySharedSecret(validReq, 'super-secret-token')).not.toThrow();
    expect(() => verifySharedSecret(badReq, 'super-secret-token')).toThrow();
  });
});
