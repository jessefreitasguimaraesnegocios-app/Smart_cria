import React, { useState } from 'react';
import type { Shop } from '../types';
import { shopTypeShortLabel } from '../lib/shopTypeDisplay';
import './PartnerDirectory.css';

type Props = {
  shops: Shop[];
  selectedId: string | null;
  savingId: string | null;
  draft: (shop: Shop) => { monthlyCheckout: string | null; subscriptionAmount: number };
  dirty: (shop: Shop) => boolean;
  price: (shop: Shop, amount: number) => void;
  save: (shop: Shop) => void;
  edit: (shop: Shop) => void;
  select: (id: string | null) => void;
  toggle: (shop: Shop) => void;
  remove: (shop: Shop) => void;
  reset: () => void;
};

const filters = ['Todas', 'Ativas', 'Inativas'] as const;

export function PartnerDirectory(p: Props) {
  const [filter, setFilter] = useState<typeof filters[number]>('Todas');
  const [menu, setMenu] = useState<string | null>(null);
  const rows = p.shops.filter(s => filter === 'Todas' || Boolean(s.subscriptionActive) === (filter === 'Ativas'));
  return <>
    <div className="pd-filters" role="group" aria-label="Filtrar por assinatura">
      {filters.map(f => <button type="button" key={f} aria-pressed={filter === f}
        onClick={() => setFilter(f)}>{f}</button>)}
      <span aria-live="polite">{rows.length} {rows.length === 1 ? 'resultado' : 'resultados'}</span>
    </div>
    <div className="pd-grid pd-labels" aria-hidden="true">
      <span>Estabelecimento</span><span>Tipo</span><span>Assinatura</span><span>Mensalidade</span><span>Ações</span>
    </div>
    {rows.length === 0 && <div className="py-10 text-center text-sm">Nenhum parceiro encontrado.
      <button className="ml-2 text-indigo-600 underline" onClick={() => { setFilter('Todas'); p.reset(); }}>Limpar filtros</button>
    </div>}
    {rows.map(shop => {
      const draft = p.draft(shop);
      const active = shop.subscriptionActive;
      const selected = p.selectedId === shop.id;
      const dirty = p.dirty(shop);
      const busy = p.savingId === shop.id;
      const plan = draft.monthlyCheckout === null ? 'Plano padrão' : draft.monthlyCheckout === 'checkout' ? 'Por ciclo' : 'Plano Mensal';
      return <article key={shop.id} className="pd-grid pd-row" data-selected={selected} data-dirty={dirty}>
        <button type="button" className="pd-identity" onClick={() => p.edit(shop)} title={shop.email}>
          {shop.profileImage ? <img src={shop.profileImage} alt="" /> : <b>{shop.name.slice(0, 1)}</b>}
          <span className="min-w-0"><strong className="block truncate">{shop.name}</strong>
            <small className="block truncate">{shop.email}</small>
            <small className="pd-kind">{shopTypeShortLabel(shop.type)}</small>
          </span>
        </button>
        <span className="pd-type">{shopTypeShortLabel(shop.type)}</span>
        <div className="pd-status"><span data-active={!!active}>{active ? 'Ativa' : 'Inativa'}</span></div>
        <div className="pd-price">
          <label>R$ <input aria-label={'Mensalidade de ' + shop.name} type="number" min="1" step="0.01" inputMode="decimal"
            disabled={busy} value={draft.subscriptionAmount || ''}
            onChange={e => p.price(shop, Number(e.target.value))}
            onKeyDown={e => { if (e.key === 'Enter' && dirty && !busy) p.save(shop); }} /></label>
          <small>{plan}</small>
        </div>
        <div className="pd-actions" onBlur={e => {
          if (!e.currentTarget.contains(e.relatedTarget)) setMenu(current => current === shop.id ? null : current);
        }} onKeyDown={e => { if (e.key === 'Escape') setMenu(null); }}>
          {dirty ? <button className="pd-save" type="button" disabled={busy} onClick={() => p.save(shop)}>{busy ? '…' : 'Salvar'}</button>
            : <button type="button" onClick={() => p.edit(shop)}>Editar</button>}
          <button type="button" aria-label={'Mais ações de ' + shop.name} aria-expanded={menu === shop.id}
            onClick={() => setMenu(menu === shop.id ? null : shop.id)}><i className="fas fa-ellipsis-h" /></button>
          {menu === shop.id && <div className="pd-menu" onMouseDown={e => e.preventDefault()} onClick={() => setMenu(null)}>
            <button onClick={() => p.select(selected ? null : shop.id)}>{selected ? 'Desmarcar' : 'Selecionar'}</button>
            <button onClick={() => p.toggle(shop)}>{active ? 'Suspender assinatura' : 'Reativar assinatura'}</button>
            <button onClick={() => p.remove(shop)}>Excluir parceiro</button>
          </div>}
        </div>
      </article>;
    })}
  </>;
}
