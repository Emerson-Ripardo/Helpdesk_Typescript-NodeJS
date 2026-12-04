"""Configuração, banco, validações, autenticação, SLA, auditoria e CSV."""
import hashlib
import os
import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from flask import g, request

ROOT = Path(__file__).resolve().parent.parent
BRASILIA = timezone(timedelta(hours=-3))

SETORES = ['Suporte de T.I', 'Suporte de T.E', 'Desenvolvimento', 'Comunicação', 'Manutenção/Eletrônica',
           'Fotografia', 'Gestão de Ativos', 'Monitoria de Laboratório', 'Edição', 'Landing Page']
CATEGORIAS = ['Sem categoria', 'Acesso e senha', 'Hardware', 'Rede', 'Software']
PRIORIDADES = ['baixa', 'media', 'alta']
STATUS = ['aberto', 'andamento', 'resolvido']


def load_env(path=ROOT / '.env'):
    if not path.is_file():
        return
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        match = re.match(r'^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$', line)
        if not match or match[1] in os.environ:
            continue
        value = match[2].strip()
        if len(value) > 1 and value[0] in '"\'' and value[-1] == value[0]:
            value = value[1:-1]
        else:
            value = re.sub(r'\s+#.*$', '', value)
        os.environ[match[1]] = value


load_env()


class HttpError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def fail(status, message):
    raise HttpError(status, message)


# ---------- banco ----------

def db_name():
    name = os.environ.get('DB_NAME') or 'helpdesk'
    if not re.fullmatch(r'[a-zA-Z0-9_]+', name):
        raise RuntimeError('DB_NAME inválido.')
    return name


def connect(select_database=True):
    import pymysql
    options = dict(
        host=os.environ.get('DB_HOST') or '127.0.0.1',
        port=int(os.environ.get('DB_PORT') or 3306),
        user=os.environ.get('DB_USER') or 'root',
        password=os.environ.get('DB_PASSWORD') or '',
        charset='utf8mb4', autocommit=True,
        cursorclass=pymysql.cursors.DictCursor,
        init_command="SET time_zone='-03:00'",
    )
    if select_database:
        options['database'] = db_name()
    return pymysql.connect(**options)


def db():
    """Uma conexão por requisição (ou por comando de console)."""
    if 'db' not in g:
        g.db = connect()
    return g.db


def close_db(_error=None):
    connection = g.pop('db', None)
    if connection is not None:
        connection.close()


def prepare(sql):
    """Converte marcadores '?' para o formato do PyMySQL."""
    return sql.replace('%', '%%').replace('?', '%s')


def normalize(value):
    # Mantém o formato JSON que o front já recebia.
    if isinstance(value, datetime):
        return value.strftime('%Y-%m-%d %H:%M:%S')
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    return value


def _run(sql, params, fetch):
    with db().cursor() as cursor:
        cursor.execute(prepare(sql), tuple(params))
        if fetch:
            return [{k: normalize(v) for k, v in row.items()} for row in cursor.fetchall()]
        return cursor.lastrowid


def query(sql, params=()):
    """Executa um comando e devolve o último ID inserido."""
    return _run(sql, params, False)


def rows(sql, params=()):
    return _run(sql, params, True)


def first(sql, params=()):
    result = rows(sql, params)
    return result[0] if result else None


def transaction(work):
    connection = db()
    connection.begin()
    try:
        result = work()
        connection.commit()
        return result
    except BaseException:
        connection.rollback()
        raise


# ---------- validações ----------

def get(data, key, default=None):
    """Valor do campo; ausente ou null usa o padrão."""
    value = data.get(key)
    return default if value is None else value


def empty(value):
    return value in (None, False, '', '0', 0) or value == []


def text(value, field, maximum=4000, required=True):
    if value is None and not required:
        return ''
    if not isinstance(value, str):
        fail(400, f'{field} inválido.')
    value = value.strip(' \t\n\r\0\x0b')
    if (required and value == '') or len(value) > maximum:
        fail(400, f'{field}: preencha até {maximum} caracteres.')
    return value


def choice(value, values, field):
    if not isinstance(value, str) or value not in values:
        fail(400, f'{field} inválido.')
    return value


def to_id(value):
    if isinstance(value, bool) or not isinstance(value, (int, str)) or not re.fullmatch(r'[0-9]{1,16}', str(value)):
        fail(400, 'ID inválido.')
    number = int(value)
    if number < 1 or number > 9007199254740991:
        fail(400, 'ID inválido.')
    return number


def sla(priority):
    return {'alta': (4, 24), 'media': (8, 48), 'baixa': (16, 120)}[priority]


def points(priority):
    return {'baixa': 20, 'media': 30, 'alta': 50}[priority]


def now():
    return datetime.now(BRASILIA)


def schedule_date(value):
    if value is None or value == '':
        return None
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}', value):
        fail(400, 'Informe uma data e horário válidos para o agendamento.')
    try:
        moment = datetime.strptime(value, '%Y-%m-%dT%H:%M').replace(tzinfo=BRASILIA)
    except ValueError:
        fail(400, 'Data de agendamento inválida.')
    if moment.year < 1000:
        fail(400, 'Data de agendamento inválida.')
    if moment <= now():
        fail(400, 'O agendamento deve ser em uma data e horário futuros (horário de Brasília).')
    return value.replace('T', ' ') + ':00'


# ---------- autenticação ----------

def allow(user, *roles):
    if user['perfil'] not in roles:
        fail(403, 'Você não tem permissão para esta ação.')


def authenticate():
    match = re.fullmatch(r'Bearer ([a-f0-9]{64})', request.headers.get('Authorization', ''), re.I)
    if not match:
        fail(401, 'Faça login para continuar.')
    token_hash = hashlib.sha256(match[1].encode()).hexdigest()
    user = first('SELECT u.id,u.nome,u.email,u.perfil,u.setor,u.ativo,u.pontos FROM sessoes s JOIN usuarios u ON u.id=s.usuario_id WHERE s.token_hash=? AND s.expira_em>NOW() AND u.ativo=1', [token_hash])
    if not user:
        fail(401, 'Sessão expirada. Faça login novamente.')
    g.token_hash = token_hash
    return user


def hash_password(password):
    import bcrypt
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(12)).decode()


def verify_password(password, hashed):
    """Aceita hashes $2y$ (PHP) e $2b$ (Node/Python)."""
    import bcrypt
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


# ---------- notificações, auditoria, SLA ----------

NOTIFICATION_SECTOR_SCOPE = "(u.perfil<>'atendente' OR u.setor=c.setor)"


def notify(user_id, ticket_id, kind, message):
    if not user_id:
        return
    insert = 'INSERT IGNORE' if kind == 'atrasado' else 'INSERT'
    query(f"""{insert} INTO notificacoes (usuario_id,chamado_id,tipo,mensagem)
        SELECT u.id,c.id,?,? FROM usuarios u JOIN chamados c ON c.id=?
        WHERE u.id=? AND {NOTIFICATION_SECTOR_SCOPE}""", [kind, message[:255], ticket_id, user_id])


def notify_team(ticket_id, kind, message, admins_only=False):
    roles = "'admin'" if admins_only else "'admin','atendente'"
    query(f"""INSERT INTO notificacoes (usuario_id,chamado_id,tipo,mensagem)
        SELECT u.id,c.id,?,? FROM usuarios u JOIN chamados c ON c.id=?
        WHERE u.ativo=1 AND u.perfil IN ({roles}) AND {NOTIFICATION_SECTOR_SCOPE}""", [kind, message[:255], ticket_id])


_KEEP = object()


def audit(ticket, actor, action, status=_KEEP, tech=_KEEP, details=None):
    query('INSERT INTO auditoria_chamados (chamado_id,ator_id,acao,status_anterior,status_novo,tecnico_anterior_id,tecnico_novo_id,detalhes) VALUES (?,?,?,?,?,?,?,?)',
          [ticket['id'], actor, action, ticket['status'], ticket['status'] if status is _KEEP else status,
           ticket['atendente_id'], ticket['atendente_id'] if tech is _KEEP else tech, details])


def admin_audit(actor, action, details):
    query('INSERT INTO auditoria_admin (ator_id,acao,detalhes) VALUES (?,?,?)', [actor, action, details])


def check_sla():
    tickets = rows("SELECT * FROM chamados WHERE status<>'resolvido' AND sla_pausado_em IS NULL AND ((sla_primeira_resposta_em<NOW() AND primeira_resposta_em IS NULL) OR sla_resolucao_em<NOW())")
    admins = [r['id'] for r in rows("SELECT id FROM usuarios WHERE perfil='admin' AND ativo=1")]
    for c in tickets:
        for target in dict.fromkeys([c['usuario_id'], c['atendente_id'], *admins]):
            notify(target, c['id'], 'atrasado', f"Chamado atrasado: {c['assunto']} (#{c['id']}).")
    return len(tickets)


def to_csv(items):
    if not items:
        return '﻿id\r\n'

    def cell(value):
        value = '' if value is None else str(value)
        if re.match(r'^[=+@\-\t\r]', value):
            value = "'" + value
        return '"' + value.replace('"', '""') + '"'

    lines = [';'.join(cell(k) for k in items[0])]
    lines += [';'.join(cell(v) for v in item.values()) for item in items]
    return '﻿' + '\r\n'.join(lines) + '\r\n'
