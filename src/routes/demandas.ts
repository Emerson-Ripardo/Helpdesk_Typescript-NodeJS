import { Router } from 'express';
import { rows, run, transaction } from '../config/database.js';
import { allow } from '../lib/auth.js';
import { choice, fail, id, setores, text } from '../lib/domain.js';
export const demandas=Router();
demandas.use(allow('atendente','admin'));
demandas.get('/',async(req,res)=>{
  const where:string[]=[];const p:unknown[]=[];
  const setor=req.user.perfil==='admin'?(req.query.setor?choice(req.query.setor,setores,'Setor'):null):req.user.setor;
  if(setor){where.push('d.setor=?');p.push(setor);}else if(req.user.perfil!=='admin'){res.json([]);return;}
  if(req.query.status){where.push('d.status=?');p.push(choice(req.query.status,['aberta','andamento','resolvida'],'Status'));}
  if(req.query.q){where.push('(d.titulo LIKE ? OR d.descricao LIKE ?)');const q=`%${text(req.query.q,'Busca',150)}%`;p.push(q,q);}
  res.json(await rows(`SELECT d.*,u.nome publicador,t.nome atendente FROM demandas_fixas d LEFT JOIN usuarios u ON u.id=d.publicada_por LEFT JOIN usuarios t ON t.id=d.atendente_id${where.length?' WHERE '+where.join(' AND '):''} ORDER BY d.id DESC LIMIT 500`,p));
});
demandas.post('/',async(req,res)=>{
  const b=req.body??{};const setor=req.user.perfil==='admin'?choice(b.setor,setores,'Setor'):req.user.setor;
  if(!setor) fail(400,'Solicite ao administrador o cadastro do setor no seu perfil.');
  const result=await run('INSERT INTO demandas_fixas (setor,titulo,descricao,publicada_por) VALUES (?,?,?,?)',[setor,text(b.titulo,'Título',150),text(b.descricao,'Descrição'),req.user.id]);res.status(201).json({id:result.insertId});
});
demandas.post('/:id/acoes',async(req,res)=>{
  const action=choice(req.body?.acao,['assumir','concluir'],'Ação');
  await transaction(async conn=>{
    const [d]=await rows<{id:number;setor:string;status:string;atendente_id:number|null}>('SELECT * FROM demandas_fixas WHERE id=? FOR UPDATE',[id(req.params.id)],conn);
    if(!d || (req.user.perfil!=='admin'&&d.setor!==req.user.setor)) fail(404,'Demanda não encontrada.');
    if(action==='assumir'){
      if(d.status!=='aberta'||d.atendente_id) fail(409,'Demanda já assumida.');await run("UPDATE demandas_fixas SET atendente_id=?,status='andamento',assumida_em=NOW() WHERE id=?",[req.user.id,d.id],conn);
    }else{
      if(d.status!=='andamento'||d.atendente_id!==req.user.id) fail(403,'Somente quem assumiu pode concluir.');await run("UPDATE demandas_fixas SET status='resolvida',resolvida_em=NOW() WHERE id=?",[d.id],conn);
    }
  });res.json({mensagem:'Demanda atualizada. Nenhum ponto foi creditado.'});
});
