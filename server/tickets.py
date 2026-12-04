"""Chamados: abertura, lote, agendamento, ações, edição e exclusão."""
import re

from flask import request

from .core import (CATEGORIAS, PRIORIDADES, SETORES, STATUS, HttpError, admin_audit, allow, audit, choice,
                   empty, fail, first, get, notify, notify_team, points, query, rows, schedule_date, sla,
                   text, to_id, transaction)

TICKET_SELECT = "SELECT c.*,(c.agendado_para IS NOT NULL AND c.agendado_para>NOW()) agendado,u.nome autor,t.nome atendente,a.status avaliacao_status FROM chamados c JOIN usuarios u ON u.id=c.usuario_id LEFT JOIN usuarios t ON t.id=c.atendente_id LEFT JOIN avaliacoes a ON a.chamado_id=c.id"


def load_ticket(value, user, lock=False):
    c = first('SELECT *,(agendado_para IS NOT NULL AND agendado_para>NOW()) agendado FROM chamados WHERE id=?' + (' FOR UPDATE' if lock else ''), [to_id(value)])
    if not c or (user['perfil'] == 'usuario' and c['usuario_id'] != user['id']):
        fail(404, 'Chamado não encontrado.')
    return c


def check_technician(value):
    if value and not first("SELECT id FROM usuarios WHERE id=? AND ativo=1 AND perfil IN ('admin','atendente')", [value]):
        fail(400, 'Técnico inválido.')


def delete_ticket(cid):
    for credit in rows('SELECT usuario_id,SUM(pontos) total FROM pontos_historico WHERE chamado_id=? GROUP BY usuario_id', [cid]):
        query('UPDATE usuarios SET pontos=GREATEST(0,pontos-?) WHERE id=?', [int(credit['total']), credit['usuario_id']])
    query('DELETE FROM pontos_historico WHERE chamado_id=?', [cid])
    query('DELETE FROM chamados WHERE id=?', [cid])


def create_ticket(b, user):
    if not isinstance(b, dict):
        fail(400, 'Dados do chamado inválidos.')
    subject = text(b.get('assunto'), 'Assunto', 150)
    description = text(b.get('descricao'), 'Descrição', 10000)
    sector = choice(get(b, 'setor', get(user, 'setor', SETORES[0])), SETORES, 'Setor')
    category = choice('Sem categoria' if get(b, 'categoria', '') == '' else b['categoria'], CATEGORIAS, 'Categoria')
    priority = choice(get(b, 'urgencia', 'media'), PRIORIDADES, 'Prioridade')
    admin = user['perfil'] == 'admin'
    author = to_id(b['usuario_id']) if admin and not empty(b.get('usuario_id')) else user['id']
    status = choice(get(b, 'status', 'aberto'), STATUS, 'Status') if admin else 'aberto'
    tech = to_id(b['atendente_id']) if admin and not empty(b.get('atendente_id')) and status != 'aberto' else None
    if tech == author:
        fail(400, 'O solicitante não pode ser o técnico responsável pelo próprio chamado.')
    if status == 'andamento' and not tech:
        fail(400, 'Selecione o técnico para atendimento em andamento.')
    scheduled = schedule_date(b.get('agendado_para'))
    if scheduled and (status != 'aberto' or tech):
        fail(400, 'Chamados agendados devem iniciar em espera e sem técnico.')
    if not first('SELECT id FROM usuarios WHERE id=? AND ativo=1', [author]):
        fail(400, 'Solicitante inválido.')
    check_technician(tech)
    hr, hs = sla(priority)
    cid = query("INSERT INTO chamados (usuario_id,assunto,descricao,setor,categoria,urgencia,status,atendente_id,resolvido_em,agendado_para,sla_primeira_resposta_em,sla_resolucao_em) VALUES (?,?,?,?,?,?,?,?,IF(?='resolvido',NOW(),NULL),?,DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR),DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR))",
                [author, subject, description, sector, category, priority, status, tech, status, scheduled, scheduled, hr, scheduled, hs])
    c = load_ticket(cid, user)
    audit(c, user['id'], 'abertura')
    if scheduled:
        audit(c, user['id'], 'agendamento', None, None, scheduled + ' (Brasília)')
    prefix = f'Chamado agendado para {scheduled} (Brasília)' if scheduled else 'Novo chamado'
    notify_team(cid, 'novo', f'{prefix} #{cid}: {subject}')
    if tech:
        notify(tech, cid, 'atribuido', f'Chamado #{cid} atribuído a você.')
    return cid


def ticket_action(cid, b, user):
    action = text(b.get('acao'), 'Ação', 40)

    def work():
        c = load_ticket(cid, user, True)
        team = user['perfil'] != 'usuario'
        actor = user['id']
        if action == 'agendar':
            if actor != c['usuario_id'] and user['perfil'] != 'admin':
                fail(403, 'Somente o solicitante ou administrador pode alterar o agendamento.')
            if c['status'] != 'aberto' or c['atendente_id']:
                fail(409, 'Só é possível agendar chamados em espera e sem técnico.')
            if c['sla_pausado_em']:
                fail(409, 'Retome o SLA antes de alterar o agendamento.')
            if 'agendado_para' not in b:
                fail(400, 'Informe a nova data ou cancele explicitamente o agendamento.')
            scheduled = schedule_date(b['agendado_para'])
            hr, hs = sla(c['urgencia'])
            if not scheduled and not c['agendado']:
                fail(409, 'Este chamado não tem um agendamento pendente.')
            query('UPDATE chamados SET agendado_para=?,sla_primeira_resposta_em=DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(COALESCE(?,NOW()),INTERVAL ? HOUR) WHERE id=?',
                  [scheduled, scheduled, hr, scheduled, hs, cid])
            audit(c, actor, 'agendamento' if scheduled else 'cancelamento_agendamento', None, None,
                  scheduled + ' (Brasília)' if scheduled else 'Disponível para atendimento agora')
            when = f'agendado para {scheduled} (Brasília)' if scheduled else 'disponível para atendimento agora'
            notify_team(cid, 'agendamento', f'Chamado #{cid}: {when}.')
            return
        if c['agendado'] and action != 'responder':
            fail(409, 'O chamado será liberado para atendimento no horário agendado.')
        if action in ('avaliar', 'revisar_avaliacao'):
            if actor != c['usuario_id'] or user['perfil'] != 'usuario':
                fail(403, 'Somente o solicitante pode avaliar.')
            if action == 'avaliar':
                if c['status'] != 'resolvido':
                    fail(409, 'Conclua o chamado antes de avaliar.')
                if first("SELECT id FROM avaliacoes WHERE chamado_id=? AND status='removida'", [cid]):
                    fail(409, 'Esta avaliação foi removida após revisão.')
                rating = b.get('nota')
                if isinstance(rating, bool) or not isinstance(rating, (int, str)) or not re.fullmatch(r'[1-5]', str(rating)):
                    fail(400, 'Escolha uma nota de 1 a 5.')
                query('INSERT INTO avaliacoes (chamado_id,usuario_id,tecnico_id,nota,comentario) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE nota=VALUES(nota),comentario=VALUES(comentario)',
                      [cid, actor, c['atendente_id'], int(rating), text(b.get('comentario'), 'Comentário', 4000, False)])
            else:
                reason = text(b.get('motivo_revisao'), 'Motivo')
                rating = first('SELECT id FROM avaliacoes WHERE chamado_id=? AND usuario_id=?', [cid, actor])
                if not rating:
                    fail(404, 'Avaliação não encontrada.')
                if first("SELECT id FROM avaliacao_revisoes WHERE avaliacao_id=? AND status='pendente'", [rating['id']]):
                    fail(409, 'Já existe uma revisão pendente.')
                query('UPDATE avaliacoes SET revisao_solicitada_em=NOW(),motivo_revisao=? WHERE id=?', [reason, rating['id']])
                query('INSERT INTO avaliacao_revisoes (avaliacao_id,solicitado_por,motivo) VALUES (?,?,?)', [rating['id'], actor, reason])
                notify_team(cid, 'revisao_avaliacao', f'Revisão de avaliação solicitada no chamado #{cid}.', True)
            audit(c, actor, action)
            return
        if c['status'] == 'resolvido':
            fail(409, 'Chamado já concluído.')
        if action == 'responder':
            query('INSERT INTO respostas (chamado_id,usuario_id,mensagem) VALUES (?,?,?)', [cid, actor, text(b.get('mensagem'), 'Mensagem', 10000)])
            if team:
                query('UPDATE chamados SET primeira_resposta_em=COALESCE(primeira_resposta_em,NOW()) WHERE id=?', [cid])
            target = c['usuario_id'] if team else c['atendente_id']
            if target:
                notify(target, cid, 'resposta', f'Nova resposta no chamado #{cid}.')
            else:
                notify_team(cid, 'resposta', f'Nova resposta no chamado #{cid}.', True)
            audit(c, actor, 'resposta')
            return
        if not team:
            fail(403, 'Ação restrita à equipe técnica.')
        if action == 'assumir':
            if c['usuario_id'] == actor:
                fail(403, 'Você não pode assumir um chamado aberto por você.')
            if c['atendente_id']:
                fail(409, 'Outro técnico já assumiu este chamado.')
            query("UPDATE chamados SET atendente_id=?,status='andamento' WHERE id=?", [actor, cid])
            audit(c, actor, 'assumido', 'andamento', actor)
            notify(c['usuario_id'], cid, 'atribuido', f"Chamado #{cid} assumido por {user['nome']}.")
        elif action == 'resolver':
            if c['atendente_id'] != actor:
                fail(403, 'Somente quem assumiu pode concluir o chamado.')
            query("UPDATE chamados SET status='resolvido',resolvido_em=NOW() WHERE id=?", [cid])
            query('INSERT INTO pontos_historico (usuario_id,chamado_id,pontos,motivo) VALUES (?,?,?,?)', [actor, cid, points(c['urgencia']), 'Chamado concluído'])
            query('UPDATE usuarios SET pontos=pontos+? WHERE id=?', [points(c['urgencia']), actor])
            audit(c, actor, 'resolvido', 'resolvido')
            notify(c['usuario_id'], cid, 'resolvido', f'Chamado #{cid} concluído. Avalie o atendimento.')
        elif action == 'transferir':
            target = to_id(b['novo_tecnico_id']) if not empty(b.get('novo_tecnico_id')) else None
            team_name = text(b.get('equipe'), 'Equipe', 80, False)
            reason = text(b.get('motivo_transferencia'), 'Motivo')
            if target == c['usuario_id']:
                fail(400, 'O solicitante não pode ser o técnico responsável pelo próprio chamado.')
            if not target and not team_name:
                fail(400, 'Informe o técnico ou a equipe de destino.')
            check_technician(target)
            status = 'andamento' if target else 'aberto'
            query('UPDATE chamados SET atendente_id=?,equipe=?,status=? WHERE id=?', [target, team_name or None, status, cid])
            audit(c, actor, 'transferencia', status, target, reason)
            notify(target, cid, 'atribuido', f'Chamado #{cid} transferido para você.')
            notify(c['usuario_id'], cid, 'transferido', f'Atendimento do chamado #{cid} atualizado.')
        elif action == 'escalonar':
            reason = text(b.get('motivo_escalonamento'), 'Motivo')
            if c['urgencia'] != 'alta':
                hr, hs = sla('alta')
                # Escalonar pode encurtar um prazo existente, nunca estendê-lo.
                query("""UPDATE chamados SET urgencia='alta',
                    sla_primeira_resposta_em=IF(primeira_resposta_em IS NULL,LEAST(COALESCE(sla_primeira_resposta_em,'9999-12-31'),DATE_ADD(COALESCE(sla_pausado_em,NOW()),INTERVAL ? HOUR)),sla_primeira_resposta_em),
                    sla_resolucao_em=LEAST(COALESCE(sla_resolucao_em,'9999-12-31'),DATE_ADD(COALESCE(sla_pausado_em,NOW()),INTERVAL ? HOUR)) WHERE id=?""", [hr, hs, cid])
            audit(c, actor, 'escalonamento', c['status'], c['atendente_id'], reason)
        elif action == 'pausar_sla':
            if user['perfil'] != 'admin':
                fail(403, 'Somente administradores podem pausar SLA.')
            if not c['sla_pausado_em']:
                query('UPDATE chamados SET sla_pausado_em=NOW() WHERE id=?', [cid])
            else:
                query('UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(sla_primeira_resposta_em,INTERVAL TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()) SECOND),sla_resolucao_em=DATE_ADD(sla_resolucao_em,INTERVAL TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()) SECOND),sla_pausado_segundos=sla_pausado_segundos+TIMESTAMPDIFF(SECOND,sla_pausado_em,NOW()),sla_pausado_em=NULL WHERE id=?', [cid])
            audit(c, actor, 'pausa_retomada_sla')
        else:
            fail(400, 'Ação desconhecida.')

    transaction(work)


def update_ticket(cid, b, user):
    def work():
        c = load_ticket(cid, user, True)
        subject = text(get(b, 'assunto', c['assunto']), 'Assunto', 150)
        description = text(get(b, 'descricao', c['descricao']), 'Descrição', 10000)
        sector = choice(get(b, 'setor', c['setor']), SETORES, 'Setor')
        category = choice(get(b, 'categoria', c['categoria']), CATEGORIAS, 'Categoria')
        priority = choice(get(b, 'urgencia', c['urgencia']), PRIORIDADES, 'Prioridade')
        status = choice(get(b, 'status', c['status']), STATUS, 'Status')
        author = to_id(get(b, 'usuario_id', c['usuario_id']))
        if 'atendente_id' in b:
            tech = to_id(b['atendente_id']) if not empty(b['atendente_id']) else None
        else:
            tech = c['atendente_id']
        if status == 'aberto':
            tech = None
        if tech == author:
            fail(400, 'O solicitante não pode ser o técnico responsável pelo próprio chamado.')
        if status == 'andamento' and not tech:
            fail(400, 'Chamado em andamento precisa de técnico.')
        check_technician(tech)
        if c['agendado'] and (status != 'aberto' or tech):
            fail(409, 'Cancele o agendamento antes de iniciar o atendimento.')
        if not first('SELECT id FROM usuarios WHERE id=? AND ativo=1', [author]):
            fail(400, 'Solicitante inválido.')
        query("UPDATE chamados SET usuario_id=?,assunto=?,descricao=?,setor=?,categoria=?,urgencia=?,status=?,atendente_id=?,resolvido_em=IF(?='resolvido',COALESCE(resolvido_em,NOW()),NULL) WHERE id=?",
              [author, subject, description, sector, category, priority, status, tech, status, cid])
        hr, hs = sla(priority)
        if c['agendado']:
            query('UPDATE chamados SET sla_primeira_resposta_em=DATE_ADD(agendado_para,INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(agendado_para,INTERVAL ? HOUR) WHERE id=?', [hr, hs, cid])
        if c['status'] == 'resolvido' and status != 'resolvido':
            query('UPDATE chamados SET reaberturas=reaberturas+1,primeira_resposta_em=NULL,sla_pausado_em=NULL,sla_pausado_segundos=0,sla_primeira_resposta_em=DATE_ADD(NOW(),INTERVAL ? HOUR),sla_resolucao_em=DATE_ADD(NOW(),INTERVAL ? HOUR) WHERE id=?', [hr, hs, cid])
            notify(author, cid, 'reaberto', f'Chamado #{cid} reaberto.')
        if tech != c['atendente_id']:
            notify(tech, cid, 'atribuido', f'Chamado #{cid} atribuído a você.')
        audit(c, user['id'], 'edicao_admin', status, tech)

    transaction(work)


def page_offset(value):
    return (min(to_id(value), 100000) - 1) * 30


def list_tickets(user):
    args = request.args
    where, params = [], []
    if user['perfil'] == 'usuario':
        where.append('c.usuario_id=?')
        params.append(user['id'])
    for key in ('status', 'setor', 'urgencia', 'categoria'):
        if not empty(args.get(key)):
            where.append(f'c.{key}=?')
            params.append(text(args[key], key, 80))
    if args.get('meus') == '1':
        where.append('c.atendente_id=?')
        params.append(user['id'])
    if args.get('agendados') == '1':
        where.append('c.agendado_para>NOW()')
    if args.get('agendados') == '0':
        where.append('(c.agendado_para IS NULL OR c.agendado_para<=NOW())')
    if not empty(args.get('q')):
        where.append('(c.assunto LIKE ? OR c.descricao LIKE ?)')
        term = '%' + text(args['q'], 'Busca', 150) + '%'
        params += [term, term]
    view = args.get('visao', '')
    order = 'c.criado_em DESC,c.id DESC'
    if view != '':
        allow(user, 'atendente', 'admin')
        available = '(c.agendado_para IS NULL OR c.agendado_para<=NOW())'
        unassigned = f"c.status='aberto' AND c.atendente_id IS NULL AND {available}"
        by_priority = "FIELD(c.urgencia,'alta','media','baixa'),c.criado_em,c.id"
        if view == 'fila':
            where.append(unassigned)
            order = by_priority
        elif view == 'sla':
            assigned = "c.status='andamento'"
            if user['perfil'] != 'admin':
                assigned += ' AND c.atendente_id=?'
                params.append(user['id'])
            where.append(f'(({unassigned}) OR ({assigned}))')
            where.append('c.sla_pausado_em IS NULL AND ((c.primeira_resposta_em IS NULL AND c.sla_primeira_resposta_em<=DATE_ADD(NOW(),INTERVAL 4 HOUR)) OR c.sla_resolucao_em<=DATE_ADD(NOW(),INTERVAL 4 HOUR))')
            order = by_priority
        elif view in ('meus', 'concluidos'):
            where.append('c.atendente_id=? AND c.status=?')
            params += [user['id'], 'andamento' if view == 'meus' else 'resolvido']
            if view == 'concluidos':
                order = 'c.resolvido_em DESC,c.id DESC'
        elif view == 'agendados':
            where.append('c.agendado_para>NOW()')
            order = 'c.agendado_para,c.id'
        else:
            fail(400, 'Visão de chamados inválida.')
    clause = ' WHERE ' + ' AND '.join(where) if where else ''
    if 'pagina' in args:
        offset = page_offset(args['pagina'])
        total = first('SELECT COUNT(*) total FROM chamados c' + clause, params)
        items = rows(f'{TICKET_SELECT}{clause} ORDER BY {order} LIMIT 30 OFFSET {offset}', params)
        return {'items': items, 'total': int(total['total'])}
    return rows(f'{TICKET_SELECT}{clause} ORDER BY {order} LIMIT 500', params)


def create_batch(items, user):
    if not isinstance(items, list) or not 1 <= len(items) <= 20:
        fail(400, 'Envie de 1 a 20 chamados por vez.')

    def work():
        ids = []
        for number, item in enumerate(items, 1):
            try:
                ids.append(create_ticket(item, user))
            except HttpError as error:
                raise HttpError(error.status, f'Chamado {number}: {error.message}') from error
        return ids

    return transaction(work)


def ticket_routes(path, method, body, user):
    if path == '/chamados/avaliacoes-pendentes' and method == 'GET':
        allow(user, 'usuario')
        clause = " WHERE c.usuario_id=? AND c.status='resolvido' AND NOT EXISTS (SELECT 1 FROM avaliacoes a WHERE a.chamado_id=c.id)"
        total = first('SELECT COUNT(*) total FROM chamados c' + clause, [user['id']])
        offset = page_offset(request.args.get('pagina', 1))
        items = rows('SELECT c.id,c.assunto,c.resolvido_em,t.nome atendente FROM chamados c LEFT JOIN usuarios t ON t.id=c.atendente_id' + clause + f' ORDER BY c.resolvido_em DESC,c.id DESC LIMIT 30 OFFSET {offset}', [user['id']])
        return {'items': items, 'total': int(total['total'])}, 200
    if path == '/chamados':
        if method == 'GET':
            return list_tickets(user), 200
        if method == 'POST':
            return {'id': transaction(lambda: create_ticket(body, user))}, 201
    if path == '/chamados/lote' and method == 'POST':
        ids = create_batch(body.get('chamados'), user)
        return {'ids': ids, 'total': len(ids)}, 201
    match = re.fullmatch(r'/chamados/([^/]+)(/acoes)?', path)
    if match:
        cid = to_id(match[1])
        if match[2]:
            if method == 'POST':
                ticket_action(cid, body, user)
                return {'mensagem': 'Chamado atualizado.'}, 200
            return None
        if method == 'GET':
            load_ticket(cid, user)
            c = first(TICKET_SELECT + ' WHERE c.id=?', [cid])
            c['respostas'] = rows('SELECT r.*,u.nome,u.perfil FROM respostas r JOIN usuarios u ON u.id=r.usuario_id WHERE chamado_id=? ORDER BY r.criado_em,r.id', [cid])
            c['auditoria'] = rows('SELECT a.*,u.nome ator FROM auditoria_chamados a LEFT JOIN usuarios u ON u.id=a.ator_id WHERE chamado_id=? ORDER BY a.id DESC LIMIT 100', [cid])
            c['avaliacao'] = first('SELECT * FROM avaliacoes WHERE chamado_id=?', [cid])
            return c, 200
        if method == 'PUT':
            allow(user, 'admin')
            update_ticket(cid, body, user)
            return {'mensagem': 'Chamado atualizado.'}, 200
        if method == 'DELETE':
            allow(user, 'admin')

            def work():
                load_ticket(cid, user, True)
                delete_ticket(cid)
                admin_audit(user['id'], 'chamado_excluido', f'Chamado #{cid} excluído.')

            transaction(work)
            return None, 204
    return None
