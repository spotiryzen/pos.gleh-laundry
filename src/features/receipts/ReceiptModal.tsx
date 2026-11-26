import { Printer, MessageCircle } from 'lucide-react';
import { Button, Modal } from '@/components/ui/primitives';
import {
  buildManualWhatsAppUrl,
  formatDateID,
  formatRupiah,
  getOrderPaidTotal,
  getPaymentStatusLabel,
} from '@/lib/format';
import type { BusinessSettings, Order } from '@/types';

export function ReceiptModal({
  open,
  onClose,
  order,
  settings,
}: {
  open: boolean;
  onClose: () => void;
  order: Order | null;
  settings?: BusinessSettings | null;
}) {
  if (!order) return null;

  const paid = getOrderPaidTotal(order);
  const remaining = Math.max(Number(order.total) - paid, 0);
  const businessName = settings?.business_name || 'Gleh Laundry';
  const tagline = settings?.tagline || 'Bersih, Harum dan Cepat.';
  const whatsappUrl = buildManualWhatsAppUrl(order, businessName);

  return (
    <Modal open={open} onClose={onClose} title="Struk Transaksi" maxWidth="max-w-md">
      <div className="receipt-print-area mx-auto w-full max-w-[300px] rounded border border-border bg-white p-4 text-[12px] text-black">
        <div className="flex flex-col items-center text-center">
          <img
            src="/brand/receipt-logo.png"
            alt={businessName}
            className="h-12 w-auto object-contain"
          />
          <p className="mt-1.5 text-[14px] font-bold tracking-wide uppercase">{businessName}</p>
          <p className="text-[11px]">{tagline}</p>
          {settings?.address && <p className="mt-0.5 text-[10px] text-neutral-700">{settings.address}</p>}
          {settings?.phone && <p className="text-[10px] text-neutral-700">WA: {settings.phone}</p>}
        </div>

        <div className="my-3 border-t border-dashed border-neutral-400" />

        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between gap-2">
            <span>No. Pesanan:</span>
            <span className="font-semibold">{order.invoice_number}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Tanggal:</span>
            <span>{formatDateID(order.created_at)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Pelanggan:</span>
            <span className="font-medium">{order.customer?.name ?? '-'}</span>
          </div>
        </div>

        <div className="my-3 border-t border-dashed border-neutral-400" />

        <div className="space-y-2 text-[11px]">
          {(order.items ?? []).map((item) => (
            <div key={item.id}>
              <p className="font-medium">{item.service_name_snapshot}</p>
              <div className="flex justify-between tabular-nums">
                <span>
                  {item.quantity} {item.unit_snapshot} x {formatRupiah(item.unit_price_snapshot)}
                </span>
                <span>{formatRupiah(item.subtotal)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="my-3 border-t border-dashed border-neutral-400" />

        <div className="space-y-1 text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatRupiah(order.subtotal)}</span>
          </div>
          {Number(order.discount) > 0 && (
            <div className="flex justify-between">
              <span>Diskon</span>
              <span>-{formatRupiah(order.discount)}</span>
            </div>
          )}
          <div className="flex justify-between text-[12px] font-bold">
            <span>Total</span>
            <span>{formatRupiah(order.total)}</span>
          </div>
          <div className="flex justify-between">
            <span>Dibayar</span>
            <span>{formatRupiah(paid)}</span>
          </div>
          <div className="flex justify-between">
            <span>Sisa</span>
            <span>{formatRupiah(remaining)}</span>
          </div>
          <div className="flex justify-between">
            <span>Status</span>
            <span className="font-semibold">{getPaymentStatusLabel(order.payment_status)}</span>
          </div>
          <div className="flex justify-between">
            <span>Estimasi selesai</span>
            <span>{formatDateID(order.estimated_finish_at)}</span>
          </div>
        </div>

        <div className="my-3 border-t border-dashed border-neutral-400" />

        <div className="text-center text-[10px] leading-snug text-neutral-800">
          <p>Terima kasih telah memilih {businessName}.</p>
          <p className="mt-0.5 font-medium">Bersih Terlihat, Segar Terasa, Cepat Terpercaya.</p>
        </div>
      </div>

      <div className="no-print mt-4 flex flex-wrap justify-end gap-2">
        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
          <Button variant="outline">
            <MessageCircle className="h-4 w-4" />
            Buka WhatsApp
          </Button>
        </a>
        <Button onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Cetak / Simpan PDF
        </Button>
      </div>
    </Modal>
  );
}
