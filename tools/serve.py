"""本机看网站、在网页上改字、加照片、删页：python3 tools/serve.py，然后打开 http://localhost:4173

只听本机。字存进 js/moments.js，照片存进 photos/，删掉的挪进 .trash/（不进仓库，能找回来）。
只认自己网页发来的，别的网站冒充不了。加照片要装 Pillow，只看网站不用。
"""
import base64
import io
import json
import re
import secrets
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILE = ROOT / 'js/moments.js'
PORT = 4173
HOSTS = {f'localhost:{PORT}', f'127.0.0.1:{PORT}'}
SITE_KEYS = ('title', 'foot')
FILE_LIMIT = 100_000_000
KEYS = ('id', 'date', 'photo', 'draw', 'fx', 'where', 'title', 'text', 'name')
LOCK = threading.Lock()
DRAFT = {}                                     # 刚拖进来、还没放进网站的那一张
FIXED = ('id', 'photo', 'draw', 'fx')          # 网页上不能改的


def load():
    text = FILE.read_text(encoding='utf-8')
    head, rest = text.split('const SITE = ', 1)
    site, rest = rest.split(';\nconst MOMENTS = ', 1)
    return head, json.loads(site), json.loads(rest.rstrip().removesuffix(';'))


def check(moments):
    if any(not isinstance(v, str) or len(v) > 2000 for m in moments for v in m.values()):
        raise ValueError('太长了')
    if any(not (m.get('title') and m.get('where')) for m in moments):
        raise ValueError('标题和地点不能空')
    if any(not re.fullmatch(r'\d{4}(\.(0[1-9]|1[0-2])(\.(0[1-9]|[12]\d|3[01]))?)?', m['date']) for m in moments):
        raise ValueError('日期写成 2026.09.14 这样')


def write(head, site, moments):
    line = partial(json.dumps, ensure_ascii=False)
    rows = ',\n'.join('  ' + line({k: m[k] for k in KEYS if k in m}) for m in sorted(moments, key=lambda m: m['date']))
    temp = FILE.with_suffix('.tmp')
    temp.write_text(f'{head}const SITE = {line(site)};\nconst MOMENTS = [\n{rows}\n];\n', encoding='utf-8')
    temp.replace(FILE)


def save(data):
    """改字"""
    head, _, old = load()
    site, moments = data['site'], data['moments']
    if set(site) != set(SITE_KEYS) or [m.get('id') for m in moments] != [m['id'] for m in old]:
        raise ValueError('内容对不上，刷新一下再改')
    if any(set(new) - set(KEYS) or any(new.get(k) != was.get(k) for k in FIXED) for new, was in zip(moments, old)):
        raise ValueError('内容对不上，刷新一下再改')
    if any(not isinstance(v, str) or len(v) > 2000 for v in site.values()):
        raise ValueError('太长了')
    check(moments)
    write(head, site, moments)


def receive(raw):
    """收下一张原图，缩小、去掉拍摄信息，先放在内存里，等他框完、写完"""
    import photos
    try:
        im, date = photos.read(raw)
    except Exception as exc:
        raise ValueError('认不出这张图') from exc
    im = photos.shrink(im)
    view = io.BytesIO()
    photos.store(im, view)
    DRAFT.clear()
    token = secrets.token_hex(8)
    DRAFT[token] = im
    return {'token': token, 'date': date, 'src': 'data:image/jpeg;base64,' + base64.b64encode(view.getvalue()).decode()}


def add(data):
    """放进网站：spots 是框住的地方，[左, 上, 宽, 高]，都是占整张的比例"""
    import photos
    im = DRAFT.get(data['token'])
    if im is None:
        raise ValueError('照片不在了，重新拖一次')
    new = {k: data[k].strip() for k in ('date', 'fx', 'where', 'title', 'text')}
    if not re.fullmatch(r'[a-z]*', new['fx']):
        raise ValueError('没有这个特效')
    if not new['fx']:
        del new['fx']
    check([new])
    head, site, moments = load()
    used, base, n = {m['id'] for m in moments}, new['date'].replace('.', ''), 1
    name = base
    while name in used or (ROOT / f'photos/{name}.jpg').exists():
        n += 1
        name = f'{base}-{n}'
    spots = []
    for x, y, w, h in data['spots']:
        if not all(0 <= float(v) <= 1 for v in (x, y, w, h)):
            raise ValueError('框的位置不对')
        spots.append(((x + w / 2) * im.width, (y + h / 2) * im.height, w / 2 * im.width, h / 2 * im.height))
    photos.store(photos.blur(im.copy(), spots), ROOT / f'photos/{name}.jpg')
    write(head, site, [*moments, {'id': name, 'photo': name, **new}])
    DRAFT.clear()
    return {'id': name}


def remove(data):
    head, site, moments = load()
    gone = next((m for m in moments if m['id'] == data['id']), None)
    if not gone:
        raise ValueError('这页已经不在了，刷新一下')
    if len(moments) == 1:
        raise ValueError('就剩这一页了，留着吧')
    trash = ROOT / '.trash' / f"{time.strftime('%Y%m%d-%H%M%S')}-{gone['id']}"
    trash.mkdir(parents=True)
    (trash / 'moment.json').write_text(json.dumps(gone, ensure_ascii=False, indent=2), encoding='utf-8')
    left = [m for m in moments if m is not gone]
    write(head, site, left)
    photo = gone.get('photo')
    if photo and not any(m.get('photo') == photo for m in left):
        (ROOT / f'photos/{photo}.jpg').rename(trash / f'{photo}.jpg')
    return {}


ACTIONS = {'/save': save, '/add': add, '/remove': remove}


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, code, text=''):
        body = text.encode()
        self.send_response(code)
        self.send_header('Content-Type', 'text/plain; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get('Host') not in HOSTS:
            return self.reply(403)
        if self.path == '/edit':
            return self.reply(204)
        super().do_GET()

    def do_POST(self):
        origin = (self.headers.get('Origin') or '').removeprefix('http://')
        size = int(self.headers.get('Content-Length') or 0)
        limit = FILE_LIMIT if self.path == '/photo' else 1_000_000
        if self.path != '/photo' and self.path not in ACTIONS or self.headers.get('Host') not in HOSTS or origin not in HOSTS or not 0 < size < limit:
            return self.reply(403, '不认识，或者太大了')
        body = self.rfile.read(size)
        try:
            with LOCK:
                back = receive(body) if self.path == '/photo' else ACTIONS[self.path](json.loads(body))
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            return self.reply(400, str(exc) if type(exc) is ValueError else '内容不对')
        self.reply(200, json.dumps(back or {}))


class Server(ThreadingHTTPServer):
    request_queue_size = 64


if __name__ == '__main__':
    Server(('127.0.0.1', PORT), partial(Handler, directory=ROOT)).serve_forever()
