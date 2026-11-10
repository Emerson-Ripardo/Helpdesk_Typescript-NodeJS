<?php
declare(strict_types=1);
namespace Helpdesk;
function releaseAssignments(int $uid): void {
    query("UPDATE chamados SET status='aberto',atendente_id=NULL WHERE atendente_id=? AND status='andamento'",[$uid]);
    query("UPDATE demandas_fixas SET status='aberta',atendente_id=NULL,assumida_em=NULL WHERE atendente_id=? AND status='andamento'",[$uid]);
}

function saveUser(?int $uid,array $b,array $actor): int {
    $name=text($b['nome'] ?? null,'Nome',120);$email=mb_strtolower(text($b['email'] ?? null,'E-mail',160));
    if(!filter_var($email,FILTER_VALIDATE_EMAIL)) fail(400,'E-mail inválido.');
    $role=choice($b['perfil'] ?? null,['usuario','atendente','admin'],'Perfil');$sector=!empty($b['setor'])?choice($b['setor'],SETORES,'Setor'):null;
    if(array_key_exists('ativo',$b) && !in_array($b['ativo'],[0,1,true,false],true)) fail(400,'Ativo deve ser 0 ou 1.');
    $active=isset($b['ativo']) && ($b['ativo']===false || $b['ativo']===0)?0:1;
    if($uid===$actor['id'] && (!$active || $role!=='admin')) fail(400,'Você não pode desativar ou remover seu próprio perfil de administrador.');
    $password=$b['senha'] ?? '';
    if(!is_string($password)) fail(400,'Senha inválida.');
    if((!$uid || $password!=='') && (mb_strlen($password)<8 || strlen($password)>72)) fail(400,'A senha deve ter ao menos 8 caracteres e no máximo 72 bytes.');
    $hash=$password!==''?password_hash($password,PASSWORD_BCRYPT,['cost'=>12]):null;
    $creating=$uid===null;
    return transaction(function() use($uid,$name,$email,$role,$sector,$active,$hash,$actor,$creating) {
        if($uid) {
            $previous=first('SELECT perfil,ativo FROM usuarios WHERE id=? FOR UPDATE',[$uid]);
            if(!$previous) fail(404,'Usuário não encontrado.');
            query('UPDATE usuarios SET nome=?,email=?,perfil=?,setor=?,ativo=? WHERE id=?',[$name,$email,$role,$sector,$active,$uid]);
            if($hash) query('UPDATE usuarios SET senha_hash=? WHERE id=?',[$hash,$uid]);
            if($hash || !$active || $role!==$previous['perfil']) query('DELETE FROM sessoes WHERE usuario_id=?',[$uid]);
            if(!$active || ($role==='usuario' && $previous['perfil']!=='usuario')) releaseAssignments($uid);
        } else {query('INSERT INTO usuarios (nome,email,senha_hash,perfil,setor,ativo) VALUES (?,?,?,?,?,?)',[$name,$email,$hash,$role,$sector,$active]);$uid=(int)db()->lastInsertId();}
        adminAudit($actor['id'],$creating?'usuario_criado':'usuario_atualizado',"Usuário #$uid: $name.");return $uid;
    });
}
function userRoutes(string $path,string $method,array $b,array $user): void {
    if(!str_starts_with($path,'/usuarios')) return;
    if($path==='/usuarios/tecnicos' && $method==='GET') {allow($user,'atendente','admin');jsonResponse(rows("SELECT id,nome,setor FROM usuarios WHERE ativo=1 AND perfil IN ('admin','atendente') ORDER BY nome"));}
    allow($user,'admin');
    if($path==='/usuarios') {
        if($method==='GET') jsonResponse(rows('SELECT id,nome,email,perfil,setor,ativo,pontos FROM usuarios ORDER BY nome'));
        if($method==='POST') jsonResponse(['id'=>saveUser(null,$b,$user)],201);
    }
    if(preg_match('#^/usuarios/([^/]+)$#D',$path,$match)) {
        $uid=id($match[1]);
        if($method==='PUT') jsonResponse(['id'=>saveUser($uid,$b,$user)]);
        if($method==='DELETE') {
            if($uid===$user['id']) fail(400,'Você não pode desativar a própria conta.');
            transaction(function() use($uid,$user) {
                if(!first('SELECT id FROM usuarios WHERE id=? FOR UPDATE',[$uid])) fail(404,'Usuário não encontrado.');
                query('UPDATE usuarios SET ativo=0 WHERE id=?',[$uid]);
                query('DELETE FROM sessoes WHERE usuario_id=?',[$uid]);
                releaseAssignments($uid);
                adminAudit($user['id'],'usuario_desativado',"Usuário #$uid desativado; histórico preservado.");
            });jsonResponse(null,204);
        }
    }
}
