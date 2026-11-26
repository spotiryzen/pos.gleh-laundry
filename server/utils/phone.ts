/**
 * Normalize Indonesian phone numbers to E.164 format (+62...).
 * Examples:
 * - "081234567890"     -> "+6281234567890"
 * - "0812-3456-7890"   -> "+6281234567890"
 * - "6281234567890"    -> "+6281234567890"
 * - "+6281234567890"   -> "+6281234567890"
 * - "81234567890"      -> "+6281234567890"
 */
export function normalizeIndonesianPhone(input: string): string {
  const cleaned = input.replace(/[^\d+]/g, '').trim();
  if (!cleaned) {
    throw new Error('Nomor WhatsApp wajib diisi.');
  }

  let normalized = cleaned;
  if (normalized.startsWith('+62')) {
    normalized = '+62' + normalized.slice(3).replace(/^0+/, '');
  } else if (normalized.startsWith('62')) {
    normalized = '+62' + normalized.slice(2).replace(/^0+/, '');
  } else if (normalized.startsWith('0')) {
    normalized = '+62' + normalized.slice(1);
  } else if (normalized.startsWith('8')) {
    normalized = '+62' + normalized;
  } else if (!normalized.startsWith('+')) {
    normalized = '+' + normalized;
  }

  if (!/^\+[1-9]\d{8,14}$/.test(normalized)) {
    throw new Error('Format nomor WhatsApp tidak valid. Contoh: 081234567890.');
  }

  return normalized;
}
