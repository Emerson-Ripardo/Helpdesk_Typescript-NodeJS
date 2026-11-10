import { useState } from 'react';
import { Star } from 'lucide-react';
import { ActionForm, Card, TextArea } from './components';
import type { TicketDetail } from './types';

export function focusTicketRating(): void {
  const card = document.getElementById('ticket-rating');
  if (!card) return;
  card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  const input = card.querySelector<HTMLInputElement>('input[name="nota"]:checked') ?? card.querySelector<HTMLInputElement>('input[name="nota"]');
  input?.focus({ preventScroll: true });
}

export function TicketRating({ ticket }: { ticket: TicketDetail }) {
  const [score, setScore] = useState<number | null>(ticket.avaliacao?.nota ?? null);
  const descriptions = ['Muito insatisfeito', 'Insatisfeito', 'Regular', 'Satisfeito', 'Muito satisfeito'];
  if (ticket.avaliacao?.status === 'removida') return <Card id="ticket-rating" title="Avaliação do atendimento">
    <p className="muted">Esta avaliação foi removida após revisão.</p>
  </Card>;
  return <Card id="ticket-rating" className="ticket-rating" title="Avalie o atendimento" subtitle="Sua opinião ajuda a melhorar os próximos atendimentos." action={<span className="rating-card-icon"><Star aria-hidden="true" /></span>}>
    {ticket.avaliacao && <p className="rating-saved">Sua avaliação: <strong>{ticket.avaliacao.nota} de 5</strong>. Você pode atualizar sua nota e seu comentário.</p>}
    <ActionForm path={`/chamados/${ticket.id}/acoes`} values={{ acao: 'avaliar' }} label={ticket.avaliacao ? 'Atualizar avaliação' : 'Enviar avaliação'} className="rating-form">
      <fieldset className="rating-field">
        <legend>Como foi sua experiência?</legend>
        <div className="rating-choices">
          {[1, 2, 3, 4, 5].map(n => <label key={n}>
            <input type="radio" name="nota" value={n} required checked={score === n} onChange={() => setScore(n)} aria-label={`${n} de 5 estrelas: ${descriptions[n - 1]}`} />
            <span aria-hidden="true"><Star className={score !== null && n <= score ? 'filled' : ''} /><b>{n}</b></span>
          </label>)}
        </div>
        <div className="rating-scale"><small>1 · Muito insatisfeito</small><small>5 · Muito satisfeito</small></div>
        <p className="rating-description" aria-live="polite">{score ? descriptions[score - 1] : 'Escolha uma nota de 1 a 5.'}</p>
      </fieldset>
      <TextArea name="comentario" label="Quer contar mais? (opcional)" required={false} max={4000} value={ticket.avaliacao?.comentario} placeholder="Conte o que funcionou bem ou o que podemos melhorar." />
    </ActionForm>
    {ticket.avaliacao && <details className="rating-review"><summary>Solicitar revisão da avaliação</summary><ActionForm path={`/chamados/${ticket.id}/acoes`} values={{ acao: 'revisar_avaliacao' }} label="Solicitar revisão"><TextArea name="motivo_revisao" label="Motivo da revisão" max={4000} /></ActionForm></details>}
  </Card>;
}
