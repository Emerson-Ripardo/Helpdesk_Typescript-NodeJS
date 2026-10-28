import { Router } from 'express';
import db, { rows, run, transaction, type Executor } from '../config/database.js';
import { allow } from '../lib/auth.js';
import { audit, adminAudit, notify, notifyTeam } from '../lib/events.js';
import { categorias, choice, fail, HttpError, id, points, prioridades, scheduleDate, setores, sla, statuses, text, type Ticket, type User } from '../lib/domain.js';
export const chamados = Router();
const select = `SELECT c.*,(c.agendado_para IS NOT NULL AND c.agendado_para>NOW()) agendado,u.nome autor,t.nome atendente FROM chamados c JOIN usuarios u ON u.id=c.usuario_id LEFT JOIN usuarios t ON t.id=c.atendente_id`;
export async function ticket(conn: Executor, value: unknown, user: User, lock=false): Promise<Ticket> {
  const [c]=await rows<Ticket>(`SELECT *,(agendado_para IS NOT NULL AND agendado_para>NOW()) agendado FROM chamados WHERE id=?${lock?' FOR UPDATE':''}`,[id(value)],conn);
  if(!c || (user.perfil==='usuario' && c.usuario_id!==user.id)) fail(404,'Chamado não encontrado.'); return c;
}
async function technician(conn: Executor, value: number | null): Promise<void> {
  if(value && !(await rows("SELECT id FROM usuarios WHERE id=? AND ativo=1 AND perfil IN ('admin','atendente')",[value],conn)).length) fail(400,'Técnico inválido.');
}
export async function deleteTicket(conn: Executor, cid: number): Promise<void> {
  const credits=await rows<{usuario_id:number;total:number}>('SELECT usuario_id,SUM(pontos) total FROM pontos_historico WHERE chamado_id=? GROUP BY usuario_id',[cid],conn);
  for(const credit of credits) await run('UPDATE usuarios SET pontos=GREATEST(0,pontos-?) WHERE id=?',[credit.total,credit.usuario_id],conn);
  await run('DELETE FROM pontos_historico WHERE chamado_id=?',[cid],conn);
  await run('DELETE FROM chamados WHERE id=?',[cid],conn);
}
chamados.get('/',async(req,res)=>{
  const where:string[]=[]; const p:unknown[]=[];
  if(req.user.perfil==='usuario'){where.push('c.usuario_id=?');p.push(req.user.id);}
  for(const key of ['status','setor','urgencia','categoria'] as const) if(req.query[key]){where.push(`c.${key}=?`);p.push(text(req.query[key],key,80));}
  if(req.query.meus==='1'){where.push('c.atendente_id=?');p.push(req.user.id);}
  if(req.query.agendados==='1') where.push('c.agendado_para>NOW()');
  if(req.query.agendados==='0') where.push('(c.agendado_para IS NULL OR c.agendado_para<=NOW())');
  if(req.query.q){where.push('(c.assunto LIKE ? OR c.descricao LIKE ?)');const q=`%${text(req.query.q,'Busca',150)}%`;p.push(q,q);}
  res.json(await rows(select+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY c.criado_em DESC,c.id DESC LIMIT 500',p));
});
async function createTicket(conn: Executor, body: unknown, user: User): Promise<number> {
  if(!body || typeof body!=='object' || Array.isArray(body)) fail(400,'Dados do chamado inválidos.');
  const b=body as Record<string,unknown>; const assunto=text(b.assunto,'Assunto',150); const descricao=text(b.descricao,'Descrição',10000);
  const setor=choice(b.setor??user.setor??setores[0],setores,'Setor');const categoria=choice(b.categoria??'Software',categorias,'Categoria');const urgencia=choice(b.urgencia??'media',prioridades,'Prioridade');
  const autor=user.perfil==='admin' && b.usuario_id?id(b.usuario_id):user.id;
  const status=user.perfil==='admin'?choice(b.status??'aberto',statuses,'Status'):'aberto';
  const tec=user.perfil==='admin' && b.atendente_id && status!=='aberto'?id(b.atendente_id):null;
  if(tec===autor) fail(400,'O solicitante não pode ser o técnico responsável pelo próprio chamado.');
  if(status==='andamento'&&!tec) fail(400,'Selecione o técnico para atendimento em andamento.');
  const scheduled=scheduleDate(b.agendado_para);
  if(scheduled && (status!=='aberto'||tec)) fail(400,'Chamados agendados devem iniciar em espera e sem técnico.');
    if(!(await rows('SELECT id FROM usuarios WHERE id=? AND ativo=1',[autor],conn)).length) fail(400,'Solicitante inválido.');
    await technician(conn,tec);const [hr,hs]=sla(urgencia);
    const result=await run(`INSERT INTO chamados (usuario_id,assunto,descricao,setor,categoria,urgencia,status,atendente_id,resolvido_em,agendado_para,sla_primeira_resposta_em,sla_resolucao_em) VALUES (?,?,?,?,?,?,?,?,IF(?='resolvido',NOW(),NULL),?,DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR),DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR))`,[autor,assunto,descricao,setor,categoria,urgencia,status,tec,status,scheduled,scheduled,hr,scheduled,hs],conn);
    const c=await ticket(conn,result.insertId,user);await audit(conn,c,user.id,'abertura');
    if(scheduled) await audit(conn,c,user.id,'agendamento',null,null,scheduled+' (Brasília)');
    await notifyTeam(conn,c.id,'novo',`${scheduled?'Chamado agendado para '+scheduled+' (Brasília)':'Novo chamado'} #${c.id}: ${assunto}`);
    if(tec) await notify(conn,tec,c.id,'atribuido',`Chamado #${c.id} atribuído a você.`);
    return c.id;
}
chamados.post('/',async(req,res)=>{
  const cid=await transaction(conn=>createTicket(conn,req.body,req.user));
  res.status(201).json({id:cid});
});
chamados.post('/lote',async(req,res)=>{
  const items=req.body?.chamados;
  if(!Array.isArray(items)||items.length<1||items.length>20) fail(400,'Envie de 1 a 20 chamados por vez.');
  const ids=await transaction(async conn=>{
    const created:number[]=[];
    for(const [index,item] of items.entries()){
      try { created.push(await createTicket(conn,item,req.user)); }
      catch(error){ if(error instanceof HttpError) throw new HttpError(error.status,`Chamado ${index+1}: ${error.message}`); throw error; }
    }
    return created;
  });
  res.status(201).json({ids,total:ids.length});
});
chamados.get('/:id',async(req,res)=>{
  await ticket(db,req.params.id,req.user);
  const [c]=await rows(select+' WHERE c.id=?',[id(req.params.id)]);
  const respostas=await rows('SELECT r.*,u.nome,u.perfil FROM respostas r JOIN usuarios u ON u.id=r.usuario_id WHERE chamado_id=? ORDER BY r.criado_em,r.id',[id(req.params.id)]);
  const auditoria=await rows('SELECT a.*,u.nome ator FROM auditoria_chamados a LEFT JOIN usuarios u ON u.id=a.ator_id WHERE chamado_id=? ORDER BY a.id DESC LIMIT 100',[id(req.params.id)]);
  const [avaliacao]=await rows('SELECT * FROM avaliacoes WHERE chamado_id=?',[id(req.params.id)]);
  res.json({...c,respostas,auditoria,avaliacao:avaliacao??null});
});
chamados.post('/:id/acoes',async(req,res)=>{
  const b=req.body??{};const action=text(b.acao,'Ação',40);
  await transaction(async conn=>{
    const c=await ticket(conn,req.params.id,req.user,true);const team=req.user.perfil!=='usuario';
    if(action==='agendar'){
      if(req.user.id!==c.usuario_id && req.user.perfil!=='admin') fail(403,'Somente o solicitante ou administrador pode alterar o agendamento.');
      if(c.status!=='aberto'||c.atendente_id) fail(409,'Só é possível agendar chamados em espera e sem técnico.');
      if(c.sla_pausado_em) fail(409,'Retome o SLA antes de alterar o agendamento.');
      if(!Object.hasOwn(b,'agendado_para')) fail(400,'Informe a nova data ou cancele explicitamente o agendamento.');
      const scheduled=scheduleDate(b.agendado_para);const [hr,hs]=sla(c.urgencia);
      if(!scheduled && !c.agendado) fail(409,'Este chamado não tem um agendamento pendente.');
      await run('UPDATE chamados SET agendado_para=?,sla_primeira_resposta_em=DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR) WHERE id=?',[scheduled,scheduled,hr,scheduled,hs,c.id],conn);
      await audit(conn,c,req.user.id,scheduled?'agendamento':'cancelamento_agendamento',null,null,scheduled?scheduled+' (Brasília)':'Disponível para atendimento agora');
      await notifyTeam(conn,c.id,'agendamento',`Chamado #${c.id}: ${scheduled?'agendado para '+scheduled+' (Brasília)':'disponível para atendimento agora'}.`);
      return;
    }
    if(c.agendado && action!=='responder') fail(409,'O chamado será liberado para atendimento no horário agendado.');
    if(['avaliar','revisar_avaliacao'].includes(action)) {
      if(req.user.id!==c.usuario_id || req.user.perfil!=='usuario') fail(403,'Somente o solicitante pode avaliar.');
      if(action==='avaliar'){
        if(c.status!=='resolvido') fail(409,'Conclua o chamado antes de avaliar.');
        const nota=Number(b.nota);if(!Number.isInteger(nota)||nota<1||nota>5) fail(400,'Escolha uma nota de 1 a 5.');
        await run(`INSERT INTO avaliacoes (chamado_id,usuario_id,tecnico_id,nota,comentario) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE nota=VALUES(nota),comentario=VALUES(comentario)`,[c.id,req.user.id,c.atendente_id,nota,text(b.comentario,'Comentário',4000,false)],conn);
      } else {
        const motivo=text(b.motivo_revisao,'Motivo');const [a]=await rows<{id:number}>('SELECT id FROM avaliacoes WHERE chamado_id=? AND usuario_id=?',[c.id,req.user.id],conn);
        if(!a) fail(404,'Avaliação não encontrada.');
        if((await rows("SELECT id FROM avaliacao_revisoes WHERE avaliacao_id=? AND status='pendente'",[a.id],conn)).length) fail(409,'Já existe uma revisão pendente.');
        await run('UPDATE avaliacoes SET revisao_solicitada_em=NOW(),motivo_revisao=? WHERE id=?',[motivo,a.id],conn);
        await run('INSERT INTO avaliacao_revisoes (avaliacao_id,solicitado_por,motivo) VALUES (?,?,?)',[a.id,req.user.id,motivo],conn);
        await notifyTeam(conn,c.id,'revisao_avaliacao',`Revisão de avaliação solicitada no chamado #${c.id}.`,true);
      }
      await audit(conn,c,req.user.id,action);return;
    }
    if(c.status==='resolvido') fail(409,'Chamado já concluído.');
    if(action==='responder'){
      await run('INSERT INTO respostas (chamado_id,usuario_id,mensagem) VALUES (?,?,?)',[c.id,req.user.id,text(b.mensagem,'Mensagem',10000)],conn);
      if(team) await run('UPDATE chamados SET primeira_resposta_em=COALESCE(primeira_resposta_em,NOW()) WHERE id=?',[c.id],conn);
      const dest=team?c.usuario_id:c.atendente_id;
      if(dest) await notify(conn,dest,c.id,'resposta',`Nova resposta no chamado #${c.id}.`);
      else await notifyTeam(conn,c.id,'resposta',`Nova resposta no chamado #${c.id}.`,true);
      await audit(conn,c,req.user.id,'resposta');return;
    }
    if(!team) fail(403,'Ação restrita à equipe técnica.');
    if(action==='assumir'){
      if(c.usuario_id===req.user.id) fail(403,'Você não pode assumir um chamado aberto por você.');
      if(c.atendente_id) fail(409,'Outro técnico já assumiu este chamado.');
      await run("UPDATE chamados SET atendente_id=?,status='andamento' WHERE id=?",[req.user.id,c.id],conn);
      await audit(conn,c,req.user.id,'assumido','andamento',req.user.id);
      await notify(conn,c.usuario_id,c.id,'atribuido',`Chamado #${c.id} assumido por ${req.user.nome}.`);
    } else if(action==='resolver'){
      if(c.atendente_id!==req.user.id) fail(403,'Somente quem assumiu pode concluir o chamado.');
      await run("UPDATE chamados SET status='resolvido',resolvido_em=NOW() WHERE id=?",[c.id],conn);
      await run('INSERT INTO pontos_historico (usuario_id,chamado_id,pontos,motivo) VALUES (?,?,?,?)',[req.user.id,c.id,points(c.urgencia),'Chamado concluído'],conn);
      await run('UPDATE usuarios SET pontos=pontos+? WHERE id=?',[points(c.urgencia),req.user.id],conn);
      await audit(conn,c,req.user.id,'resolvido','resolvido');await notify(conn,c.usuario_id,c.id,'resolvido',`Chamado #${c.id} concluído. Avalie o atendimento.`);
    } else if(action==='transferir'){
      const dest=b.novo_tecnico_id?id(b.novo_tecnico_id):null;const equipe=text(b.equipe,'Equipe',80,false);const motivo=text(b.motivo_transferencia,'Motivo');
      if(dest===c.usuario_id) fail(400,'O solicitante não pode ser o técnico responsável pelo próprio chamado.');
      if(!dest&&!equipe) fail(400,'Informe o técnico ou a equipe de destino.');await technician(conn,dest);
      const status=dest?'andamento':'aberto';await run('UPDATE chamados SET atendente_id=?,equipe=?,status=? WHERE id=?',[dest,equipe||null,status,c.id],conn);
      await audit(conn,c,req.user.id,'transferencia',status,dest,motivo);await notify(conn,dest,c.id,'atribuido',`Chamado #${c.id} transferido para você.`);await notify(conn,c.usuario_id,c.id,'transferido',`Atendimento do chamado #${c.id} atualizado.`);
    } else if(action==='escalonar'){
      const motivo=text(b.motivo_escalonamento,'Motivo');await run("UPDATE chamados SET urgencia='alta' WHERE id=?",[c.id],conn);await audit(conn,c,req.user.id,'escalonamento',c.status,c.atendente_id,motivo);
    } else if(action==='pausar_sla'){
      if(req.user.perfil!=='admin') fail(403,'Somente administradores podem pausar SLA.');
      if(!c.sla_pausado_em) await run('UPDATE chamados SET sla_pausado_em=NOW() WHERE id=?',[c.id],conn);
      else await run(`UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(sla_primeira_resposta_em,INTERVAL TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()) SECOND), sla_resolucao_em=DATE_ADD(sla_resolucao_em,INTERVAL TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()) SECOND), sla_pausado_segundos=sla_pausado_segundos+TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()),sla_pausado_em=NULL WHERE id=?`,[c.id],conn);
      await audit(conn,c,req.user.id,'pausa_retomada_sla');
    } else fail(400,'Ação desconhecida.');
  });res.json({mensagem:'Chamado atualizado.'});
});
chamados.put('/:id',allow('admin'),async(req,res)=>{
  const b=req.body??{};
  await transaction(async conn=>{
    const c=await ticket(conn,req.params.id,req.user,true);
    const assunto=text(b.assunto??c.assunto,'Assunto',150), descricao=text(b.descricao??c.descricao,'Descrição',10000);
    const setor=choice(b.setor??c.setor,setores,'Setor'),categoria=choice(b.categoria??c.categoria,categorias,'Categoria'),urgencia=choice(b.urgencia??c.urgencia,prioridades,'Prioridade'),status=choice(b.status??c.status,statuses,'Status');
    const autor=id(b.usuario_id??c.usuario_id);let tec=b.atendente_id===undefined?c.atendente_id:(b.atendente_id?id(b.atendente_id):null);if(status==='aberto') tec=null;
    if(tec===autor) fail(400,'O solicitante não pode ser o técnico responsável pelo próprio chamado.');
    if(status==='andamento'&&!tec) fail(400,'Chamado em andamento precisa de técnico.');await technician(conn,tec);
    if(c.agendado && (status!=='aberto'||tec)) fail(409,'Cancele o agendamento antes de iniciar o atendimento.');
    if(!(await rows('SELECT id FROM usuarios WHERE id=? AND ativo=1',[autor],conn)).length) fail(400,'Solicitante inválido.');
    await run(`UPDATE chamados SET usuario_id=?,assunto=?,descricao=?,setor=?,categoria=?,urgencia=?,status=?,atendente_id=?,resolvido_em=IF(?='resolvido',COALESCE(resolvido_em,NOW()),NULL) WHERE id=?`,[autor,assunto,descricao,setor,categoria,urgencia,status,tec,status,c.id],conn);
    if(c.agendado){
      const [hr,hs]=sla(urgencia);
      await run('UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(agendado_para,INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(agendado_para,INTERVAL ? HOUR) WHERE id=?',[hr,hs,c.id],conn);
    }
    if(c.status==='resolvido'&&status!=='resolvido'){
      const [hr,hs]=sla(urgencia);await run('UPDATE chamados SET reaberturas=reaberturas+1,primeira_resposta_em=NULL,sla_pausado_em=NULL,sla_pausado_segundos=0,sla_primeira_resposta_em=DATE_ADD(NOW(),INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(NOW(),INTERVAL ? HOUR) WHERE id=?',[hr,hs,c.id],conn);await notify(conn,autor,c.id,'reaberto',`Chamado #${c.id} reaberto.`);
    }
    if(tec!==c.atendente_id) await notify(conn,tec,c.id,'atribuido',`Chamado #${c.id} atribuído a você.`);
    await audit(conn,c,req.user.id,'edicao_admin',status,tec);
  });res.json({mensagem:'Chamado atualizado.'});
});
chamados.delete('/:id',allow('admin'),async(req,res)=>{
  await transaction(async conn=>{const c=await ticket(conn,req.params.id,req.user,true);await deleteTicket(conn,c.id);await adminAudit(conn,req.user.id,'chamado_excluido',`Chamado #${c.id} excluído.`);});res.sendStatus(204);
});
