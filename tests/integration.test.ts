import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { phpBinary } from '../scripts/php.mjs';
import bcrypt from 'bcryptjs';

// Always isolated from DB_NAME in the user's .env. Existing Helpdesk data is never used.
process.env.DB_NAME='helpdesk_typescript_test';
process.env.SLA_WORKER_ENABLED='1';
if(process.env.DB_TEST_USER) {
  process.env.DB_USER=process.env.DB_TEST_USER;
  process.env.DB_PASSWORD=process.env.DB_TEST_PASSWORD ?? '';
}

const {default:db,rows,run}=await import('./support/database.ts');
async function setup() { const result=spawnSync(phpBinary,['php/console.php','setup'],{env:{...process.env,DB_NAME:'helpdesk_typescript_test'},encoding:'utf8',windowsHide:true}); assert.equal(result.status,0,result.stderr || result.stdout); }
type Json=Record<string,any>;
test('fluxos reais HTTP + MariaDB (banco helpdesk_typescript_test)',async t=>{
  await setup();await setup(); // idempotence
  const suffix=Date.now().toString(36);const password='Teste@123';const hash=await bcrypt.hash(password,4);
  const ids:number[]=[];const tokens:string[]=[];
  for(const perfil of ['admin','atendente','atendente','usuario','usuario']){
    const uid=(await run('INSERT INTO usuarios (nome,email,senha_hash,perfil,setor) VALUES (?,?,?,?,?)',[`Teste ${suffix} ${ids.length}`,`${suffix}-${ids.length}@teste.local`,hash,perfil,'Suporte de T.I'])).insertId;ids.push(uid);
  }
  async function startPhp() {
    const reservation=createServer().listen(0,'127.0.0.1');await once(reservation,'listening');const address=reservation.address();assert.ok(address&&typeof address==='object');const port=address.port;await new Promise<void>(done=>reservation.close(()=>done()));
    const server=spawn(phpBinary,['-d','display_errors=0','-d','display_startup_errors=0','-S',`127.0.0.1:${port}`,'-t','public','public/router.php'],{env:{...process.env,DB_NAME:'helpdesk_typescript_test'},stdio:['ignore','ignore','pipe'],windowsHide:true});
    let serverLog='';server.stderr.on('data',data=>{serverLog+=data;});const base=`http://127.0.0.1:${port}`;
    let ready=false;for(let attempt=0;attempt<80;attempt++){try {if((await fetch(base+'/api/health')).ok){ready=true;break;}}catch{} if(server.exitCode!==null)break;await delay(50);}
    if(!ready)server.kill();assert.ok(ready,serverLog);return {server,base};
  }
  const firstServer=await startPhp();let secondServer;
  try {secondServer=await startPhp();} catch(error){firstServer.server.kill();throw error;}
  const servers=[firstServer,secondServer];const base=firstServer.base;let nextServer=0;
  async function request(path:string,method='GET',body?:Json,role=0){
    // Alternate independent PHP processes to exercise DB locks and shared sessions.
    const response=await fetch(servers[nextServer++ % servers.length]!.base+'/api'+path,{method,headers:{...(tokens[role]?{Authorization:`Bearer ${tokens[role]}`}:{ }),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const result=response.status===204?null:await response.json() as Json;return {status:response.status,data:result as Json};
  }
  let cid:number;let did:number;let extra:number|undefined;
  try{
    await t.test('página web, saúde, login, sessão e bloqueios por perfil',async()=>{
      assert.equal((await fetch(base)).status,200);assert.equal((await request('/health')).status,200);
      assert.equal((await request('/health')).data.backend,'PHP');
      for(const path of ['/.env','/php/bootstrap.php','/database/schema.sql','/storage/login/test.json']) assert.equal((await fetch(base+path)).status,404);
      for(const body of ['{','[]','null']) assert.equal((await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body})).status,400);
      assert.equal((await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:'x'.repeat(262145)})})).status,413);
      assert.equal((await request('/chamados')).status,401);
      assert.equal((await request('/auth/login','POST',{email:`${suffix}-0@teste.local`,senha:'errada'})).status,401);
      for(let i=0;i<ids.length;i++){
        const r=await request('/auth/login','POST',{email:`${suffix}-${i}@teste.local`,senha:password});assert.equal(r.status,200);tokens.push(r.data.token);assert.equal(r.data.usuario.senha_hash,undefined);
      }
      assert.equal((await request('/auth/me','GET',undefined,3)).data.id,ids[3]);
      assert.equal((await request('/usuarios','GET',undefined,3)).status,403);
      assert.equal((await request('/relatorios','GET',undefined,1)).status,403);
      assert.equal((await request('/ranking','GET',undefined,3)).status,403);
      assert.equal((await request('/demandas','GET',undefined,3)).status,403);
    });
    await t.test('criação, validação e isolamento de chamados',async()=>{
      assert.equal((await request('/chamados','POST',{assunto:'Inválido'},3)).status,400);
      const r=await request('/chamados','POST',{assunto:`Teste ${suffix}`,descricao:'Computador sem rede',categoria:'Rede',urgencia:'alta',setor:'Suporte de T.I',usuario_id:ids[4]},3);assert.equal(r.status,201);cid=r.data.id;
      const c=await request('/chamados/'+cid,'GET',undefined,3);assert.equal(c.data.usuario_id,ids[3]);assert.ok(c.data.sla_primeira_resposta_em);assert.equal(c.data.status,'aberto');
      assert.equal((await request('/chamados/'+cid,'GET',undefined,4)).status,404);
      assert.equal((await request('/chamados','GET',undefined,4)).data.some((c:Json)=>c.id===cid),false);
      assert.equal((await request('/chamados/'+cid+'/acoes','POST',{acao:'assumir'},3)).status,403);
    });
    let responsible=1;
    await t.test('agendamento respeita Brasília, adia SLA e bloqueia atendimento antecipado',async()=>{
      const future=new Date(Date.now()+86400000-10800000).toISOString().slice(0,16);
      const created=await request('/chamados','POST',{assunto:`Agendado ${suffix}`,descricao:'Manutenção futura',agendado_para:future,urgencia:'alta'},3);
      assert.equal(created.status,201);const scheduledId=created.data.id;
      try {
        const c=(await request('/chamados/'+scheduledId,'GET',undefined,3)).data;
        assert.equal(c.agendado_para,future.replace('T',' ')+':00');assert.equal(c.agendado,1);assert.equal(c.status,'aberto');assert.equal(c.atendente_id,null);
        const [timing]=await rows<{hours:number}>('SELECT TIMESTAMPDIFF(HOUR,agendado_para,sla_primeira_resposta_em) hours FROM chamados WHERE id=?',[scheduledId]);assert.equal(timing!.hours,4);
        for(const acao of ['assumir','resolver','transferir','escalonar','pausar_sla']) assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao},1)).status,409);
        assert.equal((await request(`/chamados/${scheduledId}`,'PUT',{status:'andamento',atendente_id:ids[1]})).status,409);
        assert.equal((await request('/chamados?agendados=1','GET',undefined,3)).data.some((item:Json)=>item.id===scheduledId),true);
        assert.equal((await request('/chamados?agendados=0','GET',undefined,3)).data.some((item:Json)=>item.id===scheduledId),false);
        assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao:'agendar',agendado_para:future},1)).status,403);
        assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao:'agendar',agendado_para:future},4)).status,404);
        assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao:'responder',mensagem:'Observação antes do atendimento'},3)).status,200);
        const later=new Date(Date.now()+172800000-10800000).toISOString().slice(0,16);
        assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao:'agendar',agendado_para:later},3)).status,200);
        assert.equal((await request('/chamados/'+scheduledId)).data.agendado_para,later.replace('T',' ')+':00');
        assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao:'agendar',agendado_para:null},3)).status,200);
        const released=(await request('/chamados/'+scheduledId)).data;assert.equal(released.agendado,0);assert.equal(released.agendado_para,null);assert.ok(released.auditoria.some((entry:Json)=>entry.acao==='cancelamento_agendamento'));
        assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao:'assumir'},1)).status,200);
        assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao:'agendar',agendado_para:future},3)).status,409);
      } finally {await request('/chamados/'+scheduledId,'DELETE');}
    });
    await t.test('horário alcançado libera atendimento sem tarefa externa; lote valida agendamentos',async()=>{
      const future=new Date(Date.now()+86400000-10800000).toISOString().slice(0,16);
      const created=await request('/chamados/lote','POST',{chamados:[{assunto:'Agendado em lote',descricao:'Teste',agendado_para:future},{assunto:'Imediato em lote',descricao:'Teste'}]},3);assert.equal(created.status,201);
      try {
        const [scheduledId,immediateId]=created.data.ids;
        assert.equal((await request('/chamados/'+immediateId)).data.agendado,0);
        await run('UPDATE chamados SET agendado_para=DATE_SUB(NOW(),INTERVAL 1 MINUTE) WHERE id=?',[scheduledId]);
        assert.equal((await request('/chamados/'+scheduledId)).data.agendado,0);
        assert.equal((await request(`/chamados/${scheduledId}/acoes`,'POST',{acao:'assumir'},1)).status,200);
      } finally {for(const createdId of created.data.ids) await request('/chamados/'+createdId,'DELETE');}
      const [before]=await rows('SELECT COUNT(*) n FROM chamados');
      const invalid=await request('/chamados/lote','POST',{chamados:[{assunto:'Válido',descricao:'Teste'}, {assunto:'Data inválida',descricao:'Teste',agendado_para:'2026-02-30T10:00'}]},3);
      assert.equal(invalid.status,400);assert.match(invalid.data.mensagem,/Chamado 2/);assert.deepEqual((await rows('SELECT COUNT(*) n FROM chamados'))[0],before);
      for(const agendado_para of ['2000-01-01T10:00','2099-02-30T10:00','2099-01-01T24:00','2099-01-01T10:00Z',42]) assert.equal((await request('/chamados','POST',{assunto:'Inválido',descricao:'Teste',agendado_para},3)).status,400);
      assert.equal((await request('/chamados','POST',{assunto:'Conflito',descricao:'Teste',agendado_para:future,status:'andamento',atendente_id:ids[1]})).status,400);
    });
    await t.test('abertura em lote cria chamados independentes com permissões e histórico',async()=>{
      const result=await request('/chamados/lote','POST',{chamados:[
        {assunto:`Lote A ${suffix}`,descricao:'Impressora com falha',setor:'Suporte de T.I',urgencia:'alta',usuario_id:ids[4],atendente_id:ids[2],status:'andamento'},
        {assunto:`Lote B ${suffix}`,descricao:'Aplicativo não abre',setor:'Desenvolvimento',urgencia:'baixa'}
      ]},3);
      assert.equal(result.status,201);assert.equal(result.data.total,2);assert.equal(new Set(result.data.ids).size,2);
      try {
        for(const createdId of result.data.ids){
          const c=(await request('/chamados/'+createdId,'GET',undefined,3)).data;
          assert.equal(c.usuario_id,ids[3]);assert.equal(c.status,'aberto');assert.equal(c.atendente_id,null);assert.equal(c.categoria,'Sem categoria');assert.ok(c.sla_resolucao_em);assert.equal(c.auditoria[0].acao,'abertura');
          assert.equal((await request('/chamados/'+createdId,'GET',undefined,4)).status,404);
          const [notifications]=await rows<{n:number}>('SELECT COUNT(*) n FROM notificacoes WHERE chamado_id=?',[createdId]);assert.ok(notifications!.n>0);
        }
      } finally {for(const createdId of result.data.ids)await request('/chamados/'+createdId,'DELETE');}
    });
    await t.test('erro em um item desfaz todo o lote, incluindo notificações e auditoria',async()=>{
      const [before]=await rows<{chamados:number;notificacoes:number;auditoria:number}>('SELECT (SELECT COUNT(*) FROM chamados) chamados,(SELECT COUNT(*) FROM notificacoes) notificacoes,(SELECT COUNT(*) FROM auditoria_chamados) auditoria');
      const result=await request('/chamados/lote','POST',{chamados:[{assunto:`Deve reverter ${suffix}`,descricao:'Item válido'},{assunto:'Inválido',descricao:' '} ]},1);
      assert.equal(result.status,400);assert.match(result.data.mensagem,/Chamado 2/);
      const [after]=await rows('SELECT (SELECT COUNT(*) FROM chamados) chamados,(SELECT COUNT(*) FROM notificacoes) notificacoes,(SELECT COUNT(*) FROM auditoria_chamados) auditoria');assert.deepEqual(after,before);
      const own=await request('/chamados/lote','POST',{chamados:[{assunto:'Primeiro',descricao:'Válido'},{assunto:'Atribuição própria',descricao:'Inválida',status:'andamento',usuario_id:ids[0],atendente_id:ids[0]}]});
      assert.equal(own.status,400);assert.match(own.data.mensagem,/Chamado 2/);
      const [final]=await rows('SELECT (SELECT COUNT(*) FROM chamados) chamados,(SELECT COUNT(*) FROM notificacoes) notificacoes,(SELECT COUNT(*) FROM auditoria_chamados) auditoria');assert.deepEqual(final,before);
    });
    await t.test('lote rejeita formato inválido e mais de vinte itens',async()=>{
      for(const chamados of [null,{},[],Array.from({length:21},()=>({assunto:'Teste',descricao:'Teste'})),[null]]) assert.equal((await request('/chamados/lote','POST',{chamados})).status,400);
      const unauthorized=await fetch(base+'/api/chamados/lote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chamados:[{assunto:'Teste',descricao:'Teste'}]})});assert.equal(unauthorized.status,401);
    });
    await t.test('abertura sem categoria mantém compatibilidade com o banco',async()=>{
      const result=await request('/chamados','POST',{assunto:`Sem categoria ${suffix}`,descricao:'Abertura pelo formulário simplificado',setor:'Suporte de T.I'},1);
      assert.equal(result.status,201);
      try {
        const c=(await request('/chamados/'+result.data.id,'GET',undefined,1)).data;
        assert.equal(c.categoria,'Sem categoria');assert.equal(c.usuario_id,ids[1]);
      } finally { await request('/chamados/'+result.data.id,'DELETE'); }
    });
    await t.test('técnico e administrador não assumem o próprio chamado nem por atribuição',async()=>{
      for(const role of [0,1]){
        const created=await request('/chamados','POST',{assunto:`Próprio ${suffix} ${role}`,descricao:'Solicitante também é da equipe',setor:'Suporte de T.I'},role);
        assert.equal(created.status,201);const ownId=created.data.id;
        try {
          const attempt=await request(`/chamados/${ownId}/acoes`,'POST',{acao:'assumir'},role);
          assert.equal(attempt.status,403);assert.match(attempt.data.mensagem,/aberto por você/);
          assert.equal((await request(`/chamados/${ownId}/acoes`,'POST',{acao:'transferir',novo_tecnico_id:ids[role],motivo_transferencia:'Tentativa de atribuir ao solicitante'},2)).status,400);
          assert.equal((await request('/chamados/'+ownId,'PUT',{status:'andamento',atendente_id:ids[role]})).status,400);
          const unchanged=(await request('/chamados/'+ownId)).data;assert.equal(unchanged.status,'aberto');assert.equal(unchanged.atendente_id,null);
          const other=role===1?2:1;
          assert.equal((await request(`/chamados/${ownId}/acoes`,'POST',{acao:'assumir'},other)).status,200);
        } finally { await request('/chamados/'+ownId,'DELETE'); }
      }
      assert.equal((await request('/chamados','POST',{assunto:'Atribuição própria',descricao:'Tentativa na abertura',usuario_id:ids[0],atendente_id:ids[0],status:'andamento'})).status,400);
      assert.equal((await request('/chamados/'+cid,'PUT',{usuario_id:ids[1],atendente_id:ids[1],status:'andamento'})).status,400);
    });
    await t.test('assumir simultaneamente: apenas um técnico vence',async()=>{
      const r=await Promise.all([1,2].map(role=>request(`/chamados/${cid}/acoes`,'POST',{acao:'assumir'},role)));assert.deepEqual(r.map(v=>v.status).sort(),[200,409]);responsible=r[0]!.status===200?1:2;
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'resolver'},responsible===1?2:1)).status,403);
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'pausar_sla'},responsible)).status,403);
    });
    await t.test('respostas, auditoria, pausa e retomada do SLA',async()=>{
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'responder',mensagem:'Verificando rede.'},responsible)).status,200);
      let c=(await request('/chamados/'+cid)).data;assert.equal(c.respostas.length,1);assert.ok(c.primeira_resposta_em);assert.ok(c.auditoria.length>=3);
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'pausar_sla'})).status,200);
      await run('UPDATE chamados SET sla_pausado_em=DATE_SUB(NOW(),INTERVAL 60 SECOND) WHERE id=?',[cid]);
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'pausar_sla'})).status,200);c=(await request('/chamados/'+cid)).data;assert.equal(c.sla_pausado_em,null);assert.ok(c.sla_pausado_segundos>=60);
    });
    await t.test('conclusão simultânea credita pontos uma única vez',async()=>{
      const result=await Promise.all([1,2].map(()=>request(`/chamados/${cid}/acoes`,'POST',{acao:'resolver'},responsible)));assert.deepEqual(result.map(r=>r.status).sort(),[200,409]);
      const [u]=await rows<{pontos:number}>('SELECT pontos FROM usuarios WHERE id=?',[ids[responsible]]);assert.equal(u!.pontos,50);
      const [p]=await rows<{n:number}>('SELECT COUNT(*) n FROM pontos_historico WHERE chamado_id=?',[cid]);assert.equal(p!.n,1);
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'responder',mensagem:'Fechado'},3)).status,409);
    });
    await t.test('avaliação, revisão pelo admin e relatórios CSV',async()=>{
      const pending='/chamados/avaliacoes-pendentes?pagina=1';
      assert.ok((await request(pending,'GET',undefined,3)).data.items.some((c:Json)=>c.id===cid));
      assert.ok(!(await request(pending,'GET',undefined,4)).data.items.some((c:Json)=>c.id===cid));
      assert.equal((await request(pending)).status,403);
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'avaliar',nota:6},3)).status,400);
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'avaliar',nota:5,comentario:'Resolvido'},3)).status,200);
      assert.ok(!(await request(pending,'GET',undefined,3)).data.items.some((c:Json)=>c.id===cid));
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'revisar_avaliacao',motivo_revisao:'Corrigir avaliação'},3)).status,200);
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'revisar_avaliacao',motivo_revisao:'Duplicada'},3)).status,409);
      const report=(await request('/relatorios')).data;const rev=report.revisoes.find((r:Json)=>r.chamado_id===cid);assert.ok(rev);
      assert.equal((await request('/avaliacoes/revisoes/'+rev.id,'POST',{decision:'aceita'})).status,200);
      assert.equal((await request('/chamados/'+cid)).data.avaliacao.status,'removida');
      const response=await fetch(base+'/api/relatorios?formato=csv',{headers:{Authorization:`Bearer ${tokens[0]}`}});assert.equal(response.status,200);assert.match(await response.text(),/solicitante/);
      const period=(await request('/relatorios?criterio=conclusao')).data;
      assert.ok(period.chamados.some((c:Json)=>c.id===cid));
      assert.equal(typeof period.media_primeira_resposta_minutos,'number');
      assert.equal((await request('/relatorios?inicio=invalido')).status,400);
    });
    await t.test('reabertura, transferência e escalonamento preservam histórico',async()=>{
      assert.equal((await request('/chamados/'+cid,'PUT',{status:'aberto',urgencia:'media'})).status,200);
      const c=(await request('/chamados/'+cid)).data;assert.equal(c.reaberturas,1);assert.equal(c.atendente_id,null);assert.equal(c.primeira_resposta_em,null);
      assert.ok((await request('/chamados?visao=fila&pagina=1')).data.items.some((item:Json)=>item.id===cid));
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'transferir',novo_tecnico_id:ids[2],equipe:'Rede',motivo_transferencia:'Especialista de rede'},1)).status,200);
      assert.equal((await request(`/chamados/${cid}/acoes`,'POST',{acao:'escalonar',motivo_escalonamento:'Urgente'},2)).status,200);
      const escalated=(await request('/chamados/'+cid)).data;
      assert.equal(escalated.urgencia,'alta');
      assert.ok(escalated.sla_resolucao_em<c.sla_resolucao_em);
      assert.ok(!(await request('/chamados?visao=fila&pagina=1')).data.items.some((item:Json)=>item.id===cid));
    });
    await t.test('notificações, alertas de SLA sem duplicação e leitura',async()=>{
      await run('UPDATE chamados SET sla_resolucao_em=DATE_SUB(NOW(),INTERVAL 1 HOUR) WHERE id=?',[cid]);
      assert.ok((await request('/chamados?visao=sla&pagina=1','GET',undefined,2)).data.items.some((item:Json)=>item.id===cid));
      assert.ok(!(await request('/chamados?visao=sla&pagina=1','GET',undefined,1)).data.items.some((item:Json)=>item.id===cid));
      assert.ok(!(await request('/notificacoes','GET',undefined,3)).data.some((x:Json)=>x.chamado_id===cid&&x.tipo==='atrasado'));
      for(let attempt=0;attempt<2;attempt++) {
        const check=spawnSync(phpBinary,['php/console.php','sla'],{env:process.env,encoding:'utf8',windowsHide:true});
        assert.equal(check.status,0,check.stderr);
      }
      const n=(await request('/notificacoes','GET',undefined,3)).data;assert.ok(n.some((x:Json)=>x.chamado_id===cid&&x.tipo==='atrasado'));
      await request('/notificacoes','GET',undefined,3);
      const [count]=await rows<{n:number}>("SELECT COUNT(*) n FROM notificacoes WHERE usuario_id=? AND chamado_id=? AND tipo='atrasado'",[ids[3],cid]);assert.equal(count!.n,1);
      assert.equal((await request('/notificacoes/ler','POST',{},3)).status,204);
      assert.equal((await request('/notificacoes','GET',undefined,3)).data.filter((n:Json)=>!n.lida_em).length,0);
    });
    await t.test('avisos de chamados respeitam o setor dos atendentes, inclusive registros antigos',async()=>{
      await run("UPDATE usuarios SET setor='Desenvolvimento' WHERE id=?",[ids[2]]);
      try {
        const ticket=await request('/chamados','POST',{
          assunto:`Aviso por setor ${suffix}`,descricao:'Chamado de Desenvolvimento',setor:'Desenvolvimento',
          usuario_id:ids[3],atendente_id:ids[1],status:'andamento',
        });
        assert.equal(ticket.status,201);
        const ticketId=ticket.data.id;
        const sent=await rows<{ usuario_id:number; tipo:string }>('SELECT usuario_id,tipo FROM notificacoes WHERE chamado_id=?',[ticketId]);
        assert.ok(sent.some(notice=>notice.usuario_id===ids[2] && notice.tipo==='novo'));
        assert.ok(sent.some(notice=>notice.usuario_id===ids[0] && notice.tipo==='novo'));
        assert.ok(!sent.some(notice=>notice.usuario_id===ids[1]));
        const old=await run("INSERT INTO notificacoes (usuario_id,chamado_id,tipo,mensagem) VALUES (?,?,'novo','Aviso antigo de outro setor')",[ids[1],ticketId]);
        const notices=(await request('/notificacoes','GET',undefined,1)).data;
        assert.ok(notices.some((notice:Json)=>notice.chamado_id===cid));
        assert.ok(!notices.some((notice:Json)=>notice.chamado_id===ticketId));
        assert.equal((await request(`/notificacoes/${old.insertId}/ler`,'POST',{},1)).status,404);
        assert.equal((await request('/notificacoes/ler','POST',{},1)).status,204);
        const [hidden]=await rows<{ lida_em:string | null }>('SELECT lida_em FROM notificacoes WHERE id=?',[old.insertId]);
        assert.equal(hidden?.lida_em,null);

        await run('UPDATE chamados SET sla_resolucao_em=DATE_SUB(NOW(),INTERVAL 1 HOUR) WHERE id=?',[ticketId]);
        const check=spawnSync(phpBinary,['php/console.php','sla'],{env:process.env,encoding:'utf8',windowsHide:true});
        assert.equal(check.status,0,check.stderr);
        const late=await rows<{ usuario_id:number }>("SELECT usuario_id FROM notificacoes WHERE chamado_id=? AND tipo='atrasado'",[ticketId]);
        assert.deepEqual(late.map(notice=>notice.usuario_id).sort(),[ids[0],ids[3]].sort());
      } finally {
        await run("UPDATE usuarios SET setor='Suporte de T.I' WHERE id=?",[ids[2]]);
      }
    });
    await t.test('demandas respeitam o setor e não geram pontos',async()=>{
      const result=await request('/demandas','POST',{titulo:`Demanda ${suffix}`,descricao:'Inspecionar equipamentos',setor:'Desenvolvimento'},1);assert.equal(result.status,201);did=result.data.id;
      assert.equal((await request('/demandas','GET',undefined,1)).data.find((d:Json)=>d.id===did).setor,'Suporte de T.I');
      await run("UPDATE usuarios SET setor='Desenvolvimento' WHERE id=?",[ids[2]]);
      assert.equal((await request(`/demandas/${did}/acoes`,'POST',{acao:'assumir'},2)).status,404);
      assert.equal((await request(`/demandas/${did}/acoes`,'POST',{acao:'assumir'},1)).status,200);
      const [before]=await rows<{pontos:number}>('SELECT pontos FROM usuarios WHERE id=?',[ids[1]]);
      assert.equal((await request(`/demandas/${did}/acoes`,'POST',{acao:'concluir'},1)).status,200);
      const [after]=await rows<{pontos:number}>('SELECT pontos FROM usuarios WHERE id=?',[ids[1]]);assert.equal(after!.pontos,before!.pontos);
    });
    await t.test('gestão de usuários, senha, duplicidade e desativação revoga acesso',async()=>{
      const email=`${suffix}-extra@teste.local`;const body={nome:'Novo usuário',email,senha:'NovaSenha@123',perfil:'usuario',setor:'Suporte de T.I',ativo:1};
      const created=await request('/usuarios','POST',body);assert.equal(created.status,201);extra=created.data.id;
      assert.equal((await request('/usuarios','POST',body)).status,409);
      const login=await request('/auth/login','POST',{email,senha:'NovaSenha@123'});assert.equal(login.status,200);
      assert.equal((await request('/usuarios/'+extra,'PUT',{...body,senha:'',ativo:0})).status,200);
      assert.equal((await fetch(base+'/api/auth/me',{headers:{Authorization:`Bearer ${login.data.token}`}})).status,401);
      assert.equal((await request('/usuarios/'+ids[0],'DELETE')).status,400);
      assert.equal((await request('/chamados','POST',{assunto:'Histórico da conta',descricao:'Deve ser preservado',usuario_id:extra})).status,400);
      assert.equal((await request('/usuarios/'+extra,'PUT',{...body,senha:'',ativo:1})).status,200);
      const ticket=(await request('/chamados','POST',{assunto:'Histórico da conta',descricao:'Deve ser preservado',usuario_id:extra})).data;
      assert.equal((await request('/usuarios/'+extra,'DELETE')).status,204);
      assert.equal((await request('/chamados/'+ticket.id)).data.usuario_id,extra);
    });
    await t.test('excluir chamado devolve pontos; logout revoga token',async()=>{
      assert.equal((await request('/chamados/'+cid,'DELETE')).status,204);
      const [u]=await rows<{pontos:number}>('SELECT pontos FROM usuarios WHERE id=?',[ids[responsible]]);assert.equal(u!.pontos,0);
      assert.equal((await request('/chamados/'+cid)).status,404);
      assert.equal((await request('/auth/logout','POST',{},4)).status,204);
      assert.equal((await request('/auth/me','GET',undefined,4)).status,401);
    });
  }finally{
    // Remove only the fixtures created in this run, even after an assertion failure.
    try {
      const fixtureUsers=extra?[...ids,extra]:ids;
      const placeholders=fixtureUsers.map(()=>'?').join(',');
      await run(`DELETE p FROM pontos_historico p JOIN chamados c ON c.id=p.chamado_id WHERE c.usuario_id IN (${placeholders})`,fixtureUsers);
      await run(`DELETE FROM chamados WHERE usuario_id IN (${placeholders})`,fixtureUsers);
      await run('DELETE FROM demandas_fixas WHERE titulo=?',[`Demanda ${suffix}`]);
      await run(`DELETE FROM auditoria_admin WHERE ator_id IN (${placeholders})`,fixtureUsers);
      await run(`DELETE FROM usuarios WHERE id IN (${placeholders})`,fixtureUsers);
    } finally {
      await Promise.all(servers.map(async({server})=>{server.kill();await once(server,'exit');}));await db.end();
    }
  }
});
