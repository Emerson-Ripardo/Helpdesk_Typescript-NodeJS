"""Gestão administrativa de usuários."""
import re

from .core import (SETORES, admin_audit, allow, choice, empty, fail, first, get, hash_password, query,
                   rows, text, to_id, transaction)


def release_assignments(uid):
    query("UPDATE chamados SET status='aberto',atendente_id=NULL WHERE atendente_id=? AND status='andamento'", [uid])
    query("UPDATE demandas_fixas SET status='aberta',atendente_id=NULL,assumida_em=NULL WHERE atendente_id=? AND status='andamento'", [uid])


def save_user(uid, body, actor):
    name = text(body.get('nome'), 'Nome', 120)
    email = text(body.get('email'), 'E-mail', 160).lower()
    if not re.fullmatch(r"[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@[a-z0-9-]+(\.[a-z0-9-]+)+", email) or '..' in email:
        fail(400, 'E-mail inválido.')
    role = choice(body.get('perfil'), ['usuario', 'atendente', 'admin'], 'Perfil')
    sector = choice(body.get('setor'), SETORES, 'Setor') if not empty(body.get('setor')) else None
    flag = body.get('ativo')
    if 'ativo' in body and not (isinstance(flag, (bool, int)) and flag in (0, 1)):
        fail(400, 'Ativo deve ser 0 ou 1.')
    active = 0 if flag is not None and flag == 0 else 1
    if uid == actor['id'] and (not active or role != 'admin'):
        fail(400, 'Você não pode desativar ou remover seu próprio perfil de administrador.')
    password = get(body, 'senha', '')
    if not isinstance(password, str):
        fail(400, 'Senha inválida.')
    if (not uid or password != '') and (len(password) < 8 or len(password.encode()) > 72):
        fail(400, 'A senha deve ter ao menos 8 caracteres e no máximo 72 bytes.')
    hashed = hash_password(password) if password != '' else None

    def work():
        target = uid
        if target:
            previous = first('SELECT perfil,ativo FROM usuarios WHERE id=? FOR UPDATE', [target])
            if not previous:
                fail(404, 'Usuário não encontrado.')
            query('UPDATE usuarios SET nome=?,email=?,perfil=?,setor=?,ativo=? WHERE id=?', [name, email, role, sector, active, target])
            if hashed:
                query('UPDATE usuarios SET senha_hash=? WHERE id=?', [hashed, target])
            if hashed or not active or role != previous['perfil']:
                query('DELETE FROM sessoes WHERE usuario_id=?', [target])
            if not active or (role == 'usuario' and previous['perfil'] != 'usuario'):
                release_assignments(target)
        else:
            target = query('INSERT INTO usuarios (nome,email,senha_hash,perfil,setor,ativo) VALUES (?,?,?,?,?,?)', [name, email, hashed, role, sector, active])
        admin_audit(actor['id'], 'usuario_atualizado' if uid else 'usuario_criado', f'Usuário #{target}: {name}.')
        return target

    return transaction(work)


def user_routes(path, method, body, user):
    if not path.startswith('/usuarios'):
        return None
    if path == '/usuarios/tecnicos' and method == 'GET':
        allow(user, 'atendente', 'admin')
        return rows("SELECT id,nome,setor FROM usuarios WHERE ativo=1 AND perfil IN ('admin','atendente') ORDER BY nome"), 200
    allow(user, 'admin')
    if path == '/usuarios':
        if method == 'GET':
            return rows('SELECT id,nome,email,perfil,setor,ativo,pontos FROM usuarios ORDER BY nome'), 200
        if method == 'POST':
            return {'id': save_user(None, body, user)}, 201
    match = re.fullmatch(r'/usuarios/([^/]+)', path)
    if match:
        uid = to_id(match[1])
        if method == 'PUT':
            return {'id': save_user(uid, body, user)}, 200
        if method == 'DELETE':
            if uid == user['id']:
                fail(400, 'Você não pode desativar a própria conta.')

            def work():
                if not first('SELECT id FROM usuarios WHERE id=? FOR UPDATE', [uid]):
                    fail(404, 'Usuário não encontrado.')
                query('UPDATE usuarios SET ativo=0 WHERE id=?', [uid])
                query('DELETE FROM sessoes WHERE usuario_id=?', [uid])
                release_assignments(uid)
                admin_audit(user['id'], 'usuario_desativado', f'Usuário #{uid} desativado; histórico preservado.')

            transaction(work)
            return None, 204
    return None
