"""링크를 공유할 때 나오는 그림(og/*.png)을 만듭니다. 상황 이름을 바꾸거나 추가했을 때만 실행하세요.
준비: pip install playwright && playwright install chromium
실행: python scripts/og.py"""
import html, json, os
from playwright.sync_api import sync_playwright

topics = json.load(open('questions.json', encoding='utf-8'))
cards = [('home', '일본에선 뭘 사지?', '現地のAIに聞きました')] + [(t['id'], t['label'], 'はありますか？') for t in topics]
PAGE = '''<!DOCTYPE html><meta charset=utf-8><style>
body{margin:0;width:1200px;height:630px;display:flex;flex-direction:column;background:#ffe14a;color:#1c2340;font-family:"Pretendard","Malgun Gothic",sans-serif;word-break:keep-all}
main{flex:1;display:flex;flex-direction:column;justify-content:center;padding:0 80px}
.ja{font:700 46px/1.4 "Yu Gothic","Hiragino Sans",sans-serif}
.big{font-size:112px;font-weight:700;line-height:1.2;letter-spacing:-.04em;margin:10px 0 14px;white-space:nowrap;width:max-content}
footer{background:#1c2340;color:#fff;padding:26px 80px;font-size:34px;display:flex;justify-content:space-between}
b{color:#ffe14a}
</style><main><div class=ja>すみません、</div><div class=big>%s</div><div class=ja>%s</div></main>
<footer><span>일본 AI가 추천한 제품을 담아 직원에게 보여주세요</span><b>스미마셍</b></footer>'''

os.makedirs('og', exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width': 1200, 'height': 630})
    for name, big, ja in cards:
        page.set_content(PAGE % (html.escape(big), ja))
        # 긴 이름은 폭에 맞게 줄입니다.
        page.evaluate("()=>{const e=document.querySelector('.big');const r=1040/e.offsetWidth;if(r<1)e.style.fontSize=112*r+'px'}")
        page.screenshot(path=f'og/{name}.png')
    browser.close()
print(f'그림 {len(cards)}개를 만들었습니다.')
