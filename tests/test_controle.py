"""Controle de equipamentos integrado: SQLite real (temporário), login do HelpDesk simulado.

Adaptado dos testes do FLF Controle API.
"""
import os
import shutil
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest import mock

from server import core
from server.app import create_app
from server.controle import auth, banco

PASTA = tempfile.mkdtemp()
PESSOAS = {}


def pessoa(email, perfil, nome="Pessoa"):
    PESSOAS[email] = {"id": len(PESSOAS) + 1, "nome": nome, "email": email, "perfil": perfil}
    return email


def autenticar():
    token = core.request.headers.get("Authorization", "").removeprefix("Bearer ")
    if token not in PESSOAS:
        core.fail(401, "Faça login para continuar.")
    return PESSOAS[token]


def id_local(email):
    con = sqlite3.connect(banco.CAMINHO_BANCO)
    try:
        return con.execute("SELECT id_usuario FROM usuario WHERE helpdesk_id = ?", (PESSOAS[email]["id"],)).fetchone()[0]
    finally:
        con.close()


def tearDownModule():
    shutil.rmtree(PASTA, ignore_errors=True)


class BaseAPI(unittest.TestCase):
    # Os testes originais usam um usuário comum com acesso de consulta e movimentação.
    papeis = {"admin": "admin", "atendente": "gestor", "usuario": "user"}

    @classmethod
    def setUpClass(cls):
        PESSOAS.clear()
        for alvo, nome, valor in ((banco, "CAMINHO_BANCO", os.path.join(PASTA, cls.__name__ + ".db")),
                                  (core, "authenticate", autenticar), (auth, "PAPEIS", cls.papeis)):
            patch = mock.patch.object(alvo, nome, valor)
            patch.start()
            cls.addClassCleanup(patch.stop)
        cls.c = create_app().test_client()

    def req(self, metodo, url, token=None, json=None, **kw):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        return getattr(self.c, metodo)(url, json=json, headers=headers, **kw)

    def admin(self):
        if "admin@admin.com" not in PESSOAS:
            pessoa("admin@admin.com", "admin")
        return "admin@admin.com"

    def novo_usuario(self, nome, email, tel, senha=None):
        pessoa(email, "usuario", nome)

    def login(self, email, senha):
        return email

    def montar_local(self, adm, unidade, setor):
        u = self.req("post", "/api/controle/unidades", adm, {"nome": unidade}).get_json()["unidade"]
        s = self.req("post", "/api/controle/setores", adm, {"id_unidade": u["id"], "nome": setor}).get_json()["setor"]
        return u["id"], s["id"]

    def novo_equipamento(self, adm, unidade, setor, marca="Dell", serie="SN1", categoria=1):
        r = self.req("post", "/api/controle/equipamentos", adm, {
            "categoria": categoria, "marca": marca, "num_serie": serie,
            "unidade_origem": unidade, "setor_origem": setor})
        self.assertEqual(r.status_code, 201, r.get_json())
        return r.get_json()["equipamento"]


class TestCadastrosBase(BaseAPI):
    def test_categorias(self):
        adm = self.admin()
        self.novo_usuario("Comum", "comum.cat@teste.com", "88999990002")
        comum = self.login("comum.cat@teste.com", "senha123")
        self.assertEqual(self.req("post", "/api/controle/categorias", comum, {"nome": "x"}).status_code, 403)

        r = self.req("post", "/api/controle/categorias", adm, {"nome": "  Mouse Gamer "})
        self.assertEqual(r.status_code, 201)
        cat = r.get_json()["categoria"]
        self.assertEqual(cat["nome"], "mouse gamer")
        nomes = [c["nome"] for c in self.req("get", "/api/controle/categorias", comum).get_json()["itens"]]
        self.assertIn("mouse gamer", nomes)

        self.assertEqual(self.req("patch", f"/api/controle/categorias/{cat['id']}", adm, {"nome": "Teclado"}).get_json()["categoria"]["nome"], "teclado")
        self.assertEqual(self.req("patch", "/api/controle/categorias/1", adm, {"nome": "x"}).status_code, 403)
        self.assertEqual(self.req("delete", "/api/controle/categorias/1", adm).status_code, 403)
        self.assertEqual(self.req("patch", "/api/controle/categorias/9999", adm, {"nome": "x"}).status_code, 404)
        self.assertEqual(self.req("patch", f"/api/controle/categorias/{cat['id']}", adm, {"nome": ""}).status_code, 422)

        u, s = self.montar_local(adm, "Unid Cat", "Setor Cat")
        eq = self.novo_equipamento(adm, u, s, "Logi", "CAT1", categoria=cat["id"])
        self.assertEqual(eq["categoria"], "teclado")
        r = self.req("delete", f"/api/controle/categorias/{cat['id']}", adm)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.get_json()["equipamentos_movidos"], 1)
        eq2 = self.req("get", f"/api/controle/equipamentos/{eq['id']}", adm).get_json()["equipamento"]
        self.assertEqual(eq2["categoria_id"], 1)
        self.assertEqual(self.req("delete", f"/api/controle/categorias/{cat['id']}", adm).status_code, 404)

    def test_icones(self):
        adm = self.admin()
        lista = self.req("get", "/api/controle/icones", adm).get_json()
        self.assertGreaterEqual(lista["total"], 22)
        r = self.req("post", "/api/controle/icones", adm, {"classe": "bi bi-Mouse2", "nome": "Mouse 2"})
        self.assertEqual(r.status_code, 201, r.get_json())
        self.assertEqual(r.get_json()["icone"]["classe"], "bi-mouse2")
        self.assertEqual(self.req("post", "/api/controle/icones", adm, {"classe": "mouse2"}).status_code, 409)
        self.assertEqual(self.req("post", "/api/controle/icones", adm, {"classe": "$$ruim"}).status_code, 400)
        r = self.req("post", "/api/controle/icones", adm, {"classe": "bi-sem-nome"})
        self.assertEqual(r.get_json()["icone"]["nome"], "Sem nome")

    def test_unidades_e_setores(self):
        adm = self.admin()
        self.novo_usuario("Comum2", "comum.loc@teste.com", "88999990003")
        comum = self.login("comum.loc@teste.com", "senha123")
        self.assertEqual(self.req("post", "/api/controle/unidades", comum, {"nome": "x"}).status_code, 403)

        r = self.req("post", "/api/controle/unidades", adm, {"nome": "  Campus   Norte "})
        self.assertEqual(r.status_code, 201)
        u = r.get_json()["unidade"]
        self.assertEqual(u["nome"], "Campus Norte")
        self.assertEqual(self.req("post", "/api/controle/unidades", adm, {"nome": "campus norte"}).status_code, 409)

        r = self.req("post", "/api/controle/setores", adm, {"id_unidade": u["id"], "nome": "Administração"})
        self.assertEqual(r.status_code, 201)
        s = r.get_json()["setor"]
        self.assertEqual(self.req("post", "/api/controle/setores", adm, {"id_unidade": u["id"], "nome": "administração"}).status_code, 409)
        self.assertEqual(self.req("post", "/api/controle/setores", adm, {"id_unidade": 9999, "nome": "X"}).status_code, 404)

        # mesmo nome de setor em outra unidade é permitido
        u2 = self.req("post", "/api/controle/unidades", adm, {"nome": "Campus Sul"}).get_json()["unidade"]
        s2 = self.req("post", "/api/controle/setores", adm, {"id_unidade": u2["id"], "nome": "Administração"}).get_json()["setor"]

        # usuário comum consulta (precisa para montar selects)
        self.assertEqual(self.req("get", "/api/controle/unidades", comum).status_code, 200)
        setores = self.req("get", f"/api/controle/setores?id_unidade={u['id']}", comum).get_json()["itens"]
        self.assertEqual([x["id"] for x in setores], [s["id"]])

        # equipamento na origem para testar mover setor de unidade
        eq = self.novo_equipamento(adm, u["id"], s["id"], "Lenovo", "LOC1")
        r = self.req("patch", f"/api/controle/setores/{s['id']}", adm, {"id_unidade": u2["id"]})
        self.assertEqual(r.status_code, 409)  # u2 já tem "Administração"
        r = self.req("patch", f"/api/controle/setores/{s['id']}", adm, {"nome": "Compras", "id_unidade": u2["id"]})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(r.get_json()["equipamentos_origem_atualizados"], 1)
        self.assertEqual(r.get_json()["equipamentos_atuais_atualizados"], 1)
        eq2 = self.req("get", f"/api/controle/equipamentos/{eq['id']}", adm).get_json()["equipamento"]
        self.assertEqual(eq2["origem"]["unidade"], "Campus Sul")
        self.assertEqual(eq2["atual"]["unidade"], "Campus Sul")
        self.assertEqual(self.req("patch", f"/api/controle/setores/{s['id']}", adm, {}).status_code, 422)

        r = self.req("patch", f"/api/controle/unidades/{u['id']}", adm, {"nome": "Campus Sul"})
        self.assertEqual(r.status_code, 409)
        self.assertEqual(self.req("patch", f"/api/controle/unidades/{u['id']}", adm, {"nome": "Campus Leste"}).status_code, 200)

        # exclusão lógica + reativação com o mesmo id
        r = self.req("delete", f"/api/controle/unidades/{u2['id']}", adm)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.get_json()["setores_excluidos"], 2)
        ativos = [x["id"] for x in self.req("get", "/api/controle/unidades", adm).get_json()["itens"]]
        self.assertNotIn(u2["id"], ativos)
        todos = [x["id"] for x in self.req("get", "/api/controle/unidades?incluir_excluidas=1", adm).get_json()["itens"]]
        self.assertIn(u2["id"], todos)
        r = self.req("post", "/api/controle/unidades", adm, {"nome": "campus sul"})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.get_json()["reativada"])
        self.assertEqual(r.get_json()["unidade"]["id"], u2["id"])
        self.assertEqual(self.req("delete", f"/api/controle/unidades/{u2['id']}", adm).status_code, 200)
        self.assertEqual(self.req("delete", f"/api/controle/unidades/{u2['id']}", adm).status_code, 404)
        self.assertEqual(self.req("delete", f"/api/controle/setores/{s2['id']}", adm).status_code, 404)  # já excluído junto


class TestEquipamentosEMovimentacoes(BaseAPI):
    def test_ciclo_completo(self):
        adm = self.admin()
        self.novo_usuario("Gestor", "gestor@teste.com", "88999990010")
        self.novo_usuario("Comum3", "comum3@teste.com", "88999990011")
        PESSOAS['gestor@teste.com']['perfil'] = 'atendente'
        gestor = self.login("gestor@teste.com", "senha123")
        comum = self.login("comum3@teste.com", "senha123")

        ua, sa = self.montar_local(adm, "Matriz", "TI")
        ub, sb = self.montar_local(adm, "Filial", "Recepção")

        # permissões
        corpo = {"categoria": 1, "marca": "X", "num_serie": "Y", "unidade_origem": ua, "setor_origem": sa}
        self.assertEqual(self.req("post", "/api/controle/equipamentos", comum, corpo).status_code, 403)
        self.assertEqual(self.req("post", "/api/controle/equipamentos", gestor, corpo).status_code, 201)

        # validações
        self.assertEqual(self.req("post", "/api/controle/equipamentos", adm, {**corpo, "categoria": 9999}).status_code, 422)
        self.assertEqual(self.req("post", "/api/controle/equipamentos", adm, {**corpo, "setor_origem": sb}).status_code, 422)  # setor de outra unidade
        self.assertEqual(self.req("post", "/api/controle/equipamentos", adm, {**corpo, "marca": ""}).status_code, 422)
        self.assertEqual(self.req("post", "/api/controle/equipamentos", adm, {**corpo, "categoria": "abc"}).status_code, 422)

        eq = self.novo_equipamento(adm, ua, sa, "  Dell  ", "ABC-123")
        self.assertEqual(eq["marca"], "dell")
        self.assertEqual(eq["num_serie"], "abc-123")
        self.assertEqual(eq["status"], "disponivel")
        self.assertEqual(eq["icone"], "bi-pc-display")
        self.assertEqual(eq["origem"]["unidade"], "Matriz")
        self.assertEqual(eq["atual"]["setor"], "TI")
        eid = eq["id"]

        # tipos
        tipos = self.req("get", "/api/controle/movimentacoes/tipos", comum).get_json()["itens"]
        self.assertIn("Empréstimo", tipos)

        base = {"id_periferico": eid, "responsavel": "Ana", "tel_responsavel": "(88) 91111-2222",
                "responsavel_destino": "Bruno", "tel_responsavel_destino": "88933334444"}

        def mover(tipo, **extra):
            r = self.req("post", "/api/controle/movimentacoes", comum, {**base, "tipo_transfer": tipo, **extra})
            self.assertEqual(r.status_code, 201, r.get_json())
            return r.get_json()

        # empréstimo com mudança de local
        r = mover("empréstimo", unid_dest=ub, setor_dest=sb, observacao="reunião")
        self.assertEqual(r["equipamento"]["status"], "emuso")
        self.assertEqual(r["equipamento"]["atual"]["unidade"], "Filial")
        self.assertEqual(r["equipamento"]["origem"]["unidade"], "Matriz")  # origem não muda
        mv = r["movimentacao"]
        self.assertEqual(mv["tipo_transfer"], "Empréstimo")               # nome oficial
        self.assertEqual(mv["destino"], {"unidade": "Filial", "setor": "Recepção"})
        self.assertEqual(mv["responsavel_origem"]["telefone"], "88911112222")
        self.assertEqual(mv["id_usuario"], id_local("comum3@teste.com"))
        self.assertRegex(mv["data_saida"], r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$")

        # retorno de empréstimo sem destino: mantém local atual, volta a disponível
        r = mover("RETORNO DE EMPRESTIMO")
        self.assertEqual(r["equipamento"]["status"], "disponivel")
        self.assertEqual(r["equipamento"]["atual"]["unidade"], "Filial")
        self.assertEqual(r["movimentacao"]["destino"], {"unidade": "", "setor": ""})

        r = mover("Remessa para Concerto")
        self.assertEqual(r["equipamento"]["status"], "manutencao")
        r = mover("Retorno de Concerto")
        self.assertEqual(r["equipamento"]["status"], "disponivel")
        r = mover("Transferência de Localização", unid_dest=ua, setor_dest=sa)
        self.assertEqual(r["equipamento"]["status"], "transferido")
        self.assertTrue(r["equipamento"]["transferido"])
        self.assertEqual(r["equipamento"]["atual"]["unidade"], "Matriz")
        r = mover("Retorno de Empréstimo")
        self.assertEqual(r["equipamento"]["status"], "disponivel")
        self.assertFalse(r["equipamento"]["transferido"])

        # filtros de equipamento
        mover("Evento")
        def ids(qs):
            return [e["id"] for e in self.req("get", "/api/controle/equipamentos" + qs, comum).get_json()["itens"]]
        self.assertIn(eid, ids("?status=emuso"))
        self.assertNotIn(eid, ids("?status=disponivel"))
        self.assertIn(eid, ids("?busca=ABC-1"))
        self.assertIn(eid, ids("?busca=dell&categoria=1"))
        self.assertNotIn(eid, ids("?busca=naoexiste"))
        self.assertIn(eid, ids(f"?unidade_atual={ua}&setor_atual={sa}"))
        self.assertNotIn(eid, ids(f"?unidade_atual={ub}"))
        self.assertEqual(ids("?categoria=abc"), [])
        self.assertEqual(self.req("get", "/api/controle/equipamentos?status=bobagem", comum).status_code, 422)

        # erros de movimentação
        self.assertEqual(self.req("post", "/api/controle/movimentacoes", comum, {**base, "tipo_transfer": "inventado"}).status_code, 422)
        self.assertEqual(self.req("post", "/api/controle/movimentacoes", comum, {**base, "tipo_transfer": ""}).status_code, 422)
        self.assertEqual(self.req("post", "/api/controle/movimentacoes", comum, {**base, "id_periferico": 9999, "tipo_transfer": "Evento"}).status_code, 404)
        self.assertEqual(self.req("post", "/api/controle/movimentacoes", comum, {**base, "tipo_transfer": "Evento", "unid_dest": ua}).status_code, 422)
        self.assertEqual(self.req("post", "/api/controle/movimentacoes", comum, {**base, "tipo_transfer": "Evento", "unid_dest": ua, "setor_dest": sb}).status_code, 422)
        self.assertEqual(self.req("post", "/api/controle/movimentacoes", comum, {**base, "tipo_transfer": "Evento", "tel_responsavel": "12"}).status_code, 422)
        self.assertEqual(self.req("post", "/api/controle/movimentacoes", comum, {**base, "responsavel": "", "tipo_transfer": "Evento"}).status_code, 422)
        # falha não pode deixar o equipamento pela metade
        eq_atual = self.req("get", f"/api/controle/equipamentos/{eid}", comum).get_json()["equipamento"]
        self.assertEqual(eq_atual["status"], "emuso")

        # listagem/filtros de movimentação (inclui o bug do OR sem parênteses)
        eq_outro = self.novo_equipamento(adm, ua, sa, "HP", "ZZZ-999")
        self.req("post", "/api/controle/movimentacoes", comum, {
            "id_periferico": eq_outro["id"], "responsavel": "Carla", "tipo_transfer": "Baixa por Defeito",
            "responsavel_destino": "Daniel"})
        r = self.req("get", "/api/controle/movimentacoes?tipo=Evento", comum).get_json()
        self.assertTrue(r["total"] >= 1)
        self.assertTrue(all(m["tipo_transfer"] == "Evento" for m in r["itens"]))
        r = self.req("get", "/api/controle/movimentacoes?tipo=baixa por defeito&busca=daniel", comum).get_json()
        self.assertEqual(r["total"], 1)
        r = self.req("get", "/api/controle/movimentacoes?tipo=Evento&busca=daniel", comum).get_json()
        self.assertEqual(r["total"], 0)   # com o bug antigo (OR solto) isso traria resultados errados
        r = self.req("get", "/api/controle/movimentacoes?busca=zzz-999", comum).get_json()
        self.assertEqual(r["total"], 1)
        self.assertEqual(self.req("get", "/api/controle/movimentacoes?tipo=xpto", comum).status_code, 422)
        ids_mov = [m["id"] for m in self.req("get", "/api/controle/movimentacoes", comum).get_json()["itens"]]
        self.assertEqual(ids_mov, sorted(ids_mov, reverse=True))

        # baixa por defeito deixou o outro equipamento inativo
        self.assertEqual(self.req("get", f"/api/controle/equipamentos/{eq_outro['id']}", comum).get_json()["equipamento"]["status"], "inativo")

        # histórico do equipamento e do usuário
        hist = self.req("get", f"/api/controle/equipamentos/{eid}/movimentacoes", comum).get_json()
        self.assertEqual(hist["total"], 7)
        self.assertEqual(self.req("get", "/api/controle/equipamentos/9999/movimentacoes", comum).status_code, 404)
        self.assertEqual(self.c.get(f"/api/controle/equipamentos/{eid}/movimentacoes").status_code, 401)  # antes não exigia login
        meu = self.req("get", "/api/controle/usuarios/me/movimentacoes", comum).get_json()
        self.assertEqual(meu["total"], 8)
        self.assertEqual(self.req("get", "/api/controle/usuarios/me/movimentacoes", gestor).get_json()["total"], 0)

        # editar movimentação (só admin/gestor)
        mid = hist["itens"][0]["id"]
        self.assertEqual(self.req("patch", f"/api/controle/movimentacoes/{mid}", comum, {"responsavel_destino": "X"}).status_code, 403)
        r = self.req("patch", f"/api/controle/movimentacoes/{mid}", gestor,
                     {"responsavel_destino": "Novo Nome", "tel_responsavel_destino": "(88) 97777-6666"})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(r.get_json()["movimentacao"]["responsavel_destino"], {"nome": "Novo Nome", "telefone": "88977776666"})
        self.assertEqual(self.req("patch", f"/api/controle/movimentacoes/{mid}", gestor, {}).status_code, 422)
        self.assertEqual(self.req("patch", "/api/controle/movimentacoes/9999", gestor, {"responsavel_destino": "X"}).status_code, 404)
        self.assertEqual(self.req("get", f"/api/controle/movimentacoes/{mid}", comum).get_json()["movimentacao"]["responsavel_destino"]["nome"], "Novo Nome")
        self.assertEqual(self.req("get", "/api/controle/movimentacoes/9999", comum).status_code, 404)

        # dashboard
        d = self.req("get", "/api/controle/dashboard", comum).get_json()
        total = self.req("get", "/api/controle/equipamentos", comum).get_json()["itens"]
        self.assertEqual(d["resumo"]["total"], len(total))
        self.assertEqual(d["resumo"]["disponiveis"], sum(1 for e in total if e["status"] == "disponivel"))
        self.assertEqual(d["resumo"]["manutencao"], sum(1 for e in total if e["status"] == "manutencao"))
        self.assertEqual(d["resumo"]["em_uso"], sum(1 for e in total if e["status"] in ("emuso", "transferido")))
        self.assertEqual(len(self.req("get", "/api/controle/dashboard?limite=2", comum).get_json()["movimentacoes"]), 2)
        self.assertEqual(self.req("get", "/api/controle/dashboard?limite=abc", comum).status_code, 422)

    def test_editar_e_excluir_equipamento(self):
        adm = self.admin()
        u, s = self.montar_local(adm, "Unid Edit", "Setor Edit")
        u2, s2 = self.montar_local(adm, "Unid Edit 2", "Setor Edit 2")
        eq = self.novo_equipamento(adm, u, s, "Acer", "ED1")
        eid = eq["id"]

        self.assertEqual(self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {}).status_code, 422)
        self.assertEqual(self.req("patch", "/api/controle/equipamentos/9999", adm, {"marca": "x"}).status_code, 404)
        r = self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"marca": "Asus", "icone": "bi-laptop"})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual((r.get_json()["equipamento"]["marca"], r.get_json()["equipamento"]["icone"]), ("Asus", "bi-laptop"))
        r = self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"icone": "bi-nao-existe"})
        self.assertEqual(r.get_json()["equipamento"]["icone"], "bi-pc-display")  # ícone inválido vira o padrão
        self.assertEqual(self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"unidade_origem": u2}).status_code, 422)
        self.assertEqual(self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"unidade_origem": u2, "setor_origem": s}).status_code, 422)
        r = self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"unidade_origem": u2, "setor_origem": s2})
        self.assertEqual(r.get_json()["equipamento"]["origem"]["unidade"], "Unid Edit 2")
        self.assertEqual(self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"categoria": 9999}).status_code, 422)
        self.assertEqual(self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"status": "voando"}).status_code, 422)

        for status in ("manutencao", "emuso", "transferido", "inativo", "disponivel"):
            r = self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"status": status})
            self.assertEqual(r.get_json()["equipamento"]["status"], status, status)
        # "todos" = manter status; sem outro campo não há o que atualizar
        self.assertEqual(self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"status": "todos"}).status_code, 422)

        # voltar para disponível marca movimentações como devolvidas
        self.req("post", "/api/controle/movimentacoes", adm, {"id_periferico": eid, "responsavel": "A", "tipo_transfer": "Empréstimo"})
        self.req("patch", f"/api/controle/equipamentos/{eid}", adm, {"status": "disponivel"})
        hist = self.req("get", f"/api/controle/equipamentos/{eid}/movimentacoes", adm).get_json()["itens"]
        self.assertTrue(all(m["devolvido"] for m in hist))

        # exclusão lógica mantém histórico
        self.assertEqual(self.req("delete", f"/api/controle/equipamentos/{eid}", adm).status_code, 200)
        eq2 = self.req("get", f"/api/controle/equipamentos/{eid}", adm).get_json()["equipamento"]
        self.assertEqual(eq2["status"], "inativo")
        self.assertEqual(self.req("get", f"/api/controle/equipamentos/{eid}/movimentacoes", adm).get_json()["total"], 1)
        self.assertEqual(self.req("delete", "/api/controle/equipamentos/9999", adm).status_code, 404)

class TestIntegracao(BaseAPI):
    papeis = {"admin": "admin", "atendente": "gestor"}  # padrão de produção

    def test_sessao_e_perfis(self):
        self.assertEqual(self.c.get("/api/controle/equipamentos").status_code, 401)
        comum = pessoa("solicitante@teste.com", "usuario")
        self.assertEqual(self.req("get", "/api/controle/equipamentos", comum).status_code, 403)
        tecnico = pessoa("tecnico@teste.com", "atendente")
        resposta = self.req("get", "/api/controle/dashboard", tecnico)
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(resposta.headers["Cache-Control"], "no-store")

    def test_primeiro_acesso_simultaneo(self):
        tecnico = pessoa("paralelo@teste.com", "atendente")
        self.req("get", "/api/controle/categorias", self.admin())
        app = self.c.application
        cabecalho = {"Authorization": f"Bearer {tecnico}"}
        with ThreadPoolExecutor(8) as grupo:
            codigos = list(grupo.map(lambda _: app.test_client().get("/api/controle/categorias", headers=cabecalho).status_code, range(40)))
        self.assertEqual(set(codigos), {200})

    def test_cadastros_iniciais_permitem_cadastrar(self):
        adm = self.admin()
        def itens(rota):
            return self.req("get", f"/api/controle/{rota}", adm).get_json()["itens"]
        categorias = {c["nome"]: c["id"] for c in itens("categorias")}
        self.assertTrue({"computador", "acessório", "notebook"} <= set(categorias))
        unidade = next(u for u in itens("unidades") if u["nome"] == "Faculdade Luciano Feijão")
        setores = [s for s in itens("setores") if s["id_unidade"] == unidade["id"]]
        self.assertEqual(len(setores), len(core.SETORES))
        r = self.req("post", "/api/controle/equipamentos", adm, {
            "categoria": categorias["computador"], "marca": "Dell", "num_serie": "INI-1",
            "unidade_origem": unidade["id"], "setor_origem": setores[0]["id"]})
        self.assertEqual(r.status_code, 201, r.get_json())
        # excluir e reiniciar não traz o item de volta
        self.assertEqual(self.req("delete", f"/api/controle/categorias/{categorias['projetor']}", adm).status_code, 200)
        banco.iniciar_banco()
        self.assertNotIn("projetor", [c["nome"] for c in itens("categorias")])
        self.assertEqual(len(itens("unidades")), 1)

    def test_banco_existente_mantem_historico(self):
        tecnico = pessoa("antigo@teste.com", "atendente", "Antigo")
        self.req("get", "/api/controle/categorias", self.admin())
        con = sqlite3.connect(banco.CAMINHO_BANCO)
        antigo = con.execute("INSERT INTO usuario (name_user,email_user,senha_user,tel_user) VALUES ('A','antigo@teste.com','x','88999990000')").lastrowid
        con.commit()
        con.close()
        self.req("get", "/api/controle/categorias", tecnico)
        self.assertEqual(id_local(tecnico), antigo)


if __name__ == '__main__':
    unittest.main()
