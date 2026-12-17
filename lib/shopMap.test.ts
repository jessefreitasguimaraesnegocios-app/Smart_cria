import { expect, it } from 'vitest';
import { shopMap } from './shopMap';

it('abre a rota com o endereço inteiro e deixa a origem para o Maps', () => {
  const address = 'Rua São José, 123, A & B — Belo Horizonte/MG';
  const url = new URL(shopMap('Loja', address).href);
  expect(url.pathname).toBe('/maps/dir/');
  expect(url.searchParams.get('destination')).toBe(address);
  expect(url.searchParams.has('origin')).toBe(false);
});

it.each(['A definir, S/N, Centro, 01310100', '', 'CEP 01310-100'])('busca pelo nome sem traçar rota para %s', address => {
  const url = new URL(shopMap('Dk_Barbearia', address).href);
  expect(url.pathname).toBe('/maps/search/');
  expect(url.searchParams.get('query')).toBe('Dk Barbearia');
});
