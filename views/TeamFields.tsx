import React, { useEffect, useRef, useState } from 'react';
import { cleanInfiniteTag, matchesEmployee, validInfiniteTag } from '../lib/teamPayments';

export function TagField({ name, value, change }: {
  name?: string; value?: string | null; change: (tag: string) => void;
}) {
  const valid = validInfiniteTag(value);
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3 space-y-2 min-w-0">
      <label className="block text-xs font-bold text-gray-900">
        {name !== undefined ? 'InfiniteTag do profissional' : 'InfiniteTag da Lojinha'}
        <span className="mt-2 flex items-center gap-2 rounded-lg border border-gray-200 px-3 focus-within:ring-2 focus-within:ring-(--shop-primary)">
          <span aria-hidden="true" className="text-gray-500">$</span>
          <input type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={!valid}
            placeholder="Conta padrão da loja" value={value ?? ''} onChange={e => change(cleanInfiniteTag(e.target.value))}
            className="w-full min-w-0 py-2 text-sm font-medium outline-none bg-transparent" />
        </span>
      </label>
      {!valid && <p role="alert" className="text-xs text-red-600">Informe a tag pública, nunca a chave de API. Use apenas letras sem acento, números, hífen e sublinhado.</p>}
      <p className="text-xs leading-relaxed text-gray-500 break-words">
        {name !== undefined ? 'Agendamentos e gorjetas deste profissional' : 'Todas as vendas de produtos da Lojinha'} vão para
        {valid && value ? <strong> ${value}</strong> : ' a conta padrão da loja'}.
      </p>
      {valid && value && <p className="text-xs text-amber-700 dark:text-amber-300">
        Com a tag, o link da InfinitePay não expira e aceita pagamentos repetidos. Oriente o cliente a pagar só uma vez, dentro do prazo da reserva.
      </p>}
    </div>
  );
}

export function ConfirmEmployeeRemoval({ name, cancel, confirm }: {
  name: string; cancel: () => void; confirm: () => void;
}) {
  const [typed, setTyped] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby="remove-title" onCancel={cancel}
    className="m-auto w-[min(92vw,420px)] rounded-3xl bg-white p-6 text-gray-900 backdrop:bg-black/50">
    <h3 id="remove-title" className="text-xl font-bold">Excluir funcionário?</h3>
    <label className="block my-4 text-sm break-words">
      Digite <strong>{name}</strong> para confirmar. A exclusão será aplicada ao salvar as alterações.
      <input autoFocus autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)}
        className="block mt-3 w-full rounded-xl border border-gray-200 bg-gray-50 p-3" placeholder="Nome completo" />
    </label>
    <div className="flex justify-end gap-3">
      <button type="button" className="p-3 text-sm font-semibold" onClick={cancel}>Cancelar</button>
      <button type="button" disabled={!matchesEmployee(name, typed)} onClick={confirm}
        className="rounded-xl bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-40">Excluir</button>
    </div>
  </dialog>;
}
