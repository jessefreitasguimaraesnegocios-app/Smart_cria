import { expect, it } from 'vitest';
import type { Shop } from '../types';
import { mergeSavedShop, shopChanges } from './shopChanges';

const base = {
  id: 'loja', name: 'Loja', profileImage: 'foto',
  professionals: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Ana' }],
  products: Array.from({ length: 100 }, (_, i) => ({ id: String(i), stock: 4, price: 5 })),
  services: Array.from({ length: 20 }, (_, i) => ({ id: String(i), price: 10, duration: 30 })),
} as Shop;

it('envia somente a tag do profissional mesmo com catálogo grande', () => {
  const next = structuredClone(base);
  next.professionals[1].infiniteTag = 'ana';
  expect(shopChanges(base, next, true)).toEqual([
    { kind: 'update', table: 'professionals', id: 'b', patch: { infinite_tag: 'ana' } },
  ]);
  expect(shopChanges(next, structuredClone(next), true)).toEqual([]);
  const live = structuredClone(base);
  live.products[0].stock--;
  const saved = mergeSavedShop(live, base, next);
  expect(saved.products[0].stock).toBe(3);
  expect(saved.professionals[1].infiniteTag).toBe('ana');
});

it('salva a foto sem reenviar outros campos', () => {
  expect(shopChanges(base, { ...base, profileImage: 'nova' }, true)).toEqual([
    { kind: 'update', table: 'shops', id: 'loja', patch: { profile_image: 'nova' } },
  ]);
});

it('agrupa exclusões e inclusões sem excluir funcionários por diferença', () => {
  const next = { ...base, professionals: [], services: base.services.slice(2),
    products: [...base.products, ...['x', 'y'].map(id => ({ ...base.products[0], id }))] };
  expect(shopChanges(base, next, true)).toMatchObject([
    { kind: 'delete', table: 'services', ids: ['0', '1'] },
    { kind: 'insert', table: 'products', rows: [{ shop_id: 'loja' }, { shop_id: 'loja' }] },
  ]);
});

it('envia apenas o endereço novo e mantém a mudança no perfil', () => {
  const address = 'Rua Nova, 42, Centro, Contagem/MG';
  const next = { ...base, address };
  expect(shopChanges(base, next, true)).toEqual([
    { kind: 'update', table: 'shops', id: 'loja', patch: { address } },
  ]);
  expect(mergeSavedShop(base, base, next).address).toBe(address);
});
