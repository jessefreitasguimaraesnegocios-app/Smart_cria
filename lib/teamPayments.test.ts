import { expect, it } from 'vitest';
import { matchesEmployee, cleanInfiniteTag, validInfiniteTag } from './teamPayments';

it('exige o nome completo salvo, inclusive os acentos', () => {
  expect(matchesEmployee('João Silva', ' João Silva ')).toBe(true);
  for (const input of ['', 'João', 'Joao Silva', 'Outro']) expect(matchesEmployee('João Silva', input)).toBe(false);
  expect(matchesEmployee(' ', ' ')).toBe(false);
});

it('aceita InfiniteTag colada com $ e campo vazio para a conta padrão', () => {
  expect(cleanInfiniteTag(' $minha-loja_21 ')).toBe('minha-loja_21');
  for (const tag of ['', null, '$meu-nome', 'nome_12']) expect(validInfiniteTag(tag)).toBe(true);
  for (const tag of ['$', '$$tag', 'https://dominio', 'a b', 'a'.repeat(101)]) expect(validInfiniteTag(tag)).toBe(false);
});
