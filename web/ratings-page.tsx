import { ArrowRight, Star } from 'lucide-react';
import { api } from './api';
import { date, Empty } from './components';
import { pageNumber, Pagination } from './pagination';
import { DataState, useApp, useLoad } from './state';
import type { PageResult, PendingRating } from './types';

export function PendingRatings({ params }: { params?: URLSearchParams }) {
  const { revision } = useApp();
  const page = params ? pageNumber(params) : 1;
  const state = useLoad(signal => api<PageResult<PendingRating>>(`/chamados/avaliacoes-pendentes?pagina=${page}`, 'GET', undefined, signal), `${page}:${revision}`);
  if (!state.data) return params ? <DataState {...state} label="Buscando atendimentos para avaliar…" /> : null;
  const { items, total } = state.data;
  if (!params && total === 0) return null;
  return <section className="card pending-ratings" aria-labelledby="pending-ratings-title">
    <div className="pending-ratings-heading">
      <span className="action-icon"><Star aria-hidden="true" /></span>
      <div>
        <h2 id="pending-ratings-title">{total ? `${total} ${total === 1 ? 'atendimento para avaliar' : 'atendimentos para avaliar'}` : 'Avaliações pendentes'}</h2>
        <p>Escolha um chamado concluído e conte como foi seu atendimento.</p>
      </div>
      {!params && <a className="btn ghost sm" href="#avaliacoes">Ver avaliações <ArrowRight aria-hidden="true" /></a>}
    </div>
    {items.length > 0 ? <ul className="pending-ratings-list">
      {(params ? items : items.slice(0, 3)).map(ticket => <li key={ticket.id}>
        <div><a href={`#chamado?id=${ticket.id}`}>#{ticket.id} · {ticket.assunto}</a><small>{ticket.atendente ?? 'Equipe de atendimento'} · {date(ticket.resolvido_em)}</small></div>
        <a className="btn sm" href={`#chamado?id=${ticket.id}&avaliar=1`} aria-label={`Avaliar atendimento do chamado ${ticket.id}`}>Avaliar <Star aria-hidden="true" /></a>
      </li>)}
    </ul> : <Empty title="Nenhum atendimento pendente de avaliação nesta página." action={<a className="btn ghost" href="#chamados">Meus chamados</a>} />}
    {params && <Pagination route="avaliacoes" params={params} total={total} />}
  </section>;
}
