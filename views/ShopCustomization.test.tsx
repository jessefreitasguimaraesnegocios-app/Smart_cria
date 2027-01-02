import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { Shop } from '../types';
import ShopCustomization from './ShopCustomization';
import { mapPartnerServicesFromRows } from '../services/supabase/mapPartnerShop';
import { mapClientCatalogRow } from '../services/supabase/mapClientCatalogShop';
import { shopChanges } from '../lib/shopChanges';

vi.mock('../src/lib/supabase', () => ({ supabase: {} }));
vi.mock('../services/supabase/productCatalog', () => ({ fetchProductCatalogForShopType: async () => [] }));

it.each(['BARBER', 'SALON', 'MANICURE', 'EYEBROWS'])('prioriza e salva um serviço personalizado em %s', async type => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const shop = { id: 'loja', type, address: '', name: 'Loja', services: [], professionals: [], products: [] } as Shop;
  const save = vi.fn(async (_next: Shop, _removed: Record<string, string>, _base: Shop) => true);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const button = (name: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent.trim() === name)!;
  const enterName = (value: string) => {
    const input = container.querySelector('form input')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  try {
    await act(async () => root.render(<ShopCustomization shop={shop} onSave={save} />));
    act(() => button('Serviços').click());
    const select = container.querySelector('form select') as HTMLSelectElement;
    expect(select.options[0].text).toBe('+ Novo serviço');
    expect(select.selectedIndex).toBe(0);
    expect(button('Adicionar').disabled).toBe(true);
    act(() => enterName('  Ritual Especial  '));
    act(() => button('Adicionar').click());
    act(() => enterName('ritual especial'));
    expect(button('Adicionar').disabled).toBe(true);
    await act(async () => button('Salvar Serviços').click());
    const next = save.mock.calls[0][0];
    const change = shopChanges(save.mock.calls[0][2], next, true)[0];
    if (change.kind !== 'insert') throw Error('Faltou a inclusão');
    const rows = [{ ...change.rows[0], id: 'novo' }];
    expect(mapPartnerServicesFromRows(rows)[0].name).toBe('Ritual Especial');
    expect(mapClientCatalogRow({ services: rows }).services[0].name).toBe('Ritual Especial');
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});

it('permite cancelar e só envia a exclusão confirmada ao salvar', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.stubGlobal('confirm', confirm);
  const shop = { id: 'loja', type: 'BARBER', address: '', name: 'Loja', professionals: [], products: [],
    services: ['Pezinho', 'Corte'].map(name => ({ id: name, name, price: 29, duration: 60, description: '' })) } as Shop;
  const save = vi.fn(async (_next: Shop) => true);
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  const button = (name: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent.trim() === name)!;
  const remove = () => container.querySelector<HTMLButtonElement>('[aria-label="Excluir serviço Pezinho"]');
  try {
    await act(async () => root.render(<ShopCustomization shop={shop} onSave={save} />));
    act(() => button('Serviços').click());
    act(() => remove()!.click());
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Pezinho'));
    expect(remove()).not.toBeNull();
    act(() => remove()!.click());
    expect(remove()).toBeNull();
    expect(save).not.toHaveBeenCalled();
    await act(async () => button('Salvar Serviços').click());
    expect(save.mock.calls[0][0].services.map(s => s.id)).toEqual(['Corte']);
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
