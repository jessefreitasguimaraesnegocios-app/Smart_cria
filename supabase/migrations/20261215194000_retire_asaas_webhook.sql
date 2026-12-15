-- Release reservations from the retired provider. Completed payments retain their references.
UPDATE public.appointments
SET status = 'CANCELLED', asaas_payment_id = NULL, payment_idempotency_key = NULL
WHERE status = 'PENDING' AND asaas_payment_id IS NOT NULL;

UPDATE public.orders
SET status = 'CANCELLED', asaas_payment_id = NULL, payment_idempotency_key = NULL
WHERE status = 'PENDING' AND asaas_payment_id IS NOT NULL;

ALTER TABLE public.asaas_webhook_receipts SET SCHEMA payment_archive;
REVOKE ALL ON TABLE payment_archive.asaas_webhook_receipts FROM PUBLIC, anon, authenticated;
