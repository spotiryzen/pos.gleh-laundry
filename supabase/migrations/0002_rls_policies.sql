-- Gleh Laundry POS — Migration 0002: Row Level Security (RLS) & Role Guards

-- Helper functions with safe search_path
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE AND role = 'OWNER'
  );
$$;

-- Trigger preventing users from changing their own role or deactivating themselves
CREATE OR REPLACE FUNCTION public.prevent_self_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND OLD.id = auth.uid() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Pengguna tidak dapat mengubah perannya sendiri.';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Pengguna tidak dapat menonaktifkan akunnya sendiri.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_prevent_self_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_self_role_change();

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY profiles_select_staff ON public.profiles
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

CREATE POLICY profiles_update_self_name ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() AND public.is_active_staff())
  WITH CHECK (id = auth.uid() AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()));

CREATE POLICY profiles_update_owner ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- CUSTOMERS
CREATE POLICY customers_select_staff ON public.customers
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

CREATE POLICY customers_insert_staff ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_staff());

CREATE POLICY customers_update_staff ON public.customers
  FOR UPDATE TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

-- SERVICES
CREATE POLICY services_select_staff ON public.services
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

CREATE POLICY services_insert_owner ON public.services
  FOR INSERT TO authenticated
  WITH CHECK (public.is_owner());

CREATE POLICY services_update_owner ON public.services
  FOR UPDATE TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- ORDERS (writes performed via SECURITY DEFINER RPCs)
CREATE POLICY orders_select_staff ON public.orders
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

CREATE POLICY orders_update_notes_staff ON public.orders
  FOR UPDATE TO authenticated
  USING (public.is_active_staff())
  WITH CHECK (public.is_active_staff());

-- ORDER ITEMS
CREATE POLICY order_items_select_staff ON public.order_items
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

-- PAYMENTS (writes performed via SECURITY DEFINER RPCs)
CREATE POLICY payments_select_staff ON public.payments
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

-- EXPENSES (OWNER only)
CREATE POLICY expenses_select_owner ON public.expenses
  FOR SELECT TO authenticated
  USING (public.is_owner());

CREATE POLICY expenses_insert_owner ON public.expenses
  FOR INSERT TO authenticated
  WITH CHECK (public.is_owner());

CREATE POLICY expenses_update_owner ON public.expenses
  FOR UPDATE TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- SETTINGS
CREATE POLICY settings_select_staff ON public.settings
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

CREATE POLICY settings_update_owner ON public.settings
  FOR UPDATE TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- ORDER STATUS HISTORY
CREATE POLICY order_status_history_select_staff ON public.order_status_history
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

-- NOTIFICATION OUTBOX & WHATSAPP LOGS
CREATE POLICY notification_outbox_select_staff ON public.notification_outbox
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

CREATE POLICY whatsapp_logs_select_staff ON public.whatsapp_logs
  FOR SELECT TO authenticated
  USING (public.is_active_staff());

-- AUDIT LOGS (OWNER read-only; no direct update/delete)
CREATE POLICY audit_logs_select_owner ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_owner());

-- INVOICE COUNTERS (internal RPC only — no direct client access)
-- No policies added intentionally; accessed exclusively via SECURITY DEFINER functions.
