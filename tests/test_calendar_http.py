"""Exercise the real calendar endpoint against an isolated SQLite fixture, never production."""
import http.cookiejar
import json
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


def php_string(value):
    return "'" + str(value).replace('\\', '/').replace("'", "\\'") + "'"


class CalendarHttpTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(prefix='soublu-calendar-')
        directory = Path(cls.tmp.name)
        php = shutil.which('php')
        cls.command = [php]
        drivers = subprocess.check_output([php, '-r', 'echo implode(",",PDO::getAvailableDrivers());'], text=True)
        if 'sqlite' not in drivers:
            ext = Path(php).parent / 'ext'
            cls.command += ['-d', f'extension_dir={ext}', '-d', 'extension=pdo_sqlite']
        bootstrap = directory / 'bootstrap.php'
        bootstrap.write_text("<?php\nfunction soublu_pdo(): PDO {$p=new PDO('sqlite:' . " + php_string(directory / 'fixture.sqlite') + ");$p->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);$p->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE,PDO::FETCH_ASSOC);return $p;}\ndate_default_timezone_set('America/Sao_Paulo');\n", encoding='utf-8')
        seed = """<?php
require __DIR__.'/bootstrap.php';$p=soublu_pdo();
$p->exec('CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT,email TEXT,matricula TEXT,password TEXT,role TEXT,active INTEGER,admin_id TEXT)');
$p->exec('CREATE TABLE calendar_events(id TEXT PRIMARY KEY,owner_id TEXT,title TEXT,notes TEXT,event_date TEXT,event_time TEXT,color TEXT,category_id TEXT,client_status TEXT,version INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,deleted_at TEXT)');
$p->exec('CREATE TABLE calendar_categories(id TEXT PRIMARY KEY,owner_id TEXT,name TEXT,name_key TEXT,color TEXT,UNIQUE(owner_id,name_key))');
$q=$p->prepare('INSERT INTO users VALUES (?,?,?,?,?,?,1,?)');
foreach([['m','master',null],['s','supervisor','m'],['a','vendedor','s'],['b','vendedor','s'],['x','vendedor','m']] as $u)$q->execute([$u[0],$u[0],$u[0].'@example.test',$u[0],password_hash('fixture-password',PASSWORD_DEFAULT),$u[1],$u[2]]);
"""
        (directory / 'seed.php').write_text(seed, encoding='utf-8')
        subprocess.run(cls.command + [str(directory / 'seed.php')], check=True, capture_output=True)
        endpoint = (ROOT / 'api/calendar.php').read_text(encoding='utf-8')
        endpoint = endpoint.replace("__DIR__.'/bootstrap.php'", php_string(bootstrap)).replace("__DIR__.'/lib/Calendar.php'", php_string(ROOT / 'api/lib/Calendar.php'))
        (directory / 'endpoint.php').write_text(endpoint, encoding='utf-8')
        (directory / 'router.php').write_text("<?php require __DIR__.'/endpoint.php';", encoding='utf-8')
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        cls.url = f'http://127.0.0.1:{port}/api/calendar.php'
        cls.process = subprocess.Popen(cls.command + ['-d', f'session.save_path={directory}', '-S', f'127.0.0.1:{port}', str(directory / 'router.php')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(60):
            try:
                cls.call(cls.client(), 'session')
                break
            except OSError:
                if cls.process.poll() is not None:
                    raise RuntimeError('Calendar test server failed to start')
                time.sleep(.05)
        else:
            raise RuntimeError('Calendar test server startup timed out')

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate()
        cls.process.wait(timeout=10)
        cls.tmp.cleanup()

    @staticmethod
    def client():
        return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    @classmethod
    def call(cls, client, action, data=None, csrf='', **params):
        req = urllib.request.Request(cls.url + '?' + urllib.parse.urlencode(dict(action=action, **params)), data=None if data is None else json.dumps(data).encode(), headers={'Content-Type': 'application/json', 'X-Calendar-CSRF': csrf})
        try:
            with client.open(req, timeout=5) as response:
                return response.status, json.load(response)
        except urllib.error.HTTPError as response:
            return response.code, json.load(response)

    def login(self, client, user):
        status, result = self.call(client, 'login', {'identifier': user, 'password': 'fixture-password'})
        self.assertEqual(status, 200, result)
        return result

    def test_isolation_csrf_and_ownership(self):
        a = self.client()
        self.assertEqual(self.call(a, 'events', owner='a', month='2026-12')[0], 401)
        auth = self.login(a, 'a')
        self.assertEqual([p['id'] for p in auth['people']], ['a'])
        self.assertEqual(self.call(a, 'events', owner='b', month='2026-12')[0], 403)
        data = dict(title='HTTP test', notes='Fixture only', event_date='2026-12-02', event_time='09:00', color='blue', client_status='aguardando_documentos')
        self.assertEqual(self.call(a, 'save', data)[0], 403)
        self.assertEqual(self.call(a, 'category_save', {'name': 'Filtro local', 'color': 'purple'})[0], 403)
        category_status, category = self.call(a, 'category_save', {'name': 'Filtro local', 'color': 'purple'}, auth['csrf'])
        self.assertEqual(category_status, 200)
        data['category_id'] = category['id']
        status, saved = self.call(a, 'save', data, auth['csrf'])
        self.assertEqual(status, 200)
        _, calendar = self.call(a, 'events', owner='a', month='2026-12')
        self.assertEqual(len(calendar['statuses']), 7)
        self.assertEqual(calendar['events'][0]['client_status'], 'aguardando_documentos')
        self.assertEqual(self.call(a, 'save', dict(data, client_status='invalid'), auth['csrf'])[0], 400)
        boss = self.client()
        leader = self.login(boss, 's')
        self.assertEqual({p['id'] for p in leader['people']}, {'s', 'a', 'b'})
        self.assertEqual(self.call(boss, 'events', owner='a', month='2026-12')[0], 200)
        self.assertEqual(self.call(boss, 'events', owner='x', month='2026-12')[0], 403)
        self.assertEqual(self.call(boss, 'delete', dict(id=saved['id'], version=1), leader['csrf'])[0], 409)
        self.assertEqual(self.call(a, 'save', dict(data, id=saved['id'], version=99), auth['csrf'])[0], 409)
        self.assertEqual(self.call(a, 'delete', dict(id=saved['id'], version=1), auth['csrf'])[0], 200)
        self.assertEqual(len(self.login(self.client(), 'm')['people']), 5)

    def test_existing_daily_cookie_does_not_discard_calendar_session(self):
        client = self.client()
        client.addheaders = [('Cookie', 'soublu_daily=unrelateddailysession123456789')]
        # CookieJar also sends the calendar cookie acquired through a regular login.
        self.login(client, 'm')
        # Replace the explicit header by a real daily cookie in the same jar.
        for handler in client.handlers:
            if isinstance(handler, urllib.request.HTTPCookieProcessor):
                jar = handler.cookiejar
                jar.set_cookie(http.cookiejar.Cookie(0,'soublu_daily','unrelateddailysession123456789',None,False,'127.0.0.1',False,False,'/',True,False,None,True,None,None,{}))
        client.addheaders = []
        status, result = self.call(client, 'session')
        self.assertEqual(status, 200, result)
        self.assertEqual(result['user']['id'], 'm')


if __name__ == '__main__':
    unittest.main()
