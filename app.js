import { ROUND, WIDE, bars, draw, layout, size, spaced, strips, tag, voice } from './label.js';
import { cues, esc, newsCues, one, search, talk } from './talk.js';
import { scanner } from './scan.js';
import { CHECK, LOAD, RATE, day } from './states.js';

const root = new URL('.', import.meta.url), html = document.documentElement, $ = id => document.getElementById(id), all = (q, from = document) => [...from.querySelectorAll(q)];
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};
const pop = d => { if (!d.open) d.showModal(); d.focus({ preventScroll: true }); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 화면 맨 위에 뜨는 안내. again을 주면 '다시 받기' 단추가 붙고, 누르면 하던 일을 이어서 합니다.
function notice(text = '', again) {
  const button = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });
  $('notice').replaceChildren(...(text ? [el('span', { textContent: text }), ...(again ? [button('다시 받기', () => { notice(); again(); })] : []), button('닫기', () => notice())] : []));
  $('notice').hidden = !text;
}

// ---- 자료. 한 번 받으면 다시 받지 않고, 못 받았으면 다음에 누를 때 다시 받습니다.
const once = path => { let p; return () => p ??= fetch(new URL(path, root), { signal: AbortSignal.timeout(15000) }).then(r => { if (!r.ok) throw new Error(path); return r.json(); }).catch(e => { p = null; throw e; }); };
const getThings = once('things.json'), getVoices = once('voice/index.json');
// 3초가 넘으면 느리다고 알리고, 못 받으면 까닭과 다시 받을 단추를 보여 줍니다.
async function need(get, again, lost = LOAD.list, say = notice) {
  let slow = false;
  const timer = setTimeout(() => { slow = true; say(LOAD.slow); }, 3000);
  try { const data = await get(); if (slow) say(''); return data; } catch { say(lost, again); return null; } finally { clearTimeout(timer); }
}

// ---- 소리
let sound = store.get('sumimasen-sound') !== 'off', turn = 0, blocked = false, booth;
const audio = new Audio();
audio.preload = 'auto';
// 휴대폰은 누른 순간에만 소리를 허락합니다. 처음 누를 때 조용한 소리를 한 번 틀어 두면 그 뒤로 이어서 말할 수 있습니다.
addEventListener('click', () => {
  if (audio.src) return;
  audio.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';
  audio.play().catch(() => {});
}, { capture: true });
const clips = new Map();
function clip(name) {
  if (!clips.has(name)) clips.set(name, fetch(new URL(`voice/${name}.mp3`, root)).then(r => { if (!r.ok) throw new Error(name); return r.blob(); }).then(b => URL.createObjectURL(b)).catch(e => { clips.delete(name); throw e; }));
  return clips.get(name);
}
// 소리를 틀고 시계를 돌려줍니다. 소리를 껐거나 막혔거나 늦으면 시간만 셉니다. 파형과 자막은 그대로 나옵니다.
async function play(name) {
  blocked = false;
  let live = false;
  if (sound && name) {
    try {
      audio.src = await Promise.race([clip(name), wait(6000).then(() => { throw new Error('늦음'); })]);
      await audio.play();
      live = true;
    } catch (e) { blocked = e.name === 'NotAllowedError' ? 'tap' : 'net'; }
  }
  const from = performance.now();
  let last = 0;
  return () => last = live && !audio.ended && !audio.paused ? audio.currentTime : live ? last + .034 : (performance.now() - from) / 1000;
}
// 전등 스위치 소리. 파일 없이 그 자리에서 만듭니다.
function click(down) {
  if (!sound || !navigator.userActivation?.hasBeenActive) return;
  try {
    booth ??= new AudioContext();
    if (booth.state === 'suspended') booth.resume();
    const rate = booth.sampleRate, b = booth.createBuffer(1, rate * .07, rate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) { const t = i / rate, u = t - .021; d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 900) * .5 + (u > 0 ? Math.exp(-u * 420) : 0)) + (u > 0 ? Math.sin(u * 2 * Math.PI * (down ? 170 : 240)) * Math.exp(-u * 90) * .7 : 0); }
    const n = booth.createBufferSource(), f = booth.createBiquadFilter(), g = booth.createGain();
    n.buffer = b; f.type = 'lowpass'; f.frequency.value = down ? 3200 : 4600; g.gain.value = .32;
    n.connect(f).connect(g).connect(booth.destination); n.start();
  } catch { /* 소리를 못 만드는 브라우저에서는 조용히 넘어갑니다 */ }
}
$('sound').disabled = false;
function drawSound() { $('sound').setAttribute('aria-pressed', sound); $('sound').textContent = sound ? '소리 켬' : '소리 끔'; }
$('sound').onclick = () => { sound = !sound; store.set('sumimasen-sound', sound ? 'on' : 'off'); audio.muted = !sound; if (!sound) window.speechSynthesis?.cancel(); drawSound(); };
audio.muted = !sound;
drawSound();

// ---- 바코드 막대를 목소리의 파형으로 움직입니다.
const frame = () => new Promise(ok => { const id = setTimeout(ok, 120); requestAnimationFrame(() => { clearTimeout(id); ok(); }); }); // 가려진 화면에서는 rAF가 멈춥니다
const loud = (v, t) => { // 1초에 25번 잰 목소리 세기 사이를 부드럽게 잇습니다
  const n = v.m.length / 2 - 1, x = t * 25, i = Math.floor(x), g = k => parseInt(v.m[2 * k], 36) / 35;
  return x < 0 || i >= n ? 0 : g(i) * (1 - x + i) + g(i + 1) * (x - i);
};
const murmur = t => t < 0 ? 0 : .12 + .8 * Math.abs(Math.sin(t * 9.5) * Math.sin(t * 3.1 + 1));
const moved = new Set();
function wave(e, o, t, rest = 0) {
  e.back = 0; moved.add(e);
  e.setAttribute('d', draw(bars(e), voice(d => o(calm ? .3 : t - d * .3), rest)));
}
async function settle() { // 말이 끝나면 파형이 다시 바코드로 섭니다
  const list = [...moved], from = performance.now();
  moved.clear();
  for (const e of list) e.back = from;
  for (let k = 0; k < 1; await frame()) {
    k = Math.min(1, (performance.now() - from) / 320);
    for (const e of list) if (e.back === from) e.setAttribute('d', draw(bars(e), k < 1 && voice(() => 0, k * k)));
  }
}

// ---- 불. 물건이 말할 때만 끕니다. 카메라는 물건 그림(.stage)을 옮기고 키워서 다가갑니다.
let dark = null;
const theme = document.querySelector('meta[name=theme-color]');
async function lightsOff(scene, live, kind) {
  const st = scene.querySelector('.stage'), night = st?.querySelector('.nit');
  if (night) { // 어두운 장면을 다 받은 다음에 끕니다
    if (!night.getAttribute('src')) night.src = night.dataset.src;
    await Promise.race([night.decode().catch(() => {}), wait(3000)]);
    st.classList.toggle('dim', !night.naturalWidth); // 못 받았으면 밝은 사진을 어둡게 해서 씁니다
  }
  if (!live()) return false;
  const room = scene.closest('dialog');
  html.classList.add('night'); room?.classList.add('night'); scene.classList.add('on');
  theme.content = '#060506';
  const W = (room ?? html).clientWidth, H = innerHeight, tall = W <= H, cam = scene.querySelector('.live');
  const high = Math.round(scene.dataset.choir ? H * (tall ? .74 : .84) : cam ? H * (tall ? .68 : .84) : tall ? Math.min(H * .62, W * 900 / ((WIDE[kind] ?? 740) * 1.14)) : Math.min(H * .84, W / 1.9));
  const up = Math.round((H - high) * (!tall || scene.dataset.choir ? .5 : cam ? .28 : .4)); // 휴대폰에서는 장면 아래에 자막 자리를 둡니다
  dark = { scene, room, st, since: performance.now(), W, H, high, mid: up + high / 2, rest: st?.getBoundingClientRect() };
  scene.style.setProperty('--up', `${up}px`);
  scene.style.setProperty('--low', `${H - high - up}px`);
  click(true);
  return true;
}
function lightsOn() {
  if (!dark) return;
  const { scene, room, st } = dark;
  dark = null;
  if (scene.dataset.choir) scene.querySelector('.board').style.cssText = '';
  if (st) { st.style.transition = calm ? 'none' : 'transform .6s cubic-bezier(.3, .1, .2, 1)'; st.style.transform = ''; }
  html.classList.remove('night'); room?.classList.remove('night'); scene.classList.remove('on');
  theme.content = '#ffffff';
  caption(scene);
  click(false);
}
// 그림 속 (x, y)를 화면 가운데에 두고, 그림의 높이 tall만큼을 영화 화면에 담습니다.
function shoot({ x, y, tall }, ms = 0, ease = 'cubic-bezier(.35, .05, .2, 1)') {
  if (!dark?.st) return;
  const { st, rest, W, mid, high } = dark, [w, h] = size(st.dataset.kind), k = Math.max(high / tall, W / w), keep = (v, half, max) => half * 2 > max ? max / 2 : Math.min(max - half, Math.max(half, v));
  const cx = keep(x, W / k / 2, w), cy = keep(y, high / k / 2, h);
  st.style.transition = ms && !calm ? `transform ${ms}ms ${ease}` : 'none';
  st.style.transform = `translate(${W / 2 - cx * k - rest.left}px,${mid - cy * k - rest.top}px) scale(${k * w / rest.width})`;
  if (!dark.light || ms > 2000) return; // 여럿이 있는 장면에서는 말하는 물건만 밝게 비춥니다
  const l = dark.light, s = dark.scene.querySelector('.subs').style, to = { '--lx': W / 2 + (l.x - cx) * k, '--ly': mid + (l.y - cy) * k, '--lr': l.r * k };
  s.transition = ms && !calm ? Object.keys(to).map(v => `${v} ${ms}ms ${ease}`).join() : 'none';
  for (const v in to) s.setProperty(v, `${to[v]}px`);
}
function cut(shot) { // 장면을 툭 끊어 바꾸고, 아주 천천히 다가갑니다
  shoot(shot);
  if (!dark?.st || calm) return;
  dark.st.getBoundingClientRect();
  shoot({ ...shot, tall: shot.tall * .94 }, 5000, 'linear');
}
const middle = ([a, , , d, e, f, w, h]) => ({ x: e + a * w / 2, y: f + d * h / 2, wide: a * w, high: d * h });
function shots(m) { // 멀리서, 가까이서, 상표만
  const c = middle(m), room = dark ? dark.high / dark.W : .5;
  return [{ x: 800, y: 460, tall: 900 }, { x: (800 + c.x) / 2, y: (470 + c.y) / 2, tall: 690 }, { x: c.x, y: c.y + c.high * .22, tall: Math.max(c.high * 1.75, c.wide * 1.3 * room) }];
}
function caption(scene, [, o, k] = [], lang = 'ko') {
  const [a, b] = scene.querySelector('.subs').children;
  a.textContent = o ?? ''; a.lang = lang; b.textContent = k ?? '';
}
function hush() {
  turn++;
  audio.pause();
  window.speechSynthesis?.cancel();
  lightsOn();
  settle();
}

// 이번 측정의 숫자로 하는 말은 따로 녹음해 둡니다. 숫자가 바뀌었는데 목소리가 아직 없으면 자막과 파형만 나옵니다.
const getNews = once('voice/news.json');
const newsOf = async x => { if (!x.news) return null; const v = (await getNews().catch(() => null))?.[x.id]; return v?.say === x.news.say ? v : null; };

// ---- 물건 하나가 말합니다. 문장이 바뀔 때마다 cue를 부릅니다. short이면 인사만 하고, 끝까지 말했으면 true
async function speak(x, lines, { live, short, cue }) {
  const v = x.voice && (await getVoices().catch(() => null))?.[x.voice];
  if (!live()) return false;
  const more = !short && x.news, list = cues(x, v || null), total = list.length + (more ? newsCues(x.news).length : 0), quiet = !v && !x.land; // 고향을 모르는 물건은 소리를 내지 않습니다
  if (short) list.length = 1;
  let spoken = '';
  if (!v && !quiet && sound && window.speechSynthesis) { // 저희가 만들지 못한 나라 말은 기기에 있는 목소리로 읽습니다
    const who = speechSynthesis.getVoices().find(s => s.lang.replace('_', '-').startsWith(x.lang.split('-')[0]));
    if (who) { const u = new SpeechSynthesisUtterance(`${one(x.hi)} ${x.say}`); Object.assign(u, { voice: who, lang: who.lang }); u.onend = () => { spoken = 'end'; }; speechSynthesis.speak(u); spoken = 'on'; }
  }
  const time = await play(v ? x.voice : null), end = v ? short ? v.h - .08 : v.d : (short ? 1.2 : 1.2 + x.say.length * .1);
  let now = -1;
  for (let t = 0; live() && (spoken === 'on' ? t < 14 : t < end); await frame()) {
    t = time();
    const i = list.findLastIndex(c => c[0] <= t + .04);
    if (i > now) cue(list[now = i], i, total);
    for (const e of lines) wave(e, v ? s => loud(v, s) : quiet ? () => 0 : murmur, t, Math.max(0, 1 - t / .16));
  }
  if (short && v && live()) audio.pause(); // 인사만 할 때는 다음 말이 나오기 전에 멈춥니다
  if (more && live()) { // 이어서 이번 측정의 숫자를 말합니다
    const w = await newsOf(x), was = blocked;
    if (!live()) return false;
    settle();
    await wait(180);
    if (!live()) return false;
    const clock = await play(w?.f ?? null), lines2 = newsCues(x.news, w), stop = w?.d ?? x.news.say.length * .09 + .6;
    blocked ||= was || (!w && sound && 'net');
    let k = -1;
    for (let t = 0; live() && t < stop; await frame()) {
      t = clock();
      const i = lines2.findLastIndex(c => c[0] <= t + .04);
      if (i > k) cue(lines2[k = i], list.length + i, total);
      for (const e of lines) wave(e, w ? s => loud(w, s) : murmur, t, Math.max(0, 1 - t / .16));
    }
  }
  if (live()) settle();
  return live();
}
const begin = () => { hush(); const mine = turn; return () => mine === turn; };
const fetchClips = names => { if (sound) for (const n of names) if (n) clip(n).catch(() => {}); };

// 물건 하나의 화면: 불을 끄고, 말하고, 불을 켭니다.
async function act(scene, x) {
  const live = begin(), kind = x.kind ?? 'box', cam = scene.querySelector('.live');
  fetchClips([x.voice]);
  newsOf(x).then(w => w && fetchClips([w.f]));
  if (!await lightsOff(scene, live, kind)) return;
  const [far, near, label] = cam ? [] : shots(at[kind]);
  if (cam) zoom(false, 700); else shoot(far, 800);
  await wait(cam ? 560 : 620);
  if (!live()) return;
  const done = await speak(x, all('.bar', scene), { live, cue: (c, i, n) => {
    caption(scene, c, x.lang);
    if (cam) { if (i) zoom(i === n - 1); }
    else if (i) cut(i === n - 1 ? label : near);
  } });
  if (!done) return;
  await wait(x.land || x.number ? 750 : 1400);
  if (!live()) return;
  hush();
  why(scene);
}
// 소리가 안 난 까닭을 적습니다.
function why(scene) {
  const p = scene.querySelector('.fine');
  if (!p) return;
  p.dataset.text ??= p.innerHTML;
  p.innerHTML = p.dataset.text;
  const text = !sound ? '지금은 소리를 꺼 뒀어요. 첫 화면 위의 ‘소리 끔’을 누르면 켜져요.' : blocked === 'tap' ? '둥근 단추를 누르면 소리가 나요.' : blocked === 'net' ? '목소리를 못 받아서 자막만 보여 드렸어요. 둥근 단추를 누르면 다시 받아요.' : '';
  if (text) p.prepend(el('b', { textContent: text + ' ' }));
}

// ---- 첫 화면: 카메라가 다섯 물건을 하나씩 비추며 묻습니다.
let at = null;
async function load(again) {
  const data = await need(getThings, again);
  if (data) at = data.at; else hush();
  return data;
}
async function tour(scene) {
  const live = begin(), data = await load(() => tour(scene)), ids = scene.dataset.tour.split(' ');
  if (!data || !live()) return;
  fetchClips(ids);
  if (!await lightsOff(scene, live)) return;
  for (const [i, id] of ids.entries()) {
    const x = data.things[id], [, , , , , , , , mx, top, wide, high] = at.shelf[x.kind], last = i === ids.length - 1;
    const shot = { x: mx, y: top + high * .55, tall: Math.max(high * 1.24, 520, wide * 1.32 * dark.high / dark.W) };
    caption(scene);
    dark.light = { x: mx, y: top + high / 2, r: Math.hypot(wide, high) / 2 };
    shoot(shot, i ? 620 : 850);
    await wait(i ? 430 : 700);
    if (!live()) return;
    const c = middle(at.shelf[x.kind]);
    if (!await speak(x, all(`.tag[data-id="${id}"] .bar`, scene), { live, short: !last, cue: (q, n) => { caption(scene, q, x.lang); if (n) cut({ x: c.x, y: c.y, tall: Math.max(n > 1 ? 250 : 380, c.wide * 1.3 * dark.high / dark.W) }); } })) return;
    await wait(last ? 600 : 160);
    if (!live()) return;
  }
  hush();
  if (blocked === 'net') notice(LOAD.mute, () => tour(scene));
  const away = ids.filter(id => data.things[id].land !== '일본').length;
  scene.querySelector('.lead').textContent = `다섯 중 ${['', '하나', '둘', '셋', '넷', '다섯'][away]}은 일본 거 아니에요. 이제 손에 든 물건을 비춰 보세요.`;
}
// ---- 선반 화면: 같은 자리에 여섯 개가 차례로 섭니다.
async function casting(scene) {
  const live = begin(), data = await load(() => casting(scene));
  if (!data || !live()) return;
  const list = scene.dataset.cast.split(' ').map(id => data.things[id]).filter(Boolean), kind = list[0].kind, st = scene.querySelector('.stage'), svg = st.querySelector('svg');
  const put = x => { svg.innerHTML = tag(x, at[kind], ROUND[kind]); st.style.setProperty('--h', `${x.hue ?? 0}deg`); };
  fetchClips(list.map(x => x.voice));
  if (!await lightsOff(scene, live, kind)) return;
  const [far, near] = shots(at[kind]), n = new Map();
  shoot(far, 800);
  await wait(620);
  for (const [i, x] of list.entries()) {
    if (!live()) break;
    put(x);
    cut(i % 2 ? near : far);
    if (!await speak(x, all('.bar', svg), { live, short: true, cue: q => caption(scene, [0, q[1], q[2]], x.lang) })) break;
    const k = TALKS[x.style] ?? '모름';
    n.set(k, (n.get(k) ?? 0) + 1);
    await wait(260);
  }
  const done = live();
  put(list[0]);
  if (!done) return;
  hush();
  if (blocked === 'net') notice(LOAD.mute, () => casting(scene));
  scene.querySelector('.lead').textContent = `${list.length}개에게 물었더니 ${count(n)}였어요.`;
}
const TALKS = { ko: '한국말', ja: '일본말', fr: '프랑스말', be: '벨기에말', ch: '스위스말', sc: '스코틀랜드말', us: '미국말', by: '두 나라 말' };
const count = n => [...n].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${c}`).join(', ');
// ---- 스무 개가 한꺼번에 대답합니다. 목소리는 한 파일에 섞어 두었습니다.
async function chorus(scene) {
  const live = begin(), board = scene.querySelector('.board'), seats = all('li', board), n = new Map();
  fetchClips(['choir']);
  const v = await need(getVoices, () => chorus(scene), LOAD.voice);
  if (!v || !live()) return;
  const r = board.getBoundingClientRect();
  scrollBy({ top: r.top + r.height / 2 - innerHeight * .46, behavior: 'instant' });
  if (!await lightsOff(scene, live)) return;
  const box = board.getBoundingClientRect(), fit = Math.min(dark.W * .93 / box.width, dark.high * .8 / box.height);
  board.style.transform = `translateY(${dark.mid - dark.high * .03 - box.top - box.height / 2}px) scale(${fit})`;
  await wait(650);
  if (!live()) return;
  if (!calm) { board.style.transition = 'transform 12s linear'; board.style.transform = board.style.transform.replace(/scale\(.+\)/, `scale(${fit * 1.05})`); }
  const time = await play('choir'), start = new Map(v.choir.at), line = new Map(seats.map(s => [s, s.querySelector('.bar')]));
  for (const s of seats) s.classList.remove('said');
  for (let t = 0; live() && t < v.choir.d; await frame()) {
    t = time();
    for (const s of seats) {
      const d = t - start.get(s.dataset.id), x = v[s.dataset.voice];
      if (!x || d < 0) continue;
      if (!s.classList.contains('said')) {
        s.classList.add('said');
        const k = TALKS[Object.keys(TALKS).find(c => s.classList.contains(c))];
        n.set(k, (n.get(k) ?? 0) + 1);
        caption(scene, [0, count(n), '']);
      }
      if (d < x.h) wave(line.get(s), q => loud(x, q), d, Math.max(0, 1 - d / .12));
      else if (moved.has(line.get(s))) { moved.delete(line.get(s)); line.get(s).setAttribute('d', draw(bars(line.get(s)))); }
    }
  }
  if (!live()) return;
  await wait(900);
  if (live()) hush();
}
for (const b of all('.ask')) { b.disabled = false; b.onclick = () => { const s = b.closest('.scene'); (s.dataset.tour ? tour : s.dataset.cast ? casting : chorus)(s); }; }

// 묻기 전에는 물건들이 돌아가며 조용히 인사합니다.
const hero = document.querySelector('.hero[data-tour]');
if (hero) {
  let seen = true;
  moved.add(hero.querySelector('.tag[data-id=medicube] .bar')); // 처음부터 말하고 있던 물건
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (!seen && dark?.scene === hero) hush(); }).observe(hero);
  new IntersectionObserver(([x]) => document.body.classList.toggle('past', !x.isIntersecting && x.boundingClientRect.top < 0)).observe(hero.querySelector('.cta'));
  if (!calm) (async () => {
    const hits = all('.hit', hero);
    for (let i = hits.findIndex(h => h.classList.contains('now')); ;) {
      await wait(1900);
      if (dark || !seen || document.hidden || document.querySelector('dialog[open]')) continue;
      hits[i].classList.remove('now');
      settle();
      const fits = h => { const r = h.firstElementChild.getBoundingClientRect(); return r.left > 2 && r.right < html.clientWidth - 2; }; // 휴대폰에서는 말풍선이 다 보이는 물건만 인사합니다
      for (let n = 0; n < hits.length; n++) { i = (i + 3) % hits.length; if (fits(hits[i])) break; }
      hits[i].classList.add('now');
      const e = hero.querySelector(`.tag[data-id="${hits[i].dataset.id}"] .bar`), from = performance.now();
      moved.add(e);
      for (let t = 0; t < 1.1 && !dark; await frame()) { t = (performance.now() - from) / 1000; if (moved.has(e)) wave(e, murmur, t, Math.max(0, 1 - t / .16)); }
    }
  })();
}

// ---- 한 물건이 화면을 다 쓰고 대답하기
let shown = null, deal, redeal; // deal과 redeal은 첫 화면의 가격 비교를 바꿉니다
function show(x, live) {
  shown = x; seat = null;
  if (x.id && x.name && !x.number) deal?.(x);
  $('talkbody').innerHTML = talk(x, root.href, at);
  $('dockprice').hidden = !!x.number; $('dockprice').dataset.id = x.id ?? '';
  $('tally').textContent = x.mine && seen.length > 1 ? tallyText() : '';
  pop($('talk'));
  $('talk').scrollTop = 0;
  const scene = $('talkbody').firstElementChild;
  if (live?.spot) putOn(scene, live, x); else scan.stop();
  drawAdds();
  act(scene, x);
}
async function open(id) {
  const data = await load(() => open(id));
  if (data?.things[id]) show(data.things[id]);
}
$('talkclose').onclick = () => $('talk').close();
$('talk').addEventListener('close', () => { seat = null; scan.stop(); hush(); });
$('again').onclick = () => { $('talk').close(); pop($('scan')); scan.start(); };
document.addEventListener('click', async e => {
  const t = e.target.closest('.lamp, .hear, .talk .set, .hit, .still, .board button, .fame button, .cast .pic, .code');
  if (dark && e.timeStamp > dark.since && (!t || !t.closest('.on') || t.matches('.lamp, .set'))) { if (!e.target.closest('a')) hush(); return; } // 불이 꺼졌을 때 아무 데나 누르면 켜집니다
  if (!t || t.matches('.lamp')) return;
  if (t.matches('.code')) return answer(t.dataset.code);
  if (!t.matches('.hear, .set')) return open(t.dataset.id ?? t.closest('[data-id]').dataset.id);
  const scene = t.closest('.scene'), data = await load(() => t.click()), x = $('talk').contains(t) ? shown : data?.things[scene.dataset.id];
  if (x) act(scene, x);
});
// 불이 꺼진 동안 화면을 굴리거나 창 크기를 바꾸면 불부터 켭니다.
for (const type of ['wheel', 'touchmove']) addEventListener(type, () => { if (dark) hush(); }, { passive: true });
addEventListener('keydown', e => { if (dark && ['Escape', ' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'End', 'Home'].includes(e.key) && !e.target.closest('.lamp')) { e.preventDefault(); hush(); } });
$('talk').addEventListener('cancel', e => { if (dark) { e.preventDefault(); hush(); } }); // 휴대폰의 뒤로 가기도 불부터 켭니다
let width = innerWidth;
addEventListener('resize', () => { if (dark && innerWidth !== width) hush(); width = innerWidth; });
for (const b of all('.hear, .code')) b.disabled = false;

// ---- 카메라나 사진 속 진짜 바코드 위에, 똑같은 크기의 막대를 꼭 맞게 겹칩니다. 그래서 물건에 인쇄된 막대가 말하는 것처럼 보입니다.
let seat = null;
// 막대의 너비를 1000으로 잡고, 막대의 가운데를 (500, 0)으로 잡은 판의 크기
const plate = s => { const h = Math.round(1000 * Math.min(.95, Math.max(.2, s.high / s.wide))); return { h, x: -84, y: -h / 2 - 64, w: 1168, high: h + 64 + 176, text: h / 2 + 88 }; };
const onPlate = (x, h) => strips(x).map(([k, w]) => [k * 1000 / 95, -h / 2, w * 1000 / 95, h]);
function putOn(scene, { stream, still, spot, follow }, x) {
  const view = still ?? el('video', { muted: true, playsInline: true, srcObject: stream }), box = el('div', { className: 'live' }, view), p = plate(spot);
  box.insertAdjacentHTML('beforeend', `<svg class="plate" viewBox="${p.x} ${p.y} ${p.w} ${p.high}" aria-hidden="true"><linearGradient id="paper">${(spot.paper ?? ['#fff', '#fff']).map((c, i) => `<stop offset="${i}" stop-color="${c}"/>`).join('')}</linearGradient><filter id="soft" x="-8%" y="-12%" width="116%" height="124%"><feGaussianBlur stdDeviation="17"/></filter><rect x="${p.x + 22}" y="${p.y + 22}" width="${p.w - 44}" height="${p.high - 44}" fill="url(#paper)" filter="url(#soft)"/><path class="bar" data-y="${-p.h / 2}" data-h="${p.h}" d="${draw(onPlate(x, p.h))}" style="fill:${spot.ink ?? '#111'}"/><text x="500" y="${p.text}" font-size="82" style="fill:${spot.ink ?? '#111'}">${esc(spaced(x.code))}</text></svg>`);
  scene.querySelector('.set').replaceChildren(box);
  scene.classList.add('real');
  const mine = seat = { box, view, to: spot, now: null, plate: box.lastElementChild, p };
  if (!still) { view.play().catch(() => {}); follow(view, s => { mine.to = s; }); }
  (async () => {
    while (seat === mine && $('talk').open) {
      const goal = spotIn(mine, box.offsetWidth, box.offsetHeight);
      if (goal) {
        const n = mine.now ??= goal, k = calm || mine.still ? 1 : .5;
        for (const key in goal) n[key] += (goal[key] - n[key]) * k;
        const u = n.wide / 1000, ox = (500 - p.x) * u, oy = -p.y * u;
        mine.plate.style.cssText = `width:${p.w * u}px;height:${p.high * u}px;transform-origin:${ox}px ${oy}px;transform:translate(${n.x - ox}px,${n.y - oy}px) rotate(${n.angle}rad)`;
        box.style.setProperty('--x', `${n.x}px`); box.style.setProperty('--y', `${n.y}px`); box.style.setProperty('--r', `${n.wide * 1.5}px`);
      }
      await frame();
    }
  })();
}
// 영상의 좌표를 화면의 좌표로 바꿉니다. 화면에는 영상이 꽉 차게(cover) 들어 있습니다.
function spotIn({ view, to }, w, h) {
  const vw = view.videoWidth || view.width, vh = view.videoHeight || view.height;
  if (!vw || !vh) return null;
  const k = Math.max(w / vw, h / vh);
  return { x: to.x * k + (w - vw * k) / 2, y: to.y * k + (h - vh * k) / 2, wide: to.wide * k, angle: to.angle };
}
// 바코드가 장면 한가운데에 오게 옮깁니다. 마지막 문장에서는 바짝 다가갑니다.
async function zoom(close, ms = 0) {
  const mine = seat;
  let n;
  for (let i = 0; i < 40 && !(n = mine && spotIn(mine, mine.box.offsetWidth, mine.box.offsetHeight)); i++) await frame(); // 영상이 막 옮겨 왔으면 첫 장면을 기다립니다
  if (!n || !dark || seat !== mine) return;
  const { W, H, mid, high } = dark, s = close ? Math.min(2.2, Math.max(1.35, W * .74 / n.wide)) : Math.min(1.4, Math.max(1, W * .44 / n.wide)), keep = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  seat.box.style.transition = ms && !calm ? `transform ${ms}ms cubic-bezier(.35, .05, .2, 1)` : 'none';
  seat.box.style.transform = `translate(${keep(W / 2 - n.x * s, W - W * s, 0)}px,${keep(mid - high * .05 - n.y * s, mid + high / 2 - H * s, mid - high / 2)}px) scale(${s})`;
}
function freeze() { // 불을 켜면 마지막 장면을 사진으로 남기고 카메라를 끕니다
  if (!seat || seat.view.tagName !== 'VIDEO') return;
  const v = seat.view, c = el('canvas', { width: v.videoWidth || 2, height: v.videoHeight || 2 });
  c.getContext('2d').drawImage(v, 0, 0);
  v.replaceWith(c);
  Object.assign(seat, { view: c, still: true, now: null });
  scan.stop();
}
new MutationObserver(() => { if (seat && !$('talk').classList.contains('night')) { seat.box.style.transition = seat.box.style.transform = ''; seat.now = null; freeze(); } }).observe($('talk'), { attributeFilter: ['class'] });

// ---- 자막 세 컷: 물은 말, 인사, 일본 거냐는 물음의 답을 세 장면으로 이어 붙인 그림. 이 기기 안에서 만듭니다.
async function cuts(x) {
  const W = 1080, H = 1920, high = 607, c = el('canvas', { width: W, height: H }), g = c.getContext('2d'), kind = x.kind ?? 'box';
  const face = '"Pretendard Variable", "Pretendard JP Variable", sans-serif', v = x.voice && (await getVoices().catch(() => null))?.[x.voice], list = cues(x, v || null);
  const last = list.findLast(q => /일본|日本/.test(q[1] + q[2])) ?? list.at(-1), text = [[0, '너, 일본 거야?', ''], list[0], last];
  await Promise.all([document.fonts.load(`700 40px "Pretendard Variable"`, '너, 일본 거야?' + text.join('')), document.fonts.load(`700 40px "Pretendard JP Variable"`, text.join('') + x.ja)]).catch(() => {});
  g.fillStyle = '#060506'; g.fillRect(0, 0, W, H);
  const mine = seat?.view.width ? seat : null;
  let view = mine?.view, spot;
  if (!view) { view = new Image(); view.src = new URL(`img/${kind}-n.webp`, root); await view.decode(); }
  else spot = mine.to;
  const w = view.width, h = view.height, m = at[kind];
  const c0 = mine ? { x: spot.x, y: spot.y, wide: spot.wide * 1.12, high: spot.high * 1.3 } : middle(m);
  const wide = [mine ? w : 1600, mine ? Math.min(w, Math.max(w * .72, c0.wide * 1.7)) : 1220, Math.min(w, Math.max(c0.wide * 1.75, c0.high * 2.1))];
  text.forEach(([, o, k], i) => {
    const s = W / wide[i], sh = high / s, keep = (p, half, max) => half * 2 > max ? max / 2 : Math.min(max - half, Math.max(half, p));
    const cx = keep(i === 2 || mine ? c0.x : w / 2, wide[i] / 2, w), cy = keep(i === 2 ? c0.y + c0.high * .15 : mine ? c0.y : h * .52, sh / 2, h), top = i * (high + 10);
    g.save();
    g.beginPath(); g.rect(0, top, W, high); g.clip();
    g.translate(W / 2 - cx * s, top + high / 2 - cy * s); g.scale(s, s);
    if (!mine && x.hue) g.filter = `hue-rotate(${x.hue}deg)`;
    g.drawImage(view, 0, 0, w, h);
    g.filter = 'none';
    const talks = i ? voice(d => .3 + .7 * Math.abs(Math.sin(d * 6.3 + 1.2 + i))) : false, path = list => { g.fillStyle = '#1a1713'; for (const [bx, by, bw, bh] of list) g.fillRect(bx, by, bw, bh); };
    const tall = list => { const a = list[0][0], half = (list.at(-1)[0] + list.at(-1)[2] - a) / 2; return list.map(([bx, by, bw, bh], n) => { const t = talks ? bh * talks(Math.abs((bx + bw / 2 - a) / half - 1), n) : bh; return [bx, by + (bh - t) / 2, bw, t]; }); };
    if (mine) {
      const u = spot.wide / 1000, q = seat.p;
      g.translate(spot.x, spot.y); g.rotate(spot.angle ?? 0); g.scale(u, u); g.translate(-500, 0);
      const paper = g.createLinearGradient(0, 0, 1000, 0);
      (spot.paper ?? ['#fff', '#fff']).forEach((c, n) => paper.addColorStop(n, c));
      g.save(); g.filter = 'blur(8px)'; g.fillStyle = paper; g.fillRect(q.x + 22, q.y + 22, q.w - 44, q.high - 44); g.restore();
      path(tall(onPlate(x, q.h)));
      g.font = `600 82px ${face}`; g.textAlign = 'center'; g.fillText(spaced(x.code), 500, q.text);
      g.globalAlpha = 1;
    } else {
      const { texts, bars: list } = layout(x, m[6], m[7], ROUND[kind]);
      g.transform(...m.slice(0, 6)); g.globalCompositeOperation = 'multiply'; g.textAlign = 'center'; g.fillStyle = '#1a1713';
      for (const t of texts) { g.font = `${t.code ? 600 : 700} ${t.size}px "Pretendard JP Variable", sans-serif`; g.fillText(t.t, t.x, t.y); }
      path(tall(list));
    }
    g.restore();
    if (mine) { // 비춘 물건에만 조명을 남깁니다
      const px = W / 2 + (c0.x - cx) * s, py = top + high / 2 + (c0.y - cy) * s, light = g.createRadialGradient(px, py, c0.wide * s * .5, px, py, Math.max(W * .62, c0.wide * s * 1.5));
      light.addColorStop(0, '#0605061f'); light.addColorStop(1, '#060506d9');
      g.save(); g.beginPath(); g.rect(0, top, W, high); g.clip(); g.fillStyle = light; g.fillRect(0, top, W, high); g.restore();
    }
    // 자막
    const rows = [];
    for (const [t, color] of [[o, '#fff'], [k, '#ffd84d']]) {
      if (!t) continue;
      g.font = `700 52px ${face}`;
      if (g.measureText(t).width < W * .92) { rows.push([t, color]); continue; }
      const ws = t.includes(' ') ? t.split(/(?<= )/) : [...t]; let a = '', b = [...ws];
      while (b.length && g.measureText(a + b[0]).width < g.measureText(b.slice(1).join('')).width + 60) a += b.shift();
      rows.push([a.trim(), color], [b.join('').trim(), color]);
    }
    g.textAlign = 'center'; g.lineJoin = 'round';
    rows.forEach(([t, color], n) => {
      const y = top + high - 34 - (rows.length - 1 - n) * 66;
      g.font = `700 52px ${face}`; g.lineWidth = 12; g.strokeStyle = '#000c'; g.strokeText(t, W / 2, y); g.fillStyle = color; g.fillText(t, W / 2, y);
    });
  });
  g.fillStyle = '#a49d93'; g.font = `600 30px ${face}`; g.textBaseline = 'middle';
  g.textAlign = 'left'; g.fillText(x.name ?? `번호 ${x.code}`, 36, H - 40, 480);
  g.textAlign = 'right'; g.fillText(`${location.host}${root.pathname.replace(/\/$/, '')}`, W - 36, H - 40, 500);
  return new File([await new Promise(ok => c.toBlob(ok, 'image/png'))], `${x.id ?? x.code}.png`, { type: 'image/png' });
}
let strip = null;
const sent = x => ({ url: new URL(x.sent ?? (x.id ? `p/${x.id}/` : ''), root).href, text: `${x.name ?? '이 물건'}한테 일본 거냐고 물었더니 “${one(x.hi)}”` });
async function send(b, data) {
  try {
    if (navigator.share && (!data.files || navigator.canShare?.({ files: data.files }))) return await navigator.share(data.files ? { files: data.files } : data);
    await navigator.clipboard.writeText(`${data.text} ${data.url}`);
    b.textContent = '주소를 복사했어요';
  } catch (err) { if (err.name !== 'AbortError') b.textContent = '보내지 못했어요'; }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('.cuts, .send');
  if (!b) return;
  const data = await load(() => b.click()), x = $('talk').contains(b) ? shown : data?.things[b.closest('.scene').dataset.id];
  if (!x) return;
  if (b.matches('.send')) return send(b, sent(x));
  b.disabled = true;
  try {
    const file = await cuts(x);
    if (strip) URL.revokeObjectURL(strip.src);
    strip = { file, x, src: URL.createObjectURL(file) };
    $('cutimg').src = $('cutsave').href = strip.src;
    $('cutimg').alt = `${x.name ?? '물건'}의 자막 세 컷: 너, 일본 거야? ${one(x.hi)} ${x.mean ?? x.say}`;
    $('cutsave').download = file.name;
    $('cutsend').textContent = '친구에게 보내기';
    pop($('cut'));
  } catch { b.textContent = '그림을 못 만들었어요'; }
  b.disabled = false;
});
$('cutclose').onclick = () => $('cut').close();
$('cutsend').onclick = e => send(e.currentTarget, { ...sent(strip.x), files: [strip.file] });

// ---- 바코드
// 직접 비춘 물건은 이 휴대폰에만 적어 둡니다.
let seen = store.get('sumimasen-seen') ?? [];
const tallyText = () => `지금까지 물어본 ${seen.length}개 중 ${seen.filter(x => x.from !== '일본').length}개는 일본 거 아니에요`;
function drawSeen() {
  if (!$('seen')) return;
  $('seen').hidden = !seen.length;
  $('seentitle').textContent = tallyText();
  $('seenlist').replaceChildren(...seen.slice(0, 5).map(x => el('li', {}, el('button', { type: 'button', textContent: x.name, onclick: () => answer(x.code) }), el('span', { textContent: `${x.from} 브랜드` }))));
  $('mine').hidden = !seen.length && !cart.length;
  $('nothing').hidden = !$('mine').hidden;
}
// 번호 하나를 말하는 물건으로 바꿉니다. 제품을 알면 제품이, 회사만 알면 회사가, 모르면 번호가 대답합니다.
function whose(code, { things, codes, numbers }) {
  const full = code.length === 12 ? '0' + code : code, head = +full.slice(0, 3), link = { code: full, sent: `?b=${full}` };
  const hit = full.length === 13 ? codes.filter(c => full.startsWith(c.code)).sort((a, b) => b.code.length - a.code.length)[0] : null;
  if (hit?.exact && things[hit.id]) return { ...things[hit.id], ...link };
  if (hit) {
    const like = things[hit.id], name = `${hit.maker} 제품`;
    if (hit.mixed || !like?.land) return { ...link, id: hit.id, kind: like?.kind, lang: 'ko', hi: '…', name, ja: hit.maker, say: `${hit.maker}는 외국 술도 일본에 들여와요. 병에 적힌 원산지를 보세요.` };
    const { id, kind, style, land, home, src, lang, hi, say, mean, voice, fame } = like, news = fame && like.news; // 몇 곳이 권했는지는 그 제품만의 숫자라서 옮기지 않습니다
    return { ...link, id, kind, style, land, home, src, lang, hi, say, mean, voice, fame, news, name, ja: hit.maker };
  }
  // 가게 안에서만 쓰는 번호와 책 번호는 나라와 관계가 없습니다.
  const own = full.length === 13 && (head >= 20 && head <= 29 || head >= 40 && head <= 49 || head >= 200 && head <= 299), book = head >= 977 && head <= 979;
  const n = !own && !book && numbers.find(n => n.pre.some(([a, b]) => head >= a && head <= b));
  if (n) return { ...link, number: true, land: n.land, lang: n.lang, hi: n.hi, say: n.say, mean: n.lang === 'ko' ? '' : `안녕하세요. 제 번호는 ${n.land}에서 받았어요.`, voice: n.voice };
  return { ...link, number: true, lang: 'ko', hi: '…', say: own ? '가게에서 따로 붙인 번호라서 고향을 몰라요.' : book ? '저는 책이나 잡지예요. 표지에 적힌 나라를 보세요.' : '어느 나라에서 받은 번호인지 모르겠어요.' };
}
async function answer(code, mine, live) {
  const inside = $('scan').open, data = await need(getThings, () => answer(code, mine, live), LOAD.list, inside ? text => scan.bad(text) : notice);
  if (!data) return scan.stop();
  at = data.at;
  const x = whose(code, data);
  if (mine && x.land && !x.number) {
    x.mine = true;
    seen = [{ code: x.code, name: x.name, from: x.land }, ...seen.filter(s => s.code !== x.code)].slice(0, 50);
    store.set('sumimasen-seen', seen);
  }
  $('scan').close();
  show(x, live);
  drawSeen();
  navigator.vibrate?.(60);
}
const scan = scanner({ root, onread: answer });
for (const b of all('.scanopen')) { b.disabled = false; b.onclick = () => { hush(); getThings().catch(() => {}); getVoices().catch(() => {}); pop($('scan')); scan.start(); }; }
$('scanclose').onclick = () => $('scan').close();

// ---- 담은 것. 순위가 바뀌어도 남도록 이름까지 저장합니다.
const koWeek = document.body.dataset.koweek;
let cart = [];
const saveCart = () => { if (!store.set('sumimasen-cart', cart)) notice(LOAD.store); };
function drawAdds() {
  for (const b of all('.add')) {
    const on = cart.some(p => p.id === b.dataset.id);
    b.disabled = false; b.setAttribute('aria-pressed', on); b.textContent = on ? '담았어요' : '담기';
  }
  $('open').hidden = !cart.length;
  $('open').textContent = `담은 것 ${cart.length}`;
}
async function loadCart() {
  cart = store.get('sumimasen-cart') ?? [];
  drawAdds(); drawSeen();
  if (!cart.length) return;
  const data = await getThings().catch(() => null);
  if (!data) return;
  for (const p of cart) p.id ??= Object.values(data.things).find(x => x.ja === p.ja)?.id; // 예전에 담은 것
  drawAdds();
  if ($('saved')) {
    $('saved').hidden = $('mine').hidden = false;
    $('nothing').hidden = true;
    $('savedlist').replaceChildren(...cart.map(p => {
      const now = data.things[p.id], place = r => r ? `한국판 ${r}위` : '한국판에 없음';
      const text = !now?.picks ? '이번 추천에서는 빠졌어요' : !now.compared ? '한국판에 없는 종류' : p.week && p.week !== koWeek && p.rank !== now.rank ? `담을 때 ${place(p.rank)}, 지금 ${place(now.rank)}` : place(now.rank);
      return el('li', {}, now?.land ? el('a', { href: `p/${p.id}/`, textContent: p.ko }) : el('b', { textContent: p.ko }), el('span', { textContent: text }));
    }));
  }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('.add');
  if (!b) return;
  const id = b.dataset.id;
  if (cart.some(p => p.id === id)) cart = cart.filter(p => p.id !== id);
  else {
    const x = (await need(getThings, () => b.click()))?.things[id];
    if (!x) return;
    cart = [...cart, { id, ko: x.name, ja: x.ja, rank: x.rank ?? null, week: koWeek, ...(x.alcohol && { alcohol: 1 }) }];
  }
  saveCart(); drawAdds();
});

// 대답 바로 아래의 단추. 담고, 가격을 적는 칸까지 바로 엽니다.
document.addEventListener('click', async e => {
  const b = e.target.closest('.price');
  if (!b) return;
  const id = b.dataset.id, x = (await need(getThings, () => b.click()))?.things[id];
  if (!x) return;
  if (!cart.some(p => p.id === id)) { cart = [...cart, { id, ko: x.name, ja: x.ja, rank: x.rank ?? null, week: koWeek, ...(x.alcohol && { alcohol: 1 }) }]; saveCart(); drawAdds(); }
  await $('open').onclick();
  $('lines').children[cart.findIndex(p => p.id === id)]?.querySelector('input').focus();
});

// 매장에서 본 엔화 가격을 원화로 바꾸고, 한국 가격과 면세 한도에 맞춰 봅니다.
let rate = JSON.parse(document.body.dataset.rate), rateState = 'wait', redraw = [];
const won = n => Math.round(n).toLocaleString('ko-KR') + '원', usd = n => '$' + Math.round(n).toLocaleString('en-US');
function price(p) {
  if (!p.yen) return '매장에서 본 가격을 넣어 보세요.';
  const here = p.yen * rate.krw;
  if (!p.won) return `한국 돈으로 약 ${won(here)}이에요.`;
  const gap = p.won - here;
  if (Math.abs(gap) < p.won * .03) return `약 ${won(here)}, 한국과 거의 같아요.`;
  return gap > 0 ? `여기가 ${won(gap)} 싸요. 사세요.` : `한국이 ${won(-gap)} 싸요. 내려놓으세요.`;
}
function drawTotal() {
  const priced = cart.filter(p => p.yen), yen = list => list.reduce((s, p) => s + p.yen * (p.qty || 1), 0);
  const drinks = cart.filter(p => p.alcohol), bottles = drinks.reduce((s, p) => s + (p.qty || 1), 0);
  const goods = yen(priced.filter(p => !p.alcohol)) * rate.usd, liquor = yen(priced.filter(p => p.alcohol)) * rate.usd;
  const rows = [[`합계 ${yen(priced).toLocaleString('ko-KR')}엔, 약 ${won(yen(priced) * rate.krw)}`, 'sum']];
  rows.push([goods > 800 ? `면세 한도 800달러를 ${usd(goods - 800)} 넘었어요. 세관에 신고해야 해요.` : `면세 한도 800달러까지 ${usd(800 - goods)} 남았어요.`]);
  if (bottles) rows.push([bottles * .7 > 2 || liquor > 400 ? `술 ${bottles}병(${usd(liquor)})은 면세 한도인 2L, 400달러를 넘어요. 세관에 신고해야 해요.` : `술은 ${bottles}병, ${usd(liquor)}예요. 2L, 400달러까지 면세예요.`]);
  $('total').replaceChildren(...rows.map(([textContent, className = '']) => el('p', { textContent, className })));
}
function drawRate() {
  const [, m, d] = rate.date.split('-').map(Number);
  $('ratenote').textContent = `100엔 = ${won(rate.krw * 100)} (${m}월 ${d}일 환율). 카드 수수료는 빠져 있어요.`;
  $('ratestate').hidden = rateState === 'ok';
  $('ratestate').textContent = RATE[rateState === 'wait' ? 'slow' : 'fail'](`${m}월 ${d}일`);
  $('retry').hidden = rateState !== 'fail';
}
async function loadRate() {
  rateState = 'wait'; drawRate();
  try {
    const { date, rates } = await (await fetch('https://api.frankfurter.dev/v1/latest?base=JPY&symbols=KRW,USD', { signal: AbortSignal.timeout(8000) })).json();
    if (!(rates.KRW > 0 && rates.USD > 0)) throw new Error('환율 없음');
    rate = { date, krw: rates.KRW, usd: rates.USD }; rateState = 'ok';
  } catch { rateState = 'fail'; }
  drawRate();
  redeal?.();
  redraw.forEach(f => f()); // 적던 칸은 그대로 두고 결과만 다시 계산합니다
  if ($('cart').open) drawTotal();
}
$('retry').onclick = loadRate;
function drawCart() {
  const away = cart.filter(p => things?.[p.id]?.land && things[p.id].land !== '일본').length;
  $('bagsay').textContent = !things ? '' : away && away === cart.length ? '모두 일본 거 아니에요. 한국 가격부터 보세요.' : away ? `${cart.length}개 중 ${away}개는 일본 거 아니에요. 한국 가격부터 보세요.` : '모두 일본 거 맞아요. 여기서 사도 좋아요.';
  redraw = [];
  $('lines').replaceChildren(...cart.map(p => {
    const out = el('p', { className: 'verdict' }), show = () => { out.textContent = price(p); };
    const field = (key, label, max) => {
      const input = el('input', { type: 'number', inputMode: 'numeric', min: key === 'qty' ? 1 : 0, max, value: p[key] ?? (key === 'qty' ? 1 : '') });
      input.oninput = () => { p[key] = Math.min(max, Math.max(0, Math.floor(+input.value || 0))); saveCart(); show(); drawTotal(); };
      return el('label', {}, label, input);
    };
    show(); redraw.push(show);
    const drop = () => { cart = cart.filter(x => x !== p); saveCart(); drawAdds(); cart.length ? drawCart() : $('cart').close(); };
    return el('li', {}, el('h3', { textContent: p.ko }), el('div', { className: 'fields' }, field('yen', '일본 가격(엔)', 9999999), field('won', '한국 가격(원)', 99999999), field('qty', '개수', 99)), out,
      el('div', { className: 'acts' }, el('button', { type: 'button', textContent: '직원에게 보여주기', onclick: () => staff(p) }), el('button', { type: 'button', textContent: '빼기', ariaLabel: `${p.ko} 빼기`, onclick: drop })));
  }));
  drawTotal();
}
let things = null;
$('open').onclick = async () => { hush(); things = (await getThings().catch(() => null))?.things; drawCart(); drawRate(); pop($('cart')); };
$('cartclose').onclick = () => $('cart').close();

// ---- 첫 화면의 가격 비교와 직원 카드. 방금 대답한 물건으로 저절로 바뀝니다.
if ($('next')) {
  let p = { id: document.querySelector('[data-pick]').dataset.pick, ko: $('dealname').textContent, ja: $('dealja').textContent };
  const say = () => {
    $('dealrate').textContent = Math.round(rate.krw * 1000).toLocaleString('ko-KR');
    $('dealsay').textContent = p.yen || p.won ? price(p) : '두 가격을 넣으면 사도 될지, 내려놓을지 알려 드려요.';
  };
  deal = x => {
    if (x.id === p.id) return;
    const old = cart.find(c => c.id === x.id);
    p = { id: x.id, ko: x.name, ja: x.ja, yen: old?.yen, won: old?.won };
    $('dealname').textContent = p.ko; $('dealja').textContent = p.ja ?? p.ko;
    $('dealfind').href = search(p.ko);
    $('dealyen').value = p.yen || ''; $('dealwon').value = p.won || '';
    for (const b of all('[data-pick]')) b.setAttribute('aria-pressed', b.dataset.pick === x.id);
    say();
  };
  for (const [id, key, max] of [['dealyen', 'yen', 9999999], ['dealwon', 'won', 99999999]]) $(id).oninput = e => { p[key] = Math.min(max, Math.max(0, Math.floor(+e.target.value || 0))); say(); };
  for (const b of all('[data-pick]')) { b.disabled = false; b.onclick = async () => { const x = (await need(getThings, () => b.click()))?.things[b.dataset.pick]; if (x) deal(x); }; }
  $('dealstaff').disabled = $('dealadd').disabled = false;
  $('dealstaff').onclick = () => staff(p);
  $('dealadd').onclick = async () => {
    const x = (await need(getThings, () => $('dealadd').click()))?.things[p.id];
    if (!x) return;
    const old = cart.find(c => c.id === p.id), prices = { ...(p.yen && { yen: p.yen }), ...(p.won && { won: p.won }) };
    if (old) Object.assign(old, prices);
    else cart = [...cart, { id: x.id, ko: x.name, ja: x.ja, rank: x.rank ?? null, week: koWeek, ...(x.alcohol && { alcohol: 1 }), ...prices }];
    saveCart(); drawAdds();
    await $('open').onclick();
  };
  redeal = say;
  say();
}
$('cart').addEventListener('close', loadCart);
// ---- 직원에게 보여주고 들려주기
function staff(p) {
  $('staffname').textContent = p.ja || p.ko;
  $('staffmean').textContent = `“실례합니다, 이 상품 있나요? 없으면 비슷한 상품을 알려주세요.” (${p.ko}) 단추를 누르면 일본어로 말해요.`;
  $('staffsay').textContent = '일본어로 말하기';
  pop($('staff')); $('staff').scrollTop = 0;
}
$('staffsay').onclick = async () => { hush(); await play('staff'); if (!sound) $('staffsay').textContent = '소리를 꺼 뒀어요'; else if (blocked) $('staffsay').textContent = '소리를 못 틀었어요'; };
$('staffclose').onclick = () => $('staff').close();
$('staff').addEventListener('close', hush);

// ---- 매장에서 인터넷이 안 될 때를 위해 미리 받아 두기. 누른 사람의 기기에만 저장합니다.
if ($('keep') && 'serviceWorker' in navigator && 'caches' in window) {
  $('keep').disabled = false;
  $('keep').onclick = async () => {
    $('keep').disabled = true;
    const list = ['./', 'app.js', 'scan.js', 'talk.js', 'label.js', 'states.js', 'icon.svg', 'things.json', 'voice/index.json', 'voice/news.json', 'vendor/barcode-detector.js', 'vendor/zxing_reader.wasm', ...all('.shelves a:first-child').map(a => a.getAttribute('href'))];
    let got = 0;
    try {
      const [v, data, said] = await Promise.all([getVoices(), getThings(), getNews()]);
      list.push(...Object.keys(v).map(id => `voice/${id}.mp3`), ...Object.values(said).map(w => `voice/${w.f}.mp3`), ...Object.keys(data.at).flatMap(k => [`img/${k}.webp`, `img/${k}-n.webp`]), 'voice/staff.mp3');
      const box = await caches.open('sumimasen');
      const jobs = [...list], work = async () => { for (let u; u = jobs.shift(); ) { await box.add(new Request(new URL(u, root), { cache: 'reload' })); $('keepsay').textContent = `${list.length}개 중 ${++got}개를 받았어요.`; } };
      await Promise.all(Array.from({ length: 6 }, work));
      await navigator.serviceWorker.register(new URL('sw.js', root), { scope: root.pathname });
      $('keepsay').textContent = '다 받았어요. 이제 인터넷이 끊겨도 물건이 대답해요.';
      $('keep').textContent = '받아 뒀어요';
    } catch { $('keepsay').textContent = `${got}개까지 받고 끊겼어요. 인터넷을 확인하고 다시 눌러 주세요.`; $('keep').disabled = false; }
  };
} else if ($('keep')) $('keepsay').textContent = '이 브라우저에서는 미리 받아 둘 수 없어요.';

// ---- 새 측정이 나왔는지 확인하기. status.json에는 GenRank.com API를 마지막으로 부른 날과 그 결과가 있습니다.
// 느리거나, 결과가 비었거나, 오류가 났으면 출처 아래 줄에 알리고 저장해 둔 결과를 그대로 보여 줍니다.
const here = { week: document.body.dataset.week, koWeek, checked: document.body.dataset.checked };
function tell(is, s = here) {
  for (const p of all('#state p')) {
    p.hidden = p.dataset.is !== is;
    if (!p.hidden) p.firstElementChild.textContent = CHECK[is]({ ...s, koWeek });
  }
}
async function check() {
  const late = setTimeout(() => tell('slow'), 4000), old = w => w && Date.now() - new Date(w) > 14 * 864e5; // 월요일마다 확인하니 2주가 넘으면 멈춘 것입니다
  try {
    const r = await fetch(new URL('status.json', root), { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(r.status);
    const s = await r.json();
    tell(s.week > here.week || s.koWeek > koWeek ? 'fresh' : !s.ok ? 'error' : old(s.checked) ? 'old' : s.empty?.length ? 'empty' : 'ok', s);
  } catch { tell('fail'); } finally { clearTimeout(late); }
}
for (const b of all('#state button')) b.onclick = () => b.parentElement.dataset.is === 'fresh' ? location.reload() : check();
check();

// ---- 알림
addEventListener('offline', () => notice(LOAD.offline));
addEventListener('online', () => { notice(); check(); });
addEventListener('pageshow', e => { if (e.persisted) loadCart(); }); // 뒤로 가기로 돌아왔을 때
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
loadCart();
loadRate();
// 불을 끈 장면은 화면이 다 뜬 다음에 미리 받아 둡니다.
const early = () => { getVoices().catch(() => {}); getThings().catch(() => {}); for (const i of all('.hero .nit, .talk .nit')) if (!i.getAttribute('src')) i.src = i.dataset.src; };
'requestIdleCallback' in window ? requestIdleCallback(early, { timeout: 2500 }) : setTimeout(early, 1200);
// 친구가 보낸 주소(?b=번호)로 열면 그 물건부터 대답합니다.
const from = new URLSearchParams(location.search).get('b');
if (from && scan.valid(from)) answer(from);
