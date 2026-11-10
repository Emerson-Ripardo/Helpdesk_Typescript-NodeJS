export type Role = 'usuario' | 'atendente' | 'admin';
export type Priority = 'baixa' | 'media' | 'alta';
export type Status = 'aberto' | 'andamento' | 'resolvido';
export interface PageResult<T> { items: T[]; total: number; }
export type PendingRating = Pick<Ticket, 'id' | 'assunto' | 'resolvido_em' | 'atendente'>;
export interface User { id: number; nome: string; email: string; perfil: Role; setor: string | null; pontos: number; ativo: number; }
export interface Config { setores: string[]; categorias: string[]; prioridades: Priority[]; statuses: Status[]; }
export interface Ticket { avaliacao_status: string | null; agendado_para: string | null; agendado: number; id: number; usuario_id: number; autor: string; atendente_id: number | null; atendente: string | null; assunto: string; descricao: string; setor: string; categoria: string; urgencia: Priority; status: Status; equipe: string | null; criado_em: string; resolvido_em: string | null; primeira_resposta_em: string | null; sla_primeira_resposta_em: string | null; sla_resolucao_em: string | null; sla_pausado_em: string | null; reaberturas: number; }
export interface Message { id: number; nome: string; perfil: Role; usuario_id: number; mensagem: string; criado_em: string; }
export interface Audit { id: number; ator: string | null; acao: string; detalhes: string | null; criado_em: string; }
export interface Rating { nota: number; comentario: string | null; status: string; }
export interface TicketDetail extends Ticket { respostas: Message[]; auditoria: Audit[]; avaliacao: Rating | null; }
export interface Technician { id: number; nome: string; setor: string | null; }
export interface Notice { id: number; chamado_id: number | null; tipo: string; mensagem: string; criada_em: string; lida_em: string | null; }
export interface Demand { id: number; setor: string; titulo: string; descricao: string; status: 'aberta' | 'andamento' | 'resolvida'; publicador: string | null; atendente: string | null; atendente_id: number | null; criada_em: string; }
export interface Dashboard { chamados: { status: Status; total: number }[]; atrasados: number; demandas_abertas: number; pontos: number; }
export interface Rank { id?: number; nome: string; pts: number; chamados?: number; tecnicos?: { nome: string; pts: number }[]; }
export interface Review { id: number; chamado_id: number; solicitante: string; motivo: string; }
export interface Report { criterio: 'abertura' | 'conclusao'; media_primeira_resposta_minutos: number | null; inicio: string; fim: string; chamados: { id: number; solicitante: string; tecnico: string | null; setor: string; status: Status }[]; avaliacoes: { nome: string | null; media: number; avaliacoes: number }[]; revisoes: Review[]; auditoria: Audit[]; resolucao_no_prazo: number; reaberturas: number; categorias: Record<string, number>; tecnicos: Record<string, number>; }
export interface Route { page: string; params: URLSearchParams; key: string; }
