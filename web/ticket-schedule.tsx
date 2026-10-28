import { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { ActionForm, date, Field } from './components';
import { useApp } from './state';
import type { Ticket } from './types';

export function scheduleMinimum(): string {
  return new Date(Date.now()+60000-10800000).toISOString().slice(0,16);
}
export function ScheduleField({ name = 'agendado_para', value = '', onChange }: { name?: string; value?: string; onChange?: (value: string) => void }) {
  const [enabled, setEnabled] = useState(Boolean(value));
  return <fieldset className="schedule-field"><legend><CalendarClock aria-hidden="true" />Agendamento</legend><label className="schedule-toggle"><input type="checkbox" checked={enabled} onChange={event => { setEnabled(event.target.checked); if(!event.target.checked) onChange?.(''); }} />Agendar para uma data e horário</label>{enabled && <Field label="Data e horário (Brasília)" name={name} type="datetime-local" required min={scheduleMinimum()} defaultValue={value} onChange={event => onChange?.(event.target.value)} />}<p className="field-hint">{enabled ? 'O chamado será liberado para atendimento nesse horário. O prazo de atendimento começa a contar a partir dele.' : 'Sem agendamento, o chamado fica disponível para atendimento assim que for enviado.'}</p></fieldset>;
}
export function ScheduleDetails({ ticket }: { ticket: Ticket }) {
  const { user } = useApp();
  const canChange=(ticket.usuario_id===user.id || user.perfil==='admin') && ticket.status==='aberto' && !ticket.atendente_id;
  if(ticket.status!=='aberto' && !ticket.agendado_para) return null;
  return <section className="schedule-details"><h3><CalendarClock aria-hidden="true" />Agendamento</h3>{ticket.agendado_para ? <p><strong>{date(ticket.agendado_para)}</strong> · Brasília<br /><span className="field-hint">{ticket.agendado ? 'Aguardando o horário para entrar na fila.' : ticket.status==='aberto' ? 'Horário alcançado; disponível para atendimento.' : 'Horário originalmente agendado para o atendimento.'}</span></p> : <p className="muted">Disponível para atendimento agora.</p>}{canChange && <details><summary>{ticket.agendado ? 'Alterar agendamento' : 'Agendar atendimento'}</summary><ActionForm path={`/chamados/${ticket.id}/acoes`} values={{acao:'agendar'}} label="Salvar agendamento"><Field label="Nova data e horário (Brasília)" name="agendado_para" type="datetime-local" min={scheduleMinimum()} required defaultValue={ticket.agendado ? ticket.agendado_para?.slice(0,16).replace(' ','T') : ''} /></ActionForm>{Boolean(ticket.agendado) && <ActionForm path={`/chamados/${ticket.id}/acoes`} values={{acao:'agendar',agendado_para:null}} label="Cancelar agendamento e liberar agora" className="cancel-schedule" />}</details>}</section>;
}
// Refresh at the next release time; availability is calculated by the API clock.
export function useScheduleRefresh(tickets: Ticket[] | undefined) {
  const { refresh }=useApp();
  const next=tickets?.filter(ticket=>ticket.agendado && ticket.agendado_para).map(ticket=>new Date(ticket.agendado_para!.replace(' ','T')+'-03:00').getTime()).sort((a,b)=>a-b)[0];
  useEffect(()=>{
    if(!next) return;
    const timer=setTimeout(refresh,Math.min(2147483647,Math.max(1000,next-Date.now()+1000)));
    return ()=>clearTimeout(timer);
  },[next,refresh]);
}
