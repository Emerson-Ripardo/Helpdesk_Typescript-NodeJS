export function pageNumber(params: URLSearchParams): number {
  const page = Number(params.get('pagina') ?? 1);
  return Number.isInteger(page) && page > 0 && page <= 100000 ? page : 1;
}

export function Pagination({ route, params, total }: { route: string; params: URLSearchParams; total: number }) {
  const page = pageNumber(params);
  const last = Math.max(1, Math.ceil(total / 30));
  if (last === 1 && page === 1) return null;
  function href(number: number) {
    const query = new URLSearchParams(params);
    query.set('pagina', String(number));
    return `#${route}?${query}`;
  }
  return <nav className="pagination" aria-label="Paginação">
    {page > 1 && <a className="btn ghost sm" href={href(Math.min(page - 1, last))}>Anterior</a>}
    <span>Página {page} de {last}</span>
    {page < last && <a className="btn ghost sm" href={href(page + 1)}>Próxima</a>}
  </nav>;
}
