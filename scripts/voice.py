"""물건들의 목소리(voice/*.mp3)와 입 모양(voice/index.json)을 만듭니다. lines.json이나 numbers.json의 말을 바꿨을 때만 실행하세요.
준비: pip install supertonic soundfile imageio-ffmpeg  (합성 음성 Supertonic 3, 처음 한 번 약 400MB를 받습니다)
실행: python scripts/voice.py            말마다 목소리를 만듭니다. 바뀌지 않은 말은 다시 만들지 않습니다.
      python scripts/voice.py join       합창과 voice/index.json을 만듭니다.
      python scripts/voice.py news       이번 측정의 숫자로 하는 말(voice/n/*.mp3, voice/news.json)을 만듭니다. 매주 자동으로 실행됩니다."""
import hashlib, json, os, subprocess, sys
import numpy as np

CACHE = os.environ.get('VOICE_CACHE', '.voice-cache')
SR = 44100
FPS = 25  # 입 모양은 1초에 25번 적습니다
LANG = {'한국': 'ko', '한국과 일본': 'ko', '일본': 'ja', '프랑스': 'fr', '벨기에': 'fr', '스위스': 'de', '스코틀랜드': 'en', '미국': 'en'}
read = lambda p: json.load(open(p, encoding='utf-8'))
lines = [{**x, 'lang': LANG[x['land']]} for x in read('lines.json')] + [{**x, 'lang': x['lang'].split('-')[0]} for x in read('numbers.json') if 'v' in x]
lines.append({'id': 'staff', 'land': '일본', 'lang': 'ja', 'v': 'F2', 's': 0.95, 'hi': 'すみません。', 'say': 'この商品は、ありますか？'})


def parts(x):
    """한 물건이 하는 말: 인사 조각들과 나머지 말"""
    t = x.get('t', {})
    hi = [(x['lang'], t.get('hi', x['hi']).replace('\n', ' '))]
    if 'before' in x: hi.insert(0, (x['before']['lang'], x['before']['text']))
    if 'also' in x: hi.append((x['also']['lang'], x['also']['text']))
    return hi, [(x['lang'], t.get('say', x['say']))]


def key(x):
    return hashlib.sha1(json.dumps([parts(x), x['v'], x.get('s', 1), x.get('p', 1), 2], ensure_ascii=False).encode()).hexdigest()[:12]


def trim(w, edge=0.012):
    """앞뒤의 조용한 부분을 자릅니다."""
    loud = np.flatnonzero(np.abs(w) > edge * max(np.abs(w).max(), 1e-6) * 2)
    return w[max(0, loud[0] - 900):loud[-1] + 2600] if loud.size else w


def level(w):
    """목소리마다 크기를 비슷하게 맞춥니다."""
    f = np.abs(w).reshape(-1)
    voiced = f[f > 0.1 * f.max()]
    w = w * (0.13 / max(np.sqrt((voiced ** 2).mean()), 1e-6))
    return np.tanh(w * 1.1) * 0.92


def load():
    from supertonic import TTS
    kw = {'model_dir': os.environ['VOICE_MODEL'], 'auto_download': False} if 'VOICE_MODEL' in os.environ else {}
    return TTS(**kw, intra_op_num_threads=4, inter_op_num_threads=1)


def make():
    part, of = (int(n) for n in os.environ.get('PART', '0/1').split('/'))
    tts = load()
    os.makedirs(CACHE, exist_ok=True)
    todo = [x for x in lines if not os.path.exists(f'{CACHE}/{x["id"]}-{key(x)}.npz')]
    for x in todo[part::of]:
        p, style = x.get('p', 1), tts.get_voice_style(voice_name=x['v'])

        def one(lang, text):
            w, _ = tts.synthesize(text, voice_style=style, lang=lang, total_steps=8, speed=1.02 * x.get('s', 1) / p)
            w = np.asarray(w, dtype=np.float64).reshape(-1)
            if p != 1: w = np.interp(np.arange(0, w.size - 1, p), np.arange(w.size), w)  # p만큼 높거나 낮은 목소리
            return trim(w)
        gap = np.zeros(int(SR * 0.16))
        hi, say = parts(x)
        a = np.concatenate([y for l, t in hi for y in (one(l, t), gap)])
        b = one(*say[0])
        whole = level(np.concatenate([a, b]))
        np.savez_compressed(f'{CACHE}/{x["id"]}-{key(x)}.npz', wav=whole.astype(np.float32), hi=a.size)
        print(x['id'], round(whole.size / SR, 2), flush=True)


def mouth(w):
    """소리 크기로 입을 벌리고, 소리의 밝기로 입꼬리를 벌리거나 오므립니다. 한 번에 글자 둘(0-z)입니다."""
    n, out = SR // FPS, []
    big = np.sqrt(np.convolve(w ** 2, np.ones(n) / n, 'same')).max() or 1
    for i in range(0, w.size, n):
        f = w[max(0, i - n // 2):i + n + n // 2]
        o = min(1, (np.sqrt((f ** 2).mean()) / big) ** 0.75 * 1.15)
        s = np.abs(np.fft.rfft(f * np.hanning(f.size)))
        hz = np.fft.rfftfreq(f.size, 1 / SR)
        band = (hz > 150) & (hz < 4500)
        c = (s[band] * hz[band]).sum() / max(s[band].sum(), 1e-9)
        out.append((0 if o < 0.12 else o, np.clip((c - 500) / 1500, 0, 1) if o >= 0.12 else 0.5))
    d = '0123456789abcdefghijklmnopqrstuvwxyz'
    return ''.join(d[round(o * 35)] + d[round(c * 35)] for o, c in out)


def mp3(w, path):
    import imageio_ffmpeg
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-codec:a', 'libmp3lame', '-b:a', '56k', path],
                   input=w.astype('<f4').tobytes(), check=True)


def join():
    os.makedirs('voice', exist_ok=True)
    index, hi = {}, {}
    for x in lines:
        z = np.load(f'{CACHE}/{x["id"]}-{key(x)}.npz')
        w, n = z['wav'].astype(np.float64), int(z['hi'])
        hi[x['id']] = w[:n]
        index[x['id']] = {'d': round(w.size / SR, 2), 'h': round(n / SR, 2), 'm': mouth(w)}
        if not os.path.exists(f'voice/{x["id"]}.mp3') or '--all' in sys.argv: mp3(w, f'voice/{x["id"]}.mp3')
    # 합창: 처음 셋은 또박또박, 그다음은 한꺼번에, 잠깐 조용했다가 일본말이 마지막에 혼자 나옵니다.
    choir = [m['id'] for m in read('data.json')['choir']['members'] if 'id' in m]
    ko = [i for i in choir if index.get(i) and next(x for x in lines if x['id'] == i)['land'] != '일본']
    ja = [i for i in choir if i not in ko]
    t, at = 0.0, []
    for k, i in enumerate(ko):
        at.append([i, round(t, 2)])
        t += hi[i].size / SR + 0.05 if k < 2 else 0.62 if k == 2 else max(0.16, 0.44 - 0.03 * k)
    end = max(a + hi[i].size / SR for i, a in at)
    t = end + 0.95
    for i in ja:
        at.append([i, round(t, 2)])
        t += hi[i].size / SR + 0.45
    total = np.zeros(int(SR * (t + 0.2)))
    for i, a in at:
        s = int(a * SR); total[s:s + hi[i].size] += hi[i]
    total = np.tanh(total * 0.95) * 0.95
    mp3(total, 'voice/choir.mp3')
    index['choir'] = {'d': round(total.size / SR, 2), 'at': at}
    json.dump(index, open('voice/index.json', 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    print(len(index), '개', round(sum(os.path.getsize('voice/' + f) for f in os.listdir('voice')) / 1e6, 2), 'MB', '합창', index['choir']['d'], '초')


def news():
    """things.json에 적힌, 이번 측정의 숫자로 하는 말을 읽습니다. 말이 그대로면 지난번 목소리를 씁니다."""
    path, tts = 'voice/news.json', None
    old = read(path) if os.path.exists(path) else {}
    by, out = {x['id']: x for x in lines}, {}
    os.makedirs('voice/n', exist_ok=True)
    save = lambda: json.dump(out, open(path, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, separators=(',', ':'))
    todo = list(read('things.json')['things'].items())
    same = lambda x: old.get(x[0], {}).get('say') == (x[1].get('news') or {}).get('say')
    for i, x in sorted(todo, key=lambda x: not same(x)):  # 그대로인 말을 먼저 적습니다
        w, who = x.get('news'), by.get(x.get('voice'))
        if not w or not who: continue
        f = f'n/{i}-' + hashlib.sha1(json.dumps([w['t'], x['lang'], who['v'], who.get('s', 1), who.get('p', 1)], ensure_ascii=False).encode()).hexdigest()[:8]
        if old.get(i, {}).get('f') == f and os.path.exists(f'voice/{f}.mp3'):
            out[i] = {**old[i], 'say': w['say']}
            continue
        tts = tts or load()
        p = who.get('p', 1)
        a, _ = tts.synthesize(w['t'], voice_style=tts.get_voice_style(voice_name=who['v']), lang=x['lang'], total_steps=8, speed=1.02 * who.get('s', 1) / p)
        a = np.asarray(a, dtype=np.float64).reshape(-1)
        if p != 1: a = np.interp(np.arange(0, a.size - 1, p), np.arange(a.size), a)
        a = level(trim(a))
        mp3(a, f'voice/{f}.mp3')
        out[i] = {'f': f, 'say': w['say'], 'd': round(a.size / SR, 2), 'm': mouth(a)}
        save()  # 시간이 모자라 도중에 멈춰도 만든 데까지는 씁니다
        print(i, out[i]['d'], w['t'], flush=True)
    save()
    keep = {v['f'][2:] + '.mp3' for v in out.values()}
    for f in os.listdir('voice/n'):
        if f.endswith('.mp3') and f not in keep: os.remove(f'voice/n/{f}')  # 지난 숫자로 한 말
    print(len(out), '개')


join() if 'join' in sys.argv else news() if 'news' in sys.argv else make()
