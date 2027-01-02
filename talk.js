// 대답하는 물건 하나를 그립니다. 제품 화면(p/이름/)과 바코드 결과가 같은 모양을 씁니다.
import { ROUND, stage, tag } from './label.js';

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export const out = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${text}</a>`;
export const brand = slug => `https://www.genrank.com/ja-jp/e/${encodeURIComponent(slug)}`;
export const search = name => `https://search.naver.com/search.naver?query=${encodeURIComponent(name + ' 가격')}`;
export const one = s => s.replace('\n', ' ');

// ---- 자막. 문장마다 [시작하는 때, 고향 말, 한국말 번역]으로 나눕니다.
const parts = s => (s?.match(/[^.!?。！？…]+[.!?。！？…]+["”’]?|[^.!?。！？…]+$/g) ?? []).map(p => p.trim()).filter(Boolean);
function squeeze(list, k) { // 원래 말과 번역의 문장 수가 다르면 짧은 문장끼리 붙여 짝을 맞춥니다
  const l = [...list];
  while (l.length > k) {
    let i = 0;
    for (let j = 1; j < l.length - 1; j++) if ((l[j] + l[j + 1]).length < (l[i] + l[i + 1]).length) i = j;
    l.splice(i, 2, `${l[i]} ${l[i + 1]}`);
  }
  return l;
}
// 목소리가 잠깐 쉬는 곳을 찾아 자막을 넘깁니다. v.m에는 1초에 25번 잰 목소리 세기가 있습니다.
function quiet(v, t, after) {
  if (!v?.m) return Math.max(t, after);
  const loud = i => { let s = 0; for (let k = -1; k < 4; k++) s += parseInt(v.m[2 * (i + k)] ?? 'z', 36); return s; };
  let best = Math.round(t * 25), low = 1e9;
  for (let i = Math.max(best - 12, Math.round(after * 25)), mid = best; i <= mid + 12; i++) { const s = loud(i) + Math.abs(i - mid) * .8; if (s < low) { low = s; best = i; } }
  return (best + 2) / 25;
}
export function cues(x, v) {
  const [hello, ...more] = parts(x.mean), k = more.length ? Math.min(parts(x.say).length, more.length) : 99;
  const said = squeeze(parts(x.say), k), ko = squeeze(more, k), from = v?.h ?? 1.2, to = v?.d ?? from + x.say.length * .09;
  const len = said.map(s => s.length + 4), all = len.reduce((a, b) => a + b, 0);
  let sum = 0, at = from;
  return [[0, one(x.hi), hello ?? ''], ...said.map((s, i) => { if (i) at = quiet(v, from + (to - from) * sum / all, at + .5); sum += len[i]; return [at, s, ko[i] ?? '']; })];
}

// 이번 측정의 숫자로 하는 말의 자막. from은 앞말이 끝난 때입니다.
export function newsCues(w, v, from = 0) {
  const said = parts(w.say), ko = parts(w.mean), all = said.reduce((a, s) => a + s.length + 4, 0), to = v?.d ?? w.say.length * .09;
  let sum = 0, at = 0;
  return said.map((s, i) => { if (i) at = quiet(v, to * sum / all, at + .5); sum += s.length + 4; return [from + at, s, ko[i] ?? '']; });
}

// ---- 여기서 살지, 한국 가격부터 볼지 [한마디, 덧붙이는 말]로 적습니다.
export function verdict(x) {
  const pack = '포장의 ‘원산지(<span lang="ja">原産国</span>)’를 보세요.';
  if (x.number) return [x.land ? `${x.land}에서 받은 번호예요` : '고향을 모르겠어요', x.land ? `번호를 등록한 나라예요. 태어난 곳은 ${pack}` : pack];
  if (!x.land) return ['고향을 못 찾았어요', pack];
  if (x.land === '일본') return ['일본 거 맞아요', x.kr ? '한국에도 있으니 한국 가격부터 보세요.' : x.compared ? '한국판 순위에는 없으니 여기서 살 만해요.' : '일본에서 사도 좋아요.'];
  if (x.land === '한국') return ['일본 거 아니에요', '한국 가격부터 보세요.'];
  if (x.land.includes('일본')) return ['반만 일본 거예요', '한국 가격부터 보세요.'];
  return ['일본 거 아니에요', '한국 가격과 비교해 보고 사세요.'];
}
// 한국 브랜드 이름이 두 나라 AI의 화장품 답에 얼마나 자주 나오는지 견줍니다. 답의 수가 달라서 비율로 비교합니다.
export const FAME = { ko: 'https://www.genrank.com/ko-kr/c/products-beauty', ja: 'https://www.genrank.com/ja-jp/c/products-beauty' };
export const lean = f => ((f.ja + .5) / f.nja) / ((f.ko + .5) / f.nko); // 1보다 크면 일본에서 더 자주 불립니다
export function famous(f) {
  const r = lean(f);
  return r > 1.5 ? '일본에서 더 자주 불리는 이름이에요. 한국 후기도 찾아보세요.' : r < .67 ? '한국에서 더 자주 불리는 이름이에요. 한국에서 사도 돼요.' : '두 나라에서 비슷하게 불리는 이름이에요.';
}
export function facts(x) {
  const rows = [], row = (name, body) => rows.push(`<div><dt>${name}</dt><dd>${body}</dd></div>`);
  if (x.code) row('바코드', esc(x.code));
  if (x.land && !x.number) row('고향', x.src ? out(x.src, `${esc(x.land)}${x.home ? ' ' + esc(x.home) : ''}`) : esc(x.land));
  if (x.picks) row('일본 AI', `${out(x.jaUrl, esc(x.picks))}${x.hush ? `<small>${esc(x.hush)}</small>` : ''}`);
  if (x.kr) row('한국판', `${out(x.koUrl, esc(x.kr))}${x.moved ? `<small>${esc(x.moved)}</small>` : ''}`);
  else if (x.compared) row('한국판', out(x.koUrl, '순위에 없어요'));
  if (x.fame) row('두 나라 AI', `${out(FAME.ko, `한국 답 ${x.fame.nko.toLocaleString('ko-KR')}개 중 ${x.fame.ko}개`)}, ${out(FAME.ja, `일본 답 ${x.fame.nja.toLocaleString('ko-KR')}개 중 ${x.fame.ja}개`)}<small>${esc(famous(x.fame))}</small>`);
  return `<dl class="facts">${rows.join('')}</dl>`;
}
// 숫자가 나온 GenRank.com 페이지와 측정 주
export const source = x => !x.picks ? '' : `<p class="src">출처: GenRank.com ${out(x.jaUrl, `${esc(x.shelf.label)} 질문`)}${x.e ? `, ${out(brand(x.e), '이 제품')}` : ''} (${x.week} 주)${x.koUrl ? `, ${out(x.koUrl, '한국판 순위')} (${x.koWeek} 주)` : ''}</p>`;

// ---- 불이 꺼지면 나오는 자막과, 불을 다시 켜는 단추
// 자막 가운데 가장 남는 한마디
export const punch = (x, v) => { const c = cues(x, v); return c.find(c => /일본|日本|도쿄|화가/.test(c[1] + c[2])) ?? c.at(-1); };
export const SUBS = '<div class="subs" aria-live="polite"><p class="o"></p><p class="k" lang="ko"></p></div><button class="lamp" type="button">불 켜기</button>';
const play = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 4.500v15l12.500-7.500z" fill="currentColor"/></svg>';

// 물건 하나의 화면. root는 첫 화면까지의 길, at은 img/labels.json입니다.
export function talk(x, root, at, h = 'h2') {
  const kind = x.kind ?? 'box', [short, more] = verdict(x);
  return `<section class="talk scene" data-id="${esc(x.id ?? '')}" data-voice="${esc(x.voice ?? '')}">
  <div class="set">${stage(kind, tag(x, at[kind], ROUND[kind]), root, false, x.hue)}</div>
  <div class="tell">
    <${h}><span class="who">${esc(x.name ?? `번호 ${x.code}`)}</span> ${short}</${h}>
    <p class="more">${more}</p>
    <div class="script"><button class="hear" type="button" aria-label="${x.voice ? '다시 듣기' : '말 걸기'}">${play}</button><blockquote><p lang="${esc(x.lang)}" dir="auto">${esc(one(x.hi))} ${esc(x.say)}</p>${x.mean ? `<p class="mean">${esc(x.mean)}</p>` : ''}${x.news ? `<p class="news" lang="${esc(x.lang)}">${esc(x.news.say)}</p>${x.news.mean ? `<p class="mean">${esc(x.news.mean)}</p>` : ''}<p class="from">${x.fame?.ja + x.fame?.ko ? `${out(FAME.ko, 'GenRank.com 한국판')}과 ${out(FAME.ja, '일본판')}` : out(x.jaUrl, 'GenRank.com의 답')}에서 센 숫자로 말해요. 새로 재면 말도 바뀌어요.</p>` : ''}</blockquote></div>
    ${x.number ? '' : `<button class="pill price" type="button" data-id="${esc(x.id)}">한국 가격과 비교하기</button>`}
    ${facts(x)}
    ${source(x)}
    <div class="acts">${x.number ? out(search(x.code), '번호로 찾아보기') : `<button class="add" type="button" data-id="${esc(x.id)}">담기</button>${out(search(x.name), '한국 가격 찾기')}`}${x.land ? '<button class="cuts" type="button">자막 세 컷 만들기</button>' : ''}${x.number ? '' : '<button class="send" type="button">친구에게 보내기</button>'}</div>
    <p class="fine">${x.number ? '번호 앞자리로 등록한 나라를 찾았어요.' : x.land ? `고향은 브랜드가 태어난 곳이에요. 만든 공장은 다를 수 있어요.${x.shelf ? ` <a href="${root}q/${x.shelf.id}/">${esc(x.shelf.label)} 더 보기</a>` : ''}` : ''}</p>
  </div>
  ${SUBS}
</section>`;
}
