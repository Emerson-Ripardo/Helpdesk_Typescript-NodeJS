import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Plus, Search, Ticket as TicketIcon, Users, ListTodo, ChartNoAxesCombined, Clock, Headset } from 'lucide-react';
import { api, navigate } from './api';
import { pageNumber, Pagination } from './pagination';
import { PendingRatings } from './ratings-page';
import { readDraft, saveDraft } from './ticket-drafts';
import { ScheduleField, ScheduleDetails, useScheduleRefresh } from './ticket-schedule';
import { TicketRating, focusTicketRating } from './ticket-rating';
import { DataState, useApp, useLoad } from './state';
import { ActionForm, Card, Chip, DeleteButton, Field, FilterForm, PrintButton, RadioCards, Select, SlaClock, Stat, TextArea, TicketTable, DataTable, date, labels } from './components';
import type { Dashboard, PageResult, Technician, Ticket, TicketDetail, User } from './types';

export function DashboardPage() {
  const { revision } = useApp();
  const state = useLoad(signal => Promise.all([api<Dashboard>('/painel', 'GET', undefined, signal), api<PageResult<Ticket>>('/chamados?pagina=1', 'GET', undefined, signal)]), revision);
  useScheduleRefresh(state.data?.[1].items); const [includeRecent, setIncludeRecent] = useState(true);
  if (!state.data) return <DataState {...state} label="Carregando indicadores e chamados recentes…" layout="summary" />;
  const [summary, recent] = state.data;
  const count = (status: string) => summary.chamados.find(c => c.status === status)?.total ?? 0;
  const shortcuts = [{ to: 'chamados', label: 'Gerenciar chamados', icon: TicketIcon }, { to: 'fila', label: 'Fila de atendimento', icon: Headset }, { to: 'demandas', label: 'Demandas fixas', icon: ListTodo, subtitle: `${summary.demandas_abertas} disponíveis` }, { to: 'usuarios', label: 'Usuários e setores', icon: Users }, { to: 'relatorios', label: 'Relatórios', icon: ChartNoAxesCombined }, { to: 'novo', label: 'Criar chamado', icon: Plus }];
  return <><section className="stats admin-kpis" aria-label="Indicadores do suporte"><Stat value={count('aberto')} label="Aguardando técnico" to="chamados?status=aberto" tone="tone-gold" /><Stat value={count('andamento')} label="Em atendimento" to="chamados?status=andamento" tone="tone-info" /><Stat value={summary.atrasados} label="Atrasados no SLA" to="chamados" tone="tone-danger" /><Stat value={count('resolvido')} label="Chamados concluídos" to="chamados?status=resolvido" tone="tone-ok" /></section><Card title="Acessos rápidos" subtitle="Atalhos para as tarefas mais comuns"><div className="admin-actions">{shortcuts.map(item => <a className="admin-action" key={item.to} href={`#${item.to}`}><span className="action-icon"><item.icon aria-hidden="true" /></span><span>{item.label}{item.subtitle && <small>{item.subtitle}</small>}</span><ArrowRight aria-hidden="true" /></a>)}</div></Card><Card title="Chamados recentes" subtitle="Últimos 8 registros" className={includeRecent ? '' : 'no-print'} action={<a className="btn ghost sm" href="#chamados">Ver todos <ArrowRight aria-hidden="true" /></a>}><div className="print-options"><PrintButton /><label><input type="checkbox" checked={includeRecent} onChange={e => setIncludeRecent(e.target.checked)} /> Incluir chamados recentes na impressão</label></div><TicketTable tickets={recent.items.slice(0, 8)} allowAssume /></Card></>;
}
export function TicketsPage({ params }: { params: URLSearchParams }) {
  const { user, config, revision } = useApp();
  const query = new URLSearchParams(params);
  query.set('pagina', String(pageNumber(params)));
  const state = useLoad(signal => Promise.all([api<PageResult<Ticket>>('/chamados?' + query, 'GET', undefined, signal), user.perfil === 'usuario' ? api<Dashboard>('/painel', 'GET', undefined, signal) : Promise.resolve(null)]), `${query}:${revision}`);
  useScheduleRefresh(state.data?.[0].items);
  const pending = user.perfil === 'usuario' && <PendingRatings />;
  if (!state.data) return <>{pending}<DataState {...state} label="Buscando chamados…" layout={user.perfil === 'usuario' ? 'summary' : 'list'} /></>;
  const [{ items: tickets, total }, summary] = state.data;
  return <>{pending}{summary && <div className="stats">{config.statuses.map(status => <Stat key={status} label={labels[status]!} value={summary.chamados.find(c => c.status === status)?.total ?? 0} />)}<Stat label="Total" value={summary.chamados.reduce((sum, c) => sum + Number(c.total), 0)} /></div>}<Card title="Chamados cadastrados" subtitle={user.perfil === 'usuario' ? 'Acompanhe o que você abriu.' : 'Solicitações de todos os setores'} action={<a className="btn" href="#novo"><Plus aria-hidden="true" />Novo chamado</a>}><details className="filter-panel" open={params.size > 0 || undefined}><summary><Search aria-hidden="true" />Buscar e filtrar<span className="filter-count">{total} resultados</span></summary><FilterForm page="chamados"><Field name="q" label="Buscar" type="search" defaultValue={params.get('q') ?? ''} placeholder="Assunto ou descrição" /><Select name="status" label="Status" options={config.statuses} value={params.get('status')} blank="Todos" /><Select name="setor" label="Setor" options={config.setores} value={params.get('setor')} blank="Todos" /><Select name="urgencia" label="Prioridade" options={config.prioridades} value={params.get('urgencia')} blank="Todas" /><Select name="categoria" label="Categoria" options={config.categorias} value={params.get('categoria')} blank="Todas" /><Select name="agendados" label="Disponibilidade" options={[{id: '1', nome: 'Agendados'}, {id: '0', nome: 'Liberados para atendimento'}]} value={params.get('agendados')} blank="Todos" /></FilterForm></details><TicketTable tickets={tickets} allowAssume={user.perfil !== 'usuario'} /><Pagination route="chamados" params={params} total={total} /></Card></>;
}
const queueViews = [
  { id: 'fila', label: 'Sem responsável', hint: 'Prioridade alta primeiro, depois os chamados mais antigos.' },
  { id: 'meus', label: 'Meus atendimentos', hint: 'Chamados em andamento sob sua responsabilidade.' },
  { id: 'sla', label: 'Prazo próximo ou vencido', hint: 'Chamados disponíveis e atendimentos com prazo vencido ou que vence nas próximas 4 horas.' },
  { id: 'agendados', label: 'Agendados', hint: 'Entram na fila no horário escolhido, em Brasília.' },
  { id: 'concluidos', label: 'Concluídos por mim', hint: 'Seus atendimentos finalizados, do mais recente ao mais antigo.' },
];

export function QueuePage({ params }: { params: URLSearchParams }) {
  const { user, revision } = useApp();
  const view = queueViews.find(option => option.id === params.get('visao')) ?? queueViews[0]!;
  const page = pageNumber(params);
  const queueView = view.id === 'fila' || view.id === 'sla';
  const state = useLoad(signal => Promise.all([
    api<PageResult<Ticket>>(`/chamados?visao=${view.id}&pagina=${page}`, 'GET', undefined, signal),
    queueView ? api<PageResult<Ticket>>('/chamados?visao=agendados&pagina=1', 'GET', undefined, signal) : Promise.resolve(null),
  ]), `${view.id}:${page}:${revision}`);
  useScheduleRefresh(state.data?.[1]?.items ?? state.data?.[0].items);
  return <>
    <nav className="abas" aria-label="Visões da fila">{queueViews.map(option => <a
      key={option.id} href={`#fila?visao=${option.id}`} aria-current={option.id === view.id ? 'page' : undefined}
    >{option.label}</a>)}</nav>
    {state.data ? <>
      <Card title={view.label} subtitle={view.hint} action={<span className="muted">{user.pontos} pontos acumulados</span>}>
        <TicketTable tickets={state.data[0].items} allowAssume={queueView} showDeadline />
        <Pagination route="fila" params={params} total={state.data[0].total} />
      </Card>
      {view.id === 'fila' && state.data[0].total === 0 && <Card className="queue-tip">
        <ListTodo aria-hidden="true" /><div><h2>Sem chamados para assumir?</h2><p className="muted">Consulte as demandas fixas do seu setor.</p></div>
        <a className="btn" href="#demandas">Ver demandas <ArrowRight aria-hidden="true" /></a>
      </Card>}
    </> : <DataState {...state} label="Atualizando a fila de atendimento…" />}
  </>;
}
function HelpCard() { return <Card className="dicas"><h3>Dicas para ser atendido mais rápido</h3><ul><li>Diga o local exato: prédio, sala ou laboratório.</li><li>Informe a mensagem de erro, se houver.</li><li>Conte o que você já tentou para resolver.</li><li>Escolha o setor responsável pelo atendimento.</li></ul><h3>Caminho do chamado</h3><ol className="passos"><li><i /><span>Em espera<small>Aguardando um técnico</small></span></li><li><i /><span>Em andamento<small>Um técnico assumiu</small></span></li><li><i /><span>Concluído<small>Problema resolvido</small></span></li></ol><a className="btn ghost block" href="#chamados">Voltar sem enviar</a></Card>; }
type SingleDraft = Partial<Record<'assunto' | 'descricao' | 'setor' | 'urgencia' | 'categoria' | 'agendado_para', string>>;

export function NewTicketPage() {
  const { user, config, revision } = useApp();
  const [author, setAuthor] = useState(user.id);
  const storageKey = `helpdesk-draft-single:${user.id}`;
  const [initialDraft] = useState(() => readDraft<SingleDraft>(storageKey) ?? {});
  const draft = useRef(initialDraft);
  function remember(changes: SingleDraft) {
    draft.current = { ...draft.current, ...changes };
    saveDraft(storageKey, draft.current.assunto || draft.current.descricao || draft.current.agendado_para ? draft.current : null);
  }
  const state = useLoad(signal => user.perfil === 'admin' ? Promise.all([api<User[]>('/usuarios', 'GET', undefined, signal), api<Technician[]>('/usuarios/tecnicos', 'GET', undefined, signal)]) : Promise.resolve([[], []] as [User[], Technician[]]), revision);
  if (!state.data) return <DataState {...state} label="Preparando o formulário do chamado…" layout="detail" />;
  return <><div className="bulk-entry"><div><strong>Precisa abrir mais de um chamado?</strong><p>Cadastre vários problemas e envie todos juntos.</p></div><a className="btn ghost" href="#novo-lote"><Plus aria-hidden="true" />Abrir vários chamados</a></div><div className="novo"><ActionForm path="/chamados" label="Abrir chamado" className="card new-ticket-form" onChange={event => { const data = new FormData(event.currentTarget); remember({ assunto: String(data.get('assunto') ?? ''), descricao: String(data.get('descricao') ?? ''), setor: String(data.get('setor') ?? ''), urgencia: String(data.get('urgencia') ?? ''), categoria: String(data.get('categoria') ?? '') }); }} onSuccess={result => { saveDraft(storageKey, null); navigate(`chamado?id=${result.id}`); }}><RadioCards name="setor" label="1. De qual setor é o chamado?" options={config.setores} value={initialDraft.setor || user.setor || config.setores[0]!} /><fieldset className="etapa"><legend className="rotulo">2. O que está acontecendo?</legend><Field label="Assunto" name="assunto" required maxLength={150} defaultValue={initialDraft.assunto} placeholder="Ex.: Projetor da sala 12 não liga" /><TextArea name="descricao" label="Descrição" max={2000} value={initialDraft.descricao} placeholder="Conte o que aconteceu, onde você está e desde quando o problema ocorre." /></fieldset><p className="field-hint">Use prioridade alta quando o problema impedir o trabalho.</p><RadioCards name="urgencia" label="3. Qual a prioridade?" options={config.prioridades} value={initialDraft.urgencia || 'media'} priority /><Select name="categoria" label="Categoria (opcional)" options={config.categorias} value={initialDraft.categoria || 'Sem categoria'} /><ScheduleField value={initialDraft.agendado_para} onChange={value => remember({ agendado_para: value })} />{user.perfil === 'admin' && <fieldset className="etapa"><legend className="rotulo">4. Solicitante e atendimento</legend><div className="grid2"><Select name="usuario_id" label="Solicitante" options={state.data[0]} value={author} onChange={event => setAuthor(Number(event.target.value))} /><Select name="status" label="Status inicial" options={config.statuses} value="aberto" /><Select key={author} name="atendente_id" label="Técnico (se atribuído)" options={state.data[1].filter(tech => tech.id !== author)} blank="Sem técnico" /></div></fieldset>}</ActionForm><HelpCard /></div></>;
}
function TicketAction({ id, action, label, children, className = '' }: { id: number; action: string; label: string; children?: ReactNode; className?: string }) { return <ActionForm path={`/chamados/${id}/acoes`} values={{ acao: action }} label={label} className={`ticket-action ${className}`}>{children}</ActionForm>; }
function EditTicket({ ticket, users, techs }: { ticket: Ticket; users: User[]; techs: Technician[] }) { const { config } = useApp(); const [author, setAuthor] = useState(ticket.usuario_id); return <Card><details><summary>Editar chamado</summary><ActionForm path={`/chamados/${ticket.id}`} method="PUT" label="Salvar alterações"><div className="grid2"><Field name="assunto" label="Assunto" defaultValue={ticket.assunto} required maxLength={150} /><Select name="setor" label="Setor" options={config.setores} value={ticket.setor} /><Select name="categoria" label="Categoria" options={config.categorias} value={ticket.categoria} /><Select name="urgencia" label="Prioridade" options={config.prioridades} value={ticket.urgencia} /><Select name="usuario_id" label="Solicitante" options={users} value={author} onChange={event => setAuthor(Number(event.target.value))} /><Select name="status" label="Status" options={config.statuses} value={ticket.status} /><Select key={author} name="atendente_id" label="Técnico" options={techs.filter(tech => tech.id !== author)} value={ticket.atendente_id !== author ? ticket.atendente_id : null} blank="Sem técnico" /></div><TextArea label="Descrição" name="descricao" value={ticket.descricao} /></ActionForm></details><DeleteButton path={`/chamados/${ticket.id}`} next="chamados" label="Excluir chamado" /></Card>; }
export function TicketPage({ id, focusRating = false }: { id: string | null; focusRating?: boolean }) {
  const { user, revision } = useApp();
  const state = useLoad(signal => Promise.all([api<TicketDetail>(`/chamados/${id}`, 'GET', undefined, signal), user.perfil !== 'usuario' ? api<Technician[]>('/usuarios/tecnicos', 'GET', undefined, signal) : Promise.resolve([]), user.perfil === 'admin' ? api<User[]>('/usuarios', 'GET', undefined, signal) : Promise.resolve([])]), `${id}:${revision}`);
  useScheduleRefresh(state.data ? [state.data[0]] : undefined);
  useEffect(() => { const ticket = state.data?.[0]; if (focusRating && ticket?.status === 'resolvido' && user.perfil === 'usuario' && ticket.usuario_id === user.id) focusTicketRating(); }, [focusRating, state.data, user.id, user.perfil]);
  if (!state.data) return <DataState {...state} label="Buscando os detalhes do chamado…" layout="detail" />;
  const [ticket, techs, users] = state.data; const open = ticket.status !== 'resolvido'; const team = user.perfil !== 'usuario'; const canRate = !team && !open && ticket.usuario_id === user.id;
  const meta: [string, ReactNode][] = [['Status', <Chip value={ticket.agendado ? 'agendado' : ticket.status} />], ['Prioridade', <Chip value={ticket.urgencia} />], ['Emitido em', date(ticket.criado_em)], ['Concluído em', date(ticket.resolvido_em)], ['Setor', ticket.setor], ['Categoria', ticket.categoria], ['Solicitante', ticket.autor], ['Técnico', ticket.atendente ?? 'Aguardando técnico'], ['Equipe', ticket.equipe ?? '—']];
  return <><a className="back-link" href={team ? '#fila' : '#chamados'}>← Voltar aos chamados</a><p className="ticket-subject">{ticket.assunto}</p><div className="ticket-overview"><Chip value={ticket.agendado ? 'agendado' : ticket.status} /><span><b>Responsável:</b> {ticket.atendente ?? 'Aguardando técnico'}</span><span><b>Última atividade:</b> {date(ticket.auditoria[0]?.criado_em ?? ticket.criado_em)}</span><span>{ticket.agendado ? 'Disponível no horário agendado.' : open ? (ticket.atendente ? 'Próximo passo: aguarde a equipe ou envie uma atualização.' : 'Próximo passo: a equipe assume o atendimento.') : 'O atendimento foi concluído.'}</span></div>{canRate && <TicketRating ticket={ticket} />}<div className="cols ticket-layout"><div className="conversation-column"><Card title="Descrição"><div className="msg"><small>{ticket.autor} · {date(ticket.criado_em)}</small><div className="message-text">{ticket.descricao}</div></div><h2 className="conversation-heading">Observações</h2>{ticket.respostas.length ? ticket.respostas.map(message => <div className={`msg ${message.usuario_id === user.id ? 'me2' : ''}`} key={message.id}><small>{message.nome} · {labels[message.perfil]} · {date(message.criado_em)}</small><div className="message-text">{message.mensagem}</div></div>) : <p className="muted">Ainda não há observações.</p>}{open ? <TicketAction id={ticket.id} action="responder" label="Enviar resposta"><TextArea label={team ? 'Observação para o usuário' : 'Sua resposta'} name="mensagem" /></TicketAction> : <p className="closed-note">Este chamado foi concluído.</p>}</Card>{user.perfil === 'admin' && <EditTicket ticket={ticket} users={users} techs={techs} />}<Card><details><summary>Histórico do chamado <span className="count-badge">{ticket.auditoria.length}</span></summary><DataTable rows={ticket.auditoria} rowKey={r => r.id} columns={[{ key: 'date', label: 'Data', render: r => date(r.criado_em) }, { key: 'actor', label: 'Autor', render: r => r.ator ?? 'Conta removida' }, { key: 'action', label: 'Ação', render: r => r.acao }, { key: 'details', label: 'Detalhes', render: r => r.detalhes ?? '—' }]} /></details></Card></div><Card title="Detalhes" className="ticket-details"><dl className="detail-list">{meta.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><ScheduleDetails ticket={ticket} /><h3>Prazos do atendimento</h3><div className="sla-board"><SlaClock title="Primeira resposta" deadline={ticket.sla_primeira_resposta_em} done={Boolean(ticket.primeira_resposta_em) || !open} paused={Boolean(ticket.sla_pausado_em)} /><SlaClock title="Resolução estimada" deadline={ticket.sla_resolucao_em} done={!open} paused={Boolean(ticket.sla_pausado_em)} /></div>{team && open && !ticket.agendado && <div className="painel-acoes">{!ticket.atendente_id && ticket.usuario_id !== user.id && <TicketAction id={ticket.id} action="assumir" label="Assumir chamado" className="assume-action" />}{ticket.atendente_id === user.id ? <TicketAction id={ticket.id} action="resolver" label="Marcar como concluído" className="resolve-action" /> : <p className="field-hint">{ticket.usuario_id === user.id ? 'Seu chamado deve ser assumido por outro técnico.' : ticket.atendente ? `Em atendimento por ${ticket.atendente}.` : 'Assuma o chamado antes de concluir.'}</p>}<details><summary>Transferir / encaminhar</summary><TicketAction id={ticket.id} action="transferir" label="Transferir"><Select name="novo_tecnico_id" label="Técnico de destino" options={techs.filter(tech => tech.id !== ticket.usuario_id)} blank="Fila da equipe" /><Field name="equipe" label="Equipe de destino" maxLength={80} /><TextArea name="motivo_transferencia" label="Motivo da transferência" /></TicketAction></details><details><summary>Escalonar prioridade</summary><TicketAction id={ticket.id} action="escalonar" label="Escalonar para alta"><TextArea name="motivo_escalonamento" label="Motivo" /></TicketAction></details>{user.perfil === 'admin' && <TicketAction id={ticket.id} action="pausar_sla" label={ticket.sla_pausado_em ? 'Retomar SLA' : 'Pausar SLA'} />}</div>}{ticket.avaliacao && <p className="field-hint">Avaliação: {ticket.avaliacao.nota}/5 · {ticket.avaliacao.status}</p>}</Card></div></>;
}



