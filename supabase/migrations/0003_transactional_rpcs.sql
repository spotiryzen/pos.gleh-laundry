-- Gleh Laundry POS — Migration 0003: Transactional Database Functions (RPCs)

-- Helper: Format business date in Asia/Jakarta
CREATE OR REPLACE FUNCTION public.jakarta_today()
RETURNS DATE
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date;
$$;

-- Helper: Concurrency-safe invoice number generator: GL-YYYYMMDD-0001
CREATE OR REPLACE FUNCTION public.generate_invoice_number(p_business_date DATE DEFAULT public.jakarta_today())
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq INTEGER;
BEGIN
  INSERT INTO public.invoice_counters (business_date, last_number)
  VALUES (p_business_date, 1)
  ON CONFLICT (business_date)
  DO UPDATE SET last_number = public.invoice_counters.last_number + 1
  RETURNING last_number INTO v_seq;

  RETURN 'GL-' || to_char(p_business_date, 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');
END;
$$;

-- Helper: Recompute order payment status from valid payments
CREATE OR REPLACE FUNCTION public.recalculate_order_payment_status(p_order_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total NUMERIC(14, 2);
  v_valid_paid NUMERIC(14, 2);
  v_refunded_count INTEGER;
  v_new_status TEXT;
BEGIN
  SELECT total INTO v_total FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  SELECT COALESCE(SUM(amount), 0)
  INTO v_valid_paid
  FROM public.payments
  WHERE order_id = p_order_id AND status = 'VALID';

  SELECT COUNT(*)
  INTO v_refunded_count
  FROM public.payments
  WHERE order_id = p_order_id AND status = 'REFUNDED';

  IF v_valid_paid >= v_total AND v_total > 0 THEN
    v_new_status := 'PAID';
  ELSIF v_valid_paid > 0 AND v_valid_paid < v_total THEN
    v_new_status := 'PARTIAL';
  ELSIF v_valid_paid = 0 AND v_refunded_count > 0 THEN
    v_new_status := 'REFUNDED';
  ELSE
    v_new_status := 'UNPAID';
  END IF;

  UPDATE public.orders
  SET payment_status = v_new_status
  WHERE id = p_order_id;

  RETURN v_new_status;
END;
$$;

-- Helper: Build standardized WhatsApp notification payload
CREATE OR REPLACE FUNCTION public.build_order_notification_payload(
  p_order_id UUID,
  p_event_id UUID,
  p_event_type TEXT,
  p_payment_amount NUMERIC(14, 2) DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_customer RECORD;
  v_settings RECORD;
  v_items JSONB;
  v_paid NUMERIC(14, 2);
  v_remaining NUMERIC(14, 2);
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  SELECT * INTO v_customer FROM public.customers WHERE id = v_order.customer_id;
  SELECT * INTO v_settings FROM public.settings WHERE id = 1;

  SELECT COALESCE(SUM(amount), 0)
  INTO v_paid
  FROM public.payments
  WHERE order_id = p_order_id AND status = 'VALID';

  v_remaining := GREATEST(v_order.total - v_paid, 0);

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'service', oi.service_name_snapshot,
        'quantity', oi.quantity,
        'unit', oi.unit_snapshot,
        'unit_price', oi.unit_price_snapshot,
        'subtotal', oi.subtotal
      ) ORDER BY oi.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = p_order_id;

  RETURN jsonb_build_object(
    'schema_version', '1.0',
    'event_id', p_event_id,
    'event_type', p_event_type,
    'business', jsonb_build_object(
      'name', COALESCE(v_settings.business_name, 'Gleh Laundry'),
      'tagline', COALESCE(v_settings.tagline, 'Bersih, Harum dan Cepat.')
    ),
    'customer', jsonb_build_object(
      'id', v_customer.id,
      'name', v_customer.name,
      'phone', v_customer.phone,
      'whatsapp_consent', v_customer.whatsapp_consent
    ),
    'order', jsonb_build_object(
      'id', v_order.id,
      'invoice_number', v_order.invoice_number,
      'date', to_char(v_order.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD'),
      'items', v_items,
      'subtotal', v_order.subtotal,
      'discount', v_order.discount,
      'total', v_order.total,
      'paid', v_paid,
      'remaining', v_remaining,
      'payment_amount', p_payment_amount,
      'payment_status', v_order.payment_status,
      'estimated_finish', to_char(v_order.estimated_finish_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD'),
      'status', v_order.status
    )
  );
END;
$$;

-- 1. Atomic Create Order RPC
CREATE OR REPLACE FUNCTION public.create_order_tx(
  p_customer_id UUID,
  p_items JSONB,
  p_discount NUMERIC(14, 2) DEFAULT 0,
  p_payment_method TEXT DEFAULT NULL,
  p_amount_paid NUMERIC(14, 2) DEFAULT 0,
  p_cash_received NUMERIC(14, 2) DEFAULT NULL,
  p_payment_reference TEXT DEFAULT NULL,
  p_estimated_finish_at TIMESTAMPTZ DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_send_whatsapp BOOLEAN DEFAULT TRUE,
  p_idempotency_key TEXT DEFAULT NULL,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID;
  v_actor_active BOOLEAN;
  v_existing_order RECORD;
  v_customer RECORD;
  v_item JSONB;
  v_service RECORD;
  v_qty NUMERIC(10, 3);
  v_line_subtotal NUMERIC(14, 2);
  v_subtotal NUMERIC(14, 2) := 0;
  v_total NUMERIC(14, 2);
  v_max_hours INTEGER := 24;
  v_est_finish TIMESTAMPTZ;
  v_invoice_no TEXT;
  v_order_id UUID;
  v_payment_status TEXT := 'UNPAID';
  v_applied_paid NUMERIC(14, 2) := 0;
  v_cash_change NUMERIC(14, 2) := 0;
  v_event_id UUID := NULL;
  v_payload JSONB;
BEGIN
  v_actor := COALESCE(auth.uid(), p_actor_id);
  SELECT is_active INTO v_actor_active FROM public.profiles WHERE id = v_actor;
  IF NOT FOUND OR NOT v_actor_active THEN
    RAISE EXCEPTION 'Akses ditolak: akun tidak aktif.';
  END IF;

  -- Idempotency check
  IF p_idempotency_key IS NOT NULL AND char_length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing_order FROM public.orders WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'order_id', v_existing_order.id,
        'invoice_number', v_existing_order.invoice_number,
        'total', v_existing_order.total,
        'payment_status', v_existing_order.payment_status,
        'idempotent_replay', TRUE
      );
    END IF;
  END IF;

  -- Validate customer
  SELECT * INTO v_customer FROM public.customers WHERE id = p_customer_id AND archived_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pelanggan tidak ditemukan atau sudah diarsipkan.';
  END IF;

  -- Validate items array
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal pilih satu layanan laundry.';
  END IF;

  IF COALESCE(p_discount, 0) < 0 THEN
    RAISE EXCEPTION 'Diskon tidak boleh negatif.';
  END IF;

  -- First pass: validate authoritative service prices and compute subtotal
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT * INTO v_service
    FROM public.services
    WHERE id = (v_item->>'service_id')::uuid AND is_active = TRUE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Layanan tidak ditemukan atau sedang tidak aktif.';
    END IF;

    v_qty := (v_item->>'quantity')::numeric(10, 3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah layanan harus lebih dari 0.';
    END IF;

    IF v_service.unit IN ('pcs', 'pasang') AND v_qty <> floor(v_qty) THEN
      RAISE EXCEPTION 'Layanan % menggunakan satuan % sehingga jumlah harus bilangan bulat.', v_service.name, v_service.unit;
    END IF;

    v_line_subtotal := round(v_qty * v_service.price, 2);
    v_subtotal := v_subtotal + v_line_subtotal;
    IF v_service.duration_hours > v_max_hours THEN
      v_max_hours := v_service.duration_hours;
    END IF;
  END LOOP;

  IF COALESCE(p_discount, 0) > v_subtotal THEN
    RAISE EXCEPTION 'Diskon tidak boleh melebihi subtotal.';
  END IF;

  v_total := round(v_subtotal - COALESCE(p_discount, 0), 2);
  v_est_finish := COALESCE(p_estimated_finish_at, now() + make_interval(hours => v_max_hours));

  -- Validate initial payment
  v_applied_paid := COALESCE(p_amount_paid, 0);
  IF v_applied_paid < 0 THEN
    RAISE EXCEPTION 'Jumlah pembayaran tidak boleh negatif.';
  END IF;
  IF v_applied_paid > v_total THEN
    RAISE EXCEPTION 'Jumlah pembayaran melebihi total pesanan.';
  END IF;

  IF v_applied_paid > 0 THEN
    IF p_payment_method IS NULL OR p_payment_method NOT IN ('CASH', 'QRIS', 'TRANSFER') THEN
      RAISE EXCEPTION 'Metode pembayaran tidak valid.';
    END IF;
    IF p_payment_method = 'CASH' AND p_cash_received IS NOT NULL THEN
      IF p_cash_received < v_applied_paid THEN
        RAISE EXCEPTION 'Uang tunai diterima kurang dari jumlah pembayaran.';
      END IF;
      v_cash_change := round(p_cash_received - v_applied_paid, 2);
    END IF;
  END IF;

  IF v_applied_paid >= v_total AND v_total > 0 THEN
    v_payment_status := 'PAID';
  ELSIF v_applied_paid > 0 THEN
    v_payment_status := 'PARTIAL';
  ELSE
    v_payment_status := 'UNPAID';
  END IF;

  -- Generate concurrency-safe invoice number
  v_invoice_no := public.generate_invoice_number(public.jakarta_today());

  INSERT INTO public.orders (
    invoice_number, customer_id, subtotal, discount, total,
    status, payment_status, estimated_finish_at, notes,
    idempotency_key, created_by
  )
  VALUES (
    v_invoice_no, p_customer_id, v_subtotal, COALESCE(p_discount, 0), v_total,
    'RECEIVED', v_payment_status, v_est_finish, NULLIF(trim(COALESCE(p_notes, '')), ''),
    NULLIF(trim(COALESCE(p_idempotency_key, '')), ''), v_actor
  )
  RETURNING id INTO v_order_id;

  -- Second pass: insert order items with historical snapshots
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    SELECT * INTO v_service
    FROM public.services
    WHERE id = (v_item->>'service_id')::uuid;

    v_qty := (v_item->>'quantity')::numeric(10, 3);
    v_line_subtotal := round(v_qty * v_service.price, 2);

    INSERT INTO public.order_items (
      order_id, service_id, service_name_snapshot, unit_snapshot,
      quantity, unit_price_snapshot, subtotal
    )
    VALUES (
      v_order_id, v_service.id, v_service.name, v_service.unit,
      v_qty, v_service.price, v_line_subtotal
    );
  END LOOP;

  -- Record initial payment if any
  IF v_applied_paid > 0 THEN
    INSERT INTO public.payments (
      order_id, amount, method, status, idempotency_key, reference,
      cash_received, cash_change, created_by
    )
    VALUES (
      v_order_id, v_applied_paid, p_payment_method, 'VALID',
      CASE WHEN p_idempotency_key IS NOT NULL THEN p_idempotency_key || ':init_pay' ELSE NULL END,
      NULLIF(trim(COALESCE(p_payment_reference, '')), ''),
      CASE WHEN p_payment_method = 'CASH' THEN COALESCE(p_cash_received, v_applied_paid) ELSE NULL END,
      v_cash_change,
      v_actor
    );
  END IF;

  -- Initial status history
  INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by)
  VALUES (v_order_id, NULL, 'RECEIVED', v_actor);

  -- Persistent notification outbox if requested and customer consents
  IF COALESCE(p_send_whatsapp, FALSE) AND v_customer.whatsapp_consent THEN
    v_event_id := gen_random_uuid();
    v_payload := public.build_order_notification_payload(v_order_id, v_event_id, 'ORDER_CREATED', NULL);

    INSERT INTO public.notification_outbox (event_id, event_type, order_id, payload, status)
    VALUES (v_event_id, 'ORDER_CREATED', v_order_id, v_payload, 'PENDING');
  END IF;

  -- Audit log
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, new_data)
  VALUES (
    v_actor, 'ORDER_CREATED', 'orders', v_order_id::text,
    jsonb_build_object(
      'invoice_number', v_invoice_no,
      'customer_id', p_customer_id,
      'total', v_total,
      'payment_status', v_payment_status
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'invoice_number', v_invoice_no,
    'subtotal', v_subtotal,
    'discount', COALESCE(p_discount, 0),
    'total', v_total,
    'paid', v_applied_paid,
    'remaining', GREATEST(v_total - v_applied_paid, 0),
    'cash_change', v_cash_change,
    'payment_status', v_payment_status,
    'notification_event_id', v_event_id,
    'idempotent_replay', FALSE
  );
END;
$$;

-- 2. Record Payment RPC
CREATE OR REPLACE FUNCTION public.record_payment_tx(
  p_order_id UUID,
  p_amount NUMERIC(14, 2),
  p_method TEXT,
  p_cash_received NUMERIC(14, 2) DEFAULT NULL,
  p_reference TEXT DEFAULT NULL,
  p_send_whatsapp BOOLEAN DEFAULT FALSE,
  p_idempotency_key TEXT DEFAULT NULL,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID;
  v_actor_active BOOLEAN;
  v_existing_payment RECORD;
  v_order RECORD;
  v_customer RECORD;
  v_paid_before NUMERIC(14, 2);
  v_remaining_before NUMERIC(14, 2);
  v_cash_change NUMERIC(14, 2) := 0;
  v_payment_id UUID;
  v_new_payment_status TEXT;
  v_event_id UUID := NULL;
  v_payload JSONB;
BEGIN
  v_actor := COALESCE(auth.uid(), p_actor_id);
  SELECT is_active INTO v_actor_active FROM public.profiles WHERE id = v_actor;
  IF NOT FOUND OR NOT v_actor_active THEN
    RAISE EXCEPTION 'Akses ditolak: akun tidak aktif.';
  END IF;

  IF p_idempotency_key IS NOT NULL AND char_length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing_payment FROM public.payments WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'payment_id', v_existing_payment.id,
        'order_id', v_existing_payment.order_id,
        'amount', v_existing_payment.amount,
        'idempotent_replay', TRUE
      );
    END IF;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;
  IF v_order.status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Tidak dapat mencatat pembayaran pada pesanan yang dibatalkan.';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Jumlah pembayaran harus lebih dari 0.';
  END IF;
  IF p_method NOT IN ('CASH', 'QRIS', 'TRANSFER') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid.';
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_paid_before
  FROM public.payments WHERE order_id = p_order_id AND status = 'VALID';

  v_remaining_before := GREATEST(v_order.total - v_paid_before, 0);
  IF p_amount > v_remaining_before THEN
    RAISE EXCEPTION 'Jumlah pembayaran melebihi sisa tagihan (Rp%).', v_remaining_before;
  END IF;

  IF p_method = 'CASH' AND p_cash_received IS NOT NULL THEN
    IF p_cash_received < p_amount THEN
      RAISE EXCEPTION 'Uang tunai diterima kurang dari jumlah pembayaran.';
    END IF;
    v_cash_change := round(p_cash_received - p_amount, 2);
  END IF;

  INSERT INTO public.payments (
    order_id, amount, method, status, idempotency_key, reference,
    cash_received, cash_change, created_by
  )
  VALUES (
    p_order_id, p_amount, p_method, 'VALID',
    NULLIF(trim(COALESCE(p_idempotency_key, '')), ''),
    NULLIF(trim(COALESCE(p_reference, '')), ''),
    CASE WHEN p_method = 'CASH' THEN COALESCE(p_cash_received, p_amount) ELSE NULL END,
    v_cash_change,
    v_actor
  )
  RETURNING id INTO v_payment_id;

  v_new_payment_status := public.recalculate_order_payment_status(p_order_id);

  SELECT * INTO v_customer FROM public.customers WHERE id = v_order.customer_id;
  IF COALESCE(p_send_whatsapp, FALSE) AND v_customer.whatsapp_consent THEN
    v_event_id := gen_random_uuid();
    v_payload := public.build_order_notification_payload(p_order_id, v_event_id, 'PAYMENT_RECEIVED', p_amount);
    INSERT INTO public.notification_outbox (event_id, event_type, order_id, payload, status)
    VALUES (v_event_id, 'PAYMENT_RECEIVED', p_order_id, v_payload, 'PENDING');
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, new_data)
  VALUES (
    v_actor, 'PAYMENT_RECORDED', 'payments', v_payment_id::text,
    jsonb_build_object('order_id', p_order_id, 'amount', p_amount, 'method', p_method, 'payment_status', v_new_payment_status)
  );

  RETURN jsonb_build_object(
    'payment_id', v_payment_id,
    'order_id', p_order_id,
    'amount', p_amount,
    'cash_change', v_cash_change,
    'payment_status', v_new_payment_status,
    'notification_event_id', v_event_id,
    'idempotent_replay', FALSE
  );
END;
$$;

-- 3. Void Payment RPC (OWNER only)
CREATE OR REPLACE FUNCTION public.void_payment_tx(
  p_payment_id UUID,
  p_reason TEXT,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_payment RECORD;
  v_new_payment_status TEXT;
BEGIN
  v_actor := COALESCE(auth.uid(), p_actor_id);
  SELECT role INTO v_role FROM public.profiles WHERE id = v_actor AND is_active = TRUE;
  IF v_role IS DISTINCT FROM 'OWNER' THEN
    RAISE EXCEPTION 'Hanya pemilik usaha yang dapat membatalkan pembayaran.';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Alasan pembatalan pembayaran wajib diisi.';
  END IF;

  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data pembayaran tidak ditemukan.';
  END IF;
  IF v_payment.status <> 'VALID' THEN
    RAISE EXCEPTION 'Pembayaran sudah berstatus %.', v_payment.status;
  END IF;

  UPDATE public.payments
  SET status = 'VOIDED', voided_at = now(), void_reason = trim(p_reason)
  WHERE id = p_payment_id;

  v_new_payment_status := public.recalculate_order_payment_status(v_payment.order_id);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (
    v_actor, 'PAYMENT_VOIDED', 'payments', p_payment_id::text,
    jsonb_build_object('status', v_payment.status, 'amount', v_payment.amount),
    jsonb_build_object('status', 'VOIDED', 'reason', trim(p_reason), 'order_payment_status', v_new_payment_status)
  );

  RETURN jsonb_build_object(
    'payment_id', p_payment_id,
    'order_id', v_payment.order_id,
    'status', 'VOIDED',
    'order_payment_status', v_new_payment_status
  );
END;
$$;

-- 4. Refund Payment RPC (OWNER only)
CREATE OR REPLACE FUNCTION public.refund_payment_tx(
  p_payment_id UUID,
  p_reason TEXT,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_payment RECORD;
  v_new_payment_status TEXT;
BEGIN
  v_actor := COALESCE(auth.uid(), p_actor_id);
  SELECT role INTO v_role FROM public.profiles WHERE id = v_actor AND is_active = TRUE;
  IF v_role IS DISTINCT FROM 'OWNER' THEN
    RAISE EXCEPTION 'Hanya pemilik usaha yang dapat mengembalikan pembayaran.';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Alasan pengembalian dana wajib diisi.';
  END IF;

  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data pembayaran tidak ditemukan.';
  END IF;
  IF v_payment.status <> 'VALID' THEN
    RAISE EXCEPTION 'Pembayaran sudah berstatus %.', v_payment.status;
  END IF;

  UPDATE public.payments
  SET status = 'REFUNDED', voided_at = now(), void_reason = trim(p_reason)
  WHERE id = p_payment_id;

  v_new_payment_status := public.recalculate_order_payment_status(v_payment.order_id);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (
    v_actor, 'PAYMENT_REFUNDED', 'payments', p_payment_id::text,
    jsonb_build_object('status', v_payment.status, 'amount', v_payment.amount),
    jsonb_build_object('status', 'REFUNDED', 'reason', trim(p_reason), 'order_payment_status', v_new_payment_status)
  );

  RETURN jsonb_build_object(
    'payment_id', p_payment_id,
    'order_id', v_payment.order_id,
    'status', 'REFUNDED',
    'order_payment_status', v_new_payment_status
  );
END;
$$;

-- 5. Update Order Status RPC (validates transitions + auto-enqueues ORDER_READY once)
CREATE OR REPLACE FUNCTION public.update_order_status_tx(
  p_order_id UUID,
  p_new_status TEXT,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_order RECORD;
  v_customer RECORD;
  v_allow_unpaid BOOLEAN := FALSE;
  v_event_id UUID := NULL;
  v_payload JSONB;
BEGIN
  v_actor := COALESCE(auth.uid(), p_actor_id);
  SELECT role INTO v_role FROM public.profiles WHERE id = v_actor AND is_active = TRUE;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak: akun tidak aktif.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF v_order.status = p_new_status THEN
    RETURN jsonb_build_object('order_id', p_order_id, 'status', v_order.status, 'unchanged', TRUE);
  END IF;

  IF v_order.status IN ('COLLECTED', 'CANCELLED') THEN
    RAISE EXCEPTION 'Pesanan dengan status % tidak dapat diubah lagi.', v_order.status;
  END IF;

  -- Enforce valid forward transitions
  IF NOT (
    (v_order.status = 'RECEIVED' AND p_new_status IN ('PROCESSING', 'READY')) OR
    (v_order.status = 'PROCESSING' AND p_new_status = 'READY') OR
    (v_order.status = 'READY' AND p_new_status = 'COLLECTED')
  ) THEN
    RAISE EXCEPTION 'Perubahan status dari % ke % tidak diperbolehkan.', v_order.status, p_new_status;
  END IF;

  -- Require full payment before COLLECTED unless owner override policy enabled
  IF p_new_status = 'COLLECTED' AND v_order.payment_status <> 'PAID' THEN
    SELECT COALESCE(allow_unpaid_collection, FALSE) INTO v_allow_unpaid FROM public.settings WHERE id = 1;
    IF NOT (v_allow_unpaid AND v_role = 'OWNER') THEN
      RAISE EXCEPTION 'Pesanan harus lunas sebelum ditandai sebagai Diambil.';
    END IF;
  END IF;

  UPDATE public.orders SET status = p_new_status WHERE id = p_order_id;

  INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by)
  VALUES (p_order_id, v_order.status, p_new_status, v_actor);

  -- Auto-create ORDER_READY notification once if customer consented
  IF p_new_status = 'READY' THEN
    SELECT * INTO v_customer FROM public.customers WHERE id = v_order.customer_id;
    IF v_customer.whatsapp_consent THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.notification_outbox
        WHERE order_id = p_order_id AND event_type = 'ORDER_READY'
      ) THEN
        v_event_id := gen_random_uuid();
        v_payload := public.build_order_notification_payload(p_order_id, v_event_id, 'ORDER_READY', NULL);
        INSERT INTO public.notification_outbox (event_id, event_type, order_id, payload, status)
        VALUES (v_event_id, 'ORDER_READY', p_order_id, v_payload, 'PENDING');
      END IF;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (
    v_actor, 'ORDER_STATUS_UPDATED', 'orders', p_order_id::text,
    jsonb_build_object('status', v_order.status),
    jsonb_build_object('status', p_new_status)
  );

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'previous_status', v_order.status,
    'status', p_new_status,
    'notification_event_id', v_event_id
  );
END;
$$;

-- 6. Cancel Order RPC (OWNER only)
CREATE OR REPLACE FUNCTION public.cancel_order_tx(
  p_order_id UUID,
  p_reason TEXT,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID;
  v_role TEXT;
  v_order RECORD;
BEGIN
  v_actor := COALESCE(auth.uid(), p_actor_id);
  SELECT role INTO v_role FROM public.profiles WHERE id = v_actor AND is_active = TRUE;
  IF v_role IS DISTINCT FROM 'OWNER' THEN
    RAISE EXCEPTION 'Hanya pemilik usaha yang dapat membatalkan pesanan.';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Alasan pembatalan pesanan wajib diisi.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;
  IF v_order.status IN ('COLLECTED', 'CANCELLED') THEN
    RAISE EXCEPTION 'Pesanan yang sudah % tidak dapat dibatalkan.', v_order.status;
  END IF;

  UPDATE public.orders
  SET status = 'CANCELLED', cancelled_at = now(), cancellation_reason = trim(p_reason)
  WHERE id = p_order_id;

  INSERT INTO public.order_status_history (order_id, previous_status, new_status, changed_by)
  VALUES (p_order_id, v_order.status, 'CANCELLED', v_actor);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, old_data, new_data)
  VALUES (
    v_actor, 'ORDER_CANCELLED', 'orders', p_order_id::text,
    jsonb_build_object('status', v_order.status),
    jsonb_build_object('status', 'CANCELLED', 'reason', trim(p_reason))
  );

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'status', 'CANCELLED',
    'cancellation_reason', trim(p_reason)
  );
END;
$$;

-- 7. Atomic Notification Outbox Claim RPC (for n8n retry worker)
CREATE OR REPLACE FUNCTION public.claim_notification_events(
  p_limit INTEGER DEFAULT 20,
  p_lease_seconds INTEGER DEFAULT 300
)
RETURNS SETOF public.notification_outbox
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH due_events AS (
    SELECT id
    FROM public.notification_outbox
    WHERE (
      (status = 'PENDING' AND next_attempt_at <= now())
      OR (status = 'PROCESSING' AND processing_until IS NOT NULL AND processing_until < now())
    )
      AND attempts < max_attempts
    ORDER BY next_attempt_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 50))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.notification_outbox n
  SET
    status = 'PROCESSING',
    attempts = n.attempts + 1,
    processing_until = now() + make_interval(secs => p_lease_seconds),
    next_attempt_at = now() + make_interval(secs => LEAST(3600, (power(2, LEAST(n.attempts + 1, 8))::integer * 30))),
    updated_at = now()
  FROM due_events d
  WHERE n.id = d.id
  RETURNING n.*;
END;
$$;
