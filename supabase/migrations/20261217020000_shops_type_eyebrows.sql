ALTER TABLE public.shops
  DROP CONSTRAINT shops_type_check,
  ADD CONSTRAINT shops_type_check CHECK (type IN ('BARBER', 'SALON', 'MANICURE', 'EYEBROWS'));

ALTER TABLE public.product_catalog_categories
  DROP CONSTRAINT product_catalog_categories_shop_type_check,
  ADD CONSTRAINT product_catalog_categories_shop_type_check
    CHECK (shop_type IN ('BARBER', 'SALON', 'MANICURE', 'EYEBROWS'));
