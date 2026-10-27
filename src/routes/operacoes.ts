import { Router } from 'express';
import db, { rows, run, transaction } from '../config/database.js';
import { allow } from '../lib/auth.js';
import { adminAudit, audit, checkSla } from '../lib/events.js';
import { choice, csv, fail, id, setores, type Ticket } from '../lib/domain.js';
export const operacoes=Router();
operacoes.get('/notificacoes',async(req,res)=>{await checkSla(db);res.json(await rows('SELECT * FROM notificacoes WHERE usuario_id=? ORDER BY id DESC LIMIT 200',[req.user.id]));});
operacoes.post('/notificacoes/ler',async(req,res)=>{await run('UPDATE notificacoes SET lida_em=COALESCE(lida_em,NOW()) WHERE usuario_id=?',[req.user.id]);res.sendStatus(204);});
operacoes.post('/notificacoes/:id/ler',async(req,res)=>{
  const result=await run('UPDATE notificacoes SET lida_em=COALESCE(lida_em,NOW()) WHERE id=? AND usuario_id=?',[id(req.params.id),req.user.id]);if(!result.affectedRows) fail(404,'Notificação não encontrada.');res.sendStatus(204);
});
operacoes.get('/painel',async(req,res)=>{
  const where=req.user.perfil==='usuario'?' WHERE usuario_id=?':'';const p=req.user.perfil==='usuario'?[req.user.id]:[];
  const chamados=await rows(`SELECT status,COUNT(*) total FROM chamados${where} GROUP BY status`,p);
  const [sla]=await rows(`SELECT COUNT(*) total FROM chamados${where?where+' AND':' WHERE'} status<>'resolvido' AND sla_pausado_em IS NULL AND ((primeira_resposta_em IS NULL AND sla_primeira_resposta_em<NOW()) OR sla_resolucao_em<NOW())`,p);
  const [demandas]=req.user.perfil==='usuario'?[{total:0}]:await rows(`SELECT COUNT(*) total FROM demandas_fixas WHERE status='aberta'${req.user.perfil==='admin'?'':' AND setor=?'}`,req.user.perfil==='admin'?[]:[req.user.setor]);
  res.json({chamados,atrasados:sla?.total??0,demandas_abertas:demandas?.total??0,pontos:req.user.pontos});
});
operacoes.get('/ranking',allow('atendente','admin'),async(req,res)=>{
  if(req.query.ver==='setores'){
    const counts=await rows<{setor:string;chamados:number}>("SELECT setor,COUNT(*) chamados FROM chamados WHERE status='resolvido' AND resolvido_em>=DATE_FORMAT(NOW(),'%Y-%m-01') GROUP BY setor");
    const credits=await rows<{setor:string;nome:string;pts:number}>("SELECT c.setor,u.nome,SUM(p.pontos) pts FROM pontos_historico p JOIN chamados c ON c.id=p.chamado_id JOIN usuarios u ON u.id=p.usuario_id WHERE p.criado_em>=DATE_FORMAT(NOW(),'%Y-%m-01') GROUP BY c.setor,u.id,u.nome ORDER BY pts DESC");
    res.json(setores.map(nome=>({nome,chamados:counts.find(c=>c.setor===nome)?.chamados??0,pts:credits.filter(c=>c.setor===nome).reduce((s,c)=>s+Number(c.pts),0),tecnicos:credits.filter(c=>c.setor===nome)})).sort((a,b)=>b.pts-a.pts||b.chamados-a.chamados));
  }else res.json(await rows("SELECT u.id,u.nome,COALESCE(SUM(p.pontos),0) pts FROM usuarios u LEFT JOIN pontos_historico p ON p.usuario_id=u.id AND p.criado_em>=DATE_FORMAT(NOW(),'%Y-%m-01') WHERE u.perfil='atendente' AND u.ativo=1 GROUP BY u.id,u.nome ORDER BY pts DESC,u.nome LIMIT 10"));
});
operacoes.get('/relatorios',allow('admin'),async(req,res)=>{
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});const ini=req.query.inicio??today.slice(0,7)+'-01',fim=req.query.fim??today;
  if(typeof ini!=='string'||typeof fim!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(ini)||!/^\d{4}-\d{2}-\d{2}$/.test(fim)||Number.isNaN(Date.parse(ini))||Number.isNaN(Date.parse(fim))||ini>fim) fail(400,'Informe um período válido (AAAA-MM-DD).');
  const chamados=await rows(`SELECT c.id,c.criado_em,c.resolvido_em,c.setor,c.categoria,c.urgencia,c.status,c.reaberturas,c.sla_resolucao_em,u.nome solicitante,t.nome tecnico FROM chamados c JOIN usuarios u ON u.id=c.usuario_id LEFT JOIN usuarios t ON t.id=c.atendente_id WHERE c.criado_em>=? AND c.criado_em<DATE_ADD(?,INTERVAL 1 DAY) ORDER BY c.criado_em DESC`,[ini,fim]);
  if(req.query.formato==='csv'){res.setHeader('Content-Disposition','attachment; filename="chamados.csv"');res.type('text/csv; charset=utf-8').send(csv(chamados));return;}
  const avaliacoes=await rows("SELECT u.nome,ROUND(AVG(a.nota),2) media,COUNT(*) avaliacoes FROM avaliacoes a LEFT JOIN usuarios u ON u.id=a.tecnico_id WHERE a.status='ativa' GROUP BY u.id,u.nome");
  const revisoes=await rows("SELECT r.*,a.chamado_id,a.nota,u.nome solicitante FROM avaliacao_revisoes r JOIN avaliacoes a ON a.id=r.avaliacao_id JOIN usuarios u ON u.id=r.solicitado_por WHERE r.status='pendente' ORDER BY r.id");
  const auditoria=await rows('SELECT a.*,u.nome ator FROM auditoria_admin a LEFT JOIN usuarios u ON u.id=a.ator_id ORDER BY a.id DESC LIMIT 100');
  const resolvidos=chamados.filter(c=>c.status==='resolvido');const dentro=resolvidos.filter(c=>c.resolvido_em&&c.sla_resolucao_em&&String(c.resolvido_em)<=String(c.sla_resolucao_em)).length;
  res.json({inicio:ini,fim,chamados,avaliacoes,revisoes,auditoria,resolucao_no_prazo:resolvidos.length?Math.round(dentro/resolvidos.length*100):0,reaberturas:chamados.reduce((s,c)=>s+Number(c.reaberturas),0),categorias:group(chamados,'categoria'),tecnicos:group(chamados,'tecnico')});
});
function group(items:Record<string,unknown>[],key:string):Record<string,number>{const result:Record<string,number>={};for(const item of items){const k=String(item[key]??'Sem técnico');result[k]=(result[k]??0)+1;}return result;}
operacoes.post('/avaliacoes/revisoes/:id',allow('admin'),async(req,res)=>{
  const decision=choice(req.body?.decision,['aceita','recusada'],'Decisão');
  await transaction(async conn=>{
    const [r]=await rows<{id:number;avaliacao_id:number;chamado_id:number}>("SELECT r.*,a.chamado_id FROM avaliacao_revisoes r JOIN avaliacoes a ON a.id=r.avaliacao_id WHERE r.id=? AND r.status='pendente' FOR UPDATE",[id(req.params.id)],conn);if(!r) fail(404,'Revisão pendente não encontrada.');
    await run('UPDATE avaliacao_revisoes SET status=?,revisado_por=?,revisado_em=NOW() WHERE id=?',[decision,req.user.id,r.id],conn);
    if(decision==='aceita') await run("UPDATE avaliacoes SET status='removida' WHERE id=?",[r.avaliacao_id],conn);
    await adminAudit(conn,req.user.id,`revisao_avaliacao_${decision}`,`Revisão #${r.id} ${decision}.`);
    const [c]=await rows<Ticket>('SELECT * FROM chamados WHERE id=?',[r.chamado_id],conn);if(c)await audit(conn,c,req.user.id,`revisao_avaliacao_${decision}`);
  });res.json({mensagem:'Revisão atualizada.'});
});
