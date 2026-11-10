<?php
declare(strict_types=1);
namespace Helpdesk;

date_default_timezone_set('America/Sao_Paulo');
ini_set('display_errors', '0');
const ROOT = __DIR__ . '/..';
foreach (is_file(ROOT.'/.env') ? file(ROOT.'/.env', FILE_IGNORE_NEW_LINES) : [] as $line) {
    if (!preg_match('/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/', $line, $match) || getenv($match[1]) !== false) continue;
    $value = trim($match[2]);
    if (strlen($value)>1 && in_array($value[0], ['"', "'"], true) && substr($value,-1)===$value[0]) $value=substr($value,1,-1);
    else $value=preg_replace('/\s+#.*$/','',$value);
    putenv($match[1].'='.$value);
}
const SETORES = ['Suporte de T.I','Suporte de T.E','Desenvolvimento','Comunicação','Manutenção/Eletrônica','Fotografia','Gestão de Ativos','Monitoria de Laboratório','Edição','Landing Page'];
const CATEGORIAS = ['Sem categoria','Acesso e senha','Hardware','Rede','Software'];
const PRIORIDADES = ['baixa','media','alta'];
const STATUS = ['aberto','andamento','resolvido'];
class HttpError extends \RuntimeException {
    public function __construct(public int $status, string $message) { parent::__construct($message); }
}
function fail(int $status, string $message): never { throw new HttpError($status,$message); }
function db(bool $selectDatabase=true): \PDO {
    static $connection;
    if ($selectDatabase && $connection) return $connection;
    $name=getenv('DB_NAME') ?: 'helpdesk';
    if (!preg_match('/^[a-zA-Z0-9_]+$/D',$name)) throw new \RuntimeException('DB_NAME inválido.');
    $pdo=new \PDO('mysql:host='.(getenv('DB_HOST') ?: '127.0.0.1').';port='.(getenv('DB_PORT') ?: '3306').($selectDatabase?';dbname='.$name:'').';charset=utf8mb4',getenv('DB_USER') ?: 'root',getenv('DB_PASSWORD') ?: '',[\PDO::ATTR_ERRMODE=>\PDO::ERRMODE_EXCEPTION,\PDO::ATTR_DEFAULT_FETCH_MODE=>\PDO::FETCH_ASSOC,\PDO::ATTR_EMULATE_PREPARES=>false,\PDO::ATTR_STRINGIFY_FETCHES=>false]);
    $pdo->exec("SET time_zone='-03:00'");
    if($selectDatabase) $connection=$pdo;
    return $pdo;
}
function query(string $sql, array $params=[]): \PDOStatement { $stmt=db()->prepare($sql); $stmt->execute($params); return $stmt; }
function rows(string $sql,array $params=[]): array { return query($sql,$params)->fetchAll(); }
function first(string $sql,array $params=[]): ?array { return query($sql,$params)->fetch() ?: null; }
function transaction(callable $work): mixed {
    $pdo=db(); $pdo->beginTransaction();
    try { $result=$work(); $pdo->commit(); return $result; }
    catch(\Throwable $error) { if($pdo->inTransaction()) $pdo->rollBack(); throw $error; }
}
function text(mixed $value,string $field,int $max=4000,bool $required=true): string {
    if($value===null && !$required) return '';
    if(!is_string($value)) fail(400,"$field inválido.");
    $value=trim($value);
    if(($required && $value==='') || mb_strlen($value,'UTF-8')>$max) fail(400,"$field: preencha até $max caracteres.");
    return $value;
}
function choice(mixed $value,array $values,string $field): string {
    if(!is_string($value) || !in_array($value,$values,true)) fail(400,"$field inválido.");
    return $value;
}
function id(mixed $value): int {
    if((!is_int($value) && !is_string($value)) || !preg_match('/^[0-9]+$/D',(string)$value) || (float)$value>9007199254740991 || (int)$value<1) fail(400,'ID inválido.');
    return (int)$value;
}
function sla(string $priority): array { return ['alta'=>[4,24],'media'=>[8,48],'baixa'=>[16,120]][$priority]; }
function points(string $priority): int { return ['baixa'=>20,'media'=>30,'alta'=>50][$priority]; }
function scheduleDate(mixed $value): ?string {
    if($value===null || $value==='') return null;
    if(!is_string($value) || !preg_match('/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$/D',$value)) fail(400,'Informe uma data e horário válidos para o agendamento.');
    $date=\DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',$value,new \DateTimeZone('-03:00'));
    if(!$date || $date->format('Y-m-d\TH:i')!==$value || (int)substr($value,0,4)<1000) fail(400,'Data de agendamento inválida.');
    if($date->getTimestamp()<=time()) fail(400,'O agendamento deve ser em uma data e horário futuros (horário de Brasília).');
    return $date->format('Y-m-d H:i:s');
}
function jsonResponse(mixed $value=null,int $status=200): never {
    http_response_code($status);
    if($status!==204) { header('Content-Type: application/json; charset=utf-8'); echo json_encode($value,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE|JSON_THROW_ON_ERROR); }
    exit;
}
function allow(array $user,string ...$roles): void { if(!in_array($user['perfil'],$roles,true)) fail(403,'Você não tem permissão para esta ação.'); }
function authenticate(): array {
    $authorization=$_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if(!preg_match('/^Bearer ([a-f0-9]{64})$/iD',$authorization,$match)) fail(401,'Faça login para continuar.');
    $hash=hash('sha256',$match[1]);
    $user=first('SELECT u.id,u.nome,u.email,u.perfil,u.setor,u.ativo,u.pontos FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.token_hash=? AND s.expira_em>NOW() AND u.ativo=1',[$hash]);
    if(!$user) fail(401,'Sessão expirada. Faça login novamente.');
    $GLOBALS['tokenHash']=$hash;
    return $user;
}
const NOTIFICATION_SECTOR_SCOPE = "(u.perfil<>'atendente' OR u.setor=c.setor)";
function notify(?int $user,int $ticket,string $type,string $message): void {
    if(!$user) return;
    $insert=$type==='atrasado'?'INSERT IGNORE':'INSERT';
    query("$insert INTO notificacoes (usuario_id,chamado_id,tipo,mensagem)
        SELECT u.id,c.id,?,? FROM usuarios u JOIN chamados c ON c.id=?
        WHERE u.id=? AND ".NOTIFICATION_SECTOR_SCOPE,[$type,mb_substr($message,0,255),$ticket,$user]);
}
function notifyTeam(int $ticket,string $type,string $message,bool $adminsOnly=false): void {
    $roles=$adminsOnly?"'admin'":"'admin','atendente'";
    query("INSERT INTO notificacoes (usuario_id,chamado_id,tipo,mensagem)
        SELECT u.id,c.id,?,? FROM usuarios u JOIN chamados c ON c.id=?
        WHERE u.ativo=1 AND u.perfil IN ($roles) AND ".NOTIFICATION_SECTOR_SCOPE,[$type,mb_substr($message,0,255),$ticket]);
}
function audit(array $c,int $actor,string $action,?string $status=null,?int $tech=null,?string $details=null): void {
    query('INSERT INTO auditoria_chamados (chamado_id,ator_id,acao,status_anterior,status_novo,tecnico_anterior_id,tecnico_novo_id,detalhes) VALUES (?,?,?,?,?,?,?,?)',[$c['id'],$actor,$action,$c['status'],func_num_args()<4?$c['status']:$status,$c['atendente_id'],func_num_args()<5?$c['atendente_id']:$tech,$details]);
}
function adminAudit(int $actor,string $action,string $details): void { query('INSERT INTO auditoria_admin (ator_id,acao,detalhes) VALUES (?,?,?)',[$actor,$action,$details]); }
function checkSla(): int {
    $tickets=rows("SELECT * FROM chamados WHERE status<>'resolvido' AND sla_pausado_em IS NULL AND ((sla_primeira_resposta_em<NOW() AND primeira_resposta_em IS NULL) OR sla_resolucao_em<NOW())");
    $admins=array_column(rows("SELECT id FROM usuarios WHERE perfil='admin' AND ativo=1"),'id');
    foreach($tickets as $c) foreach(array_unique([$c['usuario_id'],$c['atendente_id'],...$admins]) as $dest) notify($dest,$c['id'],'atrasado',"Chamado atrasado: {$c['assunto']} (#{$c['id']}).");
    return count($tickets);
}
function csv(array $items): string {
    if(!$items) return "\xEF\xBB\xBFid\r\n";
    $cell=static function($value): string { $value=(string)($value ?? ''); if(preg_match('/^[=+@\-\t\r]/',$value)) $value="'".$value; return '"'.str_replace('"','""',$value).'"'; };
    $lines=[implode(';',array_map($cell,array_keys($items[0])))];
    foreach($items as $item) $lines[]=implode(';',array_map($cell,array_values($item)));
    return "\xEF\xBB\xBF".implode("\r\n",$lines)."\r\n";
}
