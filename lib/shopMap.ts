// O cadastro antigo anexava valores padrão mesmo após a linha completa do ViaCEP.
export function displayAddress(address: string) {
  return (address ?? '').trim().replace(
    /(\bCEP\s*(\d{5})-?(\d{3})),\s*S\/N,\s*Centro,\s*\2\3$/i, '$1'
  );
}

export function shopMap(name: string, address: string) {
  const location = displayAddress(address);
  // Novos cadastros podem incluir bairro e CEP padrão sem endereço real.
  const search = !location || /^a definir\b/i.test(location) || /^(?:cep\s*)?\d{5}-?\d{3}$/i.test(location);
  const url = new URL(search ? 'https://www.google.com/maps/search/' : 'https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set(search ? 'query' : 'destination', search ? name.replace(/_/g, ' ').trim() : location);
  return {
    href: url.href,
    label: search ? 'Buscar no Google Maps' : location,
    title: search ? 'Buscar ' + name + ' no Google Maps' : 'Ver rota até ' + name + ' no Google Maps',
  };
}
