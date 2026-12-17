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

it('remove somente o sufixo padrão quando o CEP já está presente e coincide', () => {
  const line = 'Rua Exemplo, Bom Jesus - Contagem/MG — CEP 32185-410';
  const map = shopMap('Loja', line + ', S/N, Centro, 32185410');
  expect(map.label).toBe(line);
  expect(new URL(map.href).searchParams.get('destination')).toBe(line);
  expect(shopMap('Loja', 'Rua X, S/N, Centro, 32185410').label).toBe('Rua X, S/N, Centro, 32185410');
});
