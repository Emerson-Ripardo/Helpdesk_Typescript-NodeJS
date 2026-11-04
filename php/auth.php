<?php
declare(strict_types=1);
namespace Helpdesk;
function authRoutes(string $path,string $method,array $b): void {
    if($path==='/auth/login' && $method==='POST') {
        $email=mb_strtolower(text($b['email'] ?? null,'E-mail',160)); $password=$b['senha'] ?? null;
        if(!is_string($password) || $password==='' || strlen($password)>72) fail(400,'Senha inválida (máximo 72 bytes).');
        // Lock a per-IP file across requests; PHP workers do not share process memory.
        $directory=ROOT.'/storage/login'; if(!is_dir($directory) && !mkdir($directory,0700,true) && !is_dir($directory)) throw new \RuntimeException('Falha ao preparar controle de login.');
        $file=fopen($directory.'/'.hash('sha256',$_SERVER['REMOTE_ADDR'] ?? 'local').'.json','c+');
        if(!$file || !flock($file,LOCK_EX)) throw new \RuntimeException('Falha no controle de login.');
        try {
            $attempt=json_decode(stream_get_contents($file),true) ?: ['count'=>0,'until'=>0];
            if($attempt['until']<=time()) $attempt=['count'=>0,'until'=>time()+900];
            if($attempt['count']>=20) fail(429,'Muitas tentativas. Aguarde 15 minutos.');
            $user=first('SELECT * FROM usuarios WHERE email=? AND ativo=1',[$email]);
            $valid=$user && password_verify($password,$user['senha_hash']);
            if(!$valid) $attempt['count']++; else $attempt=['count'=>0,'until'=>0];
            rewind($file); ftruncate($file,0); fwrite($file,json_encode($attempt)); fflush($file);
            if(!$valid) fail(401,'E-mail ou senha incorretos.');
        } finally {flock($file,LOCK_UN);fclose($file);}
        $token=bin2hex(random_bytes(32)); $hours=min(168,max(1,(int)(getenv('SESSION_HOURS') ?: 8)));
        query('DELETE FROM sessoes WHERE expira_em<NOW()');
        query('INSERT INTO sessoes (token_hash,usuario_id,expira_em) VALUES (?,?,DATE_ADD(NOW(),INTERVAL ? HOUR))',[hash('sha256',$token),$user['id'],$hours]);
        unset($user['senha_hash']); jsonResponse(['token'=>$token,'usuario'=>$user]);
    }
    if($path==='/auth/me' && $method==='GET') jsonResponse(authenticate());
    if($path==='/auth/logout' && $method==='POST') {authenticate();query('DELETE FROM sessoes WHERE token_hash=?',[$GLOBALS['tokenHash']]);jsonResponse(null,204);}
}
