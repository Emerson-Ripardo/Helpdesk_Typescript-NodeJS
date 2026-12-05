import { useState } from 'react';
import { api, navigate } from './api';
import { ActionForm, Card, DataTable, DeleteButton, Field, FilterForm, Select, Stat, TextArea, date } from './components';
import { DataState, useApp, useLoad } from './state';

type Status = 'disponivel' | 'emuso' | 'manutencao' | 'inativo' | 'transferido';
interface List<T> { total: number; itens: T[]; }
interface Named { id: number; nome: string; }
interface Sector extends Named { id_unidade: number; unidade: string; total_equipamentos: number; }
interface Unit extends Named { total_setores: number; total_equipamentos: number; }
interface Place { unidade_id: number; unidade: string; setor_id: number; setor: string; }
interface Equipment { id: number; categoria_id: number; categoria: string; marca: string; num_serie: string; status: Status; origem: Place; atual: Place; }
interface Movement { id: number; data_saida: string | null; tipo_transfer: string; observacao: string | null; equipamento: { id: number; categoria: string; marca: string; num_serie: string }; responsavel_origem: { nome: string | null }; responsavel_destino: { nome: string | null; telefone: string | null }; destino: { unidade: string | null; setor: string | null }; }
interface Summary { total: number; disponiveis: number; em_uso: number; manutencao: number; }

const statusNames: Record<Status, string> = { disponivel: 'Disponível', emuso: 'Em uso', manutencao: 'Manutenção', transferido: 'Transferido', inativo: 'Inativo' };
const statusTones: Record<Status, string> = { disponivel: 'ok', emuso: 'warn', manutencao: 'gold', transferido: 'warn', inativo: '' };
const statusOptions = Object.entries(statusNames).map(([id, nome]) => ({ id, nome }));
const get = <T,>(path: string, signal: AbortSignal) => api<T>('/controle' + path, 'GET', undefined, signal);
const StatusChip = ({ value }: { value: Status }) => <span className={`chip ${statusTones[value]}`}>{statusNames[value]}</span>;
const equipmentName = (e: { id: number; categoria: string; marca: string; num_serie: string }) => `#${e.id} · ${e.categoria} · ${e.marca} (${e.num_serie})`;

/** Unidade e setor: a lista de setores acompanha a unidade escolhida. */
function PlaceFields({ units, sectors, unitName, sectorName, initial, optional = false }: { units: Unit[]; sectors: Sector[]; unitName: string; sectorName: string; initial?: Place; optional?: boolean }) {
  const [unit, setUnit] = useState(String(initial?.unidade_id ?? ''));
  const available = sectors.filter(s => String(s.id_unidade) === unit);
  return <>
    <label className="field"><span>Unidade{optional ? ' de destino (opcional)' : ''}</span><select className="in" name={unitName} value={unit} required={!optional} onChange={e => setUnit(e.target.value)}><option value="">{optional ? 'Manter a atual' : 'Selecione'}</option>{units.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
    <label className="field"><span>Setor{optional ? ' de destino' : ''}</span><select className="in" name={sectorName} key={unit} defaultValue={String(initial?.unidade_id) === unit ? initial?.setor_id : ''} required={Boolean(unit)}><option value="">Selecione</option>{available.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>
  </>;
}

function MovementTable({ rows, edit = false }: { rows: Movement[]; edit?: boolean }) {
  return <DataTable rows={rows} rowKey={m => m.id} columns={[
    { key: 'data', label: 'Data', render: m => date(m.data_saida) },
    { key: 'tipo', label: 'Tipo', render: m => m.tipo_transfer },
    { key: 'equipamento', label: 'Equipamento', render: m => equipmentName(m.equipamento) },
    { key: 'origem', label: 'Entregue por', render: m => m.responsavel_origem.nome || '—' },
    { key: 'destino', label: 'Recebido por', render: m => m.responsavel_destino.nome || '—' },
    { key: 'local', label: 'Destino', render: m => m.destino.unidade ? `${m.destino.unidade} · ${m.destino.setor}` : 'Sem mudança' },
    { key: 'obs', label: 'Observação', render: m => m.observacao || '—' },
  ]} actions={edit ? m => <a className="btn ghost sm" href={`#movimentacoes?id=${m.id}`}>Corrigir</a> : undefined} />;
}

export function EquipmentPage({ params }: { params: URLSearchParams }) {
  const { revision, refresh } = useApp();
  const id = params.get('id');
  const filters = new URLSearchParams(params); filters.delete('id');
  const state = useLoad(signal => Promise.all([
    get<List<Equipment>>('/equipamentos?' + filters, signal),
    get<{ resumo: Summary }>('/dashboard?limite=1', signal),
    get<List<Named>>('/categorias', signal),
    get<List<Unit>>('/unidades', signal),
    get<List<Sector>>('/setores', signal),
    id ? get<{ equipamento: Equipment }>(`/equipamentos/${encodeURIComponent(id)}`, signal) : null,
    id ? get<List<Movement>>(`/equipamentos/${encodeURIComponent(id)}/movimentacoes`, signal) : null,
  ] as const), `${params}:${revision}`);
  if (!state.data) return <DataState {...state} label="Carregando equipamentos…" />;
  const [list, { resumo }, categories, units, sectors, detail, history] = state.data;
  const edited = detail?.equipamento;
  return <>
    <div className="stats"><Stat label="Total" value={resumo.total} /><Stat label="Disponíveis" value={resumo.disponiveis} /><Stat label="Em uso" value={resumo.em_uso} /><Stat label="Em manutenção" value={resumo.manutencao} /></div>
    <Card title="Equipamentos cadastrados" subtitle={`${list.total} encontrados`}>
      <FilterForm page="equipamentos"><Field label="Buscar" name="busca" type="search" defaultValue={params.get('busca') ?? ''} placeholder="Marca ou nº de série" /><Select label="Status" name="status" options={statusOptions} value={params.get('status')} blank="Todos" /><Select label="Categoria" name="categoria" options={categories.itens} value={params.get('categoria')} blank="Todas" /></FilterForm>
      <DataTable rows={list.itens} rowKey={e => e.id} columns={[
        { key: 'id', label: '#', render: e => e.id },
        { key: 'categoria', label: 'Categoria', render: e => e.categoria },
        { key: 'marca', label: 'Marca', render: e => e.marca },
        { key: 'serie', label: 'Nº de série', render: e => e.num_serie },
        { key: 'status', label: 'Status', render: e => <StatusChip value={e.status} /> },
        { key: 'local', label: 'Local atual', render: e => `${e.atual.unidade} · ${e.atual.setor}` },
      ]} actions={e => <><a className="btn ghost sm" href={`#equipamentos?id=${e.id}`}>Detalhes</a>{e.status !== 'inativo' && <DeleteButton path={`/controle/equipamentos/${e.id}`} label="Inativar" confirmation="Inativar este equipamento? O histórico será preservado." success="Equipamento inativado." pending="Inativando…" />}</>} />
    </Card>
    <Card title={edited ? `Editar equipamento #${edited.id}` : 'Cadastrar equipamento'} subtitle={units.total ? undefined : 'Cadastre primeiro uma unidade e um setor em Cadastros.'} action={edited ? <a className="btn ghost" href="#equipamentos">Novo cadastro</a> : undefined}>
      <ActionForm key={edited?.id ?? 'new'} path={'/controle/equipamentos' + (edited ? '/' + edited.id : '')} method={edited ? 'PATCH' : 'POST'} label="Salvar equipamento" onSuccess={() => edited ? navigate('equipamentos') : refresh()}>
        <div className="grid2">
          <Select label="Categoria" name="categoria" options={categories.itens} value={edited?.categoria_id ?? 1} />
          <Field label="Marca" name="marca" required defaultValue={edited?.marca} maxLength={120} />
          <Field label="Nº de série" name="num_serie" required defaultValue={edited?.num_serie} maxLength={120} />
          {edited && <Select label="Alterar status" name="status" options={statusOptions} blank={`Manter (${statusNames[edited.status]})`} />}
          <PlaceFields units={units.itens} sectors={sectors.itens} unitName="unidade_origem" sectorName="setor_origem" initial={edited?.origem} />
        </div>
      </ActionForm>
    </Card>
    {history && <Card title="Histórico do equipamento"><MovementTable rows={history.itens} /></Card>}
  </>;
}

export function MovementsPage({ params }: { params: URLSearchParams }) {
  const { user, revision, refresh } = useApp();
  const id = params.get('id');
  const filters = new URLSearchParams(params); filters.delete('id');
  const state = useLoad(signal => Promise.all([
    get<List<Movement>>('/movimentacoes?' + filters, signal),
    get<{ itens: string[] }>('/movimentacoes/tipos', signal),
    get<List<Equipment>>('/equipamentos', signal),
    get<List<Unit>>('/unidades', signal),
    get<List<Sector>>('/setores', signal),
    id ? get<{ movimentacao: Movement }>(`/movimentacoes/${encodeURIComponent(id)}`, signal) : null,
  ] as const), `${params}:${revision}`);
  if (!state.data) return <DataState {...state} label="Carregando movimentações…" />;
  const [list, types, equipment, units, sectors, detail] = state.data;
  const edited = detail?.movimentacao;
  return <>
    {edited && <Card title={`Corrigir quem recebeu · movimentação #${edited.id}`} action={<a className="btn ghost" href="#movimentacoes">Cancelar</a>}>
      <ActionForm key={edited.id} path={`/controle/movimentacoes/${edited.id}`} method="PATCH" onSuccess={() => navigate('movimentacoes')}><div className="grid2"><Field label="Nome" name="responsavel_destino" defaultValue={edited.responsavel_destino.nome ?? ''} /><Field label="Telefone com DDD" name="tel_responsavel_destino" type="tel" defaultValue={edited.responsavel_destino.telefone ?? ''} /></div></ActionForm>
    </Card>}
    <Card title="Registrar movimentação" subtitle={equipment.total ? 'O status e o local do equipamento são atualizados automaticamente.' : 'Cadastre um equipamento primeiro.'}>
      <ActionForm path="/controle/movimentacoes" label="Registrar" onSuccess={() => refresh()}>
        <div className="grid2">
          <Select label="Equipamento" name="id_periferico" options={equipment.itens.map(e => ({ id: e.id, nome: `${equipmentName(e)} · ${statusNames[e.status]}` }))} />
          <Select label="Tipo" name="tipo_transfer" options={types.itens} value="Empréstimo" />
          <Field label="Entregue por" name="responsavel" required defaultValue={user.nome} />
          <Field label="Telefone de quem entrega (opcional)" name="tel_responsavel" type="tel" />
          <Field label="Recebido por" name="responsavel_destino" />
          <Field label="Telefone de quem recebe (opcional)" name="tel_responsavel_destino" type="tel" />
          <PlaceFields units={units.itens} sectors={sectors.itens} unitName="unid_dest" sectorName="setor_dest" optional />
        </div>
        <TextArea name="observacao" label="Observação" required={false} max={2000} />
      </ActionForm>
    </Card>
    <Card title="Movimentações" subtitle={`${list.total} registros`}>
      <FilterForm page="movimentacoes"><Field label="Buscar" name="busca" type="search" defaultValue={params.get('busca') ?? ''} placeholder="Quem recebeu ou nº de série" /><Select label="Tipo" name="tipo" options={types.itens} value={params.get('tipo')} blank="Todos" /></FilterForm>
      <MovementTable rows={list.itens} edit />
    </Card>
  </>;
}

/** Linha editável: renomear ou excluir um cadastro. */
function RenameRow({ path, name, fixed = false, confirmation }: { path: string; name: string; fixed?: boolean; confirmation: string }) {
  if (fixed) return <span className="muted">Padrão do sistema</span>;
  return <><ActionForm path={path} method="PATCH" label="Renomear" className="inline-action"><input className="in" name="nome" defaultValue={name} required aria-label={`Novo nome de ${name}`} /></ActionForm><DeleteButton path={path} confirmation={confirmation} /></>;
}

export function RegistersPage() {
  const { revision } = useApp();
  const state = useLoad(signal => Promise.all([get<List<Named>>('/categorias', signal), get<List<Unit>>('/unidades', signal), get<List<Sector>>('/setores', signal)] as const), revision);
  if (!state.data) return <DataState {...state} label="Carregando cadastros…" />;
  const [categories, units, sectors] = state.data;
  return <>
    <Card title="Categorias de equipamento">
      <ActionForm path="/controle/categorias" label="Adicionar categoria"><Field label="Nova categoria" name="nome" required /></ActionForm>
      <DataTable rows={categories.itens} rowKey={c => c.id} columns={[{ key: 'nome', label: 'Nome', render: c => c.nome }]} actions={c => <RenameRow path={`/controle/categorias/${c.id}`} name={c.nome} fixed={c.id === 1} confirmation={'Excluir a categoria? Os equipamentos dela vão para "sem categoria".'} />} />
    </Card>
    <Card title="Unidades">
      <ActionForm path="/controle/unidades" label="Adicionar unidade"><Field label="Nova unidade" name="nome" required /></ActionForm>
      <DataTable rows={units.itens} rowKey={u => u.id} columns={[{ key: 'nome', label: 'Nome', render: u => u.nome }, { key: 'setores', label: 'Setores', render: u => u.total_setores }, { key: 'eq', label: 'Equipamentos', render: u => u.total_equipamentos }]} actions={u => <RenameRow path={`/controle/unidades/${u.id}`} name={u.nome} confirmation="Excluir a unidade e os setores dela?" />} />
    </Card>
    <Card title="Setores das unidades" subtitle="Usados na localização dos equipamentos.">
      <ActionForm path="/controle/setores" label="Adicionar setor"><div className="grid2"><Select label="Unidade" name="id_unidade" options={units.itens} /><Field label="Novo setor" name="nome" required /></div></ActionForm>
      <DataTable rows={sectors.itens} rowKey={s => s.id} columns={[{ key: 'unidade', label: 'Unidade', render: s => s.unidade }, { key: 'nome', label: 'Setor', render: s => s.nome }, { key: 'eq', label: 'Equipamentos', render: s => s.total_equipamentos }]} actions={s => <RenameRow path={`/controle/setores/${s.id}`} name={s.nome} confirmation="Excluir este setor?" />} />
    </Card>
  </>;
}
