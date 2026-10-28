export const setores = ['Suporte de T.I', 'Suporte de T.E', 'Desenvolvimento', 'Comunicação', 'Manutenção/Eletrônica', 'Fotografia', 'Gestão de Ativos', 'Monitoria de Laboratório', 'Edição', 'Landing Page'] as const;
export const categorias = ['Acesso e senha', 'Hardware', 'Rede', 'Software'] as const;
export const perfis = ['usuario', 'atendente', 'admin'] as const;
export const prioridades = ['baixa', 'media', 'alta'] as const;
export const statuses = ['aberto', 'andamento', 'resolvido'] as const;
export type Perfil = typeof perfis[number];
export type Prioridade = typeof prioridades[number];
export interface User { id: number; nome: string; email: string; perfil: Perfil; setor: string | null; ativo: number; pontos: number; }
export interface Ticket { id: number; usuario_id: number; atendente_id: number | null; assunto: string; descricao: string; setor: string; categoria: string; urgencia: Prioridade; status: typeof statuses[number]; sla_pausado_em: string | null; resolvido_em: string | null; agendado_para: string | null; agendado: number; }
// datetime-local is interpreted in Brasília, regardless of the server's timezone.
export function scheduleDate(value: unknown): string | null {
  if(value==null || value==='') return null;
  if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) fail(400,'Informe uma data e horário válidos para o agendamento.');
  const instant=new Date(value+':00-03:00');
  if(!Number.isFinite(instant.getTime()) || new Date(instant.getTime()-10800000).toISOString().slice(0,16)!==value || Number(value.slice(0,4))<1000 || Number(value.slice(0,4))>9999) fail(400,'Data de agendamento inválida.');
  if(instant.getTime()<=Date.now()) fail(400,'O agendamento deve ser em uma data e horário futuros (horário de Brasília).');
  return value.replace('T',' ')+':00';
}
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export function fail(status: number, message: string): never { throw new HttpError(status, message); }
export function text(value: unknown, field: string, max = 4000, required = true): string {
  if (value == null && !required) return '';
  if (typeof value !== 'string') fail(400, `${field} inválido.`);
  const result = value.trim();
  if ((required && !result) || result.length > max) fail(400, `${field}: preencha até ${max} caracteres.`);
  return result;
}
export function choice<T extends string>(value: unknown, values: readonly T[], field: string): T {
  if (typeof value !== 'string' || !values.includes(value as T)) fail(400, `${field} inválido.`);
  return value as T;
}
export function id(value: unknown): number {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))) fail(400, 'ID inválido.');
  const n = Number(value); if (!Number.isSafeInteger(n) || n < 1) fail(400, 'ID inválido.'); return n;
}
export const sla = (urgencia: Prioridade): [number, number] => ({ alta: [4, 24], media: [8, 48], baixa: [16, 120] }[urgencia] as [number, number]);
export const points = (urgencia: Prioridade): number => ({ baixa: 20, media: 30, alta: 50 }[urgencia]);
export function csv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '\ufeffid\r\n';
  const keys = Object.keys(rows[0]!);
  const cell = (v: unknown) => '"' + String(v ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"';
  return '\ufeff' + [keys.map(cell).join(';'), ...rows.map(r => keys.map(k => cell(r[k])).join(';'))].join('\r\n');
}
