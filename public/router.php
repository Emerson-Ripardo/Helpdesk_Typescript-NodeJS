<?php
declare(strict_types=1);
namespace Helpdesk;
require_once __DIR__.'/../php/bootstrap.php';
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'");
try {
    $path=parse_url($_SERVER['REQUEST_URI'] ?? '/',PHP_URL_PATH) ?: '/';
    $path=rtrim($path,'/') ?: '/';$method=$_SERVER['REQUEST_METHOD'] ?? 'GET';
    if($path==='/banco' || $path==='/api' || str_starts_with($path,'/api/')) {
        header('Cache-Control: no-store');
        $body=[];
        if(!in_array($method,['GET','HEAD'],true)) {
            if((int)($_SERVER['CONTENT_LENGTH'] ?? 0)>262144) fail(413,'Requisição muito grande.');
            $raw=file_get_contents('php://input',false,null,0,262145);
            if(strlen($raw)>262144) fail(413,'Requisição muito grande.');
            if($raw!=='') {
                try {$decoded=json_decode($raw,false,512,JSON_THROW_ON_ERROR);} catch(\JsonException) {fail(400,'JSON inválido.');}
                if(!($decoded instanceof \stdClass)) fail(400,'Envie um objeto JSON.');
                $body=get_object_vars($decoded);
            }
        }
        if(($path==='/banco' || $path==='/api/health') && $method==='GET') jsonResponse(['sucesso'=>true,'mensagem'=>'Banco conectado com sucesso!','banco'=>first('SELECT DATABASE() banco')['banco'],'backend'=>'PHP']);
        if($path==='/api' && $method==='GET') jsonResponse(['mensagem'=>'API do Helpdesk funcionando!','backend'=>'PHP']);
        require_once ROOT.'/php/auth.php';$route=substr($path,4);authRoutes($route,$method,$body);
        $user=authenticate();
        if($route==='/config' && $method==='GET') jsonResponse(['setores'=>SETORES,'categorias'=>CATEGORIAS,'prioridades'=>PRIORIDADES,'statuses'=>STATUS]);
        require_once ROOT.'/php/chamados.php';require_once ROOT.'/php/usuarios.php';require_once ROOT.'/php/demandas.php';require_once ROOT.'/php/operacoes.php';
        ticketRoutes($route,$method,$body,$user);userRoutes($route,$method,$body,$user);demandRoutes($route,$method,$body,$user);operationsRoutes($route,$method,$body,$user);
        fail(404,'Rota não encontrada.');
    }
    if(!in_array($method,['GET','HEAD'],true)) fail(404,'Página não encontrada.');
    // Serve only browser assets. Never expose .env, PHP sources, SQL or backups.
    $decoded=rawurldecode($path);
    if(str_contains($decoded,"\0") || str_contains($decoded,'\\') || preg_match('#(^|/)\.{1,2}(/|$)#',$decoded)) fail(404,'Página não encontrada.');
    $file=null;
    $types=['css'=>'text/css','js'=>'text/javascript','png'=>'image/png','jpg'=>'image/jpeg','jpeg'=>'image/jpeg','svg'=>'image/svg+xml','ico'=>'image/x-icon','webp'=>'image/webp','woff'=>'font/woff','woff2'=>'font/woff2','avif'=>'image/avif'];
    if(isset($types[strtolower(pathinfo($decoded,PATHINFO_EXTENSION))])) {
        foreach([ROOT.'/dist-web',ROOT.'/public'] as $base) {
            $candidate=realpath($base.$decoded);$basePath=realpath($base);
            if($candidate && $basePath && str_starts_with($candidate,$basePath.DIRECTORY_SEPARATOR) && is_file($candidate)) {$file=$candidate;break;}
        }
    }
    if($file) {header('Content-Type: '.$types[strtolower(pathinfo($file,PATHINFO_EXTENSION))]);if($method!=='HEAD') readfile($file);exit;}
    if($path==='/' || $path==='/index.html') {
        $index=ROOT.'/dist-web/index.html';
        if(!is_file($index)) {http_response_code(503);header('Content-Type: text/plain; charset=utf-8');echo 'Compile o React com npm run build antes de iniciar.';exit;}
        header('Content-Type: text/html; charset=utf-8');header('Cache-Control: no-store');if($method!=='HEAD') readfile($index);exit;
    }
    fail(404,'Página não encontrada.');
} catch(HttpError $error) {jsonResponse(['mensagem'=>$error->getMessage()],$error->status);}
catch(\PDOException $error) {
    $code=(int)($error->errorInfo[1] ?? 0);
    if($code===1062) jsonResponse(['mensagem'=>'Registro duplicado (verifique o e-mail).'],409);
    if($code===1452) jsonResponse(['mensagem'=>'Registro relacionado não encontrado.'],400);
    error_log('Helpdesk database error: '.$error->getMessage());jsonResponse(['mensagem'=>'Erro interno. Verifique o banco e execute npm run db:setup.'],500);
} catch(\Throwable $error) {error_log('Helpdesk: '.$error->getMessage());jsonResponse(['mensagem'=>'Erro interno do servidor.'],500);}
