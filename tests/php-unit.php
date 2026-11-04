<?php
declare(strict_types=1);
namespace Helpdesk;
require_once __DIR__.'/../php/bootstrap.php';
function check(bool $condition,string $label): void {if(!$condition) throw new \RuntimeException($label);}
function rejects(callable $work): void {try {$work();} catch(HttpError) {return;} throw new \RuntimeException('Esperava erro de validação.');}
check(sla('alta')===[4,24] && sla('media')===[8,48] && sla('baixa')===[16,120],'SLA');
check(points('alta')===50 && points('media')===30 && points('baixa')===20,'Pontos');
foreach([null,[],new \stdClass(),0,-1,'1 OR 1=1','2.5','9007199254740992',true] as $value) rejects(fn()=>id($value));
check(id('12')===12,'ID');rejects(fn()=>text(' ','Assunto'));rejects(fn()=>text('abcd','Assunto',3));rejects(fn()=>choice('urgente',PRIORIDADES,'Prioridade'));
check(text(' ação ','Assunto',4)==='ação','Texto UTF-8');
check(scheduleDate('2099-01-02T09:30')==='2099-01-02 09:30:00','Agendamento em Brasília');
foreach(['2000-01-01T10:00','2099-02-30T10:00','2099-01-01T24:00','2099-01-01T10:00Z',42] as $value) rejects(fn()=>scheduleDate($value));
check(scheduleDate('')===null,'Sem agendamento');
$csv=csv([['assunto'=>'=1+1','descricao'=>"Texto \"com aspas\"\ne quebra",'n'=>4]]);
check(str_starts_with($csv,"\xEF\xBB\xBF") && str_contains($csv,'"\'=1+1"') && str_contains($csv,'""com aspas""'),'CSV seguro');
$hash=password_hash('Teste@123',PASSWORD_BCRYPT,['cost'=>4]);check(password_verify('Teste@123',$hash) && password_verify('Teste@123',str_replace('$2y$','$2b$',$hash)),'Bcrypt PHP e Node');
$a=bin2hex(random_bytes(32));$b=bin2hex(random_bytes(32));check(strlen($a)===64 && $a!==$b && hash('sha256',$a)!==$a,'Tokens');
echo "Validação, UTF-8, SLA, pontos, agendamento, CSV, bcrypt e tokens: OK.\n";
