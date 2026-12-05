"""Entrada HTTP: roteamento, JSON, erros e arquivos do React."""
import json
import logging
import os

from flask import Flask, Response, request
from werkzeug.exceptions import HTTPException

from .auth import auth_routes
from .controle import bp as controle_bp
from .core import (CATEGORIAS, PRIORIDADES, ROOT, SETORES, STATUS, HttpError, authenticate, close_db, fail,
                   first)
from .demands import demand_routes
from .operations import operation_routes
from .tickets import ticket_routes
from .users import user_routes

MAX_BODY = 262144
TYPES = {'css': 'text/css', 'js': 'text/javascript', 'png': 'image/png', 'jpg': 'image/jpeg',
         'jpeg': 'image/jpeg', 'svg': 'image/svg+xml', 'ico': 'image/x-icon', 'webp': 'image/webp',
         'woff': 'font/woff', 'woff2': 'font/woff2', 'avif': 'image/avif'}
METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
log = logging.getLogger('helpdesk')


def json_response(value, status=200):
    if status == 204:
        return Response(status=204)
    return Response(json.dumps(value, ensure_ascii=False, separators=(',', ':')), status,
                    content_type='application/json; charset=utf-8')


def _reject_constant(_value):
    raise ValueError('Constante não permitida')


def read_body():
    if request.method in ('GET', 'HEAD'):
        return {}
    if (request.content_length or 0) > MAX_BODY:
        fail(413, 'Requisição muito grande.')
    raw = request.stream.read(MAX_BODY + 1)
    if len(raw) > MAX_BODY:
        fail(413, 'Requisição muito grande.')
    if not raw:
        return {}
    try:
        decoded = json.loads(raw.decode('utf-8'), parse_constant=_reject_constant)
        json.dumps(decoded, ensure_ascii=False).encode('utf-8')  # recusa surrogates soltos
    except (ValueError, RecursionError):
        fail(400, 'JSON inválido.')
    if not isinstance(decoded, dict):
        fail(400, 'Envie um objeto JSON.')
    return decoded


def api(path):
    method = request.method
    body = read_body()
    if path in ('/banco', '/api/health') and method == 'GET':
        return json_response({'sucesso': True, 'mensagem': 'Banco conectado com sucesso!',
                              'banco': first('SELECT DATABASE() banco')['banco'], 'backend': 'Python'})
    if path == '/api' and method == 'GET':
        return json_response({'mensagem': 'API do Helpdesk funcionando!', 'backend': 'Python'})
    route = path[4:]
    result = auth_routes(route, method, body)
    if result is None:
        user = authenticate()
        if route == '/config' and method == 'GET':
            return json_response({'setores': SETORES, 'categorias': CATEGORIAS,
                                  'prioridades': PRIORIDADES, 'statuses': STATUS})
        for handler in (ticket_routes, user_routes, demand_routes, operation_routes):
            result = handler(route, method, body, user)
            if result is not None:
                break
        else:
            fail(404, 'Rota não encontrada.')
    return result if isinstance(result, Response) else json_response(*result)


def static_file(path):
    """Entrega somente recursos do navegador; nunca .env, fontes, SQL ou backups."""
    if request.method not in ('GET', 'HEAD'):
        fail(404, 'Página não encontrada.')
    if '\0' in path or '\\' in path or any(part in ('.', '..') for part in path.split('/')):
        fail(404, 'Página não encontrada.')
    extension = path.rsplit('.', 1)[-1].lower() if '.' in path else ''
    if extension in TYPES:
        for base in (ROOT / 'dist-web', ROOT / 'public'):
            base = base.resolve()
            candidate = (base / path.lstrip('/')).resolve()
            if candidate.is_relative_to(base) and candidate.is_file():
                return Response(candidate.read_bytes(), content_type=TYPES[extension])
    if path in ('/', '/index.html'):
        index = ROOT / 'dist-web' / 'index.html'
        if not index.is_file():
            return Response('Compile o React com npm run build antes de iniciar.', 503,
                            content_type='text/plain; charset=utf-8')
        return Response(index.read_bytes(), content_type='text/html; charset=utf-8',
                        headers={'Cache-Control': 'no-store'})
    fail(404, 'Página não encontrada.')


def create_app():
    app = Flask(__name__, static_folder=None)
    app.url_map.merge_slashes = False
    app.teardown_appcontext(close_db)
    app.json.ensure_ascii = False
    app.json.sort_keys = False
    app.url_map.strict_slashes = False
    app.register_blueprint(controle_bp)

    def entry(subpath=''):
        path = request.path.rstrip('/') or '/'
        try:
            if path in ('/banco', '/api') or path.startswith('/api/'):
                response = api(path)
                response.headers['Cache-Control'] = 'no-store'
                return response
            return static_file(path)
        except HttpError as error:
            return json_response({'mensagem': error.message}, error.status)
        except HTTPException:
            raise
        except Exception as error:  # noqa: BLE001 - nunca expor detalhes internos
            code = error.args[0] if error.args else None
            if code == 1062:
                return json_response({'mensagem': 'Registro duplicado (verifique o e-mail).'}, 409)
            if code == 1452:
                return json_response({'mensagem': 'Registro relacionado não encontrado.'}, 400)
            log.exception('Erro interno')
            return json_response({'mensagem': 'Erro interno. Verifique o banco e execute npm run db:setup.'}, 500)

    for rule in ('/', '/<path:subpath>'):
        app.add_url_rule(rule, 'entry', entry, methods=METHODS, provide_automatic_options=False)

    @app.after_request
    def security_headers(response):
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Referrer-Policy'] = 'same-origin'
        response.headers['Content-Security-Policy'] = ("default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                                                       "font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'")
        return response

    return app


def main():
    logging.basicConfig(level=logging.INFO)
    host = os.environ.get('HOST') or '0.0.0.0'
    port = int(os.environ.get('PORT') or 3001)
    from waitress import serve
    log.info('Helpdesk (Python) em http://localhost:%s', port)
    serve(create_app(), host=host, port=port, threads=8)


if __name__ == '__main__':
    main()
