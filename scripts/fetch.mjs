// GenRank API에서 일본판 추천 결과와 한국판 순위를 받아 서로 맞춰 보고, data.json에 저장한 뒤 화면을 다시 만듭니다.
// API 오류가 나면 아무것도 바꾸지 않고 끝나서, 화면에는 지난 결과가 그대로 남습니다.
// 실행: node --env-file=.env scripts/fetch.mjs   (키는 .env에만 두고, 브라우저로는 보내지 않습니다)
import { readFileSync, writeFileSync } from 'node:fs';

const KEY = process.env.GENRANK_API_KEY;
const BASE = process.env.GENRANK_BASE || 'https://www.genrank.com/api/v2';
if (!KEY?.startsWith('grk_')) { console.error('.env 파일에 GENRANK_API_KEY=grk_... 를 넣어 주세요.'); process.exit(1); }

const questions = JSON.parse(readFileSync('questions.json', 'utf8'));
const names = JSON.parse(readFileSync('names.json', 'utf8'));

const matches = JSON.parse(readFileSync('matches.json', 'utf8'));
const origins = JSON.parse(readFileSync('origins.json', 'utf8'));
const lines = JSON.parse(readFileSync('lines.json', 'utf8'));
// AI가 답에서 그 나라를 한 번이라도 말했는지 봅니다. 답 어디에든 이 말이 있으면 '말했다'로 칩니다.
const SAYS = { 한국: /韓国|韓流|コリア|Korea|K-?ビューティ|K-?beauty/i, 벨기에: /ベルギー|ブリュッセル|Belgi/i, 프랑스: /フランス|パリ|リヨン|France|French/i, 스위스: /スイス|チューリ|Swiss|Switzerland/i, 스코틀랜드: /スコット|スコッチ|スペイサイド|アイラ|英国|イギリス|Scot/i, 미국: /アメリカ|米国|バーボン|ケンタッキー|テネシー|Bourbon|USA/i };
SAYS['한국과 일본'] = SAYS.한국;
const abroad = name => { const o = origins.find(o => o.find.some(w => name.toLowerCase().includes(w.toLowerCase()))); return o && o.country !== '일본' ? o.country : null; };
const TOP = 500; // 한국판은 종류마다 500위까지 봅니다
const wait = ms => new Promise(r => setTimeout(r, ms));

async function get(path) {
  for (let tries = 1; ; tries++) {
    const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(20000) });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return body;
    if (res.status === 429 && tries < 4) { console.warn('요청이 많아 1분 쉽니다.'); await wait(61000); continue; }
    console.error(`API 오류 ${res.status}: ${body.error ?? ''}`);
    process.exit(1);
  }
}

const body = await get(`/questions/results?language=ja&slugs=${questions.map(q => q.slug).join(',')}`);

// 일본판 질문과 같은 종류의 한국판 순위를 받습니다. 한국판에 없는 종류는 목록이 비어 있습니다.
const korea = {};
for (const key of new Set(body.results.map(r => r.question.categories[0]))) {
  const list = [];
  for (let offset = 0; offset < TOP; offset += 100) {
    await wait(+(process.env.GENRANK_WAIT ?? 2100)); // 1분에 30건까지
    const page = await get(`/categories/${key}/rankings?language=ko&limit=100&offset=${offset}`);
    list.push(...page.rankings);
    korea[key] = { key, name: page.category.name_ko, week: page.week_start, before: page.previous_week, list };
    if (offset + 100 >= (page.total ?? 0)) break;
  }
  console.log(`한국판 ${korea[key].name}: ${list.length}개`);
}

// 한국판 순위에서 같은 제품을 찾습니다. 표기가 다르면 matches.json에 적은 이름으로 찾고,
// 같은 제품은 없고 같은 브랜드만 있으면 near로 표시합니다.
const flat = s => s.toLowerCase().replace(/\s+/g, '');
// 단어 첫머리부터 맞을 때만 같은 이름으로 봅니다 ('더마비 세라'에서 '비세'를 찾지 않도록).
const has = (name, word) => name.split(/\s+/).some((_, i, all) => flat(all.slice(i).join('')).startsWith(flat(word)));
function inKorea(ko, key) {
  const { find = [ko.replace(/\(.*?\)/g, '')], near } = matches[ko] ?? {};
  // 같은 종류에서 먼저 찾고, 없으면 그 아래 종류에서 찾습니다.
  for (const kr of Object.values(korea).filter(k => k.key.startsWith(key)).sort((x, y) => x.key.length - y.key.length)) {
    const hit = kr.list.find(e => find.some(w => has(e.name, w)));
    if (hit) return { rank: hit.rank, ...(kr.before && { prev: hit.previous_rank }), name: hit.name, ...(kr.key !== key && { in: kr.name, key: kr.key }), ...((near || kr.key !== key) && { near: true }) };
  }
}

// 합창: 토너패드 질문의 최근 두 번 측정에서 이름이 나온 브랜드를 하나도 빼지 않고 모읍니다.
const CHOIR = 'toner-pads-ja';
async function sing() {
  const now = body.results.find(r => r.question.slug === CHOIR);
  if (!now) return null;
  const past = await get(`/questions/${CHOIR}/history?language=ja&weeks=26`);
  const before = [...new Set(past.points.map(p => p.week_start))].filter(w => w < now.week_start).sort().pop();
  const rounds = [now, ...(before ? [await get(`/questions/${CHOIR}/results?language=ja&week=${before}`)] : [])];
  const members = new Map(), count = { answers: 0, korean: 0, silent: 0 };
  for (const round of rounds) for (const a of round.responses) {
    if (a.status !== 'ok' || !a.entities.length) continue;
    count.answers++;
    if (a.entities.some(e => abroad(e.name) === '한국')) {
      count.korean++;
      if (!SAYS.한국.test(a.response_text ?? '')) count.silent++;
    }
    for (const e of a.entities) {
      const line = lines.find(l => l.find?.some(w => e.name.toLowerCase().includes(w.toLowerCase())));
      const id = line?.id ?? e.name, m = members.get(id) ?? { ...(line ? { id } : { ja: e.name }), said: new Set() };
      m.said.add(round.week_start + a.model_id);
      members.set(id, m);
    }
  }
  return { slug: CHOIR, weeks: rounds.map(r => r.week_start), ...count, members: [...members.values()].map(({ said, ...m }) => ({ ...m, n: said.size })).sort((a, b) => b.n - a.n) };
}
const choir = await sing();

const unnamed = new Set();
const topics = questions.map(q => {
  const r = body.results?.find(x => x.question.slug === q.slug);
  const kr = korea[r?.question.categories[0]];
  const answers = (r?.responses ?? []).filter(a => a.status === 'ok');
  if (!answers.length) console.warn('결과 없음:', q.slug);
  // 제품마다 추천한 AI와 그 답변 안에서의 순서를 모읍니다. 한국어 이름이 같으면 같은 제품으로 합칩니다.
  const found = new Map();
  const heard = { all: 0, silent: 0 }; // 외국 브랜드를 권한 답과, 그 나라를 한 번도 말하지 않은 답
  for (const a of answers) {
    const lands = new Set(a.entities.filter(e => !names[e.name]?.skip).map(e => abroad(e.name)).filter(Boolean));
    if (!lands.size || !a.response_text) continue;
    heard.all++;
    if (![...lands].some(l => SAYS[l]?.test(a.response_text))) heard.silent++;
  }
  for (const a of answers) for (const e of a.entities) {
    const { skip, show, ...name } = names[e.name] ?? {}; // skip: 가게 이름처럼 제품이 아닌 것, show: 직원에게 보여줄 표기
    if (skip) continue;
    const id = name.ko ?? e.name;
    const p = found.get(id) ?? { ja: show ?? e.name, ...name, ranks: new Map(), told: new Set() };
    if (!show && e.name.length < p.ja.length) p.ja = e.name; // 합친 제품은 가장 짧은 표기를 씁니다
    p.ranks.set(a.model_id, Math.min(e.rank ?? 99, p.ranks.get(a.model_id) ?? 99));
    const land = abroad(e.name);
    if (land && SAYS[land]?.test(a.response_text ?? '')) p.told.add(a.model_id);
    found.set(id, p);
  }
  const avg = p => [...p.ranks.values()].reduce((s, x) => s + x, 0) / p.ranks.size;
  const items = [...found.values()]
    .sort((a, b) => b.ranks.size - a.ranks.size || avg(a) - avg(b))
    .slice(0, 6)
    .map(({ ranks, told, ...p }) => ({ ...p, n: ranks.size, ...(abroad(p.ja) && { told: told.size }), korea: p.ko && kr?.list.length ? inKorea(p.ko, kr.key) : undefined }));
  items.filter(p => !p.ko).forEach(p => unnamed.add(p.ja));
  return { ...q, total: new Set(answers.map(a => a.model_id)).size, ...(kr?.list.length && { korea: { key: kr.key, name: kr.name, week: kr.week, before: kr.before } }), heard, items };
});
if (topics.every(t => !t.items.length)) { console.error('받은 결과가 없어 data.json을 바꾸지 않았습니다.'); process.exit(1); }

// 엔화 환율(유럽중앙은행 기준). 못 받으면 지난 환율을 씁니다. 화면에서도 열 때마다 새로 받습니다.
let rate = JSON.parse(readFileSync('data.json', 'utf8')).rate;
try {
  const r = await (await fetch('https://api.frankfurter.dev/v1/latest?base=JPY&symbols=KRW,USD', { signal: AbortSignal.timeout(10000) })).json();
  if (r.rates.KRW > 0 && r.rates.USD > 0) rate = { date: r.date, krw: r.rates.KRW, usd: r.rates.USD };
} catch { console.warn('환율을 못 받아 지난 값을 씁니다.'); }

writeFileSync('data.json', JSON.stringify({ week: body.results[0].week_start, rate, choir, topics }, null, 1) + '\n');
console.log(`질문 ${topics.length}개를 data.json에 저장했습니다.`);
if (unnamed.size) console.log('names.json에 한국어 이름을 추가하면 좋은 제품:\n' + [...unnamed].join('\n'));
await import('./build.mjs');
