<?php
declare(strict_types=1);
namespace Helpdesk;
require_once __DIR__.'/bootstrap.php';
function setup(bool $seed=false): void {
    $name=getenv('DB_NAME') ?: 'helpdesk';$conn=db(false);
    $conn->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");$conn->exec("USE `$name`");
    $base=explode('-- Contas iniciais',file_get_contents(ROOT.'/database/schema.sql'))[0];
    foreach(explode(';',$base) as $statement) {
        $sql=trim(preg_replace('/^--.*$/m','',$statement));if($sql && !preg_match('/^(CREATE DATABASE|USE )/i',$sql)) $conn->exec($sql);
    }
    $columns=['usuarios'=>['setor'=>'VARCHAR(60) NULL'],'chamados'=>['agendado_para'=>'DATETIME NULL DEFAULT NULL','setor'=>"VARCHAR(60) NOT NULL DEFAULT 'Suporte de T.I'",'equipe'=>'VARCHAR(80) NULL','primeira_resposta_em'=>'DATETIME NULL','sla_primeira_resposta_em'=>'DATETIME NULL','sla_resolucao_em'=>'DATETIME NULL','sla_pausado_em'=>'DATETIME NULL','sla_pausado_segundos'=>'INT NOT NULL DEFAULT 0','reaberturas'=>'INT NOT NULL DEFAULT 0']];
    foreach($columns as $table=>$fields) {
        $existing=array_column($conn->query("SHOW COLUMNS FROM $table")->fetchAll(),'Field');
        foreach($fields as $field=>$definition) if(!in_array($field,$existing,true)) $conn->exec("ALTER TABLE $table ADD COLUMN $field $definition");
    }
    foreach(['schema_features_update.sql','schema_demandas_fixas.sql'] as $file) foreach(explode(';',file_get_contents(ROOT.'/database/migrations/'.$file)) as $statement) {
        $sql=trim(preg_replace('/^--.*$/m','',$statement));if(preg_match('/^CREATE TABLE /i',$sql)) $conn->exec(preg_replace('/^CREATE TABLE /i','CREATE TABLE IF NOT EXISTS ',$sql));
    }
    $conn->exec('CREATE TABLE IF NOT EXISTS sessoes (token_hash CHAR(64) PRIMARY KEY,usuario_id INT NOT NULL,expira_em DATETIME NOT NULL,FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,INDEX (expira_em)) ENGINE=InnoDB');
    $conn->exec("UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(COALESCE(agendado_para,criado_em),INTERVAL CASE urgencia WHEN 'alta' THEN 4 WHEN 'media' THEN 8 ELSE 16 END HOUR),sla_resolucao_em=DATE_ADD(COALESCE(agendado_para,criado_em),INTERVAL CASE urgencia WHEN 'alta' THEN 24 WHEN 'media' THEN 48 ELSE 120 END HOUR) WHERE sla_primeira_resposta_em IS NULL");
    if($seed) {
        if($name==='helpdesk') throw new \RuntimeException('Use um banco separado para contas de demonstração.');
        $hash=password_hash('Senha@123',PASSWORD_BCRYPT,['cost'=>12]);
        foreach([['Administrador','admin@helpdesk.local','admin'],['Técnico','rafael@helpdesk.local','atendente'],['Solicitante','marina@helpdesk.local','usuario']] as [$nome,$email,$role]) {
            $stmt=$conn->prepare("INSERT INTO usuarios (nome,email,senha_hash,perfil,setor) SELECT ?,?,?,?,'Suporte de T.I' WHERE NOT EXISTS (SELECT 1 FROM usuarios WHERE email=?)");$stmt->execute([$nome,$email,$hash,$role,$email]);
        }
    }
    echo "Banco $name preparado em PHP.\n";
}
try {
    switch($argv[1] ?? '') {
        case 'setup': setup(in_array('--seed',$argv,true)); break;
        case 'agendamento':
            if(!first("SHOW COLUMNS FROM chamados LIKE 'agendado_para'")) query('ALTER TABLE chamados ADD COLUMN agendado_para DATETIME NULL DEFAULT NULL,ADD INDEX idx_chamados_agendamento (agendado_para)');
            echo "Agendamento preparado; chamados existentes preservados.\n";break;
        case 'sla': echo checkSla()." chamado(s) atrasado(s) verificado(s).\n";break;
        case 'health': echo json_encode(['banco'=>first('SELECT DATABASE() banco')['banco'],'backend'=>'PHP'],JSON_THROW_ON_ERROR)."\n";break;
        default: throw new \RuntimeException('Use setup, agendamento, sla ou health.');
    }
} catch(\Throwable $error) {fwrite(STDERR,$error->getMessage()."\n");exit(1);}
