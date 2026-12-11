import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { callInfinitePay } from '../lib/infinitepay';

export default function InfinitePayReturn() {
  const [params] = useSearchParams();
  const order = params.get('order_nsu');
  const transaction = params.get('transaction_nsu');
  const slug = params.get('slug');
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState('Consultando pagamento…');
  const [canRetry, setCanRetry] = useState(false);

  useEffect(() => {
    let active = true;
    if (!order || !transaction || !slug) {
      setMessage('O retorno não trouxe os dados da transação. Confira o status na sua conta.');
      return;
    }
    setCanRetry(false);
    setMessage('Consultando pagamento…');
    void callInfinitePay({ action: 'confirm', order_nsu: order, transaction_nsu: transaction, slug })
      .then(({ status }) => {
        if (!active) return;
        if (status === 'paid') setMessage('Pagamento confirmado.');
        else if (status === 'review') setMessage('Pagamento recebido. Fale com o estabelecimento para revisar a reserva ou o pedido.');
        else {
          setMessage('O pagamento ainda está aguardando confirmação.');
          setCanRetry(true);
        }
      })
      .catch((error: Error) => {
        if (!active) return;
        setMessage(error.message);
        setCanRetry(true);
      });
    return () => { active = false; };
  }, [order, transaction, slug, attempt]);

  return (
    <main className="mx-auto max-w-md space-y-4 px-6 py-16 text-center">
      <h1 className="text-2xl font-bold">Pagamento InfinitePay</h1>
      <p role="status">{message}</p>
      {canRetry && (
        <button type="button" className="rounded-lg border px-4 py-2" onClick={() => setAttempt(attempt + 1)}>
          Consultar novamente
        </button>
      )}
      <Link className="block underline" to="/">Voltar ao Smart Cria</Link>
    </main>
  );
}
