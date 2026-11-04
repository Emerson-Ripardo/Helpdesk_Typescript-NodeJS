<?php
declare(strict_types=1);
namespace Helpdesk;
function demandRoutes(string $path,string $method,array $b,array $user): void {
    if(!str_starts_with($path,'/demandas')) return;
    allow($user,'atendente','admin');
    if($path==='/demandas' && $method==='GET') {
        $where=[];$params=[];$sector=$user['perfil']==='admin'?(!empty($_GET['setor'])?choice($_GET['setor'],SETORES,'Setor'):null):$user['setor'];
        if($sector) {$where[]='d.setor=?';$params[]=$sector;} elseif($user['perfil']!=='admin') jsonResponse([]);
        if(!empty($_GET['status'])) {$where[]='d.status=?';$params[]=choice($_GET['status'],['aberta','andamento','resolvida'],'Status');}
        if(!empty($_GET['q'])) {$where[]='(d.titulo LIKE ? OR d.descricao LIKE ?)';$q='%'.text($_GET['q'],'Busca',150).'%';array_push($params,$q,$q);}
        jsonResponse(rows('SELECT d.*,u.nome publicador,t.nome atendente FROM demandas_fixas d LEFT JOIN usuarios u ON u.id=d.publicada_por LEFT JOIN usuarios t ON t.id=d.atendente_id'.($where?' WHERE '.implode(' AND ',$where):'').' ORDER BY d.id DESC LIMIT 500',$params));
    }
    if($path==='/demandas' && $method==='POST') {
        $sector=$user['perfil']==='admin'?choice($b['setor'] ?? null,SETORES,'Setor'):$user['setor'];
        if(!$sector) fail(400,'Solicite ao administrador o cadastro do setor no seu perfil.');
        query('INSERT INTO demandas_fixas (setor,titulo,descricao,publicada_por) VALUES (?,?,?,?)',[$sector,text($b['titulo'] ?? null,'Título',150),text($b['descricao'] ?? null,'Descrição'),$user['id']]);jsonResponse(['id'=>(int)db()->lastInsertId()],201);
    }
    if(preg_match('#^/demandas/([^/]+)/acoes$#D',$path,$match) && $method==='POST') {
        $did=id($match[1]);$action=choice($b['acao'] ?? null,['assumir','concluir'],'Ação');
        transaction(function() use($did,$action,$user) {
            $d=first('SELECT * FROM demandas_fixas WHERE id=? FOR UPDATE',[$did]);
            if(!$d || ($user['perfil']!=='admin' && $d['setor']!==$user['setor'])) fail(404,'Demanda não encontrada.');
            if($action==='assumir') {
                if($d['status']!=='aberta' || $d['atendente_id']) fail(409,'Demanda já assumida.');
                query("UPDATE demandas_fixas SET atendente_id=?,status='andamento',assumida_em=NOW() WHERE id=?",[$user['id'],$did]);
            } else {
                if($d['status']!=='andamento' || $d['atendente_id']!==$user['id']) fail(403,'Somente quem assumiu pode concluir.');
                query("UPDATE demandas_fixas SET status='resolvida',resolvida_em=NOW() WHERE id=?",[$did]);
            }
        });jsonResponse(['mensagem'=>'Demanda atualizada. Nenhum ponto foi creditado.']);
    }
}
