import http.cookiejar
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest.mock import patch

from server import Handler, ThreadingHTTPServer, create_worker, initialize


class LocalWorkspaceTest(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch('server.DATABASE', Path(directory) / 'test.sqlite3'))
        initialize()
        for name in ('worker-a', 'worker-b'):
            create_worker(name, 'fictional-test-passphrase')
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.thread.join, 2)
        self.addCleanup(self.server.shutdown)

    def request(self, client, path, method='GET', data=None, headers=None):
        request = urllib.request.Request(
            f'http://127.0.0.1:{self.server.server_port}{path}',
            json.dumps(data).encode() if data is not None else None,
            {'Content-Type': 'application/json', **(headers or {})}, method=method,
        )
        try:
            result = client.open(request, timeout=5)
        except urllib.error.HTTPError as error:
            result = error
        with result:
            return result.code, json.load(result)

    def test_accounts_isolate_workspaces_and_reject_stale_writes(self):
        def client():
            return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

        worker_a, worker_b = client(), client()
        self.assertEqual(self.request(worker_a, '/api/workspace')[0], 401)
        self.assertEqual(self.request(worker_a, '/api/session', 'POST', {'username': 'worker-a', 'password': 'incorrect-password'})[0], 401)
        for connection, name in ((worker_a, 'worker-a'), (worker_b, 'worker-b')):
            self.assertEqual(self.request(connection, '/api/session', 'POST', {'username': name, 'password': 'fictional-test-passphrase'}), (200, {'worker': name}))

        payload = {'revision': 0, 'workspace': {'patients': [{'id': 'test-patient', 'name': 'Fictional patient'}], 'records': [{'name': 'Fictional patient', 'date': '2030-12-01'}], 'tasks': [{'id': 'test-task', 'kind': 'incentive', 'name': 'Fictional claim', 'date': '2030-12-01', 'amountPaise': 15000, 'done': False}]}}
        self.assertEqual(self.request(worker_a, '/api/workspace', 'PUT', payload, {'Origin': 'https://elsewhere.example'})[0], 403)
        self.assertEqual(self.request(worker_a, '/api/workspace', 'PUT', payload), (200, {'revision': 1}))
        self.assertEqual(self.request(worker_a, '/api/workspace', 'PUT', payload), (200, {'revision': 1}))
        different = {'revision': 0, 'workspace': {'patients': [], 'records': [], 'tasks': []}}
        self.assertEqual(self.request(worker_a, '/api/workspace', 'PUT', different)[0], 409)
        self.assertEqual(self.request(worker_a, '/api/workspace')[1], {'revision': 1, 'workspace': payload['workspace']})
        self.assertEqual(self.request(worker_b, '/api/workspace')[1], {'revision': 0, 'workspace': {'patients': [], 'records': []}})
        self.assertEqual(self.request(worker_a, '/api/session', 'DELETE')[0], 200)
        self.assertEqual(self.request(worker_a, '/api/workspace')[0], 401)
