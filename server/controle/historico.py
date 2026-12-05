from flask import Blueprint, g, jsonify

from .auth import login_required
from .serializadores import SELECT_MOVIMENTACOES, movimentacao_json
from .utils import banco

bp = Blueprint("historico", __name__, url_prefix="")


@bp.get("/usuarios/me/movimentacoes")
@login_required
def minhas_movimentacoes():
    """Histórico de movimentações feitas por mim. Antiga rota /user_historico."""
    with banco() as con:
        linhas = con.execute(
            SELECT_MOVIMENTACOES + " AND e.id_usuario = ? ORDER BY e.id_emprestimo DESC",
            (g.usuario["id"],),
        ).fetchall()
    return jsonify(total=len(linhas), itens=[movimentacao_json(l) for l in linhas])
