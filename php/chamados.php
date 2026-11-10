<?php
declare(strict_types=1);
namespace Helpdesk;
const TICKET_SELECT="SELECT c.*,(c.agendado_para IS NOT NULL AND c.agendado_para>NOW()) agendado,u.nome autor,t.nome atendente,a.status avaliacao_status FROM chamados c JOIN usuarios u ON u.id=c.usuario_id LEFT JOIN usuarios t ON t.id=c.atendente_id LEFT JOIN avaliacoes a ON a.chamado_id=c.id";
function ticket(mixed $value,array $user,bool $lock=false): array {
    $c=first('SELECT *,(agendado_para IS NOT NULL AND agendado_para>NOW()) agendado FROM chamados WHERE id=?'.($lock?' FOR UPDATE':''),[id($value)]);
    if(!$c || ($user['perfil']==='usuario' && $c['usuario_id']!==$user['id'])) fail(404,'Chamado não encontrado.');
    return $c;
}
function technician(?int $value): void {
    if($value && !first("SELECT id FROM usuarios WHERE id=? AND ativo=1 AND perfil IN ('admin','atendente')",[$value])) fail(400,'Técnico inválido.');
}
function deleteTicket(int $cid): void {
    foreach(rows('SELECT usuario_id,SUM(pontos) total FROM pontos_historico WHERE chamado_id=? GROUP BY usuario_id',[$cid]) as $credit) query('UPDATE usuarios SET pontos=GREATEST(0,pontos-?) WHERE id=?',[$credit['total'],$credit['usuario_id']]);
    query('DELETE FROM pontos_historico WHERE chamado_id=?',[$cid]); query('DELETE FROM chamados WHERE id=?',[$cid]);
}
function createTicket(mixed $body,array $user): int {
    if(!($body instanceof \stdClass)) fail(400,'Dados do chamado inválidos.');
    $b=get_object_vars($body); $subject=text($b['assunto'] ?? null,'Assunto',150); $description=text($b['descricao'] ?? null,'Descrição',10000);
    $sector=choice($b['setor'] ?? $user['setor'] ?? SETORES[0],SETORES,'Setor'); $category=choice(($b['categoria'] ?? '')===''?'Sem categoria':$b['categoria'],CATEGORIAS,'Categoria'); $priority=choice($b['urgencia'] ?? 'media',PRIORIDADES,'Prioridade');
    $author=$user['perfil']==='admin' && !empty($b['usuario_id'])?id($b['usuario_id']):$user['id'];
    $status=$user['perfil']==='admin'?choice($b['status'] ?? 'aberto',STATUS,'Status'):'aberto';
    $tech=$user['perfil']==='admin' && !empty($b['atendente_id']) && $status!=='aberto'?id($b['atendente_id']):null;
    if($tech===$author) fail(400,'O solicitante não pode ser o técnico responsável pelo próprio chamado.');
    if($status==='andamento' && !$tech) fail(400,'Selecione o técnico para atendimento em andamento.');
    $scheduled=scheduleDate($b['agendado_para'] ?? null);
    if($scheduled && ($status!=='aberto' || $tech)) fail(400,'Chamados agendados devem iniciar em espera e sem técnico.');
    if(!first('SELECT id FROM usuarios WHERE id=? AND ativo=1',[$author])) fail(400,'Solicitante inválido.');
    technician($tech); [$hr,$hs]=sla($priority);
    query("INSERT INTO chamados (usuario_id,assunto,descricao,setor,categoria,urgencia,status,atendente_id,resolvido_em,agendado_para,sla_primeira_resposta_em,sla_resolucao_em) VALUES (?,?,?,?,?,?,?,?,IF(?='resolvido',NOW(),NULL),?,DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR),DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR))",[$author,$subject,$description,$sector,$category,$priority,$status,$tech,$status,$scheduled,$scheduled,$hr,$scheduled,$hs]);
    $cid=(int)db()->lastInsertId(); $c=ticket($cid,$user); audit($c,$user['id'],'abertura');
    if($scheduled) audit($c,$user['id'],'agendamento',null,null,$scheduled.' (Brasília)');
    notifyTeam($cid,'novo',($scheduled?'Chamado agendado para '.$scheduled.' (Brasília)':'Novo chamado')." #$cid: $subject");
    if($tech) notify($tech,$cid,'atribuido',"Chamado #$cid atribuído a você.");
    return $cid;
}
function ticketAction(int $cid,array $b,array $user): void {
    $action=text($b['acao'] ?? null,'Ação',40);
    transaction(function() use($cid,$b,$user,$action) {
        $c=ticket($cid,$user,true); $team=$user['perfil']!=='usuario'; $actor=$user['id'];
        if($action==='agendar') {
            if($actor!==$c['usuario_id'] && $user['perfil']!=='admin') fail(403,'Somente o solicitante ou administrador pode alterar o agendamento.');
            if($c['status']!=='aberto' || $c['atendente_id']) fail(409,'Só é possível agendar chamados em espera e sem técnico.');
            if($c['sla_pausado_em']) fail(409,'Retome o SLA antes de alterar o agendamento.');
            if(!array_key_exists('agendado_para',$b)) fail(400,'Informe a nova data ou cancele explicitamente o agendamento.');
            $scheduled=scheduleDate($b['agendado_para']); [$hr,$hs]=sla($c['urgencia']);
            if(!$scheduled && !$c['agendado']) fail(409,'Este chamado não tem um agendamento pendente.');
            query('UPDATE chamados SET agendado_para=?,sla_primeira_resposta_em=DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR) WHERE id=?',[$scheduled,$scheduled,$hr,$scheduled,$hs,$cid]);
            audit($c,$actor,$scheduled?'agendamento':'cancelamento_agendamento',null,null,$scheduled?$scheduled.' (Brasília)':'Disponível para atendimento agora');
            notifyTeam($cid,'agendamento',"Chamado #$cid: ".($scheduled?'agendado para '.$scheduled.' (Brasília)':'disponível para atendimento agora').'.'); return;
        }
        if($c['agendado'] && $action!=='responder') fail(409,'O chamado será liberado para atendimento no horário agendado.');
        if(in_array($action,['avaliar','revisar_avaliacao'],true)) {
            if($actor!==$c['usuario_id'] || $user['perfil']!=='usuario') fail(403,'Somente o solicitante pode avaliar.');
            if($action==='avaliar') {
                if($c['status']!=='resolvido') fail(409,'Conclua o chamado antes de avaliar.');
                if(first("SELECT id FROM avaliacoes WHERE chamado_id=? AND status='removida'",[$cid])) fail(409,'Esta avaliação foi removida após revisão.');
                $rating=$b['nota'] ?? null;
                if((!is_int($rating) && !is_string($rating)) || !preg_match('/^[1-5]$/D',(string)$rating)) fail(400,'Escolha uma nota de 1 a 5.');
                query('INSERT INTO avaliacoes (chamado_id,usuario_id,tecnico_id,nota,comentario) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE nota=VALUES(nota),comentario=VALUES(comentario)',[$cid,$actor,$c['atendente_id'],(int)$rating,text($b['comentario'] ?? null,'Comentário',4000,false)]);
            } else {
                $reason=text($b['motivo_revisao'] ?? null,'Motivo'); $rating=first('SELECT id FROM avaliacoes WHERE chamado_id=? AND usuario_id=?',[$cid,$actor]);
                if(!$rating) fail(404,'Avaliação não encontrada.');
                if(first("SELECT id FROM avaliacao_revisoes WHERE avaliacao_id=? AND status='pendente'",[$rating['id']])) fail(409,'Já existe uma revisão pendente.');
                query('UPDATE avaliacoes SET revisao_solicitada_em=NOW(),motivo_revisao=? WHERE id=?',[$reason,$rating['id']]);
                query('INSERT INTO avaliacao_revisoes (avaliacao_id,solicitado_por,motivo) VALUES (?,?,?)',[$rating['id'],$actor,$reason]);
                notifyTeam($cid,'revisao_avaliacao',"Revisão de avaliação solicitada no chamado #$cid.",true);
            }
            audit($c,$actor,$action); return;
        }
        if($c['status']==='resolvido') fail(409,'Chamado já concluído.');
        if($action==='responder') {
            query('INSERT INTO respostas (chamado_id,usuario_id,mensagem) VALUES (?,?,?)',[$cid,$actor,text($b['mensagem'] ?? null,'Mensagem',10000)]);
            if($team) query('UPDATE chamados SET primeira_resposta_em=COALESCE(primeira_resposta_em,NOW()) WHERE id=?',[$cid]);
            $dest=$team?$c['usuario_id']:$c['atendente_id'];
            if($dest) notify($dest,$cid,'resposta',"Nova resposta no chamado #$cid."); else notifyTeam($cid,'resposta',"Nova resposta no chamado #$cid.",true);
            audit($c,$actor,'resposta'); return;
        }
        if(!$team) fail(403,'Ação restrita à equipe técnica.');
        switch($action) {
            case 'assumir':
                if($c['usuario_id']===$actor) fail(403,'Você não pode assumir um chamado aberto por você.');
                if($c['atendente_id']) fail(409,'Outro técnico já assumiu este chamado.');
                query("UPDATE chamados SET atendente_id=?,status='andamento' WHERE id=?",[$actor,$cid]); audit($c,$actor,'assumido','andamento',$actor);
                notify($c['usuario_id'],$cid,'atribuido',"Chamado #$cid assumido por {$user['nome']}."); break;
            case 'resolver':
                if($c['atendente_id']!==$actor) fail(403,'Somente quem assumiu pode concluir o chamado.');
                query("UPDATE chamados SET status='resolvido',resolvido_em=NOW() WHERE id=?",[$cid]);
                query('INSERT INTO pontos_historico (usuario_id,chamado_id,pontos,motivo) VALUES (?,?,?,?)',[$actor,$cid,points($c['urgencia']),'Chamado concluído']);
                query('UPDATE usuarios SET pontos=pontos+? WHERE id=?',[points($c['urgencia']),$actor]); audit($c,$actor,'resolvido','resolvido');
                notify($c['usuario_id'],$cid,'resolvido',"Chamado #$cid concluído. Avalie o atendimento."); break;
            case 'transferir':
                $dest=!empty($b['novo_tecnico_id'])?id($b['novo_tecnico_id']):null; $teamName=text($b['equipe'] ?? null,'Equipe',80,false); $reason=text($b['motivo_transferencia'] ?? null,'Motivo');
                if($dest===$c['usuario_id']) fail(400,'O solicitante não pode ser o técnico responsável pelo próprio chamado.');
                if(!$dest && !$teamName) fail(400,'Informe o técnico ou a equipe de destino.'); technician($dest); $status=$dest?'andamento':'aberto';
                query('UPDATE chamados SET atendente_id=?,equipe=?,status=? WHERE id=?',[$dest,$teamName ?: null,$status,$cid]); audit($c,$actor,'transferencia',$status,$dest,$reason);
                notify($dest,$cid,'atribuido',"Chamado #$cid transferido para você."); notify($c['usuario_id'],$cid,'transferido',"Atendimento do chamado #$cid atualizado."); break;
            case 'escalonar':
                $reason=text($b['motivo_escalonamento'] ?? null,'Motivo');
                if($c['urgencia']!=='alta') {
                    [$hr,$hs]=sla('alta');
                    // Escalation can shorten an existing deadline but never extend it.
                    query("UPDATE chamados SET urgencia='alta',
                        sla_primeira_resposta_em=IF(primeira_resposta_em IS NULL,LEAST(COALESCE(sla_primeira_resposta_em,'9999-12-31'),DATE_ADD(COALESCE(sla_pausado_em,NOW()),INTERVAL ? HOUR)),sla_primeira_resposta_em),
                        sla_resolucao_em=LEAST(COALESCE(sla_resolucao_em,'9999-12-31'),DATE_ADD(COALESCE(sla_pausado_em,NOW()),INTERVAL ? HOUR)) WHERE id=?",[$hr,$hs,$cid]);
                }
                audit($c,$actor,'escalonamento',$c['status'],$c['atendente_id'],$reason); break;
            case 'pausar_sla':
                if($user['perfil']!=='admin') fail(403,'Somente administradores podem pausar SLA.');
                if(!$c['sla_pausado_em']) query('UPDATE chamados SET sla_pausado_em=NOW() WHERE id=?',[$cid]);
                else query('UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(sla_primeira_resposta_em,INTERVAL TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()) SECOND),sla_resolucao_em=DATE_ADD(sla_resolucao_em,INTERVAL TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()) SECOND),sla_pausado_segundos=sla_pausado_segundos+TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()),sla_pausado_em=NULL WHERE id=?',[$cid]);
                audit($c,$actor,'pausa_retomada_sla'); break;
            default: fail(400,'Ação desconhecida.');
        }
    });
}
function updateTicket(int $cid,array $b,array $user): void {
    transaction(function() use($cid,$b,$user) {
        $c=ticket($cid,$user,true);
        $subject=text($b['assunto'] ?? $c['assunto'],'Assunto',150); $description=text($b['descricao'] ?? $c['descricao'],'Descrição',10000);
        $sector=choice($b['setor'] ?? $c['setor'],SETORES,'Setor'); $category=choice($b['categoria'] ?? $c['categoria'],CATEGORIAS,'Categoria'); $priority=choice($b['urgencia'] ?? $c['urgencia'],PRIORIDADES,'Prioridade'); $status=choice($b['status'] ?? $c['status'],STATUS,'Status');
        $author=id($b['usuario_id'] ?? $c['usuario_id']); $tech=array_key_exists('atendente_id',$b)?(!empty($b['atendente_id'])?id($b['atendente_id']):null):$c['atendente_id']; if($status==='aberto') $tech=null;
        if($tech===$author) fail(400,'O solicitante não pode ser o técnico responsável pelo próprio chamado.');
        if($status==='andamento' && !$tech) fail(400,'Chamado em andamento precisa de técnico.'); technician($tech);
        if($c['agendado'] && ($status!=='aberto' || $tech)) fail(409,'Cancele o agendamento antes de iniciar o atendimento.');
        if(!first('SELECT id FROM usuarios WHERE id=? AND ativo=1',[$author])) fail(400,'Solicitante inválido.');
        query("UPDATE chamados SET usuario_id=?,assunto=?,descricao=?,setor=?,categoria=?,urgencia=?,status=?,atendente_id=?,resolvido_em=IF(?='resolvido',COALESCE(resolvido_em,NOW()),NULL) WHERE id=?",[$author,$subject,$description,$sector,$category,$priority,$status,$tech,$status,$cid]);
        [$hr,$hs]=sla($priority);
        if($c['agendado']) query('UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(agendado_para,INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(agendado_para,INTERVAL ? HOUR) WHERE id=?',[$hr,$hs,$cid]);
        if($c['status']==='resolvido' && $status!=='resolvido') {
            query('UPDATE chamados SET reaberturas=reaberturas+1,primeira_resposta_em=NULL,sla_pausado_em=NULL,sla_pausado_segundos=0,sla_primeira_resposta_em=DATE_ADD(NOW(),INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(NOW(),INTERVAL ? HOUR) WHERE id=?',[$hr,$hs,$cid]); notify($author,$cid,'reaberto',"Chamado #$cid reaberto.");
        }
        if($tech!==$c['atendente_id']) notify($tech,$cid,'atribuido',"Chamado #$cid atribuído a você."); audit($c,$user['id'],'edicao_admin',$status,$tech);
    });
}
function ticketRoutes(string $path,string $method,array $b,array $user): void {
    if($path==='/chamados/avaliacoes-pendentes' && $method==='GET') {
        allow($user,'usuario');
        $where=" WHERE c.usuario_id=? AND c.status='resolvido' AND NOT EXISTS (SELECT 1 FROM avaliacoes a WHERE a.chamado_id=c.id)";
        $total=first('SELECT COUNT(*) total FROM chamados c'.$where,[$user['id']]);
        $offset=(min(id($_GET['pagina'] ?? 1),100000)-1)*30;
        $items=rows('SELECT c.id,c.assunto,c.resolvido_em,t.nome atendente FROM chamados c LEFT JOIN usuarios t ON t.id=c.atendente_id'.$where." ORDER BY c.resolvido_em DESC,c.id DESC LIMIT 30 OFFSET $offset",[$user['id']]);
        jsonResponse(['items'=>$items,'total'=>(int)$total['total']]);
    }
    if($path==='/chamados') {
        if($method==='GET') {
            $where=[];$params=[];
            if($user['perfil']==='usuario') {$where[]='c.usuario_id=?';$params[]=$user['id'];}
            foreach(['status','setor','urgencia','categoria'] as $key) if(!empty($_GET[$key])) {$where[]="c.$key=?";$params[]=text($_GET[$key],$key,80);}
            if(($_GET['meus'] ?? '')==='1') {$where[]='c.atendente_id=?';$params[]=$user['id'];}
            if(($_GET['agendados'] ?? '')==='1') $where[]='c.agendado_para>NOW()';
            if(($_GET['agendados'] ?? '')==='0') $where[]='(c.agendado_para IS NULL OR c.agendado_para<=NOW())';
            if(!empty($_GET['q'])) {$where[]='(c.assunto LIKE ? OR c.descricao LIKE ?)';$q='%'.text($_GET['q'],'Busca',150).'%';array_push($params,$q,$q);}
            $view=$_GET['visao'] ?? '';
            $order='c.criado_em DESC,c.id DESC';
            if($view!=='') {
                allow($user,'atendente','admin');
                $available="(c.agendado_para IS NULL OR c.agendado_para<=NOW())";
                $unassigned="c.status='aberto' AND c.atendente_id IS NULL AND $available";
                switch($view) {
                    case 'fila':
                        $where[]=$unassigned;
                        $order="FIELD(c.urgencia,'alta','media','baixa'),c.criado_em,c.id";
                        break;
                    case 'sla':
                        $assigned="c.status='andamento'";
                        if($user['perfil']!=='admin') {
                            $assigned.=' AND c.atendente_id=?';
                            $params[]=$user['id'];
                        }
                        $where[]="(($unassigned) OR ($assigned))";
                        $where[]="c.sla_pausado_em IS NULL AND ((c.primeira_resposta_em IS NULL AND c.sla_primeira_resposta_em<=DATE_ADD(NOW(),INTERVAL 4 HOUR)) OR c.sla_resolucao_em<=DATE_ADD(NOW(),INTERVAL 4 HOUR))";
                        $order="FIELD(c.urgencia,'alta','media','baixa'),c.criado_em,c.id";
                        break;
                    case 'meus':
                    case 'concluidos':
                        $where[]='c.atendente_id=? AND c.status=?';
                        array_push($params,$user['id'],$view==='meus'?'andamento':'resolvido');
                        if($view==='concluidos') $order='c.resolvido_em DESC,c.id DESC';
                        break;
                    case 'agendados':
                        $where[]='c.agendado_para>NOW()';
                        $order='c.agendado_para,c.id';
                        break;
                    default: fail(400,'Visão de chamados inválida.');
                }
            }
            $filter=$where?' WHERE '.implode(' AND ',$where):'';
            if(isset($_GET['pagina'])) {
                $offset=(min(id($_GET['pagina']),100000)-1)*30;
                $total=first('SELECT COUNT(*) total FROM chamados c'.$filter,$params);
                jsonResponse(['items'=>rows(TICKET_SELECT.$filter." ORDER BY $order LIMIT 30 OFFSET $offset",$params),'total'=>(int)$total['total']]);
            }
            jsonResponse(rows(TICKET_SELECT.$filter." ORDER BY $order LIMIT 500",$params));
        }
        if($method==='POST') jsonResponse(['id'=>transaction(fn()=>createTicket((object)$b,$user))],201);
    }
    if($path==='/chamados/lote' && $method==='POST') {
        $items=$b['chamados'] ?? null;
        if(!is_array($items) || count($items)<1 || count($items)>20) fail(400,'Envie de 1 a 20 chamados por vez.');
        $ids=transaction(function() use($items,$user) {
            $ids=[];
            foreach($items as $index=>$item) {try {$ids[]=createTicket($item,$user);} catch(HttpError $error) {throw new HttpError($error->status,'Chamado '.($index+1).': '.$error->getMessage());}}
            return $ids;
        }); jsonResponse(['ids'=>$ids,'total'=>count($ids)],201);
    }
    if(preg_match('#^/chamados/([^/]+)(/acoes)?$#D',$path,$match)) {
        $cid=id($match[1]);
        if(!empty($match[2])) {if($method==='POST') {ticketAction($cid,$b,$user);jsonResponse(['mensagem'=>'Chamado atualizado.']);}return;}
        if($method==='GET') {
            ticket($cid,$user); $c=first(TICKET_SELECT.' WHERE c.id=?',[$cid]);
            $c['respostas']=rows('SELECT r.*,u.nome,u.perfil FROM respostas r JOIN usuarios u ON u.id=r.usuario_id WHERE chamado_id=? ORDER BY r.criado_em,r.id',[$cid]);
            $c['auditoria']=rows('SELECT a.*,u.nome ator FROM auditoria_chamados a LEFT JOIN usuarios u ON u.id=a.ator_id WHERE chamado_id=? ORDER BY a.id DESC LIMIT 100',[$cid]);
            $c['avaliacao']=first('SELECT * FROM avaliacoes WHERE chamado_id=?',[$cid]);jsonResponse($c);
        }
        if($method==='PUT') {allow($user,'admin');updateTicket($cid,$b,$user);jsonResponse(['mensagem'=>'Chamado atualizado.']);}
        if($method==='DELETE') {allow($user,'admin');transaction(function() use($cid,$user) {ticket($cid,$user,true);deleteTicket($cid);adminAudit($user['id'],'chamado_excluido',"Chamado #$cid excluído.");});jsonResponse(null,204);}
    }
}
