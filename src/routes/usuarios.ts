import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rows, run, transaction } from '../config/database.js';
import { allow } from '../lib/auth.js';
import { adminAudit } from '../lib/events.js';
import { choice, fail, id, perfis, setores, text, type User } from '../lib/domain.js';
import { deleteTicket } from './chamados.js';
export const usuarios=Router();
usuarios.get('/tecnicos',allow('atendente','admin'),async(_req,res)=>{res.json(await rows("SELECT id,nome,setor FROM usuarios WHERE ativo=1 AND perfil IN ('admin','atendente') ORDER BY nome"));});
usuarios.use(allow('admin'));
usuarios.get('/',async(_req,res)=>{res.json(await rows('SELECT id,nome,email,perfil,setor,ativo,pontos FROM usuarios ORDER BY nome'));});
async function save(value: unknown, body: Record<string,unknown>, actor: User): Promise<number> {
  const uid=value?id(value):null;
  const nome=text(body.nome,'Nome',120),email=text(body.email,'E-mail',160).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,'E-mail inválido.');
  const perfil=choice(body.perfil,perfis,'Perfil');const setor=body.setor?choice(body.setor,setores,'Setor'):null;
  if(body.ativo!==undefined && ![0,1,true,false].includes(body.ativo as number)) fail(400,'Ativo deve ser 0 ou 1.');
  const ativo=body.ativo===false||body.ativo===0?0:1;
  if(uid===actor.id && (!ativo||perfil!=='admin')) fail(400,'Você não pode desativar ou remover seu próprio perfil de administrador.');
  const senha=body.senha??'';
  if(typeof senha!=='string') fail(400,'Senha inválida.');
  if((!uid||senha) && (senha.length<8||Buffer.byteLength(senha)>72)) fail(400,'A senha deve ter ao menos 8 caracteres e no máximo 72 bytes.');
  const hash=senha?await bcrypt.hash(senha,12):null;
  return transaction(async conn=>{
    if(uid && !(await rows('SELECT id FROM usuarios WHERE id=? FOR UPDATE',[uid],conn)).length) fail(404,'Usuário não encontrado.');
    let resultId=uid;
    if(uid){await run('UPDATE usuarios SET nome=?,email=?,perfil=?,setor=?,ativo=? WHERE id=?',[nome,email,perfil,setor,ativo,uid],conn);if(hash) await run('UPDATE usuarios SET senha_hash=? WHERE id=?',[hash,uid],conn);if(hash||!ativo) await run('DELETE FROM sessoes WHERE usuario_id=?',[uid],conn);}
    else resultId=(await run('INSERT INTO usuarios (nome,email,senha_hash,perfil,setor,ativo) VALUES (?,?,?,?,?,?)',[nome,email,hash,perfil,setor,ativo],conn)).insertId;
    await adminAudit(conn,actor.id,uid?'usuario_atualizado':'usuario_criado',`Usuário #${resultId}: ${nome}.`);return resultId!;
  });
}
usuarios.post('/',async(req,res)=>{res.status(201).json({id:await save(null,req.body??{},req.user)});});
usuarios.put('/:id',async(req,res)=>{res.json({id:await save(req.params.id,req.body??{},req.user)});});
usuarios.delete('/:id',async(req,res)=>{
  const uid=id(req.params.id);if(uid===req.user.id) fail(400,'Você não pode excluir a própria conta.');
  await transaction(async conn=>{
    if(!(await rows('SELECT id FROM usuarios WHERE id=? FOR UPDATE',[uid],conn)).length) fail(404,'Usuário não encontrado.');
    const tickets=await rows<{id:number}>('SELECT id FROM chamados WHERE usuario_id=? FOR UPDATE',[uid],conn);
    for(const c of tickets) await deleteTicket(conn,c.id);
    await run("UPDATE chamados SET status=IF(status='resolvido','resolvido','aberto'),atendente_id=NULL WHERE atendente_id=?",[uid],conn);
    await run('DELETE FROM respostas WHERE usuario_id=?',[uid],conn);
    await run('DELETE FROM pontos_historico WHERE usuario_id=?',[uid],conn);
    await run('DELETE FROM avaliacao_revisoes WHERE solicitado_por=?',[uid],conn);
    await run('DELETE FROM usuarios WHERE id=?',[uid],conn);await adminAudit(conn,req.user.id,'usuario_excluido',`Usuário #${uid} excluído.`);
  });res.sendStatus(204);
});
