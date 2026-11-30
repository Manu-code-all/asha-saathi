"""Local Asha Saathi demonstration server. Use fictional records only."""

import argparse
import getpass
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from http import HTTPStatus
from http.cookies import CookieError, SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
DATABASE = Path(os.environ.get('ASHA_DATABASE', Path.home() / '.asha-saathi' / 'demo.sqlite3'))
STATIC = {'/', '/index.html', '/style.css', '/app.mjs', '/visits.mjs', '/record-form.mjs', '/workspace.mjs', '/sync.mjs', '/care.mjs', '/schedule.mjs', '/sw.js', '/manifest.webmanifest', '/icons/asha-192.png', '/icons/asha-512.png', '/assets/greeting.webp', '/assets/noto-sans-devanagari.woff', '/assets/noto-sans-devanagari-OFL.txt'}
COOKIE = 'asha_demo_session'
SESSION_SECONDS = 8 * 60 * 60
MAX_BODY = 2 * 1024 * 1024
USERNAME = re.compile(r'[a-z0-9][a-z0-9._-]{2,63}')


@contextmanager
def database():
    connection = sqlite3.connect(DATABASE)
    try:
        connection.execute('PRAGMA foreign_keys = ON')
        with connection:
            yield connection
    finally:
        connection.close()


def initialize():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    with database() as db:
        db.executescript('''
            CREATE TABLE IF NOT EXISTS workers (
                username TEXT PRIMARY KEY, salt BLOB NOT NULL, digest BLOB NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash BLOB PRIMARY KEY, username TEXT NOT NULL REFERENCES workers(username), expires INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS workspaces (
                username TEXT PRIMARY KEY REFERENCES workers(username), revision INTEGER NOT NULL, payload TEXT NOT NULL
            );
        ''')


def password_digest(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1)


def create_worker(username, password):
    if not USERNAME.fullmatch(username) or not 12 <= len(password) <= 256:
        raise ValueError('Use a 3–64 character lowercase username and a 12–256 character passphrase.')
    salt = secrets.token_bytes(16)
    with database() as db:
        db.execute('INSERT INTO workers VALUES (?, ?, ?)', (username, salt, password_digest(password, salt)))


def valid_workspace(data):
    if not isinstance(data, dict) or set(data) not in ({'patients', 'records'}, {'patients', 'records', 'tasks'}):
        return False
    for collection in data.values():
        if not isinstance(collection, list) or len(collection) > 10000:
            return False
        if any(not isinstance(row, dict) or not isinstance(row.get('name'), str) or not row['name'].strip() or len(row['name']) > 80 for row in collection):
            return False
    if not all(isinstance(task.get('id'), str) and task['id'] and task.get('kind') in ('pregnancy', 'newborn', 'immunization', 'tb', 'incentive') and
               isinstance(task.get('date'), str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', task['date']) and
               type(task.get('amountPaise')) is int and 0 <= task['amountPaise'] <= 10_000_000 and isinstance(task.get('done'), bool)
               for task in data.get('tasks', [])):
        return False
    return all(isinstance(patient.get('id'), str) and patient['id'] for patient in data['patients']) and all(
        isinstance(record.get('date'), str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}', record['date']) for record in data['records']
    )


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json'}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def respond(self, status, payload, cookie=None):
        output = json.dumps(payload, allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(output)))
        if cookie:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self.wfile.write(output)

    def session_cookie(self, token, seconds):
        return f'{COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={seconds}'

    def session_hash(self):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get('Cookie', ''))
        except CookieError:
            return None
        token = cookie.get(COOKIE)
        if not token or not re.fullmatch(r'[\w-]{43}', token.value, re.ASCII):
            return None
        return hashlib.sha256(token.value.encode()).digest()

    def worker(self):
        token_hash = self.session_hash()
        with database() as db:
            row = db.execute('SELECT username FROM sessions WHERE token_hash = ? AND expires > ?', (token_hash, int(time.time()))).fetchone()
        return row[0] if row else None

    def read_json(self):
        if self.headers.get_content_type() != 'application/json':
            raise ValueError('Content-Type must be application/json.')
        length = int(self.headers.get('Content-Length', '0'))
        if not 0 < length <= MAX_BODY:
            raise ValueError('Request body is missing or too large.')
        data = json.loads(self.rfile.read(length))
        if not isinstance(data, dict):
            raise ValueError('Request body must be an object.')
        return data

    def allow_write(self):
        origin = self.headers.get('Origin')
        same_origin = self.headers.get('Sec-Fetch-Site') not in ('cross-site', 'same-site')
        return same_origin and (not origin or urlsplit(origin).netloc == self.headers.get('Host'))

    def login(self):
        data = self.read_json()
        username, password = data.get('username'), data.get('password')
        if not isinstance(username, str) or not USERNAME.fullmatch(username) or not isinstance(password, str) or not 12 <= len(password) <= 256:
            return self.respond(HTTPStatus.UNAUTHORIZED, {'error': 'invalid_login'})
        with database() as db:
            row = db.execute('SELECT salt, digest FROM workers WHERE username = ?', (username,)).fetchone()
            salt, digest = row or (bytes(16), bytes(64))
            if not hmac.compare_digest(password_digest(password, salt), digest) or not row:
                return self.respond(HTTPStatus.UNAUTHORIZED, {'error': 'invalid_login'})
            token = secrets.token_urlsafe(32)
            now = int(time.time())
            db.execute('DELETE FROM sessions WHERE expires <= ? OR token_hash = ?', (now, self.session_hash()))
            db.execute('INSERT INTO sessions VALUES (?, ?, ?)', (hashlib.sha256(token.encode()).digest(), username, now + SESSION_SECONDS))
        return self.respond(HTTPStatus.OK, {'worker': username}, self.session_cookie(token, SESSION_SECONDS))

    def workspace(self, method):
        username = self.worker()
        if not username:
            return self.respond(HTTPStatus.UNAUTHORIZED, {'error': 'sign_in_required'})
        if method == 'GET':
            with database() as db:
                row = db.execute('SELECT revision, payload FROM workspaces WHERE username = ?', (username,)).fetchone()
            revision, payload = row or (0, '{"patients":[],"records":[]}')
            return self.respond(HTTPStatus.OK, {'revision': revision, 'workspace': json.loads(payload)})
        data = self.read_json()
        revision, content = data.get('revision'), data.get('workspace')
        if type(revision) is not int or not 0 <= revision < 2**31 or not valid_workspace(content):
            raise ValueError('Invalid workspace or revision.')
        payload = json.dumps(content, allow_nan=False, sort_keys=True, separators=(',', ':'))
        with database() as db:
            db.execute('BEGIN IMMEDIATE')
            current = db.execute('SELECT revision, payload FROM workspaces WHERE username = ?', (username,)).fetchone()
            if revision != (current[0] if current else 0):
                if current and revision + 1 == current[0] and content == json.loads(current[1]):
                    return self.respond(HTTPStatus.OK, {'revision': current[0]})
                return self.respond(HTTPStatus.CONFLICT, {'error': 'revision_conflict'})
            db.execute('''INSERT INTO workspaces VALUES (?, ?, ?)
                ON CONFLICT(username) DO UPDATE SET revision = excluded.revision, payload = excluded.payload''', (username, revision + 1, payload))
        return self.respond(HTTPStatus.OK, {'revision': revision + 1})

    def api(self, method, path):
        try:
            if method != 'GET' and not self.allow_write():
                return self.respond(HTTPStatus.FORBIDDEN, {'error': 'same_origin_required'})
            if path == '/api/session':
                if method == 'GET':
                    return self.respond(HTTPStatus.OK, {'mode': 'local-demo', 'worker': self.worker()})
                if method == 'POST':
                    return self.login()
                if method == 'DELETE':
                    with database() as db:
                        db.execute('DELETE FROM sessions WHERE token_hash = ?', (self.session_hash(),))
                    return self.respond(HTTPStatus.OK, {'worker': None}, self.session_cookie('', 0))
            if path == '/api/workspace' and method in ('GET', 'PUT'):
                return self.workspace(method)
            return self.respond(HTTPStatus.NOT_FOUND, {'error': 'not_found'})
        except (ValueError, OverflowError):
            return self.respond(HTTPStatus.BAD_REQUEST, {'error': 'invalid_request'})
        except sqlite3.Error:
            return self.respond(HTTPStatus.SERVICE_UNAVAILABLE, {'error': 'storage_unavailable'})

    def do_GET(self):
        path = urlsplit(self.path).path
        if path.startswith('/api/'):
            return self.api('GET', path)
        if path in STATIC:
            return super().do_GET()
        return self.send_error(HTTPStatus.NOT_FOUND)

    def do_HEAD(self):
        if urlsplit(self.path).path in STATIC:
            return super().do_HEAD()
        return self.send_error(HTTPStatus.NOT_FOUND)

    def do_POST(self):
        self.api('POST', urlsplit(self.path).path)

    def do_PUT(self):
        self.api('PUT', urlsplit(self.path).path)

    def do_DELETE(self):
        self.api('DELETE', urlsplit(self.path).path)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bind', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--create-worker', metavar='USERNAME')
    args = parser.parse_args()
    initialize()
    if args.create_worker:
        password = getpass.getpass('Demo passphrase (12+ characters): ')
        if password != getpass.getpass('Repeat the passphrase: '):
            parser.error('Passphrases did not match.')
        try:
            create_worker(args.create_worker, password)
        except (ValueError, sqlite3.IntegrityError) as exc:
            parser.error('Worker name is already taken or the credentials are invalid.')
        print(f'Demo worker {args.create_worker} is ready.')
    else:
        with ThreadingHTTPServer((args.bind, args.port), Handler) as server:
            print(f'Asha Saathi local demo on {args.bind}:{args.port}', flush=True)
            server.serve_forever()
