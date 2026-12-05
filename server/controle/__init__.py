"""Controle de periféricos (antigo FLF Controle API), em /api/controle."""
import logging
import sqlite3
import threading

from flask import Blueprint, jsonify, request
from werkzeug.exceptions import HTTPException

from .. import core
from . import auth, banco, categorias, dashboard, equipamentos, historico, icones, localizacoes, movimentacoes
from .utils import ErroAPI

bp = Blueprint("controle", __name__, url_prefix="/api/controle")
for modulo in (dashboard, equipamentos, movimentacoes, historico, categorias, icones, localizacoes):
    bp.register_blueprint(modulo.bp)

_preparados = set()
_trava = threading.Lock()


def preparar_banco():
    """Cria/migra o SQLite uma vez por processo."""
    with _trava:
        if banco.CAMINHO_BANCO not in _preparados:
            banco.iniciar_banco()
            _preparados.add(banco.CAMINHO_BANCO)


@bp.before_request
def antes():
    request.max_content_length = 262144
    user = core.authenticate()  # sessão do HelpDesk
    preparar_banco()
    auth.entrar(user)


@bp.after_request
def sem_cache(resposta):
    resposta.headers["Cache-Control"] = "no-store"
    return resposta


def _erro(mensagem, status):
    resposta = jsonify(mensagem=mensagem)  # mesmo formato de erro do HelpDesk
    resposta.status_code = status
    return resposta


@bp.errorhandler(ErroAPI)
def erro_api(e):
    return _erro(e.mensagem, e.status)


@bp.errorhandler(core.HttpError)
def erro_helpdesk(e):
    return _erro(e.message, e.status)


@bp.errorhandler(HTTPException)
def erro_http(e):
    return _erro("Requisição muito grande." if e.code == 413 else e.description, e.code)


@bp.errorhandler(sqlite3.IntegrityError)
def erro_integridade(_e):
    return _erro("Conflito: o registro viola uma regra de unicidade ou de vínculo com outros dados.", 409)


@bp.errorhandler(Exception)
def erro_inesperado(_e):
    logging.getLogger("helpdesk").exception("Erro no controle de equipamentos")
    return _erro("Erro interno do servidor.", 500)
