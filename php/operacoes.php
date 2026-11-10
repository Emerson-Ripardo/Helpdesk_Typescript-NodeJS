<?php
declare(strict_types=1);
namespace Helpdesk;
function group(array $items,string $key): object {
    $result=[];foreach($items as $item) {$name=$item[$key] ?? 'Sem técnico';$result[$name]=($result[$name] ?? 0)+1;}return (object)$result;
}
const NOTIFICATION_RECIPIENT = 'notificacoes n JOIN usuarios u ON u.id=n.usuario_id
    LEFT JOIN chamados c ON c.id=n.chamado_id';
const NOTIFICATION_FILTER = 'n.usuario_id=? AND '.NOTIFICATION_SECTOR_SCOPE;
function operationsRoutes(string $path,string $method,array $b,array $user): void {
    if($path==='/notificacoes' && $method==='GET') {
        if(getenv('SLA_WORKER_ENABLED')!=='1') checkSla();
        jsonResponse(rows('SELECT n.* FROM '.NOTIFICATION_RECIPIENT.' WHERE '.NOTIFICATION_FILTER.' ORDER BY n.id DESC LIMIT 200',[$user['id']]));
    }
    if($path==='/notificacoes/ler' && $method==='POST') {
        query('UPDATE '.NOTIFICATION_RECIPIENT.' SET n.lida_em=COALESCE(n.lida_em,NOW()) WHERE '.NOTIFICATION_FILTER,[$user['id']]);
        jsonResponse(null,204);
    }
    if(preg_match('#^/notificacoes/([^/]+)/ler$#D',$path,$match) && $method==='POST') {
        // A second acknowledgement is also successful, as in the previous API.
        $params=[$user['id'],id($match[1])];
        $filter=NOTIFICATION_FILTER.' AND n.id=?';
        if(!first('SELECT n.id FROM '.NOTIFICATION_RECIPIENT.' WHERE '.$filter,$params)) fail(404,'Notificação não encontrada.');
        query('UPDATE '.NOTIFICATION_RECIPIENT.' SET n.lida_em=COALESCE(n.lida_em,NOW()) WHERE '.$filter,$params);
        jsonResponse(null,204);
    }
    if($path==='/painel' && $method==='GET') {
        $where=$user['perfil']==='usuario'?' WHERE usuario_id=?':'';$params=$user['perfil']==='usuario'?[$user['id']]:[];
        $tickets=rows("SELECT status,COUNT(*) total FROM chamados$where GROUP BY status",$params);
        $sla=first('SELECT COUNT(*) total FROM chamados'.($where?$where.' AND':' WHERE')." status<>'resolvido' AND sla_pausado_em IS NULL AND ((primeira_resposta_em IS NULL AND sla_primeira_resposta_em<NOW()) OR sla_resolucao_em<NOW())",$params);
        $demands=$user['perfil']==='usuario'?['total'=>0]:first("SELECT COUNT(*) total FROM demandas_fixas WHERE status='aberta'".($user['perfil']==='admin'?'':' AND setor=?'),$user['perfil']==='admin'?[]:[$user['setor']]);
        jsonResponse(['chamados'=>$tickets,'atrasados'=>$sla['total'],'demandas_abertas'=>$demands['total'],'pontos'=>$user['pontos']]);
    }
    if($path==='/ranking' && $method==='GET') {
        allow($user,'atendente','admin');
        if(($_GET['ver'] ?? '')==='setores') {
            $counts=rows("SELECT setor,COUNT(*) chamados FROM chamados WHERE status='resolvido' AND resolvido_em>=DATE_FORMAT(NOW(),'%Y-%m-01') GROUP BY setor");
            $credits=rows("SELECT c.setor,u.nome,SUM(p.pontos) pts FROM pontos_historico p JOIN chamados c ON c.id=p.chamado_id JOIN usuarios u ON u.id=p.usuario_id WHERE p.criado_em>=DATE_FORMAT(NOW(),'%Y-%m-01') GROUP BY c.setor,u.id,u.nome ORDER BY pts DESC");
            $result=[];
            foreach(SETORES as $name) {$techs=array_values(array_filter($credits,fn($c)=>$c['setor']===$name));$count=array_values(array_filter($counts,fn($c)=>$c['setor']===$name));$result[]=['nome'=>$name,'chamados'=>$count[0]['chamados'] ?? 0,'pts'=>array_sum(array_column($techs,'pts')),'tecnicos'=>$techs];}
            usort($result,fn($a,$b)=>($b['pts']<=>$a['pts']) ?: ($b['chamados']<=>$a['chamados']));jsonResponse($result);
        }
        jsonResponse(rows("SELECT u.id,u.nome,COALESCE(SUM(p.pontos),0) pts FROM usuarios u LEFT JOIN pontos_historico p ON p.usuario_id=u.id AND p.criado_em>=DATE_FORMAT(NOW(),'%Y-%m-01') WHERE u.perfil='atendente' AND u.ativo=1 GROUP BY u.id,u.nome ORDER BY pts DESC,u.nome LIMIT 10"));
    }
    if($path==='/relatorios' && $method==='GET') {
        allow($user,'admin');$start=$_GET['inicio'] ?? date('Y-m-01');$end=$_GET['fim'] ?? date('Y-m-d');
        foreach([$start,$end] as $value) {if(!is_string($value) || !preg_match('/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/D',$value) || !($date=\DateTimeImmutable::createFromFormat('!Y-m-d',$value)) || $date->format('Y-m-d')!==$value) fail(400,'Informe um período válido (AAAA-MM-DD).');}
        if($start>$end) fail(400,'Informe um período válido (AAAA-MM-DD).');
        $mode=choice($_GET['criterio'] ?? 'abertura',['abertura','conclusao'],'Critério do relatório');
        $dateColumn=$mode==='conclusao'?'c.resolvido_em':'c.criado_em';
        $tickets=rows("SELECT c.id,c.criado_em,c.resolvido_em,c.setor,c.categoria,c.urgencia,c.status,c.reaberturas,c.sla_resolucao_em,u.nome solicitante,t.nome tecnico,TIMESTAMPDIFF(MINUTE,c.criado_em,c.primeira_resposta_em) minutos_primeira_resposta
            FROM chamados c JOIN usuarios u ON u.id=c.usuario_id LEFT JOIN usuarios t ON t.id=c.atendente_id
            WHERE $dateColumn>=? AND $dateColumn<DATE_ADD(?,INTERVAL 1 DAY) ORDER BY $dateColumn DESC,c.id DESC",[$start,$end]);
        if(($_GET['formato'] ?? '')==='csv') {header('Content-Disposition: attachment; filename="chamados.csv"');header('Content-Type: text/csv; charset=utf-8');echo csv($tickets);exit;}
        $ratings=rows("SELECT u.nome,ROUND(AVG(a.nota),2) media,COUNT(*) avaliacoes FROM avaliacoes a LEFT JOIN usuarios u ON u.id=a.tecnico_id WHERE a.status='ativa' GROUP BY u.id,u.nome");
        $reviews=rows("SELECT r.*,a.chamado_id,a.nota,u.nome solicitante FROM avaliacao_revisoes r JOIN avaliacoes a ON a.id=r.avaliacao_id JOIN usuarios u ON u.id=r.solicitado_por WHERE r.status='pendente' ORDER BY r.id");
        $history=rows('SELECT a.*,u.nome ator FROM auditoria_admin a LEFT JOIN usuarios u ON u.id=a.ator_id ORDER BY a.id DESC LIMIT 100');
        $resolved=array_values(array_filter($tickets,fn($c)=>$c['status']==='resolvido'));$onTime=count(array_filter($resolved,fn($c)=>$c['resolvido_em'] && $c['sla_resolucao_em'] && $c['resolvido_em']<=$c['sla_resolucao_em']));
        $responseTimes=array_filter(array_column($tickets,'minutos_primeira_resposta'),fn($minutes)=>$minutes!==null);
        $averageResponse=$responseTimes?(int)round(array_sum($responseTimes)/count($responseTimes)):null;
        jsonResponse(['inicio'=>$start,'fim'=>$end,'criterio'=>$mode,'chamados'=>$tickets,'avaliacoes'=>$ratings,'revisoes'=>$reviews,'auditoria'=>$history,'resolucao_no_prazo'=>$resolved?(int)round($onTime/count($resolved)*100):0,'media_primeira_resposta_minutos'=>$averageResponse,'reaberturas'=>array_sum(array_column($tickets,'reaberturas')),'categorias'=>group($tickets,'categoria'),'tecnicos'=>group($tickets,'tecnico')]);
    }
    if(preg_match('#^/avaliacoes/revisoes/([^/]+)$#D',$path,$match) && $method==='POST') {
        allow($user,'admin');$rid=id($match[1]);$decision=choice($b['decision'] ?? null,['aceita','recusada'],'Decisão');
        transaction(function() use($rid,$decision,$user) {
            $r=first("SELECT r.*,a.chamado_id FROM avaliacao_revisoes r JOIN avaliacoes a ON a.id=r.avaliacao_id WHERE r.id=? AND r.status='pendente' FOR UPDATE",[$rid]);
            if(!$r) fail(404,'Revisão pendente não encontrada.');
            query('UPDATE avaliacao_revisoes SET status=?,revisado_por=?,revisado_em=NOW() WHERE id=?',[$decision,$user['id'],$rid]);
            if($decision==='aceita') query("UPDATE avaliacoes SET status='removida' WHERE id=?",[$r['avaliacao_id']]);
            adminAudit($user['id'],'revisao_avaliacao_'.$decision,"Revisão #$rid $decision.");$c=first('SELECT * FROM chamados WHERE id=?',[$r['chamado_id']]);if($c) audit($c,$user['id'],'revisao_avaliacao_'.$decision);
        });jsonResponse(['mensagem'=>'Revisão atualizada.']);
    }
}
