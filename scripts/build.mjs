// data.json으로 화면(index.html, q/상황/index.html)과 sitemap.xml을 만듭니다.
// 실행: node scripts/build.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://hooniiii-afk.github.io/sumimasen/';
const { week, rate, topics } = JSON.parse(readFileSync('data.json', 'utf8'));
const day = w => { const [y, m, d] = w.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const groups = [...new Set(topics.map(t => t.group))];
const out = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${text}</a>`;
const jaPage = t => `https://www.genrank.com/ja-jp/q/${t.slug}`;
const koPage = (t, p) => `https://www.genrank.com/ko-kr/c/${p?.korea?.key ?? t.korea.key}`;
const search = name => `https://search.naver.com/search.naver?query=${encodeURIComponent(name + ' 가격')}`;

// 브랜드가 시작된 나라. origins.json에서 이름으로 찾고, 거기 없으면 나라를 적지 않습니다.
const origins = JSON.parse(readFileSync('origins.json', 'utf8'));
for (const t of topics) for (const p of t.items) {
  p.origin = origins.find(o => o.find.some(w => p.ja.toLowerCase().includes(w.toLowerCase())));
  p.from = p.origin?.country === '일본' ? undefined : p.origin;
}

// 일본 AI가 외국 브랜드를 권하면서 그 나라를 말했는지. told는 그 나라가 답에 한 번이라도 나온 AI 수입니다.
const hush = (country, n, told) => country && country !== '일본' && told !== undefined
  ? told === 0 ? `그런데 ‘${country}’이라는 말은 답에 한 번도 없었어요`.replace(/(벨기에|프랑스|스위스|스코틀랜드)’이라는/, '$1’라는')
    : told < n ? `그중 ${told}곳만 답에서 ‘${country}’${/국$/.test(country) ? '을' : '를'} 말했어요` : '' : '';

// 바코드 번호와 제품을 잇습니다. 번호는 barcodes.json에 근거 주소와 함께 적어 둔 것만 씁니다.
const codes = JSON.parse(readFileSync('barcodes.json', 'utf8')).map(({ find, ...c }) => {
  const exact = c.code.length === 13;
  const found = topics.flatMap(t => t.items.filter(p => p.ko && find.some(w => p.ja.toLowerCase().includes(w.toLowerCase()))).map(p => ({ t, p }))).slice(0, exact ? 1 : 3);
  const origin = origins.find(o => o.find.some(w => find.some(f => f.toLowerCase().includes(w.toLowerCase()))));
  return { ...c, ...(!c.country && !c.mixed && origin && { country: origin.country, from: origin.src }),
    items: found.map(({ t, p }) => ({ ja: p.ja, ko: p.ko, n: p.n, hush: hush(p.from?.country, p.n, p.told), total: t.total, jaUrl: jaPage(t), koUrl: t.korea && koPage(t, p), rank: p.korea?.rank ?? null, near: p.korea?.near, alcohol: t.alcohol })) };
});
const foreign = t => t.items.filter(p => p.from);

// 한국판과 맞춰 볼 수 있는 종류만 셉니다.
const both = t => t.items.filter(p => p.korea);
const compared = topics.filter(t => t.korea && t.items.length);
const sum = { all: compared.reduce((s, t) => s + t.items.length, 0), both: compared.reduce((s, t) => s + both(t).length, 0) };

function finding(t) {
  const f = foreign(t).length;
  return (f ? `${t.items.length}개 중 ${f}개는 일본 브랜드가 아니에요. ` : '') + koreaToo(t);
}
function koreaToo(t) {
  const n = t.items.length, k = both(t).length;
  if (!n) return '';
  if (!t.korea) return '한국판에는 이 종류의 순위가 없어서 맞춰 보지 못했어요.';
  if (!k) return `일본 AI가 추천한 ${n}개 중 한국 AI 순위에도 있는 건 하나도 없어요. 일본에 간 김에 볼 만해요.`;
  if (k === n) return `일본 AI가 추천한 ${n}개가 모두 한국 AI 순위에도 있어요. 사기 전에 한국 가격부터 보세요.`;
  return `일본 AI가 추천한 ${n}개 중 ${k}개는 한국 AI 순위에도 있어요. 그건 한국 가격부터 보세요.`;
}

const lens = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 8v8M12 8v8M16 8v8"/></svg>';
const chip = (text, kind) => `<span class="chip ${kind}">${esc(text)}</span>`;
const bars = code => `<div class="bars" aria-hidden="true">${[...(code + code)].map(c => `<i style="flex:${1 + (c.charCodeAt(0) * 7) % 3}"></i><i style="flex:${1 + c.charCodeAt(0) % 2}"></i>`).join('')}</div>`;
const stamp = (top, big, id = '') => `<svg class="stamp"${id && ` id="${id}"`} viewBox="0 0 100 100" role="img" aria-label="${top} ${big} 도장"><g fill="none" stroke="currentColor"><circle cx="50" cy="50" r="46" stroke-width="4"/><circle cx="50" cy="50" r="39" stroke-width="1.5"/></g><g fill="currentColor" text-anchor="middle" font-weight="800"><text x="50" y="42" font-size="17">${top}</text><text x="50" y="70" font-size="27">${big}</text></g></svg>`;

// 실제 바코드(EAN-13)를 그립니다. 다른 휴대폰으로 비춰도 읽힙니다.
function ean(code) {
  const L = '0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011'.split(' ');
  const R = L.map(l => [...l].map(x => 1 - x).join('')), G = R.map(r => [...r].reverse().join(''));
  const P = 'LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL'.split(' ')[code[0]];
  const bits = '101' + [...code.slice(1, 7)].map((d, i) => (P[i] === 'L' ? L : G)[d]).join('') + '01010' + [...code.slice(7)].map(d => R[d]).join('') + '101';
  return `<svg class="ean" viewBox="-11 0 117 34" preserveAspectRatio="none" role="img" aria-label="바코드 ${code}"><path d="${[...bits].map((b, i) => b === '1' ? `M${i} 0h1v34h-1z` : '').join('')}"/></svg>`;
}

// 첫 화면에서 바로 대 보는 제품 셋. 결과는 바코드를 비췄을 때와 같은 자료로 만듭니다.
const DEMO = [['8800256115327', '메디큐브 패드'], ['5010327000176', '글렌피딕'], ['4902777139746', '메이지 젤리']]
  .map(([code, name]) => ({ code, name, c: codes.find(c => c.code === code) })).filter(d => d.c?.items.length);
const demo = ({ code, c }, i) => {
  const p = c.items[0], jp = c.country === '일본';
  return `
      <div class="demo" id="demo${i}"${i ? ' hidden' : ''}>
        <div class="scanline">${ean(code)}</div><p class="digits">${code}</p>
        <div class="sign"><div><p class="verdict1">${c.country} 브랜드예요</p><b>${esc(p.ko)}</b></div>${stamp('일본 거', jp ? '맞아요' : '아니에요').replace(/font-size="27"/, jp ? '$&' : 'font-size="20"').replace('class="stamp"', `class="stamp${jp ? ' yes' : ''}"`)}</div><hr>
        <p class="told">${out(p.jaUrl, `일본 AI ${p.total}곳 중 ${p.n}곳이 추천`)}${p.hush ? `<b>${p.hush}</b>` : ''}</p>
        <p class="told">${out(p.koUrl, p.rank ? `한국판 ${p.rank}위${p.near ? '에 같은 브랜드' : ''}` : '한국판 순위에 없음')}</p>
      </div>`;
};

// 지난주 한국판과 견준 움직임. prev가 null이면 지난주에는 순위에 없던 제품입니다.
function moved(k) {
  if (!k || k.prev === undefined) return '';
  if (k.prev === null) return '이번 주에 새로 들어옴';
  const d = k.prev - k.rank;
  return d ? `지난주 ${k.prev}위에서 ${Math.abs(d)}계단 ${d > 0 ? '오름' : '내림'}` : '지난주와 같음';
}

const pick = (p, t) => `
    <li>
      <div>
        ${p.ko ? `<span class="ko">${esc(p.ko)}</span><span class="ja" lang="ja">${esc(p.ja)}</span>` : `<span class="ko" lang="ja">${esc(p.ja)}</span>`}
        <span class="by">${out(jaPage(t), `일본 AI ${t.total}곳 중 ${p.n}곳이 추천`)}</span>${p.korea ? `
        <span class="kr">${out(koPage(t, p), `한국판 ${p.korea.in ? esc(p.korea.in) + ' ' : ''}${p.korea.rank}위${p.korea.near ? '에 같은 브랜드' : ''} <q>${esc(p.korea.name)}</q>`)}</span>${moved(p.korea) && `
        <span class="by">${moved(p.korea)}</span>`}` : ''}${p.from ? `
        <span class="kr">${out(p.from.src, `${p.from.country} 브랜드예요`)}</span>${hush(p.from.country, p.n, p.told) && `
        <span class="by">${hush(p.from.country, p.n, p.told)}</span>`}` : ''}${p.korea || p.from ? `
        ${out(search(p.ko), '한국 가격 찾아보기').replace('<a', '<a class="find"')}` : ''}
      </div>
      <button class="add" data-ja="${esc(p.ja)}"${p.ko ? ` data-ko="${esc(p.ko)}"` : ''}${t.alcohol ? ' data-alcohol="1"' : ''} aria-label="${esc(p.ko ?? p.ja)} 담기" disabled>담기</button>
    </li>`;
const list = (title, mark, items, t) => items.length ? `
  <section class="sheet">
    <h2>${title} ${mark}</h2>
    <ul class="picks">${items.map(p => pick(p, t)).join('')}
    </ul>
  </section>` : '';

function topicMain(t, link) {
  const check = p => p.korea || p.from || p.kr;
  return `<nav class="needs" aria-label="찾는 것">
    ${topics.filter(x => x.group === t.group).map(x => link(x, x.label, x === t)).join('\n    ')}
  </nav>
  <h1>일본에서 살 ${esc(t.label)}</h1>
  ${t.items.length ? `<p class="lead">${finding(t)}</p>` : '<p class="notice">이번 측정에는 추천 결과가 없어요. 다른 상황을 골라 보세요.</p>'}${t.tip ? `\n  <p class="tip">${esc(t.tip)}</p>` : ''}
  <button class="scanopen" disabled>${lens}손에 든 제품 바코드 비추기</button>
  <p class="notice" id="notice" role="status" hidden></p>
  <noscript><p class="notice">자바스크립트를 켜면 제품을 담아 가격을 비교하고 직원에게 보여줄 수 있어요.</p><style>.add,.bar,.scanopen{display:none}</style></noscript>
  <div class="cols">${t.korea
    ? list('일본에서 살 만한 것', chip('한국판에 없음', 'ok'), t.items.filter(p => !check(p)), t) + list('한국 가격부터 볼 것', chip('사기 전에', 'stop'), t.items.filter(check), t)
    : list('일본 AI가 추천', chip('비교 못 함', ''), t.items, t)}
  </div>
  <p class="src">출처: ${out(jaPage(t), 'GenRank.com 일본판')}, ${day(week)} 주 측정${t.korea ? `<br>비교: ${out(koPage(t), `GenRank.com 한국판 ${esc(t.korea.name)}`)}, ${day(t.korea.week)} 주 측정` : ''}</p>`;
}

// 이번 주 한국판에서 가장 많이 움직인 것 (순위 앞쪽의 한 계단이 더 크도록 비율로 견줍니다)
function movers() {
  const seen = new Set();
  return compared.flatMap(t => t.items.map(p => ({ t, p, k: p.korea })))
    .filter(x => x.k && !x.k.near && x.k.prev && x.k.prev !== x.k.rank)
    .sort((a, b) => Math.abs(Math.log(b.k.prev / b.k.rank)) - Math.abs(Math.log(a.k.prev / a.k.rank)))
    .filter(x => !seen.has(x.k.name) && seen.add(x.k.name)).slice(0, 4);
}

function homeMain() {
  const row = t => {
    const k = both(t).length, n = t.items.length;
    return `
        <li><a class="go" href="q/${t.id}/"><span class="what">${esc(t.label)}</span><span class="blocks" aria-hidden="true">${t.items.map((_, i) => `<i${i < k ? ' class="on"' : ''}></i>`).join('')}</span><span class="many">${k ? `${n}개 중 ${k}개` : '없음'}</span></a>
          <p class="from">출처: ${out(jaPage(t), '일본판 질문')}, ${out(koPage(t), '한국판 순위')}</p></li>`;
  };
  const rows = [...compared].sort((a, b) => both(b).length / b.items.length - both(a).length / a.items.length);
  const rest = topics.filter(t => !compared.includes(t));
  const koWeek = compared[0]?.korea.week ?? week;
  const moves = movers();
  const away = compared.reduce((n, t) => n + foreign(t).length, 0);
  // 답한 AI가 모두 권한 외국 브랜드
  const loved = compared.flatMap(t => t.items.map(p => ({ t, p }))).filter(({ t, p }) => p.from && t.total > 3 && p.n === t.total).slice(0, 1);
  const facts = [...compared].filter(t => foreign(t).length * 2 > t.items.length).sort((a, b) => foreign(b).length - foreign(a).length).slice(0, 3);
  const f0 = facts[0], lands = new Set(f0 && foreign(f0).map(p => p.from.country));
  const whole = f0 && foreign(f0).length === f0.items.length && lands.size === 1;
  const all = topics.reduce((n, t) => n + (t.heard?.all ?? 0), 0), silent = topics.reduce((n, t) => n + (t.heard?.silent ?? 0), 0);
  return `<section class="hero">
    <div class="intro">
      <h1>그거 일본 거<br><em>아니에요</em></h1>
      <p class="lead">일본 매장에서 계산하기 전에 바코드를 비추면, 일본 브랜드가 맞는지 도장을 찍어 드려요.</p>
      <button class="scanopen cta" disabled>${lens}바코드 비추기</button>
      <p class="notice" id="notice" role="status" hidden></p>
    </div>
    <div class="printer"><div class="slot" aria-hidden="true"><i></i></div><div class="feed"><div class="paper-wrap"><div class="paper">${DEMO.map(demo).join('')}
      <p class="when">출처: ${out('https://www.genrank.com/ja-jp', 'GenRank.com 일본판')} ${day(week)} 주, ${out('https://www.genrank.com/ko-kr', '한국판')} ${day(koWeek)} 주 측정</p>
    </div></div></div>
      <div class="swap" role="group" aria-label="다른 제품 대 보기">${DEMO.map((d, i) => `<button data-demo="${i}" aria-pressed="${!i}">${d.name}</button>`).join('')}</div></div>
    <div class="choose">
      <div class="saved sheet" id="seen" hidden><h2 id="seentitle"></h2><ul id="seenlist"></ul></div>
      <p class="or">바코드가 없으면 사려는 것을 고르세요</p>
      <nav class="needs" aria-label="살 것 고르기">
        ${[...rows, ...rest].map(t => `<a href="q/${t.id}/">${esc(t.label)}</a>`).join('\n        ')}
      </nav>
      <div class="saved sheet" id="saved" hidden><h2>담아 둔 것 <span class="chip ai" id="savedweek">${day(koWeek)} 주</span></h2><ul id="savedlist"></ul></div>
    </div>
  </section>
  ${facts.length ? `<section class="first">
    <h2 class="sec">일본 AI가 권한 ${esc(f0.label)} ${f0.items.length}개${whole ? '가' : ' 중'}<br><b>${whole ? `전부 ${[...lands][0]} 브랜드예요` : `${foreign(f0).length}개는 일본 것이 아니에요`}</b></h2>${f0.heard?.silent ? `
    <p class="lead also">그런데 답한 AI ${f0.heard.all}곳 중 <b>${f0.heard.silent}곳은 ${whole ? `‘${[...lands][0]}(韓国)’` : '나라'}${whole ? '이라는 말' : ' 이야기'}을 한 번도 하지 않았어요.</b> 외국 브랜드를 권한 답 ${all}개를 모두 세면 ${silent}개가 그랬어요. ${out(jaPage(f0), '답 원문 보기')}</p>` : ''}${loved.map(({ t, p }) => `
    <p class="lead also">${esc(t.label)}도 답한 AI ${t.total}곳이 모두 ${p.from.country} 브랜드 ${esc(p.ko)}를 권했어요. ${out(jaPage(t), '출처')}</p>`).join('')}
    <div class="facts">${facts.map(t => `
      <div class="sheet"><h3>${esc(t.label)} ${chip(`${t.items.length}개 중 ${foreign(t).length}개`, 'stop')}</h3>
        <ul>${t.items.map(p => `
          <li><b>${esc(p.ko ?? p.ja)}</b>${p.from ? `<span class="land">${p.told === 0 ? '<i>AI가 말 안 함</i>' : ''}${out(p.from.src, p.from.country)}</span>` : `<span class="home">${p.origin ? '일본' : '확인 중'}</span>`}</li>`).join('')}
        </ul>
        <p class="src">${out(jaPage(t), `GenRank.com 일본판 질문`)}, ${day(week)} 주 측정<br>AI ${t.total}곳이 많이 권한 순서</p></div>`).join('')}
    </div>
    <p class="src">맞춰 본 ${sum.all}개 전체로는 ${away}개예요. 브랜드가 시작된 나라 기준이고, 만든 곳은 다를 수 있어요. 나라를 누르면 근거가 열려요. ‘AI가 말 안 함’은 그 제품을 권한 답 어디에도 그 나라 이름이 없었다는 뜻이에요.</p>
  </section>` : ''}
  <section>
    <h2 class="sec">일본 AI 추천 ${sum.all}개 중<br><b>${sum.both}개가 한국에도</b> 있었어요</h2>
    <div class="bento">
      <div class="sheet"><p class="src">주황 칸은 한국 AI 순위에도 있는 것이에요(같은 브랜드 포함).</p>
      <ul class="rows">${rows.map(row).join('')}
      </ul>${rest.length ? `
      <p class="src">한국판 순위가 없어 비교하지 못한 것: ${rest.map(t => `<a href="q/${t.id}/">${esc(t.label)}</a>`).join(', ')}</p>` : ''}</div>
      <div class="side">${moves.length ? `
        <div class="tile blue"><h3>이번 주 한국에서<br>움직인 것</h3><ul class="moves">${moves.map(({ t, p, k }) => `
          <li><a href="q/${t.id}/">${esc(p.ko)}</a>${out(koPage(t, p), `${k.prev}위<i></i><b>${k.rank}위</b>`)}</li>`).join('')}</ul>
          <p class="small">매주 월요일에 바뀌어요. 순위를 누르면 GenRank.com 출처가 열려요. ${day(koWeek)} 주 측정</p></div>` : ''}
        <div class="tile dark"><h3>매장 가격을 넣으면<br>도장을 찍어 드려요</h3><p>오늘 환율로 한국 가격과 비교하고, 면세 한도까지 계산해요.</p><p class="arrow">${chip('일본이 쌈', 'ok')}${chip('한국이 쌈', 'bad')}</p></div>
      </div>
    </div>
  </section>`;
}

function page(topic) {
  const root = topic ? '../../' : '';
  const path = topic ? `q/${topic.id}/` : '';
  const link = (t, text, on) => `<a href="${root}q/${t.id}/"${on ? ' aria-current="true"' : ''}>${esc(text)}</a>`;
  const title = topic ? `일본에서 살 ${topic.label}, 한국에도 있을까? | 그거 일본 거 아니에요` : '그거 일본 거 아니에요 | 일본에서 사기 전에 보는 쇼핑 확인';
  const about = topic
    ? `${finding(topic)} ${topic.items.slice(0, 3).map(p => p.ko ?? p.ja).join(', ')} 등을 담아 가격을 비교해 보세요.`.trim()
    : `일본 AI가 추천한 ${sum.all}개 중 ${sum.both}개는 한국 AI 순위에도 있고, ${compared.reduce((n, t) => n + foreign(t).length, 0)}개는 일본 브랜드가 아니에요. 계산하기 전에 바코드를 비춰 보세요.`;
  const image = `${SITE}og/${topic?.id ?? 'home'}.png`;

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="그거 일본 거 아니에요">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${root}style.css">
</head>
<body data-week="${esc(week)}" data-koweek="${esc(compared[0]?.korea.week ?? '')}" data-rate="${esc(JSON.stringify(rate))}">
<header class="top"><div class="wrap">
  <a class="logo" href="${topic ? root : './'}"><img src="${root}icon.svg" alt="" width="32" height="32"><span>그거 일본 거 <em>아니에요</em></span></a>
  <nav class="tabs" aria-label="종류">
    ${groups.map(g => link(topics.find(x => x.group === g), g, g === topic?.group)).join('\n    ')}
  </nav>
</div></header>
<main class="wrap">
  ${topic ? topicMain(topic, link) : homeMain()}
</main>
<footer class="wrap">
  <p>일본어와 한국어로 각각 질문했을 때 AI들이 추천한 제품을 맞춰 봤어요. 한국판은 종류마다 500위까지 보고, 순위에 있다고 해서 꼭 한국 매장에서 파는 것은 아니에요. 데이터 출처: ${out('https://www.genrank.com', 'GenRank.com')}</p>
</footer>
<div class="bar"><div><button id="calc" disabled>가격 비교</button><button id="open" disabled>담기 기능을 불러오는 중이에요</button></div></div>
<dialog id="sum" aria-label="가격 비교">
  <div class="show">
    <div class="paper-wrap"><div class="paper">
      <div class="ptitle"><h2>내 영수증</h2><button id="sumclose">닫기</button></div>
      <p class="src" id="ratenote"></p>
      <p class="notice"><span id="ratestate" role="status" hidden></span> <button id="retry" hidden>다시 받기</button></p>
      <ul id="lines"></ul><hr>
      <div class="sign"><div id="total" role="status"></div>${stamp('', '', 'mark')}</div>
      ${bars(week)}
      <p class="src">면세 한도는 ${out('https://www.customs.go.kr/kcs/cm/cntnts/cntntsView.do?cntntsId=829&mi=2842', '관세청 기준')}이에요. 술은 700ml 병으로 계산하고, 여기 담지 않은 해외 구매도 한도에 들어가요.</p>
    </div></div>
  </div>
</dialog>
<dialog id="dlg" aria-label="직원에게 보여주는 화면">
  <div class="show">
    <div class="top2"><span id="count"></span><button id="close">닫기</button></div>
    <div class="ask">
      <p class="hello" lang="ja">すみません、この商品はありますか？</p>
      <p class="name" lang="ja" id="name"></p>
      <p class="alt" lang="ja">なければ、似ている商品を教えてください。</p>
      <p class="mean" id="mean"></p>
    </div>
    <div class="nav"><button id="prev">이전</button><button id="drop">빼기</button><button id="next">다음</button></div>
  </div>
</dialog>
<dialog id="scan" aria-label="바코드 비추기">
  <div class="show">
    <div class="top2"><span>바코드 비추기</span><button id="scanclose">닫기</button></div>
    <div id="scanlook">
      <div class="cam" id="camwrap"><video id="cam" playsinline muted></video><i aria-hidden="true"></i></div>
      <p class="say" id="scansay" role="status"></p>
      <form id="scanform"><label for="scannum">바코드 아래 숫자</label><div><input id="scannum" inputmode="numeric" autocomplete="off" maxlength="20" placeholder="4902777139746"><button>확인</button></div></form>
      <label class="photo">바코드 사진 올리기<input type="file" id="scanfile" accept="image/*"></label>
      <p class="say" id="scanbad" role="status"></p>
      <p class="tries">제품이 없으면 예시로 해 보세요<span>${DEMO.map(d => `<button class="try" type="button" data-code="${d.code}">${d.name}</button>`).join('')}</span></p>
      <p class="tries">영상과 사진은 이 기기 안에서만 읽고 보내지 않아요.</p>
    </div>
    <div id="scanout" hidden><div class="paper-wrap"><div class="paper">
      <p class="kv"><span>바코드</span><span id="scancode"></span></p><hr>
      <div class="sign"><h2 id="scantitle" tabindex="-1"></h2>${stamp('', '', 'scanmark')}</div><hr>
      <div id="scanlines" role="status"></div>
      <p class="src">앞자리는 번호를 등록한 나라이고, 만든 나라는 다를 수 있어요. 만든 나라는 포장의 ‘원산지(<span lang="ja">原産国</span>)’를 보세요. ${out('https://support.gs1.org/support/solutions/articles/43000734188-does-the-gs1-prefix-first-3-or-4-digits-of-the-ean-13-barcode-number-show-the-country-of-origin-', 'GS1 안내')}</p>
    </div></div><p class="say" id="tally" role="status"></p><div id="scanacts"></div></div>
  </div>
</dialog>
<script type="application/json" id="codes">${JSON.stringify(codes).replace(/</g, '\\u003c')}</script>
<script type="application/json" id="ranks">${JSON.stringify(Object.fromEntries(topics.flatMap(t => t.items.map(p => [p.ja, { id: t.id, rank: p.korea?.rank ?? null }])))).replace(/</g, '\\u003c')}</script>
<script src="${root}app.js" onerror="const b=document.getElementById('open');b.textContent='담기를 못 불러왔어요. 새로고침';b.disabled=false;b.onclick=()=>location.reload()"></script>
<script src="${root}scan.js"></script>
</body>
</html>
`;
}

writeFileSync('index.html', page());
for (const t of topics) {
  mkdirSync(`q/${t.id}`, { recursive: true });
  writeFileSync(`q/${t.id}/index.html`, page(t));
}
const urls = ['', ...topics.map(t => `q/${t.id}/`)];
writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}
</urlset>
`);
console.log(`화면 ${urls.length}개를 만들었습니다.`);
