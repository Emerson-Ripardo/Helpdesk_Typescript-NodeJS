import re
import unittest

from server import core
from server.app import create_app


class Regras(unittest.TestCase):
    def rejects(self, work):
        with self.assertRaises(core.HttpError):
            work()

    def test_sla_e_pontos(self):
        self.assertEqual([core.sla(p) for p in core.PRIORIDADES], [(16, 120), (8, 48), (4, 24)])
        self.assertEqual([core.points(p) for p in core.PRIORIDADES], [20, 30, 50])

    def test_validacoes(self):
        for value in (None, [], {}, 0, -1, '1 OR 1=1', '2.5', '9007199254740992', True):
            self.rejects(lambda: core.to_id(value))
        self.assertEqual(core.to_id('12'), 12)
        self.rejects(lambda: core.text(' ', 'Assunto'))
        self.rejects(lambda: core.text('abcd', 'Assunto', 3))
        self.rejects(lambda: core.choice('urgente', core.PRIORIDADES, 'Prioridade'))
        self.assertEqual(core.text(' ação ', 'Assunto', 4), 'ação')

    def test_agendamento(self):
        self.assertEqual(core.schedule_date('2099-01-02T09:30'), '2099-01-02 09:30:00')
        self.assertIsNone(core.schedule_date(''))
        for value in ('2000-01-01T10:00', '2099-02-30T10:00', '2099-01-01T24:00', '2099-01-01T10:00Z', 42):
            self.rejects(lambda: core.schedule_date(value))

    def test_csv_e_sql(self):
        out = core.to_csv([{'assunto': '=1+1', 'descricao': 'Texto "com aspas"', 'n': 4}])
        self.assertTrue(out.startswith('﻿'))
        self.assertIn('"\'=1+1"', out)
        self.assertIn('""com aspas""', out)
        self.assertEqual(core.prepare("a=? AND DATE_FORMAT(b,'%Y')"), "a=%s AND DATE_FORMAT(b,'%%Y')")


class Http(unittest.TestCase):
    """Rotas que não precisam de banco."""

    def setUp(self):
        self.client = create_app().test_client()

    def test_arquivos_privados(self):
        for path in ('/.env', '/server/core.py', '/database/schema.sql', '/../.env', '/assets/%2e%2e/%2e%2e/.env'):
            self.assertEqual(self.client.get(path).status_code, 404, path)

    def test_api(self):
        response = self.client.get('/api')
        self.assertEqual(response.get_json()['backend'], 'Python')
        self.assertEqual(response.headers['Cache-Control'], 'no-store')
        self.assertEqual(response.headers['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(self.client.get('/api/chamados').status_code, 401)
        for body in ('{', '[]', 'null', '{"a":NaN}'):
            self.assertEqual(self.client.post('/api/auth/login', data=body).status_code, 400, body)
        self.assertEqual(self.client.post('/api/auth/login', data='x' * 262145).status_code, 413)
        self.assertEqual(self.client.get('/assets/style.css').status_code, 200)


if __name__ == '__main__':
    unittest.main()
