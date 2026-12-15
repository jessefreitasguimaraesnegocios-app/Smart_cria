interface RetiredPaymentResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { json: (body: object) => void; end: () => void };
}

export default function handler(req: { method?: string }, res: RetiredPaymentResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, apikey');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(204).end();

  return res.status(410).json({
    success: false,
    error: 'Abra novamente o Smart Cria para usar o checkout InfinitePay.',
  });
}
