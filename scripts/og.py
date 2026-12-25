"""링크를 공유할 때 나오는 그림(og/*.png)을 만듭니다. 상황 이름을 바꾸거나 추가했을 때만 실행하세요.
준비: pip install playwright && playwright install chromium
실행: python scripts/og.py"""
import html, json, os
from playwright.sync_api import sync_playwright

# 순위는 매주 바뀌므로 그림에는 숫자를 넣지 않습니다.
topics = json.load(open('questions.json', encoding='utf-8'))
cards = [('home', '그거 일본 거', '아니에요')] + [(t['id'], f"일본에서 살 {t['label']}", '한국에도 있을까?') for t in topics]
PAGE = '''<!DOCTYPE html><meta charset=utf-8>
<link rel=stylesheet href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"><style>
body{margin:0;width:1200px;height:630px;overflow:hidden;background:#f7f9fc;color:#1d1d1f;font-family:"Pretendard Variable","Malgun Gothic",sans-serif;word-break:keep-all;position:relative}
.t{position:absolute;left:76px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
.logo{font-size:36px;font-weight:750;letter-spacing:-.035em;display:flex;align-items:center;gap:14px;margin-bottom:40px}
.logo svg{width:56px;height:56px}
h1{font-size:84px;line-height:1.15;letter-spacing:-.055em;font-weight:800;margin:0;width:max-content}
em{font-style:normal;color:#0068d6}
.p{position:absolute;right:76px;top:92px;width:340px;height:620px;background:#fff;box-shadow:0 24px 50px rgba(20,30,55,.16);padding:52px 34px;box-sizing:border-box}
.s{position:absolute;right:56px;top:60px;width:380px;height:50px;border-radius:18px;background:#26272b}
.p p{margin:0;font-size:25px;color:#666a73;font-weight:550}.k{display:flex;justify-content:space-between;margin-bottom:14px!important}.k i{font-style:normal;color:#1d1d1f;font-weight:700}.p svg{display:block;width:170px;height:170px;margin:26px auto 0;transform:rotate(-11deg)}
hr{border:0;border-top:2px dashed #c6cdd8;margin:24px 0}
</style><div class=t><div class=logo>%s%s</div><h1>%s<br><em>%s</em></h1></div>
<div class=p><p>바코드를 비추면</p><hr><p class=k>브랜드 나라<i>확인함</i></p><p class=k>한국 AI 순위<i>맞춰 봄</i></p><p class=k>오늘 환율<i>계산함</i></p><hr>
<svg viewBox="0 0 100 100"><g fill=none stroke=#d4202f><circle cx=50 cy=50 r=46 stroke-width=4 /><circle cx=50 cy=50 r=39 stroke-width=1.5 /></g><g fill=#d4202f text-anchor=middle font-weight=800><text x=50 y=42 font-size=17>일본 거</text><text x=50 y=68 font-size=20>%s</text></g></svg></div><div class=s></div>'''

os.makedirs('og', exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width': 1200, 'height': 630})
    logo = open('icon.svg', encoding='utf-8').read()
    for name, big, note in cards:
        page.set_content(PAGE % (logo, '일본에서 사기 전에' if name == 'home' else '그거 일본 거 아니에요', html.escape(big), note, '아니에요' if name == 'home' else '맞아요?'), wait_until='networkidle')
        # 긴 이름은 폭에 맞게 줄입니다.
        page.evaluate("()=>{const e=document.querySelector('h1');const r=640/e.offsetWidth;if(r<1)e.style.fontSize=84*r+'px'}")
        page.screenshot(path=f'og/{name}.png')
    browser.close()
print(f'그림 {len(cards)}개를 만들었습니다.')
