// data.json으로 화면(index.html, q/선반/, p/제품/)과 things.json, sitemap.xml을 만듭니다.
// 실행: node scripts/build.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ROUND, barcode, stage, tag } from '../label.js';
import { FAME, SUBS, brand, esc, facts, lean, one, out, punch, search, talk, verdict } from '../talk.js';
import { news } from '../news.js';
import { AGAIN, CHECK, EMPTY } from '../states.js';

const SITE = 'https://hooniiii-afk.github.io/sumimasen/', NAME = '그거 일본 거 아니에요';
const read = f => JSON.parse(readFileSync(f, 'utf8'));
const { week, rate, choir, fame, topics } = read('data.json'), status = read('status.json');
const origins = read('origins.json'), lines = read('lines.json'), numbers = read('numbers.json');
const voices = read('voice/index.json'), at = read('img/labels.json');
const css = readFileSync('style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '');
const day = w => { const [y, m, d] = w.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };
const short = w => { const [, m, d] = w.split('-').map(Number); return `${m}월 ${d}일`; };
const count = n => ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][n] ?? n;

// 선반마다 어떤 물건 그림을 쓰는지. 그림은 scripts/scene.py가 만듭니다.
const KIND = { sunscreen: 'tube', 'pore-mask': 'mask', eyeliner: 'liner', 'toner-pad': 'jar', 'gel-nail': 'nails', 'budget-cosmetics': 'lipstick', 'gift-sweets': 'tin', chocolate: 'choco', whisky: 'bottle', gummy: 'gummy', 'rice-cracker': 'cracker', 'sweet-bread': 'bread', 'ballpoint-pen': 'pen', 'mechanical-pencil': 'pencil' };
const STYLE = { 한국: 'ko', '한국과 일본': 'by', 일본: 'ja', 프랑스: 'fr', 벨기에: 'be', 스위스: 'ch', 스코틀랜드: 'sc', 미국: 'us' };
const LANG = { ko: 'ko', by: 'ko', ja: 'ja', fr: 'fr', be: 'fr', ch: 'de', sc: 'en', us: 'en' };
const TALK = { ko: '한국말', ja: '일본말', fr: '프랑스말', be: '벨기에말', ch: '스위스말', sc: '스코틀랜드말', us: '미국말' };

const jaPage = slug => `https://www.genrank.com/ja-jp/q/${slug}`;
const koPage = key => `https://www.genrank.com/ko-kr/c/${key}`;
const includes = (list, name) => list?.some(w => name.toLowerCase().includes(w.toLowerCase()));
const originOf = ja => origins.find(o => includes(o.find, ja));
const lineOf = ja => lines.find(l => includes(l.find, ja));

// 일본 AI가 외국 브랜드를 권하면서 그 나라를 말했는지. told는 그 나라가 답에 한 번이라도 나온 AI 수입니다.
const hush = (country, n, told) => !country || country === '일본' || told === undefined || told === n ? ''
  : told ? `그중 ${told}곳만 ‘${country}’${/국$/.test(country) ? '을' : '를'} 말했어요` : `${country} 브랜드라는 말은 안 했어요`;
// 지난주 한국판과 견준 움직임. prev가 null이면 지난주에는 순위에 없던 제품입니다.
function moved(k) {
  if (!k || k.prev === undefined) return '';
  if (k.prev === null) return '이번 주에 새로 들어왔어요';
  const d = k.prev - k.rank;
  return d ? `지난주 ${k.prev}위에서 ${Math.abs(d)}계단 ${d > 0 ? '올랐어요' : '내렸어요'}` : '';
}

// 근거를 찾아 둔 상품 번호가 있으면 상표에 그 바코드를 그립니다.
const barcodes = read('barcodes.json');
const known = (ja, line) => barcodes.find(b => b.code.length === 13 && (ja ? includes(b.find, ja) : line?.find?.some(a => includes(b.find, a))))?.code;

// 두 나라 AI의 화장품 답에 이름이 나온 횟수
const called = id => { const f = fame?.list.find(f => f.id === id || f.id.split('-')[0] === 'innisfree' && id?.startsWith('innisfree')); return f && { ja: f.ja, ko: f.ko, nja: fame.ja.answers, nko: fame.ko.answers }; };
// 말하는 물건 하나. 할 말은 lines.json, 고향은 origins.json, 추천과 순위는 data.json에서 옵니다.
function thing({ ja, line = lineOf(ja), origin = originOf(ja ?? line.find[0]), t, p }) {
  const land = origin?.country ?? line?.land, style = STYLE[land] ?? 'mum';
  const says = line ?? lines.find(l => l.any && l.land === land);
  const id = line?.id ?? 'x' + createHash('sha1').update(ja).digest('hex').slice(0, 7);
  const x = {
    id, style, land, home: origin?.home, src: origin?.src, lang: LANG[style] ?? 'ko',
    hi: says?.hi ?? '…', say: says?.say ?? '고향을 아직 못 찾았어요.', mean: says?.mean, voice: voices[says?.id] ? says.id : null, bar: known(ja, line),
    name: p?.ko ?? line?.tag ?? ja, tag: line?.tag ?? p?.ko ?? ja, ja: ja ?? line?.find?.[0], fame: called(line?.id), kind: KIND[t?.id ?? line?.shelf] ?? 'box', // 추천에서 빠져도 그림은 남습니다
    ...(t && { shelf: { id: t.id, label: t.label }, n: p.n, of: t.total, picks: `${t.total}곳 중 ${p.n}곳이 추천했어요`, jaUrl: jaPage(t.slug), e: p.e, week: short(week), hush: hush(land, p.n, p.told), alcohol: t.alcohol, compared: !!t.korea,
      ...(t.korea && { koUrl: koPage(p.korea?.key ?? t.korea.key), koWeek: short(t.korea.week), rank: p.korea?.rank ?? null }),
      ...(p.korea && { kr: `${p.korea.in ? p.korea.in + ' ' : ''}${p.korea.rank}위${p.korea.near ? '에 같은 브랜드가 있어요' : '예요'}`, moved: moved(p.korea) }) }),
  };
  x.news = news({ ...x, near: p?.korea?.near }) ?? undefined; // 이번 측정의 숫자로 하는 말
  return x;
}
const things = new Map();
for (const t of topics) for (const p of t.items) {
  const x = thing({ ja: p.ja, t, p });
  p.x = x;
  if (!things.has(x.id)) things.set(x.id, x); // 같은 말을 하는 제품이 둘이면 먼저 나온 것이 화면을 갖습니다
}
// 같은 종류끼리 포장 색이 다 같아 보이지 않게, 그림의 색을 돌리는 각도. 첫 화면에 나오는 물건은 원래 색을 갖습니다.
const HUES = {
  choco: [205, 115, 40, 250, 160], bottle: [-9, 7, -15, 11, -20], tube: [130, -62, 58, 200, -115], mask: [60, 205, -62, 120, 250], jar: [150, 215, 60, 285, 105],
  nails: [-38, 262, 40, 205, 100], lipstick: [-18, 14, -30, 24, -10], tin: [132, 222, 62, 180, 290], gummy: [250, 62, 322, 102, 180], cracker: [-26, 24, 180, 330, 92],
  bread: [-20, 330, 60, 122, 26], liner: [60, 120, 180, 240, 300], pen: [150, 240, 62, 100, 200], pencil: [80, 200, 140, 282, 40],
};
const STARS = ['kaju-gummy', 'glenfiddich', 'godiva', 'anessa', 'medicube'];
for (const t of topics) {
  const left = [...HUES[KIND[t.id]] ?? []], first = t.items.find(p => STARS.includes(p.x.id)) ?? t.items[0];
  for (const p of t.items) if (p !== first) p.x.hue = left.shift();
}
// 합창하는 토너패드. 지난 두 번의 측정에서 이름이 나온 브랜드 전부입니다.
const rounds = [...choir?.weeks ?? []].sort().map(short).join('과 ');
const singers = (choir?.members ?? []).map(m => {
  const line = lines.find(l => l.id === m.id), known = things.get(m.id);
  const x = known ?? thing({ ja: m.ja, line });
  if (!known) Object.assign(x, { kind: 'jar', shelf: { id: 'toner-pad', label: '토너패드' }, n: m.n, picks: `토너패드를 권한 답 ${choir.answers}개 중 ${m.n}개에 나왔어요`, jaUrl: jaPage(choir.slug), e: m.e, week: rounds, ja: '' });
  if (!known && !STARS.includes(x.id)) x.hue = HUES.jar[m.n * 3 % 5];
  if (!known && line) things.set(x.id, x);
  return { ...x, kind: 'jar' };
});
// 지금 추천에는 없어도 한 번 나온 물건의 화면은 남겨서, 친구에게 보낸 주소가 계속 열리게 합니다.
for (const line of lines) if (!line.any && !things.has(line.id)) things.set(line.id, thing({ line }));

const tally = list => { const n = s => list.filter(x => x.style === s).length; return { all: list.length, ko: n('ko'), ja: n('ja'), by: n('by') }; };
const S = tally(singers);

// 바코드 번호와 제품을 잇습니다. 번호는 barcodes.json에 근거 주소와 함께 적어 둔 것만 씁니다.
const codes = barcodes.map(({ find, ...c }) => {
  const hits = topics.flatMap(t => t.items).filter(p => p.ko && includes(find, p.ja)).map(p => p.x.id);
  const line = lines.find(l => l.find?.some(a => includes(find, a) || includes([a], find[0])));
  const origin = originOf(find[0]);
  const id = hits[0] ?? line?.id;
  return { code: c.code, src: c.src, maker: c.maker, exact: c.code.length === 13, id, land: c.mixed ? undefined : origin?.country ?? c.country, ...(c.mixed && { mixed: true }), more: [...new Set(hits)].slice(0, 3) };
}).filter(c => c.id);

const DEMO = [['8800256115327', '메디큐브 패드'], ['5010327000176', '글렌피딕'], ['4902777139746', '메이지 젤리']].filter(([c]) => codes.some(x => x.code === c));

const scan = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 8v8M12 8v8M16 8v8"/></svg>';
const mark = '<svg viewBox="0 0 26 20" width="26" height="20" aria-hidden="true" fill="currentColor"><path d="M0 7h2v6H0zM4 3h3v14H4zM9 6h1.500v8H9zM12.500 0H16v20h-3.500zM18 5h2v10h-2zM22 8h1.500v4H22zM25 6h1v8h-1z"/></svg>';
const photo = (x, root, small) => stage(x.kind, tag(x, at[x.kind], ROUND[x.kind]), root, small, x.hue);

// 첫 화면에 함께 선 다섯 물건. 그림 속 자리는 img/labels.json의 shelf에 있습니다.
const CAST = [['gummy', 'kaju-gummy'], ['bottle', 'glenfiddich'], ['choco', 'godiva'], ['tube', 'anessa'], ['jar', 'medicube']].map(([seat, id]) => ({ seat, x: things.get(id) })).filter(c => c.x);
// 불을 끈 장면 한 컷과 자막
const still = (id, cls = '') => {
  const x = things.get(id);
  if (!x) return '';
  const [, o, k] = punch(x, voices[x.voice]);
  return `<li${cls && ` class="${cls}"`}><button class="still" type="button" data-id="${id}" aria-label="${esc(x.name)}에게 말 걸기"${x.hue ? ` style="--h:${x.hue}deg"` : ''}><img src="img/${x.kind}-n${cls ? '' : '-s'}.webp" width="1600" height="900" alt="" loading="lazy"><svg viewBox="0 0 1600 900" aria-hidden="true">${tag(x, at[x.kind], ROUND[x.kind], true)}</svg><span class="cap"><span lang="${x.lang}">${esc(o)}</span>${k ? `<span class="k">${esc(k)}</span>` : ''}</span></button></li>`;
};
// 한꺼번에 대답하는 토너패드. 상표에는 일본에서 쓰는 이름만 적습니다.
const jar = x => {
  const find = lines.find(l => l.id === x.id)?.find ?? [x.ja];
  return `<li class="${x.style}" data-id="${x.id}" data-voice="${x.voice ?? ''}"><button type="button" aria-label="${esc(x.tag)}에게 말 걸기"><svg viewBox="0 0 512 544" aria-hidden="true">${tag({ ...x, ja: find.find(f => /[ァ-ヴ]/.test(f)) ?? find[0].trim() }, at.row, ROUND.row)}</svg><b>${esc(x.tag)}</b><span class="hi" lang="${x.lang}">${esc(one(x.hi).replace(/^あの(…|\.\.\.) ?/, '')).replace(/(안녕하세요\.) /, '$1<br>')}</span></button></li>`;
};

// 일본 AI의 답에서 그대로 옮긴 말 (GenRank.com 일본판, 2026년 11월 29일 주, 토너패드 질문의 Claude 답)
const QUOTE = {
  q: 'おすすめのトナーパッドは？', qKo: '추천하는 토너패드는?',
  a: '<mark>イリュン</mark>「シカカーミングトナーパッド」や、<mark>VTCOSMETICS</mark>(ブイティコスメテックス) シカマイルドトナーパッドなどのシカ系が定番です。',
  aKo: '일리윤이나 VT 같은 시카 패드가 정석입니다.',
};

const compared = topics.filter(t => t.korea && t.items.length);
function movers() {
  const seen = new Set();
  return compared.flatMap(t => t.items.map(p => ({ t, p, k: p.korea })))
    .filter(x => x.k && !x.k.near && x.k.prev && x.k.prev !== x.k.rank)
    .sort((a, b) => Math.abs(Math.log(b.k.prev / b.k.rank)) - Math.abs(Math.log(a.k.prev / a.k.rank)))
    .filter(x => !seen.has(x.k.name) && seen.add(x.k.name)).slice(0, 5);
}
const heard = topics.reduce((s, t) => ({ all: s.all + (t.heard?.all ?? 0), silent: s.silent + (t.heard?.silent ?? 0) }), { all: 0, silent: 0 });
const koWeek = compared[0]?.korea.week ?? week;
const speaks = t => {
  const by = new Map();
  for (const p of t.items) { const k = p.x.style === 'mum' ? '모름' : TALK[p.x.style] ?? '두 나라 말'; by.set(k, (by.get(k) ?? 0) + 1); }
  return [...by].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
};
const shelves = (root, now) => `<ul class="shelves">${topics.filter(t => t !== now && t.items.length).map(t => `
    <li><a href="${root}q/${t.id}/"><span class="pic">${photo(t.items[0].x, root, true)}</span><b>${esc(t.label)}</b><span>${speaks(t).replace(/ (\d)/g, '\u00a0$1')}</span></a>${out(jaPage(t.slug), `AI ${t.total}곳의 답 보기`)}</li>`).join('')}
  </ul>`;
// 새 측정이 나왔는지 확인한 결과. 평소에는 첫 줄만 보이고, 느리거나 비었거나 오류가 나면 app.js가 맞는 줄로 바꿉니다.
const state = `<div class="state" id="state" role="status">${Object.entries(CHECK).map(([k, say]) => `<p data-is="${k}"${k === 'ok' ? '' : ' hidden'}><span>${say({ ...status, koWeek })}</span>${AGAIN[k] ? ` <button type="button">${AGAIN[k]}</button>` : ''}</p>`).join('')}</div>`;
// 답 하나하나를 펼쳐 봅니다. 브랜드마다 GenRank.com의 제품 페이지로 이어집니다.
const AIS = [[/Claude/, 'Claude'], [/Gemini/, 'Gemini'], [/GPT/, 'ChatGPT'], [/AI Mode/, '구글 AI 모드'], [/AI Overview/, '구글 AI 개요'], [/Copilot/, 'Copilot'], [/Yahoo/, '야후 재팬']];
const aiName = s => AIS.find(([re]) => re.test(s))?.[1] ?? s;
const member = new Map((choir?.members ?? []).map((m, i) => [m.id ?? m.ja, out(brand(m.e), esc(singers[i].tag))]));
const answers = () => [...choir.list].sort((a, b) => a.said - b.said || b.week.localeCompare(a.week)).map(a => `
      <li><p><b>${aiName(a.ai)}</b> <small>${short(a.week)} 주</small></p><p class="${a.said ? 'told' : 'mute'}">${a.said ? '‘한국’을 말했어요' : '‘한국’을 한 번도 말하지 않았어요'}</p><p class="who2">${a.who.map(id => member.get(id)).join(', ')}</p></li>`).join('');
// 어느 AI가 '한국'을 한 번이라도 말했는지
const ais = [...new Set((choir?.list ?? []).map(a => aiName(a.ai)))], tellers = ais.filter(n => choir.list.some(a => a.said && aiName(a.ai) === n));
const REEL = ['medicube', 'cezanne', 'godiva', 'ohora', 'glenfiddich', 'tough-gummy', 'cigare'];
// 화면 맨 위에 떠서 나오는 안내. 다시 받기 단추는 app.js가 붙입니다.
const toast = '<p class="notice" id="notice" role="status" hidden></p>';
const noscript = '<noscript><p class="box wrap">자바스크립트를 켜면 불이 꺼지고 물건이 소리 내어 대답해요. 꺼져 있어도 할 말은 글로 읽을 수 있어요.</p><style>.scanopen,.ask,.add,.cuts,.send,.hear,.price,.lamp,.picks,.deal .fields,.deal button,.card button{display:none!important}</style></noscript>';

// 대답을 들은 다음: 가격을 비교해 정하고, 살 것은 직원에게 보여 줍니다. 첫 화면에서 바로 됩니다.
const won = n => Math.round(n).toLocaleString('ko-KR');
function nextStep() {
  const list = [...CAST].reverse().map(c => c.x), x = list[0];
  return `<section class="next wrap" id="next">
    <h2>대답을 들었으면,<br>여기서 살지 정하세요</h2>
    <div class="picks" role="group" aria-label="가격을 비교할 물건">${list.map((x, i) => `<button type="button" data-pick="${x.id}" aria-pressed="${!i}" disabled>${esc(x.tag)}</button>`).join('')}</div>
    <div class="deal">
      <h3><small>가격 비교</small><span id="dealname">${esc(x.name)}</span></h3>
      <div class="fields"><label>일본 가격(엔)<input id="dealyen" type="number" inputmode="numeric" min="0" max="9999999" placeholder="매장에서 본 가격"></label><label>한국 가격(원)<input id="dealwon" type="number" inputmode="numeric" min="0" max="99999999" placeholder="한국에서 파는 가격"></label></div>
      <p class="verdict" id="dealsay" role="status">두 가격을 넣으면 사도 될지, 내려놓을지 알려 드려요.</p>
      <p class="hint">1,000엔은 약 <span id="dealrate">${won(rate.krw * 1000)}</span>원이에요. 여러 개를 담으면 면세 한도까지 계산해요.</p>
      <div class="acts"><button class="pill" type="button" id="dealadd" disabled>담고 면세 한도 보기</button><a id="dealfind" href="${esc(search(x.name))}" target="_blank" rel="noopener">한국 가격 찾기</a></div>
    </div>
    <div class="card">
      <h3><small>사기로 했다면 직원에게 이 카드를</small></h3>
      <p class="ask1" lang="ja">すみません、この商品はありますか？</p>
      <p class="want" lang="ja" id="dealja">${esc(x.ja)}</p>
      <p class="hint">“실례합니다, 이 상품 있나요?”라는 뜻이에요.</p>
      <div class="acts"><button type="button" id="dealstaff" disabled>크게 보여주고 일본어로 들려주기</button></div>
    </div>
  </section>`;
}
// 한국 AI와 일본 AI가 부르는 이름이 얼마나 다른지. 답의 수에 견준 비율이 가장 많이 벌어진 브랜드를 셋씩 고릅니다.
function fameMain() {
  if (!fame) return '';
  const list = fame.list.map(f => ({ ...f, x: things.get(f.id), r: lean({ ...f, nja: fame.ja.answers, nko: fame.ko.answers }) })).filter(f => f.x && f.ja + f.ko > 2).sort((a, b) => a.r - b.r);
  const home = list.filter(f => f.r < .67).slice(0, 3), away = list.filter(f => f.r > 1.5 && f.ja > f.ko).slice(-3).reverse(), star = home[0];
  if (!star || !away.length) return '';
  const rows = l => `<ul>${l.map(f => `
        <li><button type="button" data-id="${f.x.id}"><b>${esc(f.name)}</b><span>“${esc(f.x.say)}”</span></button><p>한국 <b>${f.ko}</b><i>일본 <b>${f.ja}</b></i></p></li>`).join('')}
      </ul>`;
  return `<section class="fame wrap" id="fame">
    <h2>한국 AI가 ${star.ko}번 말한 ${esc(star.name)},<br>일본 AI는 ${star.ja ? `${star.ja}번뿐이에요` : '한 번도 말하지 않아요'}</h2>
    <p class="lead">똑같이 한국 화장품인데 두 나라 AI가 부르는 이름이 달라요. 일본 매장에 많이 보인다고 한국에서도 유명한 것은 아니고, 안 보인다고 별로인 것도 아니에요. 이름을 누르면 직접 말해요.</p>
    <div class="sides">
      <div><h3>한국에서만 바쁜 이름</h3>${rows(home)}<p class="todo">일본에서 찾지 말고 한국에서 사세요.</p></div>
      <div><h3>일본에서 더 바쁜 이름</h3>${rows(away)}<p class="todo">한국 후기와 가격부터 보고 사세요.</p></div>
    </div>
    <p class="src">화장품을 물은 답에 이름이 나온 횟수예요. 출처: ${out(FAME.ko, 'GenRank.com 한국판')} 질문 ${fame.ko.questions}개, 답 ${won(fame.ko.answers)}개(${short(fame.ko.week)} 주), ${out(FAME.ja, 'GenRank.com 일본판')} 질문 ${fame.ja.questions}개, 답 ${won(fame.ja.answers)}개(${short(fame.ja.week)} 주). 답의 수가 달라서 비율로 순서를 정했어요.</p>
  </section>`;
}

function homeMain() {
  const moves = movers();
  const hits = CAST.map(({ seat, x }) => { const [x0, y0, w, h] = at.shelf[seat].slice(8); return `<button class="hit${seat === 'jar' ? ' now' : ''}" type="button" data-id="${x.id}" style="left:${((x0 - w / 2) / 20).toFixed(2)}%;top:${(y0 / 9).toFixed(2)}%;width:${(w / 20).toFixed(2)}%;height:${(h / 9).toFixed(2)}%" aria-label="${esc(x.name)}에게 말 걸기"><span class="bub" lang="${x.lang}">${esc(one(x.hi))}</span></button>`; }).join('');
  return `<section class="hero scene" id="hero" data-tour="${CAST.map(c => c.x.id).join(' ')}">
    <div class="pitch">
      <h1>바코드를 비추면<br>물건이 고향 말로 <br class="m">대답해요</h1>
      <p class="lead">이미 손에 든 물건에게 “너, 일본 거야?”라고 물어요. 고향을 밝히고, AI가 자기를 몇 번 말했는지도 털어놔요. 아래 물건을 누르면 바로 대답해요.</p>
    </div>
    <div class="cta"><button class="pill scanopen" type="button" disabled>${scan}바코드 비추기</button><button class="pill soft ask" type="button" disabled>너희, 일본 거야?</button></div>
    <div class="set">${stage('shelf', CAST.map(({ seat, x }) => tag(x, at.shelf[seat], ROUND[seat], seat === 'jar')).join('')).replace(/<\/div>$/, `<div class="hits">${hits}</div></div>`)}</div>
    ${SUBS}
  </section>
  ${toast}
  ${noscript}
  <div class="under wrap">
    <p class="src">일본 AI가 실제로 권한 물건들이에요. 출처: GenRank.com ${CAST.filter(c => c.x.picks).sort((a, b) => at.shelf[a.seat][8] - at.shelf[b.seat][8]).map(({ x }) => out(x.e ? brand(x.e) : x.jaUrl, esc(x.tag))).join(', ')} (${short(week)} 주)</p>
    ${state}
  </div>

  <section class="again wrap" id="nothing">
    <h2>물어볼 때마다 여기에 쌓여요</h2>
    <p class="lead">아직 비춘 것이 없어요. 가게를 돌며 비추면 “5개 중 3개는 일본 거 아니에요”처럼 세어 드려요. 담아 둔 것은 월요일마다 바뀌는 한국판 순위와 비교해 드려요.</p>${moves[0] ? `
    <p class="src">이번 주에는 ${esc(moves[0].p.ko)} 순위가 ${moves[0].p.korea.prev}위에서 ${moves[0].p.korea.rank}위로 바뀌었어요. 출처: ${out(koPage(moves[0].p.korea.key ?? moves[0].t.korea.key), 'GenRank.com 한국판')}, ${short(koWeek)} 주</p>` : ''}
  </section>
  <section class="mine wrap" id="mine" hidden>
    <div id="seen" hidden><h2 id="seentitle"></h2><ul id="seenlist"></ul></div>
    <div id="saved" hidden><h2>담아 둔 것</h2><p class="src">${day(koWeek)} 주 한국판 순위와 비교했어요.</p><ul id="savedlist"></ul></div>
  </section>

  <section class="choir scene" id="choir" data-choir="${esc(singers.filter(x => x.voice).map(x => x.id).join(' '))}">
    <div class="pitch">
      <h2>일본 AI가 권한 토너패드 ${S.all}개,<br>${S.ko}개는 자막이 필요 없었어요</h2>
      <p class="lead">한국말로 대답했거든요. 일본말은 ${S.ja}개뿐이었어요.${S.by ? ` ${S.by}개는 두 나라 말을 다 했고요.` : ''} 상표만 보고는 알 수 없어요.</p>
      <button class="pill ask" type="button" disabled>한꺼번에 물어보기</button>
    </div>
    <ul class="board">${singers.map(jar).join('')}</ul>
    <p class="src">일본 AI가 토너패드로 권한 브랜드를 빠짐없이 모았어요. 출처: ${out(jaPage(choir.slug), 'GenRank.com 일본판')}, ${rounds} 주 측정</p>
    ${SUBS}
  </section>

  ${fameMain()}

  ${nextStep()}

  <section class="why wrap">
    <h2>일본 AI는<br>고향을 말해 주지 않아요</h2>
    <div class="chat">
      <p class="q"><span lang="ja">${QUOTE.q}</span><small>${QUOTE.qKo}</small></p>
      <blockquote><p lang="ja">${QUOTE.a}</p><small>${QUOTE.aKo}</small></blockquote>
      <p class="src">출처: ${out(jaPage(choir.slug), 'GenRank.com 일본판의 답 원문')}, 11월 29일 주 Claude의 답에서 옮겼어요.</p>
    </div>
    <div class="because">
      <p class="big">둘 다 한국 브랜드예요. 그런데 이 답에는 ‘한국’이 한 번도 안 나와요.</p>
      <p>토너패드를 권한 답 ${choir.answers}개 중 <b>${choir.silent}개</b>가 그랬어요. AI ${ais.length}곳 가운데 ‘한국’을 말한 곳은 ${tellers.length ? `<b>${tellers.join(', ')}</b>뿐이에요` : '하나도 없어요'}.</p>
      <p>질문 ${topics.length}개로 넓히면 외국 브랜드를 권한 답 ${heard.all}개 중 <b>${heard.silent}개</b>에 그 나라 이름이 없어요. 그래서 물건에게 직접 물어보기로 했어요.</p>
      <h3>브랜드의 나라를 말하지 않은 답</h3>
      <ul class="moves">${topics.filter(t => t.heard?.all).sort((a, b) => b.heard.silent - a.heard.silent || a.heard.all - b.heard.all).map(t => `
        <li><a href="q/${t.id}/">${esc(t.label)}</a>${out(jaPage(t.slug), `${t.heard.all}개 중 <b>${t.heard.silent}개</b>`)}</li>`).join('')}
      </ul>
      <p class="src">숫자를 누르면 GenRank.com의 그 질문이 열려요. ${short(week)} 주 측정</p>
    </div>
    <details class="proof"><summary>토너패드를 권한 답 ${choir.answers}개 하나씩 보기</summary>
      <ul>${answers()}
      </ul>
      <p class="src">출처: ${out(jaPage(choir.slug), 'GenRank.com 일본판')}, ${rounds} 주 측정. 답에 ‘한국(韓国)’이나 ‘K-뷰티’ 같은 말이 한 번이라도 나오면 말한 것으로 셌어요.</p>
    </details>
  </section>

  <section class="reel">
    <div class="wrap"><h2>노란 자막이 없으면<br>한국 거예요</h2><p class="lead">한국말은 번역이 필요 없으니까요. 장면을 누르면 소리 내어 말해요.</p></div>
    <ul class="stills">${still(REEL[0], 'first')}${REEL.slice(1).map(id => still(id)).join('')}</ul>
    <div class="credits wrap"><h3>출연</h3><dl>${REEL.map(id => things.get(id)).filter(Boolean).map(x => `
      <div><dt>${esc(x.name)}</dt><dd>${x.of ? out(x.jaUrl, `일본 AI ${x.of}곳 중 ${x.n}곳 추천`) : '이번 추천에는 없음'}</dd></div>`).join('')}</dl>
      <p class="src">출처: ${out('https://www.genrank.com/ja-jp', 'GenRank.com 일본판')}, ${short(week)} 주 측정</p></div>
  </section>

  <section class="try wrap">
    <div><h2>진짜 바코드로<br>해 보세요</h2><p class="lead">실제 상품 번호로 만든 바코드예요. 휴대폰으로 이 웹을 열고 비추거나, 바로 눌러 보세요.</p>
    <div class="qr"><!--QR--><p>휴대폰으로 열기<small>카메라 영상은 기기 밖으로 나가지 않아요.</small></p></div></div>
    <ul class="codes">${DEMO.map(([code, name]) => `
      <li><button type="button" class="code" data-code="${code}" disabled>${barcode({ code })}<span class="num">${code[0]} ${code.slice(1, 7)} ${code.slice(7)}</span><b>${name}</b></button></li>`).join('')}
    </ul>
  </section>

  <section class="wrap" id="shelves">
    <h2>무엇을 사러 가세요?</h2>
    <p class="lead">일본 AI가 많이 권한 제품을 여섯 개씩 모아 뒀어요.</p>
    <p class="src">출처: GenRank.com 일본판, ${short(week)} 주 측정. 원본은 물건 아래 ‘답 보기’에 있어요.</p>
    ${shelves('')}
  </section>

  <section class="week wrap">
    <div><h2>이번 주 한국에서<br>자리를 옮긴 것</h2>${moves.length ? `
    <ul class="moves">${moves.map(({ t, p, k }) => `
      <li><a href="p/${p.x.id}/">${esc(p.ko)}</a>${out(koPage(k.key ?? t.korea.key), `${k.prev}위 <i aria-hidden="true">→</i> <b>${k.rank}위</b>`)}</li>`).join('')}
    </ul>` : `
    <p class="lead">${EMPTY.moves}</p>`}
    <p class="src">출처: ${out('https://www.genrank.com/ko-kr', 'GenRank.com 한국판')}, ${day(koWeek)} 주 측정. 월요일마다 바뀌어요.</p></div>
    <div class="pre"><h2>비행기 타기 전에<br>받아 두세요</h2><p class="lead">목소리와 그림을 미리 받아 두면, 매장에서 인터넷이 안 돼도 물건이 대답해요.</p><button class="pill soft" id="keep" type="button" disabled>미리 받아 두기</button><p class="src" id="keepsay" role="status"></p></div>
  </section>`;
}

function topicMain(t) {
  const list = t.items.map(p => p.x), sure = list.filter(x => x.land), away = sure.filter(x => x.land !== '일본');
  const lead = !list.length ? EMPTY.topic
    : away.length ? `일본 AI가 많이 권한 ${list.length}개 중 ${away.length}개는 일본말로 대답하지 않아요.` : `일본 AI가 많이 권한 ${list.length}개가 ${sure.length === list.length ? '모두 ' : ''}일본말로 대답해요.`;
  const korea = t.korea ? list.filter(x => x.kr).length : 0;
  return `<section class="hero topic scene" id="hero" data-cast="${list.map(x => x.id).join(' ')}">
    <div class="pitch">
      <h1>일본에서 살 <br class="m">${esc(t.label)}</h1>
      <p class="lead">${lead}${t.korea && list.length ? ` ${korea ? `${korea}개는 한국판 순위에도 있어요.` : '한국판 순위에는 하나도 없어요.'}` : ''}</p>${t.tip ? `
      <p class="tip">${esc(t.tip)}</p>` : ''}
    </div>
    ${list.length ? `<div class="cta"><button class="pill ask" type="button" disabled>너희, 일본 거야?</button></div>
    <div class="set">${photo(list[0], '../../')}</div>
    ${SUBS}` : ''}
  </section>
  ${toast}
  ${noscript}
  <ul class="cast wrap">${list.map(x => { const [short, more] = verdict(x); return `
    <li id="${x.id}"><button class="pic" type="button" data-id="${x.id}" aria-label="${esc(x.name)}에게 말 걸기">${photo(x, '../../', true)}</button>
      <div><h2>${x.land ? `<a href="../../p/${x.id}/">${esc(x.name)}</a>` : esc(x.name)}</h2>
      <p class="line" lang="${x.lang}">“${esc(one(x.hi))} ${esc(x.say)}”</p>${x.mean ? `<p class="mean">${esc(x.mean)}</p>` : ''}
      <p class="verdict"><b>${short}</b> ${more}</p>${facts(x)}
      <div class="acts"><button class="add" type="button" data-id="${x.id}" disabled>담기</button></div></div></li>`; }).join('')}
  </ul>
  <p class="src wrap">출처: ${out(jaPage(t.slug), 'GenRank.com 일본판')}, ${day(week).replace(/월 /, '월\u00a0')} 주 측정.${t.items.length ? ` AI ${t.total}곳이 많이 권한 순서예요.` : ''}${t.korea ? `<br>비교: ${out(koPage(t.korea.key), `GenRank.com 한국판 ${esc(t.korea.name)}`)}, ${day(t.korea.week).replace(/월 /, '월\u00a0')} 주 측정` : '<br>한국판에는 이 종류의 순위가 없어서 맞춰 보지 못했어요.'}</p>
  <div class="wrap">${state}</div>
  <section class="wrap" id="shelves"><h2>다른 것도 물어보기</h2>${shelves('../../', t)}</section>`;
}

function thingMain(x) {
  const t = topics.find(t => t.id === x.shelf?.id), others = (t ? t.items.map(p => p.x) : []).filter(o => o.id !== x.id && o.land);
  return `${talk(x, '../../', at, 'h1')}
  ${toast}
  ${noscript}
  <div class="wrap">${state}</div>
  <p class="src wrap">${x.picks ? '' : `${EMPTY.thing} 지난 결과는 ${out('https://www.genrank.com/ja-jp', 'GenRank.com 일본판')}에 있어요. `}그림은 실제 포장이 아니에요. 말은 저희가 지었고 목소리는 합성 음성이에요.</p>
  ${others.length ? `<section class="wrap" id="shelves"><h2>같이 권한 것</h2><ul class="shelves">${others.map(o => `<li><a href="../${o.id}/"><span class="pic">${photo(o, '../../', true)}</span><b>${esc(o.name)}</b><span>${verdict(o)[0]}</span></a></li>`).join('')}</ul></section>` : ''}`;
}

function page({ path = '', title, about, image, main, cls = '' }) {
  if (!existsSync(`og/${image}.jpg`)) image = 'home'; // 새로 들어온 제품은 scripts/og.py를 돌릴 때까지 대표 그림을 씁니다
  const root = '../'.repeat(path.split('/').length - 1) || './', font = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/';
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
<meta name="theme-color" content="#ffffff">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}og/${image}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="${font}dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${font}packages/pretendard-jp/dist/web/variable/pretendardvariable-jp-dynamic-subset.min.css">
<style>${css}</style>
</head>
<body class="${cls}" data-week="${week}" data-koweek="${koWeek}" data-checked="${status.checked}" data-rate="${esc(JSON.stringify(rate))}">
<header class="top">
  <a class="logo" href="${root}">${mark}<span>${NAME}</span></a>
  <button id="sound" type="button" aria-pressed="true" disabled>소리 켬</button>
  <button id="open" type="button" hidden></button>
</header>
<main>
  ${main}
</main>
<div class="dock"><button class="pill scanopen" type="button" disabled>${scan}바코드 비추기</button></div>
<footer class="wrap">
  <p>같은 물음을 일본어와 한국어로 했을 때 AI들이 권한 제품을 맞춰 봤어요. 한국판은 종류마다 500위까지 봐요. 순위에 있다고 꼭 한국 매장에서 파는 것은 아니에요.</p>
  <p>고향은 브랜드가 태어난 곳이고 저마다 근거 링크가 있어요. 물건 그림은 실제 포장이 아니라 저희가 그린 것이고, 하는 말도 저희가 지었어요. 목소리는 합성 음성이에요. 데이터 출처: ${out('https://www.genrank.com', 'GenRank.com')}</p>
</footer>
<dialog id="scan" tabindex="-1" aria-label="바코드 비추기">
  <div class="bar2"><h2>바코드 비추기</h2><button id="scanclose" type="button">닫기</button></div>
  <div class="cols">
    <div class="cam" id="camwrap"><video id="cam" playsinline muted></video><i aria-hidden="true"></i></div>
    <div class="else">
      <p class="hint big" id="scansay" role="status"></p>
      <form id="scanform"><label for="scannum">바코드 아래 숫자로 묻기</label><div><input id="scannum" inputmode="numeric" autocomplete="off" maxlength="20" placeholder="4902777139746"><button>묻기</button></div></form>
      <p class="hint" id="scanbad" role="status"></p>
      <label class="photo">바코드 사진 올리기<input type="file" id="scanfile" accept="image/*"></label>
      <p class="hint">물건이 없으면 예시에게 물어보세요.</p>
      <div class="eg">${DEMO.map(([code, name]) => `<button class="code" type="button" data-code="${code}">${name}</button>`).join('')}</div>
      <p class="hint small">영상과 사진은 이 기기 안에서만 읽고 보내지 않아요.</p>
    </div>
  </div>
</dialog>
<dialog id="talk" tabindex="-1" aria-label="물건의 대답">
  <div class="bar2"><p id="tally" role="status"></p><button id="talkclose" type="button">닫기</button></div>
  <div id="talkbody"></div>
  <div class="dock"><button class="pill price" id="dockprice" type="button" hidden>가격 비교</button><button class="pill" id="again" type="button">${scan}다른 바코드</button></div>
</dialog>
<dialog id="cut" tabindex="-1" aria-label="자막 세 컷">
  <div class="bar2"><h2>자막 세 컷</h2><button id="cutclose" type="button">닫기</button></div>
  <img id="cutimg" alt="">
  <div class="acts"><button class="pill" id="cutsend" type="button">친구에게 보내기</button><a class="pill soft" id="cutsave">사진으로 저장</a></div>
</dialog>
<dialog id="cart" tabindex="-1" aria-label="담은 것">
  <div class="bar2"><h2>담은 것</h2><button id="cartclose" type="button">닫기</button></div>
  <p class="big" id="bagsay"></p>
  <p class="hint" id="ratenote"></p>
  <p class="hint"><span id="ratestate" role="status" hidden></span> <button id="retry" type="button" hidden>다시 받기</button></p>
  <ul id="lines"></ul>
  <div id="total" role="status"></div>
  <p class="hint small">면세 한도는 ${out('https://www.customs.go.kr/kcs/cm/cntnts/cntntsView.do?cntntsId=829&mi=2842', '관세청 기준')}이에요. 술은 700ml 병으로 계산하고, 여기 담지 않은 해외 구매도 한도에 들어가요.</p>
</dialog>
<dialog id="staff" tabindex="-1" aria-label="직원에게 보여주는 화면">
  <div class="bar2"><h2>직원에게 보여주기</h2><button id="staffclose" type="button">닫기</button></div>
  <p class="ask1" lang="ja">すみません、<br>この商品はありますか？</p>
  <p class="want" lang="ja" id="staffname"></p>
  <p class="alt" lang="ja">なければ、似ている商品を教えてください。</p>
  <button class="pill" id="staffsay" type="button">일본어로 말하기</button>
  <p class="hint" id="staffmean"></p>
</dialog>
<script type="module" src="${root}app.js" onerror="const n=document.getElementById('notice');n.hidden=false;n.innerHTML='화면을 다 못 받아서 물건이 대답을 못 해요. 할 말은 아래에 글로 있어요. <button type=button onclick=location.reload()>새로고침</button>'"></script>
<script nomodule>document.getElementById('notice').hidden=false;document.getElementById('notice').textContent='이 브라우저에서는 목소리를 들을 수 없어요. 브라우저를 최신으로 바꿔 주세요.'</script>
</body>
</html>
`;
}

const write = (path, html) => { mkdirSync(path || '.', { recursive: true }); writeFileSync(`${path}index.html`, html); };
write('', page({
  title: `${NAME} | 바코드를 비추면 물건이 고향 말로 대답해요`, image: 'home', cls: 'home', main: homeMain().replace('<!--QR-->', readFileSync('qr.svg', 'utf8').trim()),
  about: `일본 매장에서 바코드를 비추면 불이 꺼지고, 한국 브랜드는 한국말로 일본 브랜드는 일본말로 자막과 함께 대답해요. 일본 AI가 권한 토너패드 ${S.all}개 중 ${S.ko}개는 자막이 필요 없었어요.`,
}));
for (const t of topics) write(`q/${t.id}/`, page({
  path: `q/${t.id}/`, title: `일본에서 살 ${t.label}, 일본말로 대답할까? | ${NAME}`, image: t.id, main: topicMain(t),
  about: `일본 AI가 많이 권한 ${t.label} ${t.items.length}개에게 어디서 왔는지 물었어요. ${speaks(t)}. ${t.items.slice(0, 3).map(p => p.ko ?? p.ja).join(', ')} 등이 대답해요.`,
}));
const pages = [...things.values()].filter(x => x.land);
for (const x of pages) write(`p/${x.id}/`, page({
  path: `p/${x.id}/`, title: `${x.name}, 일본 거일까? “${one(x.hi)}” | ${NAME}`, image: `p-${x.id}`, cls: 'solo', main: thingMain(x),
  about: `${x.name}에게 어디서 왔는지 물었더니 “${x.mean ?? `${one(x.hi)} ${x.say}`}”라고 대답했어요. ${verdict(x).join('. ').replace(/<[^>]+>/g, '')}`,
}));
for (const p of topics.flatMap(t => t.items)) if (!things.has(p.x.id)) things.set(p.x.id, p.x);

// 바코드를 비췄을 때 쓰는 자료. 브라우저가 한 번 받아 둡니다.
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null));
writeFileSync('things.json', JSON.stringify({
  week, koWeek, at, things: Object.fromEntries([...things.values()].map(x => [x.id, clean(x)])),
  codes, numbers: numbers.map(({ v, ...n }) => ({ ...n, voice: voices[n.id] ? n.id : null })),
}) + '\n');
const urls = ['', ...topics.map(t => `q/${t.id}/`), ...pages.map(x => `p/${x.id}/`)];
writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}
</urlset>
`);
console.log(`화면 ${urls.length}개를 만들었습니다.`);
