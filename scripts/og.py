"""링크를 공유할 때 나오는 그림(og/*.jpg)을 만듭니다. 불을 끈 영화 장면에 자막을 얹습니다. 제품이나 그림이 바뀌었을 때만 실행하세요.
준비: pip install playwright && playwright install chromium
실행: node scripts/build.mjs && python scripts/og.py (0/3처럼 적으면 셋으로 나눈 것 가운데 첫째만 만듭니다)"""
import functools, glob, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def log_message(self, *a): pass

PAGE = '''<!DOCTYPE html><meta charset=utf-8><base href="/">
<link rel=stylesheet href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel=stylesheet href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard-jp/dist/web/variable/pretendardvariable-jp-dynamic-subset.min.css"><style>
body{margin:0;width:1200px;height:630px;overflow:hidden;background:#060506;color:#fff;font-family:"Pretendard Variable","Pretendard JP Variable",sans-serif;word-break:keep-all}
#f{position:absolute;isolation:isolate}#f img,#f svg{position:absolute;inset:0;width:100%;height:100%}#f svg{mix-blend-mode:multiply}
.tag text{font-family:"Pretendard JP Variable","Pretendard Variable",sans-serif;font-weight:700;letter-spacing:-.01em;text-anchor:middle;fill:#1a1713}.tag .num{font-weight:600;letter-spacing:.1em}.bar{fill:#1a1713}
#d{position:absolute;inset:44% 0 0;background:linear-gradient(0deg,#060506f2,#06050600)}
#c{position:absolute;left:50px;right:50px;bottom:40px;text-align:center;font-weight:750;font-size:62px;line-height:1.28;letter-spacing:-.03em;text-wrap:balance;text-shadow:0 0 4px #000,0 0 10px #000,0 3px 6px #000,0 0 34px #000}#c i{font-style:normal;display:block;color:#ffd84d}
#l{position:absolute;left:40px;top:32px;display:flex;align-items:center;gap:14px;font-size:30px;font-weight:800;letter-spacing:-.035em;text-shadow:0 0 12px #000,0 1px 4px #000}#l svg{width:40px}
</style><div id=f></div><div id=d></div><div id=l><svg viewBox="0 0 26 20" fill="#fff"><path d="M0 7h2v6H0zM4 3h3v14H4zM9 6h1.500v8H9zM12.500 0H16v20h-3.500zM18 5h2v10h-2zM22 8h1.500v4H22zM25 6h1v8h-1z"/></svg>그거 일본 거 아니에요</div><div id=c></div>
<script type=module>
import { ROUND, tag } from './label.js'; import { esc, punch } from './talk.js';
const [data, voices] = await Promise.all(['things.json', 'voice/index.json'].map(u => fetch(u).then(r => r.json()))), at = data.at, STAGE = [['gummy', 'kaju-gummy'], ['bottle', 'glenfiddich'], ['jar', 'medicube'], ['tube', 'anessa'], ['choco', 'godiva']];
window.show = async (id, white, yellow) => {
  const x = data.things[id], f = document.getElementById('f'), kind = x ? x.kind ?? 'box' : 'shelf', w = x ? 1210 : 1400, h = w * 900 / (x ? 1600 : 2000);
  f.style.cssText = `width:${w}px;height:${h}px;left:${x ? -5 : -108}px;top:${(630 - h) * .45}px`;
  const labels = x ? tag(x, at[kind], ROUND[kind], true) : STAGE.map(([k, i]) => tag(data.things[i], at.shelf[k], ROUND[k], true)).join('');
  f.innerHTML = `<img src="img/${kind}-n.webp" style="filter:hue-rotate(${x?.hue ?? 0}deg)"><svg viewBox="0 0 ${x ? 1600 : 2000} 900">${labels}</svg>`;
  if (x && !white) [, white, yellow] = punch(x, voices[x.voice]);
  document.getElementById('c').innerHTML = `${esc(white)}${yellow ? `<i>${esc(yellow)}</i>` : ''}`;
  await f.querySelector('img').decode(); await document.fonts.ready;
};
window.ready = 1;
</script>'''

topics = [t for t in json.load(open('data.json', encoding='utf-8'))['topics'] if t['items']]
label = {t['id']: t['label'] for t in json.load(open('questions.json', encoding='utf-8'))}
things = json.load(open('things.json', encoding='utf-8'))['things']
first = {t['id']: next(i for i, x in things.items() if x.get('shelf', {}).get('id') == t['id']) for t in topics}
cards = [('home', '', '너희, 일본 거야?', '바코드를 비추면 고향 말로 대답해요')]
cards += [(t, i, '너희, 일본 거야?', f'일본에서 살 {label[t]}') for t, i in first.items()]
cards += [(f'p-{i}', i, '', '') for i in things if os.path.exists(f'p/{i}/index.html')]

for f in set(glob.glob('og/*.jpg')) - {os.path.join('og', n[0] + '.jpg') for n in cards}: os.remove(f)  # 이제 없는 화면의 그림
if len(sys.argv) > 1: k, n = map(int, sys.argv[1].split('/')); cards = cards[k::n]
os.makedirs('og', exist_ok=True)
http.server.ThreadingHTTPServer.request_queue_size = 128
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.getcwd()))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(); page = browser.new_page(viewport={'width': 1200, 'height': 630})
    page.route('**/og-page', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
    page.goto(f'http://127.0.0.1:{server.server_port}/og-page'); page.wait_for_function('window.ready')
    for name, *a in cards:
        page.evaluate('a=>show(...a)', a)
        page.screenshot(path=f'og/{name}.jpg', type='jpeg', quality=80)
        if name == 'home': page.screenshot(path='og/home.png')  # 예전에 이 주소로 공유한 곳에서도 그림이 나오게 둡니다
    browser.close()
print(f'그림 {len(cards)}개를 만들었습니다.')
