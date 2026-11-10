import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Copy, ListPlus, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { ScheduleField } from './ticket-schedule';
import { api } from './api';
import { Card, Field, Select } from './components';
import { DataState, useApp, useLoad } from './state';
import { readDraft, saveDraft } from './ticket-drafts';
import type { Priority, User } from './types';

interface Draft { agendado_para: string; key: number; assunto: string; descricao: string; setor: string; urgencia: Priority; categoria: string; }
export function BulkTicketsPage() {
  const { user, config, revision, notify } = useApp();
  const storageKey = `helpdesk-draft-bulk:${user.id}`;
  const newDraft = (key: number): Draft => ({ agendado_para: '', key, assunto: '', descricao: '', setor: user.setor ?? config.setores[0]!, urgencia: 'media', categoria: 'Sem categoria' });
  const [drafts, setDrafts] = useState<Draft[]>(() => readDraft<Draft[]>(storageKey) ?? [newDraft(1), newDraft(2)]);
  const nextKey = useRef(Math.max(...drafts.map(draft => draft.key)));
  const [author, setAuthor] = useState(user.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ ids: number[]; total: number } | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const state = useLoad(signal => user.perfil === 'admin' ? api<User[]>('/usuarios', 'GET', undefined, signal) : Promise.resolve([]), revision);
  useEffect(() => {
    if (created) return;
    const hasContent = drafts.some(draft => draft.assunto || draft.descricao || draft.agendado_para);
    saveDraft(storageKey, hasContent ? drafts : null);
  }, [created, drafts, storageKey]);
  function update(key: number, changes: Partial<Draft>) { setDrafts(current => current.map(draft => draft.key === key ? { ...draft, ...changes } : draft)); }
  function add(source?: Draft) {
    if (drafts.length >= 20 || busy) return;
    const key = ++nextKey.current;
    setDrafts(current => [...current, source ? { ...source, key } : newDraft(key)]); setError('');
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`#bulk-ticket-${key} input`)?.focus());
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setError(''); setBusy(true);
    try {
      const chamados = drafts.map(({ key: _key, ...draft }) => ({ ...draft, ...(user.perfil === 'admin' ? { usuario_id: author } : {}) }));
      const result = await api<{ ids: number[]; total: number }>('/chamados/lote', 'POST', { chamados });
      saveDraft(storageKey, null);
      setCreated(result); notify(`${result.total} chamados criados com sucesso.`);
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (e) { setError((e as Error).message); requestAnimationFrame(() => errorRef.current?.focus()); }
    finally { setBusy(false); }
  }
  if (!state.data) return <DataState {...state} label="Preparando a abertura de chamados em lote…" layout="detail" />;
  if (created) return <Card className="bulk-success"><CheckCircle2 aria-hidden="true" /><h2>{created.total} {created.total === 1 ? 'chamado criado' : 'chamados criados'} com sucesso</h2><p className="muted">Cada chamado tem seu próprio número e será acompanhado individualmente.</p><div className="bulk-created-links">{created.ids.map((id, index) => <a href={`#chamado?id=${id}`} key={id}><span><b>#{id}</b> {drafts[index]?.assunto}</span><ArrowRight aria-hidden="true" /></a>)}</div><div className="form-acoes"><a className="btn" href="#chamados">Ver todos os chamados</a><button className="btn ghost" onClick={() => { setCreated(null); setDrafts([newDraft(++nextKey.current), newDraft(++nextKey.current)]); }}>Abrir outro grupo</button></div></Card>;
  return <><a className="back-link" href="#novo">← Abrir apenas um chamado</a><div className="bulk-intro"><ListPlus aria-hidden="true" /><div><strong>Vários chamados, um só envio</strong><p>Preencha até 20 chamados. Cada um pode ter setor e prioridade diferentes.</p></div></div><form onSubmit={submit}>
    <fieldset disabled={busy} className="bulk-fieldset"><legend className="sr-only">Cadastro de vários chamados</legend>
      {user.perfil === 'admin' && <Card title="Quem está solicitando?" subtitle="O solicitante escolhido será utilizado em todos os chamados deste envio."><Select name="solicitante_lote" label="Solicitante" options={state.data.filter(person => person.ativo)} value={author} onChange={event => setAuthor(Number(event.target.value))} /></Card>}
      <div className="bulk-list">{drafts.map((draft, index) => <section className="bulk-ticket" id={`bulk-ticket-${draft.key}`} key={draft.key} aria-labelledby={`bulk-title-${draft.key}`}>
        <div className="bulk-ticket-heading"><h2 id={`bulk-title-${draft.key}`}><span>{index + 1}</span>Chamado {index + 1}</h2><div className="bulk-ticket-tools"><button type="button" className="btn ghost sm" onClick={() => add(draft)} disabled={drafts.length >= 20} aria-label={`Duplicar chamado ${index + 1}`}><Copy aria-hidden="true" /><span>Duplicar</span></button><button type="button" className="btn danger sm" disabled={drafts.length === 1} onClick={() => { setDrafts(current => current.filter(item => item.key !== draft.key)); setError(''); }} aria-label={`Remover chamado ${index + 1}`}><Trash2 aria-hidden="true" /><span>Remover</span></button></div></div>
        <Field name={`assunto_${draft.key}`} label="Assunto" required maxLength={150} value={draft.assunto} onChange={event => update(draft.key, { assunto: event.target.value })} placeholder="Um resumo curto do problema" />
        <label className="field"><span>Descrição</span><textarea className="in" name={`descricao_${draft.key}`} rows={4} maxLength={2000} required value={draft.descricao} onChange={event => update(draft.key, { descricao: event.target.value })} placeholder="Descreva o problema, o local e desde quando acontece." /><small className="contador">{draft.descricao.length} / 2000</small></label>
        <div className="grid2"><Select name={`setor_${draft.key}`} label="Setor" options={config.setores} value={draft.setor} onChange={event => update(draft.key, { setor: event.target.value })} /><Select name={`prioridade_${draft.key}`} label="Prioridade" options={config.prioridades} value={draft.urgencia} onChange={event => update(draft.key, { urgencia: event.target.value as Priority })} /></div>
      <Select name={`categoria_${draft.key}`} label="Categoria (opcional)" options={config.categorias} value={draft.categoria} onChange={event => update(draft.key, { categoria: event.target.value })} />
      <ScheduleField name={`agendado_para_${draft.key}`} value={draft.agendado_para} onChange={value => update(draft.key, {agendado_para:value})} /></section>)}</div>
      <div className="bulk-add-row"><button className="btn ghost" type="button" onClick={() => add()} disabled={drafts.length >= 20}><Plus aria-hidden="true" />Adicionar outro chamado</button><span>{drafts.length} de 20 chamados</span></div>
      <section className="card bulk-submit"><div><h2>Pronto para enviar?</h2><p className="muted">Os {drafts.length} chamados serão enviados juntos. Os agendados serão liberados no horário escolhido.</p></div>{error && <p className="alert" role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}<button className="btn" type="submit" disabled={busy} aria-busy={busy}>{busy ? <LoaderCircle className="spin" aria-hidden="true" /> : <ListPlus aria-hidden="true" />}{busy ? 'Abrindo chamados…' : `Abrir ${drafts.length} ${drafts.length === 1 ? 'chamado' : 'chamados'}`}</button></section>
    </fieldset>
  </form></>;
}
