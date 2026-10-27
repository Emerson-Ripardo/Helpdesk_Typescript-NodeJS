import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rows, run } from '../config/database.js';
import { authenticate, hashToken, newToken } from '../lib/auth.js';
import { fail, text, type User } from '../lib/domain.js';
export const auth = Router();
// Per-IP throttling: no passwords or credentials are kept in memory.
const attempts = new Map<string, {count:number;until:number}>();
const cleanup = setInterval(()=>{for(const [key,value] of attempts) if(value.until<Date.now()) attempts.delete(key);},60000); cleanup.unref();
auth.post('/login', async (req,res)=>{
  const key=req.ip || 'local'; const previous=attempts.get(key);
  if(previous && previous.until>Date.now() && previous.count>=20) fail(429,'Muitas tentativas. Aguarde 15 minutos.');
  const email=text(req.body?.email,'E-mail',160).toLowerCase();
  const senha=req.body?.senha;
  if(typeof senha!=='string'||!senha||Buffer.byteLength(senha)>72) fail(400,'Senha inválida (máximo 72 bytes).');
  const [u]=await rows<User & {senha_hash:string}>('SELECT * FROM usuarios WHERE email=? AND ativo=1',[email]);
  const valid = u ? await bcrypt.compare(senha,u.senha_hash.replace(/^\$2y\$/,'$2b$')) : false;
  if(!valid || !u) {attempts.set(key,{count:previous && previous.until>Date.now()?previous.count+1:1,until:previous && previous.until>Date.now()?previous.until:Date.now()+900000}); fail(401,'E-mail ou senha incorretos.');}
  attempts.delete(key);
  const token=newToken(); const hours=Math.min(168,Math.max(1,Number(process.env.SESSION_HOURS)||8));
  await run('DELETE FROM sessoes WHERE expira_em<NOW()');
  await run('INSERT INTO sessoes (token_hash,usuario_id,expira_em) VALUES (?,?,DATE_ADD(NOW(), INTERVAL ? HOUR))',[hashToken(token),u.id,hours]);
  const {senha_hash:_,...usuario}=u; res.json({token,usuario});
});
auth.get('/me',authenticate,(req,res)=>{res.json(req.user);});
auth.post('/logout',authenticate,async(req,res)=>{await run('DELETE FROM sessoes WHERE token_hash=?',[req.tokenHash]);res.sendStatus(204);});
