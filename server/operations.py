"""Painel, notificações, ranking, relatórios e revisões de avaliação."""
import os
import re
from datetime import datetime

from flask import Response, request

from .core import (NOTIFICATION_SECTOR_SCOPE, SETORES, admin_audit, allow, audit, check_sla, choice, fail,
                   first, now, query, rows, to_csv, to_id, transaction)

NOTIFICATION_RECIPIENT = """notificacoes n JOIN usuarios u ON u.id=n.usuario_id
    LEFT JOIN chamados c ON c.id=n.chamado_id"""
NOTIFICATION_FILTER = 'n.usuario_id=? AND ' + NOTIFICATION_SECTOR_SCOPE


def group(items, key):
    result = {}
    for item in items:
        name = item.get(key) or 'Sem técnico'
        result[name] = result.get(name, 0) + 1
    return result


def round_half_up(value):
    return int(value + 0.5)


def dashboard(user):
    own = user['perfil'] == 'usuario'
    where = ' WHERE usuario_id=?' if own else ''
    params = [user['id']] if own else []
    tickets = rows(f'SELECT status,COUNT(*) total FROM chamados{where} GROUP BY status', params)
    late = first('SELECT COUNT(*) total FROM chamados' + (where + ' AND' if where else ' WHERE') + " status<>'resolvido' AND sla_pausado_em IS NULL AND ((primeira_resposta_em IS NULL AND sla_primeira_resposta_em<NOW()) OR sla_resolucao_em<NOW())", params)
    if own:
        demands = {'total': 0}
    else:
        admin = user['perfil'] == 'admin'
        demands = first("SELECT COUNT(*) total FROM demandas_fixas WHERE status='aberta'" + ('' if admin else ' AND setor=?'), [] if admin else [user['setor']])
    return {'chamados': tickets, 'atrasados': late['total'], 'demandas_abertas': demands['total'], 'pontos': user['pontos']}


def sector_ranking():
    counts = rows("SELECT setor,COUNT(*) chamados FROM chamados WHERE status='resolvido' AND resolvido_em>=DATE_FORMAT(NOW(),'%Y-%m-01') GROUP BY setor")
    credits = rows("SELECT c.setor,u.nome,SUM(p.pontos) pts FROM pontos_historico p JOIN chamados c ON c.id=p.chamado_id JOIN usuarios u ON u.id=p.usuario_id WHERE p.criado_em>=DATE_FORMAT(NOW(),'%Y-%m-01') GROUP BY c.setor,u.id,u.nome ORDER BY pts DESC")
    result = []
    for name in SETORES:
        techs = [c for c in credits if c['setor'] == name]
        total = next((c['chamados'] for c in counts if c['setor'] == name), 0)
        result.append({'nome': name, 'chamados': total, 'pts': sum(int(t['pts']) for t in techs), 'tecnicos': techs})
    return sorted(result, key=lambda s: (-s['pts'], -s['chamados']))


def valid_date(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value):
        return False
    try:
        datetime.strptime(value, '%Y-%m-%d')
    except ValueError:
        return False
    return True


def report():
    args = request.args
    start = args.get('inicio', now().strftime('%Y-%m-01'))
    end = args.get('fim', now().strftime('%Y-%m-%d'))
    if not valid_date(start) or not valid_date(end) or start > end:
        fail(400, 'Informe um período válido (AAAA-MM-DD).')
    mode = choice(args.get('criterio', 'abertura'), ['abertura', 'conclusao'], 'Critério do relatório')
    column = 'c.resolvido_em' if mode == 'conclusao' else 'c.criado_em'
    tickets = rows(f"""SELECT c.id,c.criado_em,c.resolvido_em,c.setor,c.categoria,c.urgencia,c.status,c.reaberturas,c.sla_resolucao_em,u.nome solicitante,t.nome tecnico,TIMESTAMPDIFF(MINUTE,c.criado_em,c.primeira_resposta_em) minutos_primeira_resposta
        FROM chamados c JOIN usuarios u ON u.id=c.usuario_id LEFT JOIN usuarios t ON t.id=c.atendente_id
        WHERE {column}>=? AND {column}<DATE_ADD(?,INTERVAL 1 DAY) ORDER BY {column} DESC,c.id DESC""", [start, end])
    if args.get('formato') == 'csv':
        return Response(to_csv(tickets).encode('utf-8'), 200, {
            'Content-Disposition': 'attachment; filename="chamados.csv"',
            'Content-Type': 'text/csv; charset=utf-8'})
    ratings = rows("SELECT u.nome,ROUND(AVG(a.nota),2) media,COUNT(*) avaliacoes FROM avaliacoes a LEFT JOIN usuarios u ON u.id=a.tecnico_id WHERE a.status='ativa' GROUP BY u.id,u.nome")
    reviews = rows("SELECT r.*,a.chamado_id,a.nota,u.nome solicitante FROM avaliacao_revisoes r JOIN avaliacoes a ON a.id=r.avaliacao_id JOIN usuarios u ON u.id=r.solicitado_por WHERE r.status='pendente' ORDER BY r.id")
    history = rows('SELECT a.*,u.nome ator FROM auditoria_admin a LEFT JOIN usuarios u ON u.id=a.ator_id ORDER BY a.id DESC LIMIT 100')
    resolved = [c for c in tickets if c['status'] == 'resolvido']
    on_time = sum(1 for c in resolved if c['resolvido_em'] and c['sla_resolucao_em'] and c['resolvido_em'] <= c['sla_resolucao_em'])
    times = [c['minutos_primeira_resposta'] for c in tickets if c['minutos_primeira_resposta'] is not None]
    return {'inicio': start, 'fim': end, 'criterio': mode, 'chamados': tickets, 'avaliacoes': ratings,
            'revisoes': reviews, 'auditoria': history,
            'resolucao_no_prazo': round_half_up(on_time / len(resolved) * 100) if resolved else 0,
            'media_primeira_resposta_minutos': round_half_up(sum(times) / len(times)) if times else None,
            'reaberturas': sum(c['reaberturas'] for c in tickets),
            'categorias': group(tickets, 'categoria'), 'tecnicos': group(tickets, 'tecnico')}


def operation_routes(path, method, body, user):
    if path == '/notificacoes' and method == 'GET':
        if os.environ.get('SLA_WORKER_ENABLED') != '1':
            check_sla()
        return rows(f'SELECT n.* FROM {NOTIFICATION_RECIPIENT} WHERE {NOTIFICATION_FILTER} ORDER BY n.id DESC LIMIT 200', [user['id']]), 200
    if path == '/notificacoes/ler' and method == 'POST':
        query(f'UPDATE {NOTIFICATION_RECIPIENT} SET n.lida_em=COALESCE(n.lida_em,NOW()) WHERE {NOTIFICATION_FILTER}', [user['id']])
        return None, 204
    match = re.fullmatch(r'/notificacoes/([^/]+)/ler', path)
    if match and method == 'POST':
        # Confirmar uma segunda vez também é sucesso.
        params = [user['id'], to_id(match[1])]
        condition = NOTIFICATION_FILTER + ' AND n.id=?'
        if not first(f'SELECT n.id FROM {NOTIFICATION_RECIPIENT} WHERE {condition}', params):
            fail(404, 'Notificação não encontrada.')
        query(f'UPDATE {NOTIFICATION_RECIPIENT} SET n.lida_em=COALESCE(n.lida_em,NOW()) WHERE {condition}', params)
        return None, 204
    if path == '/painel' and method == 'GET':
        return dashboard(user), 200
    if path == '/ranking' and method == 'GET':
        allow(user, 'atendente', 'admin')
        if request.args.get('ver') == 'setores':
            return sector_ranking(), 200
        return rows("SELECT u.id,u.nome,COALESCE(SUM(p.pontos),0) pts FROM usuarios u LEFT JOIN pontos_historico p ON p.usuario_id=u.id AND p.criado_em>=DATE_FORMAT(NOW(),'%Y-%m-01') WHERE u.perfil='atendente' AND u.ativo=1 GROUP BY u.id,u.nome ORDER BY pts DESC,u.nome LIMIT 10"), 200
    if path == '/relatorios' and method == 'GET':
        allow(user, 'admin')
        result = report()
        return result if isinstance(result, Response) else (result, 200)
    match = re.fullmatch(r'/avaliacoes/revisoes/([^/]+)', path)
    if match and method == 'POST':
        allow(user, 'admin')
        rid = to_id(match[1])
        decision = choice(body.get('decision'), ['aceita', 'recusada'], 'Decisão')

        def work():
            r = first("SELECT r.*,a.chamado_id FROM avaliacao_revisoes r JOIN avaliacoes a ON a.id=r.avaliacao_id WHERE r.id=? AND r.status='pendente' FOR UPDATE", [rid])
            if not r:
                fail(404, 'Revisão pendente não encontrada.')
            query('UPDATE avaliacao_revisoes SET status=?,revisado_por=?,revisado_em=NOW() WHERE id=?', [decision, user['id'], rid])
            if decision == 'aceita':
                query("UPDATE avaliacoes SET status='removida' WHERE id=?", [r['avaliacao_id']])
            admin_audit(user['id'], 'revisao_avaliacao_' + decision, f'Revisão #{rid} {decision}.')
            c = first('SELECT * FROM chamados WHERE id=?', [r['chamado_id']])
            if c:
                audit(c, user['id'], 'revisao_avaliacao_' + decision)

        transaction(work)
        return {'mensagem': 'Revisão atualizada.'}, 200
    return None
