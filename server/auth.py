"""Login, sessão e logout."""
import hashlib
import os
import secrets
import threading
import time

from flask import g, request

from .core import authenticate, fail, first, query, text, verify_password

# Limite de tentativas por IP, em memória (o servidor é um único processo).
_attempts = {}
_guard = threading.Lock()


def _reserve_attempt(ip):
    # Conta antes de verificar a senha, para requisições simultâneas não furarem o limite.
    with _guard:
        current = _attempts.get(ip)
        if not current or current['until'] <= time.time():
            current = _attempts[ip] = {'count': 0, 'until': time.time() + 900}
        if current['count'] >= 20:
            fail(429, 'Muitas tentativas. Aguarde 15 minutos.')
        current['count'] += 1


def auth_routes(path, method, body):
    if path == '/auth/login' and method == 'POST':
        email = text(body.get('email'), 'E-mail', 160).lower()
        password = body.get('senha')
        if not isinstance(password, str) or password == '' or len(password.encode()) > 72:
            fail(400, 'Senha inválida (máximo 72 bytes).')
        ip = request.remote_addr or 'local'
        _reserve_attempt(ip)
        user = first('SELECT * FROM usuarios WHERE email=? AND ativo=1', [email])
        if not user or not verify_password(password, user['senha_hash']):
            fail(401, 'E-mail ou senha incorretos.')
        with _guard:
            _attempts.pop(ip, None)
        token = secrets.token_hex(32)
        hours = min(168, max(1, int(os.environ.get('SESSION_HOURS') or 8)))
        query('DELETE FROM sessoes WHERE expira_em<NOW()')
        query('INSERT INTO sessoes (token_hash,usuario_id,expira_em) VALUES (?,?,DATE_ADD(NOW(),INTERVAL ? HOUR))',
              [hashlib.sha256(token.encode()).hexdigest(), user['id'], hours])
        del user['senha_hash']
        return {'token': token, 'usuario': user}, 200
    if path == '/auth/me' and method == 'GET':
        return authenticate(), 200
    if path == '/auth/logout' and method == 'POST':
        authenticate()
        query('DELETE FROM sessoes WHERE token_hash=?', [g.token_hash])
        return None, 204
    return None
