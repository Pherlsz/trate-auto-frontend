
/* Compatibility with the hash routes shipped before V7.
   Only recognized local routes are forwarded. Marketing anchors remain on /. */
(() => {
  const section = /^#(?:patio|agenda|clientes|catalogo|caixa|equipe|entrada)$/;
  const id = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  const record = new RegExp('^#(?:entrada|ficha|orcamento|inspecao)/'+id+'$','i');
  const arrival = new RegExp('^#chegada/'+id+'/[1-9][0-9]*$','i');
  const customer = /^#cliente\/[A-Za-z0-9_-]{43}$/;
  function forward() {
    if (location.pathname !== '/') return;
    const hash = location.hash;
    if (section.test(hash) || record.test(hash) || arrival.test(hash) || customer.test(hash))
      location.replace('/app/' + hash);
  }
  forward();
  addEventListener('hashchange',forward);
})();

