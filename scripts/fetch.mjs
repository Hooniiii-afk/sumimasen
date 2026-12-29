// GenRank API에서 일본판 추천 결과와 한국판 순위를 받아 서로 맞춰 보고, data.json에 저장한 뒤 화면을 다시 만듭니다.
// 느리거나 오류가 나면 몇 번 다시 해 보고, 그래도 안 되면 지난 결과를 그대로 둔 채 까닭만 status.json에 적습니다.
// 화면은 그 파일을 읽어 "새 측정을 못 받아서 지난 결과를 보여 드려요"라고 알립니다.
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

const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); // 한국 날짜
function giveUp(error, more = '') {
  writeFileSync('status.json', JSON.stringify({ ...JSON.parse(readFileSync('status.json', 'utf8')), checked: today, ok: false, error }) + '\n');
  console.error(`새 측정을 못 받았습니다(${error}). ${more}`);
  process.exit(1);
}
const PAUSE = +(process.env.GENRANK_PAUSE ?? 10000);
async function get(path) {
  for (let tries = 1; ; tries++) {
    let res, body = {};
    try {
      res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(20000) });
      body = await res.json();
    } catch (e) {
      if (!res || res.ok) { // 20초 안에 답이 없거나, 연결이 끊겼거나, 답이 깨졌을 때
        if (tries < 4) { await wait(PAUSE * tries); continue; }
        giveUp(e.name === 'TimeoutError' ? 'slow' : 'down', e.message);
      }
    }
    if (res.ok) return body;
    if (res.status === 429 && tries < 4) { console.warn('요청이 많아 1분 쉽니다.'); await wait(PAUSE * 6.1); continue; }
    if (res.status >= 500 && tries < 4) { await wait(PAUSE * tries); continue; }
    giveUp(res.status, body.error);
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
    if (hit) return { rank: hit.rank, ...(kr.before && { prev: hit.previous_rank }), name: hit.name, e: hit.slug, ...(kr.key !== key && { in: kr.name, key: kr.key }), ...((near || kr.key !== key) && { near: true }) };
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
  const list = []; // 답 하나하나: 언제, 어느 AI가, 무엇을 권했고, '한국'을 말했는지. 화면에서 펼쳐 볼 수 있습니다.
  for (const round of rounds) for (const a of round.responses) {
    if (a.status !== 'ok' || !a.entities.length) continue;
    const said = SAYS.한국.test(a.response_text ?? ''), who = new Set();
    count.answers++;
    if (a.entities.some(e => abroad(e.name) === '한국')) {
      count.korean++;
      if (!said) count.silent++;
    }
    for (const e of a.entities) {
      const line = lines.find(l => l.find?.some(w => e.name.toLowerCase().includes(w.toLowerCase())));
      const id = line?.id ?? e.name, m = members.get(id) ?? { ...(line ? { id } : { ja: e.name }), e: e.slug, said: new Set() };
      m.said.add(round.week_start + a.model_id);
      members.set(id, m);
      who.add(id);
    }
    list.push({ week: round.week_start, ai: round.models.find(m => m.model_id === a.model_id)?.name ?? a.model_id, said, who: [...who] });
  }
  return { slug: CHOIR, weeks: rounds.map(r => r.week_start), ...count, list, members: [...members.values()].map(({ said, ...m }) => ({ ...m, n: said.size })).sort((a, b) => b.n - a.n) };
}
const choir = await sing() ?? JSON.parse(readFileSync('data.json', 'utf8')).choir; // 질문이 없어졌으면 지난 합창을 남깁니다

// 이름이 불린 횟수: 한국 화장품 브랜드(brands.json)를 일본 AI와 한국 AI가 얼마나 자주 말하는지, 화장품 질문을 모두 받아 답 원문에서 셉니다.
// 다 받지 못하면 지난번에 센 것을 그대로 둡니다. 나머지 화면은 새 측정으로 바뀝니다.
async function heardOf() {
  const brands = JSON.parse(readFileSync('brands.json', 'utf8')).map(b => ({ ...b, re: new RegExp(b.find, 'i') }));
  const soft = async path => {
    await wait(+(process.env.GENRANK_WAIT ?? 2100));
    const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(45000) });
    if (!res.ok) throw new Error(`${res.status} ${path.slice(0, 60)}`);
    return res.json();
  };
  const sides = {};
  for (const language of ['ja', 'ko']) {
    const slugs = [];
    for (let offset = 0; ; offset += 200) {
      const page = (await soft(`/categories/products-beauty/questions?language=${language}&limit=200&offset=${offset}`)).questions ?? [];
      slugs.push(...page.map(q => (q.question ?? q).slug));
      if (page.length < 200) break;
    }
    const got = [], weeks = {};
    for (let i = 0; i < slugs.length; i += 25) for (const r of (await soft(`/questions/results?language=${language}&slugs=${slugs.slice(i, i + 25).join(',')}`)).results) {
      const ok = r.responses.filter(a => a.status === 'ok');
      if (!ok.length) continue;
      weeks[r.week_start] = (weeks[r.week_start] ?? 0) + 1;
      for (const a of ok) got.push([r.question.slug, `${a.response_text ?? ''}\n${a.entities.map(e => e.name).join('\n')}`, r.week_start]);
    }
    // 드물게 다른 주에 잰 질문이 섞여 있어서, 가장 많은 질문을 잰 주의 답만 셉니다.
    const week = Object.keys(weeks).sort((a, b) => weeks[b] - weeks[a])[0], answers = got.filter(a => a[2] === week);
    if (!answers.length) throw new Error('빈 결과');
    const list = brands.map(b => { const hits = answers.filter(([, text]) => b.re.test(text)); return { id: b.id, answers: hits.length, questions: new Set(hits.map(([slug]) => slug)).size }; });
    sides[language] = { week, questions: weeks[week], answers: answers.length, list };
    console.log(`이름 세기 ${language}: 질문 ${weeks[week]}개, 답 ${answers.length}개`);
  }
  const side = ({ list, ...s }) => s;
  return { ja: side(sides.ja), ko: side(sides.ko), list: brands.map((b, i) => ({ id: b.id, name: b.name, ja: sides.ja.list[i].answers, ko: sides.ko.list[i].answers, koq: sides.ko.list[i].questions })) };
}
const fame = await heardOf().catch(e => { console.warn('이름 세기를 건너뜁니다:', e.message); return JSON.parse(readFileSync('data.json', 'utf8')).fame; });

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
    const p = found.get(id) ?? { ja: show ?? e.name, ...name, e: e.slug, ranks: new Map(), told: new Set() };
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
if (topics.every(t => !t.items.length)) giveUp('empty', '받은 결과가 모두 비어 있어 data.json을 바꾸지 않았습니다.');

// 엔화 환율(유럽중앙은행 기준). 못 받으면 지난 환율을 씁니다. 화면에서도 열 때마다 새로 받습니다.
let rate = JSON.parse(readFileSync('data.json', 'utf8')).rate;
try {
  const r = await (await fetch('https://api.frankfurter.dev/v1/latest?base=JPY&symbols=KRW,USD', { signal: AbortSignal.timeout(10000) })).json();
  if (r.rates.KRW > 0 && r.rates.USD > 0) rate = { date: r.date, krw: r.rates.KRW, usd: r.rates.USD };
} catch { console.warn('환율을 못 받아 지난 값을 씁니다.'); }

writeFileSync('data.json', JSON.stringify({ week: body.results[0].week_start, rate, choir, fame, topics }, null, 1) + '\n');
writeFileSync('status.json', JSON.stringify({ checked: today, ok: true, week: body.results[0].week_start, koWeek: topics.find(t => t.korea)?.korea.week, empty: topics.filter(t => !t.items.length).map(t => t.label) }) + '\n');
console.log(`질문 ${topics.length}개를 data.json에 저장했습니다.`);
if (unnamed.size) console.log('names.json에 한국어 이름을 추가하면 좋은 제품:\n' + [...unnamed].join('\n'));
await import('./build.mjs');
