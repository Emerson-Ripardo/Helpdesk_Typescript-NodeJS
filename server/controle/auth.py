"""O login é o do HelpDesk. Aqui só se traduz o perfil e se vincula a conta ao SQLite."""
import threading
from functools import wraps

from flask import g

from .utils import ErroAPI, banco

# Perfil do HelpDesk -> perfil do controle de periféricos. Quem não está aqui não entra.
PAPEIS = {"admin": "admin", "atendente": "gestor"}
# A tela dispara várias requisições juntas: o vínculo da conta é feito uma de cada vez.
_vinculo = threading.Lock()


def usuario_local(user):
    """Devolve o id da conta no SQLite (usado no histórico de movimentações)."""
    email = user["email"].lower()
    with _vinculo, banco() as con:
        linha = con.execute("SELECT id_usuario, name_user FROM usuario WHERE helpdesk_id = ?", (user["id"],)).fetchone()
        if linha:
            if linha["name_user"] != user["nome"]:
                con.execute("UPDATE usuario SET name_user = ? WHERE id_usuario = ?", (user["nome"], linha[0]))
            return linha[0]
        linha = con.execute("SELECT id_usuario, helpdesk_id FROM usuario WHERE email_user = ?", (email,)).fetchone()
        if linha and linha["helpdesk_id"] is None:
            # Conta que já existia no Controle com o mesmo e-mail: mantém o histórico.
            con.execute("UPDATE usuario SET helpdesk_id = ? WHERE id_usuario = ?", (user["id"], linha[0]))
            return linha[0]
        if linha:  # e-mail ainda preso à conta de outra pessoa
            email = f"helpdesk-{user['id']}@local"
        # Senha "!" nunca confere: este banco não autentica ninguém.
        return con.execute(
            "INSERT INTO usuario (name_user, email_user, senha_user, tel_user, helpdesk_id) VALUES (?, ?, '!', ?, ?)",
            (user["nome"], email, f"helpdesk-{user['id']}", user["id"]),
        ).lastrowid


def entrar(user):
    papel = PAPEIS.get(user["perfil"])
    if not papel:
        raise ErroAPI("O controle de equipamentos é restrito à equipe técnica.", 403)
    g.usuario = {"id": usuario_local(user), "nome": user["nome"], "role": papel}


def login_required(funcao):
    @wraps(funcao)
    def wrapper(*args, **kwargs):
        if "usuario" not in g:
            raise ErroAPI("Faça login para continuar.", 401)
        return funcao(*args, **kwargs)
    return wrapper


def role_required(*roles):
    def decorador(funcao):
        @wraps(funcao)
        @login_required
        def wrapper(*args, **kwargs):
            if g.usuario["role"] not in roles:
                raise ErroAPI("Acesso negado: você não tem permissão para isso.", 403)
            return funcao(*args, **kwargs)
        return wrapper
    return decorador
