"""Demandas fixas por setor."""
import re

from flask import request

from .core import SETORES, allow, choice, empty, fail, first, query, rows, text, to_id, transaction


def demand_routes(path, method, body, user):
    if not path.startswith('/demandas'):
        return None
    allow(user, 'atendente', 'admin')
    args = request.args
    if path == '/demandas' and method == 'GET':
        where, params = [], []
        if user['perfil'] == 'admin':
            sector = choice(args.get('setor'), SETORES, 'Setor') if not empty(args.get('setor')) else None
        else:
            sector = user['setor']
        if sector:
            where.append('d.setor=?')
            params.append(sector)
        elif user['perfil'] != 'admin':
            return [], 200
        if not empty(args.get('status')):
            where.append('d.status=?')
            params.append(choice(args['status'], ['aberta', 'andamento', 'resolvida'], 'Status'))
        if not empty(args.get('q')):
            where.append('(d.titulo LIKE ? OR d.descricao LIKE ?)')
            term = '%' + text(args['q'], 'Busca', 150) + '%'
            params += [term, term]
        clause = ' WHERE ' + ' AND '.join(where) if where else ''
        return rows('SELECT d.*,u.nome publicador,t.nome atendente FROM demandas_fixas d LEFT JOIN usuarios u ON u.id=d.publicada_por LEFT JOIN usuarios t ON t.id=d.atendente_id' + clause + ' ORDER BY d.id DESC LIMIT 500', params), 200
    if path == '/demandas' and method == 'POST':
        sector = choice(body.get('setor'), SETORES, 'Setor') if user['perfil'] == 'admin' else user['setor']
        if not sector:
            fail(400, 'Solicite ao administrador o cadastro do setor no seu perfil.')
        new_id = query('INSERT INTO demandas_fixas (setor,titulo,descricao,publicada_por) VALUES (?,?,?,?)',
                       [sector, text(body.get('titulo'), 'Título', 150), text(body.get('descricao'), 'Descrição'), user['id']])
        return {'id': new_id}, 201
    match = re.fullmatch(r'/demandas/([^/]+)/acoes', path)
    if match and method == 'POST':
        did = to_id(match[1])
        action = choice(body.get('acao'), ['assumir', 'concluir'], 'Ação')

        def work():
            d = first('SELECT * FROM demandas_fixas WHERE id=? FOR UPDATE', [did])
            if not d or (user['perfil'] != 'admin' and d['setor'] != user['setor']):
                fail(404, 'Demanda não encontrada.')
            if action == 'assumir':
                if d['status'] != 'aberta' or d['atendente_id']:
                    fail(409, 'Demanda já assumida.')
                query("UPDATE demandas_fixas SET atendente_id=?,status='andamento',assumida_em=NOW() WHERE id=?", [user['id'], did])
            else:
                if d['status'] != 'andamento' or d['atendente_id'] != user['id']:
                    fail(403, 'Somente quem assumiu pode concluir.')
                query("UPDATE demandas_fixas SET status='resolvida',resolvida_em=NOW() WHERE id=?", [did])

        transaction(work)
        return {'mensagem': 'Demanda atualizada. Nenhum ponto foi creditado.'}, 200
    return None
