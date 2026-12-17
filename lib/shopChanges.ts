import type { Shop } from '../types';

type Row = Record<string, unknown>;
type Table = 'services' | 'professionals' | 'products';
type Change =
  | { kind: 'update'; table: Table | 'shops'; id: string; patch: Row }
  | { kind: 'insert'; table: Table; rows: Row[] }
  | { kind: 'delete'; table: 'services' | 'products'; ids: string[] };

function diff(before: Row, after: Row) {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) =>
    before[key] !== value && JSON.stringify(before[key]) !== JSON.stringify(value)));
}

const split = (n?: number) => n == null ? null : Math.min(100, Math.max(0, Number(n)));
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Compare against the normalized form as opened, never a live catalog refreshed mid-edit.
export function shopChanges(base: Shop, next: Shop, infinite: boolean) {
  const changes: Change[] = [];
  const profile = (s: Shop) => ({
    name: s.name, address: s.address, description: s.description ?? null, profile_image: s.profileImage ?? null,
    banner_image: s.bannerImage ?? null, primary_color: s.primaryColor ?? null,
    theme: s.theme ?? 'MODERN', store_categories: s.storeCategories ?? null,
    ...(infinite ? { store_infinite_tag: s.storeInfiniteTag || null } : { pass_fees_to_customer: !!s.passFeesToCustomer }),
  });
  const patch = diff(profile(base), profile(next));
  if (Object.keys(patch).length) changes.push({ kind: 'update', table: 'shops', id: base.id, patch });

  function collect<T extends { id: string }>(table: Table, before: T[], after: T[], serialize: (item: T) => Row) {
    const remaining = new Map(before.map(item => [item.id, item]));
    const rows: Row[] = [];
    for (const item of after) {
      const original = remaining.get(item.id);
      remaining.delete(item.id);
      if (original === item) continue;
      const values = serialize(item);
      if (!original) {
        rows.push({ ...values, shop_id: base.id });
        continue;
      }
      const patch = diff(serialize(original), values);
      if ('price' in patch) patch.desired_net_receipt = null;
      if (Object.keys(patch).length) changes.push({ kind: 'update', table, id: item.id, patch });
    }
    if (rows.length) changes.push({ kind: 'insert', table, rows });
    // Professionals are removed only by the separate name-confirmation RPC.
    if (table !== 'professionals' && remaining.size) changes.push({ kind: 'delete', table, ids: [...remaining.keys()] });
  }
  collect('services', base.services, next.services, s => ({
    name: s.name, description: s.description ?? null, price: Number(s.price),
    duration: Number(s.duration), desired_net_receipt: null,
  }));
  collect('professionals', base.professionals, next.professionals, p => ({
    name: p.name, specialty: p.specialty ?? null, avatar: p.avatar ?? null,
    phone: p.phone?.trim() || null, cpf_cnpj: p.cpfCnpj?.replace(/\D/g, '') || null,
    birth_date: p.birthDate?.trim() || null, split_percent: split(p.splitPercent),
    split_percent_sandbox: split(p.splitPercentSandbox),
    junior_price_percent: p.juniorPricePercent != null && Number.isFinite(Number(p.juniorPricePercent))
      ? Math.min(90, Math.max(50, Math.round(Number(p.juniorPricePercent)))) : null,
    ...(infinite && { infinite_tag: p.infiniteTag || null }),
  }));
  collect('products', base.products, next.products, p => ({
    name: p.name, description: p.description ?? null, price: Number(p.price),
    promo_price: p.promoPrice ?? null, category: p.category ?? 'Geral',
    image: p.image ?? null, stock: Number(p.stock) || 0, desired_net_receipt: null,
    catalog_item_id: uuid.test(p.catalogItemId?.trim() ?? '') ? p.catalogItemId.trim() : null,
  }));
  return changes;
}

// Keep live changes (e.g. sales reducing stock) that arrived while editing.
export function mergeSavedShop(current: Shop, base: Shop, next: Shop): Shop {
  function merge<T extends { id: string }>(live: T[], before: T[], after: T[]) {
    if (before === after) return live;
    const originals = new Map(before.map(item => [item.id, item]));
    const edits = new Map(after.map(item => [item.id, item]));
    return live.flatMap(item => {
      const old = originals.get(item.id);
      if (!old) return [item];
      const edit = edits.get(item.id);
      if (!edit) return [];
      return [old === edit ? item : { ...item, ...diff({ ...old }, { ...edit }) }];
    });
  }
  const { services, products, professionals, ...fields } = next;
  return {
    ...current, ...diff({ ...base }, fields),
    services: merge(current.services, base.services, services),
    products: merge(current.products, base.products, products),
    professionals: merge(current.professionals, base.professionals, professionals),
  };
}
