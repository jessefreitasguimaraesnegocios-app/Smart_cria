CREATE SCHEMA IF NOT EXISTS payment_archive;
REVOKE ALL ON SCHEMA payment_archive FROM PUBLIC, anon, authenticated;

-- Stock deductions now run through the orders trigger. Subscription events
-- and payment events use the same active webhook receipt table.
ALTER TABLE public.asaas_payment_stock_processed SET SCHEMA payment_archive;
ALTER TABLE public.asaas_subscription_webhook_receipts SET SCHEMA payment_archive;

ALTER TABLE payment_archive.asaas_payment_stock_processed ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_archive.asaas_subscription_webhook_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE
  payment_archive.asaas_payment_stock_processed,
  payment_archive.asaas_subscription_webhook_receipts
FROM PUBLIC, anon, authenticated;

-- These integrations access the tables with the backend service role.
ALTER TABLE public.asaas_webhook_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_runtime_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.asaas_webhook_receipts, public.platform_runtime_settings
FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.asaas_webhook_receipts, public.platform_runtime_settings
TO service_role;
