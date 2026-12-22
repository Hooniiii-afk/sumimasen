// GenRank API에서 질문별 추천 결과를 받아 data.json에 저장하고 화면을 다시 만듭니다.
// API 오류가 나면 아무것도 바꾸지 않고 끝나서, 화면에는 지난 결과가 그대로 남습니다.
// 실행: node --env-file=.env scripts/fetch.mjs   (키는 .env에만 두고, 브라우저로는 보내지 않습니다)
import { readFileSync, writeFileSync } from 'node:fs';

const KEY = process.env.GENRANK_API_KEY;
const BASE = process.env.GENRANK_BASE || 'https://www.genrank.com/api/v2';
if (!KEY?.startsWith('grk_')) { console.error('.env 파일에 GENRANK_API_KEY=grk_... 를 넣어 주세요.'); process.exit(1); }

const questions = JSON.parse(readFileSync('questions.json', 'utf8'));
const names = JSON.parse(readFileSync('names.json', 'utf8'));

const url = `${BASE}/questions/results?language=ja&slugs=${questions.map(q => q.slug).join(',')}`;
const res = await fetch(url, { headers: { Authorization: `Bearer ${KEY}` } });
const body = await res.json().catch(() => ({}));
if (!res.ok) { console.error(`API 오류 ${res.status}: ${body.error ?? ''}`); process.exit(1); }

const unnamed = new Set();
const topics = questions.map(q => {
  const r = body.results?.find(x => x.question.slug === q.slug);
  const answers = (r?.responses ?? []).filter(a => a.status === 'ok');
  if (!answers.length) console.warn('결과 없음:', q.slug);
  // 제품마다 추천한 AI와 그 답변 안에서의 순서를 모읍니다. 한국어 이름이 같으면 같은 제품으로 합칩니다.
  const found = new Map();
  for (const a of answers) for (const e of a.entities) {
    const { skip, show, ...name } = names[e.name] ?? {}; // skip: 가게 이름처럼 제품이 아닌 것, show: 직원에게 보여줄 표기
    if (skip) continue;
    const id = name.ko ?? e.name;
    const p = found.get(id) ?? { ja: show ?? e.name, ...name, ranks: new Map() };
    if (!show && e.name.length < p.ja.length) p.ja = e.name; // 합친 제품은 가장 짧은 표기를 씁니다
    p.ranks.set(a.model_id, Math.min(e.rank ?? 99, p.ranks.get(a.model_id) ?? 99));
    found.set(id, p);
  }
  const avg = p => [...p.ranks.values()].reduce((s, x) => s + x, 0) / p.ranks.size;
  const items = [...found.values()]
    .sort((a, b) => b.ranks.size - a.ranks.size || avg(a) - avg(b))
    .slice(0, 6)
    .map(({ ranks, ...p }) => ({ ...p, n: ranks.size }));
  items.filter(p => !p.ko).forEach(p => unnamed.add(p.ja));
  return { ...q, total: new Set(answers.map(a => a.model_id)).size, items };
});
if (topics.every(t => !t.items.length)) { console.error('받은 결과가 없어 data.json을 바꾸지 않았습니다.'); process.exit(1); }

writeFileSync('data.json', JSON.stringify({ week: body.results[0].week_start, topics }, null, 1) + '\n');
console.log(`질문 ${topics.length}개를 data.json에 저장했습니다.`);
if (unnamed.size) console.log('names.json에 한국어 이름을 추가하면 좋은 제품:\n' + [...unnamed].join('\n'));
await import('./build.mjs');
