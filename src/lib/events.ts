import { rows, run, type Executor } from '../config/database.js';
import type { Ticket } from './domain.js';
export async function notify(conn: Executor, user: number | null, ticket: number | null, type: string, message: string): Promise<void> {
  if (user) await run('INSERT INTO notificacoes (usuario_id,chamado_id,tipo,mensagem) VALUES (?,?,?,?)', [user,ticket,type,message.slice(0,255)], conn);
}
export async function notifyTeam(conn: Executor, ticket: number, type: string, message: string, adminsOnly = false): Promise<void> {
  const users = await rows<{id:number}>(`SELECT id FROM usuarios WHERE ativo=1 AND perfil IN (${adminsOnly ? "'admin'" : "'admin','atendente'"})`, [], conn);
  for (const u of users) await notify(conn,u.id,ticket,type,message);
}
export async function audit(conn: Executor, c: Ticket, actor: number, action: string, status: string | null = c.status, tech: number | null = c.atendente_id, details: string | null = null): Promise<void> {
  await run('INSERT INTO auditoria_chamados (chamado_id,ator_id,acao,status_anterior,status_novo,tecnico_anterior_id,tecnico_novo_id,detalhes) VALUES (?,?,?,?,?,?,?,?)', [c.id,actor,action,c.status,status,c.atendente_id,tech,details], conn);
}
export async function adminAudit(conn: Executor, actor: number, action: string, details: string): Promise<void> {
  await run('INSERT INTO auditoria_admin (ator_id,acao,detalhes) VALUES (?,?,?)', [actor,action,details], conn);
}
export async function checkSla(conn: Executor): Promise<number> {
  const tickets = await rows<Ticket>(`SELECT * FROM chamados WHERE status<>'resolvido' AND sla_pausado_em IS NULL AND ((sla_primeira_resposta_em<NOW() AND primeira_resposta_em IS NULL) OR sla_resolucao_em<NOW())`, [], conn);
  const admins = await rows<{id:number}>("SELECT id FROM usuarios WHERE perfil='admin' AND ativo=1", [], conn);
  for (const c of tickets) for (const dest of new Set([c.usuario_id,c.atendente_id,...admins.map(a=>a.id)])) {
    if (dest) await run("INSERT IGNORE INTO notificacoes (usuario_id,chamado_id,tipo,mensagem) VALUES (?,?,'atrasado',?)", [dest,c.id,`Chamado atrasado: ${c.assunto} (#${c.id}).`.slice(0,255)], conn);
  }
  return tickets.length;
}
