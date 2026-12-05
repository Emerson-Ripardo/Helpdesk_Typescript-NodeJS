"""Instalação do banco, migração de agendamento, SLA e saúde."""
import json
import re
import sys

from .app import create_app
from .controle import preparar_banco
from .core import ROOT, check_sla, connect, db_name, first, hash_password, query


def statements(path, text=None):
    text = text if text is not None else path.read_text(encoding='utf-8-sig')
    for statement in text.split(';'):
        sql = re.sub(r'(?m)^--.*$', '', statement).strip()
        if sql:
            yield sql


def setup(seed=False):
    name = db_name()
    connection = connect(select_database=False)
    try:
        with connection.cursor() as cursor:
            cursor.execute(f'CREATE DATABASE IF NOT EXISTS `{name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
            cursor.execute(f'USE `{name}`')
            schema = ROOT / 'database' / 'schema.sql'
            base = schema.read_text(encoding='utf-8-sig').split('-- Contas iniciais')[0]
            for sql in statements(schema, base):
                if not re.match(r'(CREATE DATABASE|USE )', sql, re.I):
                    cursor.execute(sql)
            columns = {
                'usuarios': {'setor': 'VARCHAR(60) NULL'},
                'chamados': {'agendado_para': 'DATETIME NULL DEFAULT NULL', 'setor': "VARCHAR(60) NOT NULL DEFAULT 'Suporte de T.I'",
                             'equipe': 'VARCHAR(80) NULL', 'primeira_resposta_em': 'DATETIME NULL', 'sla_primeira_resposta_em': 'DATETIME NULL',
                             'sla_resolucao_em': 'DATETIME NULL', 'sla_pausado_em': 'DATETIME NULL',
                             'sla_pausado_segundos': 'INT NOT NULL DEFAULT 0', 'reaberturas': 'INT NOT NULL DEFAULT 0'},
            }
            for table, fields in columns.items():
                cursor.execute(f'SHOW COLUMNS FROM {table}')
                existing = {row['Field'] for row in cursor.fetchall()}
                for field, definition in fields.items():
                    if field not in existing:
                        cursor.execute(f'ALTER TABLE {table} ADD COLUMN {field} {definition}')
            for file in ('schema_features_update.sql', 'schema_demandas_fixas.sql'):
                for sql in statements(ROOT / 'database' / 'migrations' / file):
                    if re.match(r'CREATE TABLE ', sql, re.I):
                        cursor.execute(re.sub(r'^CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS ', sql, flags=re.I))
            cursor.execute('CREATE TABLE IF NOT EXISTS sessoes (token_hash CHAR(64) PRIMARY KEY,usuario_id INT NOT NULL,expira_em DATETIME NOT NULL,FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,INDEX (expira_em)) ENGINE=InnoDB')
            cursor.execute("UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(COALESCE(agendado_para,criado_em),INTERVAL CASE urgencia WHEN 'alta' THEN 4 WHEN 'media' THEN 8 ELSE 16 END HOUR),sla_resolucao_em=DATE_ADD(COALESCE(agendado_para,criado_em),INTERVAL CASE urgencia WHEN 'alta' THEN 24 WHEN 'media' THEN 48 ELSE 120 END HOUR) WHERE sla_primeira_resposta_em IS NULL")
            if seed:
                if name.lower() == 'helpdesk':
                    raise RuntimeError('Use um banco separado para contas de demonstração.')
                hashed = hash_password('Senha@123')
                for person, email, role in (('Administrador', 'admin@helpdesk.local', 'admin'),
                                            ('Técnico', 'rafael@helpdesk.local', 'atendente'),
                                            ('Solicitante', 'marina@helpdesk.local', 'usuario')):
                    cursor.execute("INSERT INTO usuarios (nome,email,senha_hash,perfil,setor) SELECT %s,%s,%s,%s,'Suporte de T.I' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM usuarios WHERE email=%s)",
                                   (person, email, hashed, role, email))
    finally:
        connection.close()
    print(f'Banco {name} preparado em Python.')


def main(argv):
    command = argv[0] if argv else ''
    with create_app().app_context():
        if command == 'setup':
            setup('--seed' in argv)
            preparar_banco()
            print('Banco de equipamentos (SQLite) preparado.')
        elif command == 'agendamento':
            if not first("SHOW COLUMNS FROM chamados LIKE 'agendado_para'"):
                query('ALTER TABLE chamados ADD COLUMN agendado_para DATETIME NULL DEFAULT NULL,ADD INDEX idx_chamados_agendamento (agendado_para)')
            print('Agendamento preparado; chamados existentes preservados.')
        elif command == 'sla':
            print(f'{check_sla()} chamado(s) atrasado(s) verificado(s).')
        elif command == 'health':
            print(json.dumps({'banco': first('SELECT DATABASE() banco')['banco'], 'backend': 'Python'}))
        else:
            raise SystemExit('Use setup, agendamento, sla ou health.')


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except Exception as error:  # noqa: BLE001
        print(error, file=sys.stderr)
        sys.exit(1)
