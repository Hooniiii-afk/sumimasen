// data.json으로 화면(index.html, q/상황/index.html)과 sitemap.xml을 만듭니다.
// 실행: node scripts/build.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://hooniiii-afk.github.io/sumimasen/';
const { week, topics } = JSON.parse(readFileSync('data.json', 'utf8'));
const [y, m, d] = week.split('-').map(Number);
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const groups = [...new Set(topics.map(t => t.group))];

const pick = (p, i, total) => `
    <li>
      <span class="rank">${i + 1}</span>
      <div>
        ${p.ko ? `<span class="ko">${esc(p.ko)}</span><span class="ja" lang="ja">${esc(p.ja)}</span>` : `<span class="ko" lang="ja">${esc(p.ja)}</span>`}
        <span class="by">AI ${total}곳 중 ${p.n}곳이 추천</span>${p.kr ? '\n        <span class="kr">한국 브랜드예요. 한국 가격과 비교해 보세요.</span>' : ''}
      </div>
      <button class="add" data-ja="${esc(p.ja)}"${p.ko ? ` data-ko="${esc(p.ko)}"` : ''} aria-label="${esc(p.ko ?? p.ja)} 담기" disabled>담기</button>
    </li>`;

function page(topic, home) {
  const root = home ? '' : '../../';
  const path = home ? '' : `q/${topic.id}/`;
  const link = (t, text, on) => `<a href="${root}q/${t.id}/"${on ? ' aria-current="true"' : ''}>${esc(text)}</a>`;
  const names = topic.items.slice(0, 3).map(p => p.ko ?? p.ja).join(', ');
  const title = home ? '스미마셍 | 일본에서 뭘 살지, 현지 AI 추천으로 담기' : `일본에서 살 ${topic.label} 추천 | 스미마셍`;
  const about = home
    ? '화장품, 선물, 간식, 필기구까지. 일본어로 물었을 때 AI들이 추천한 제품을 담고, 매장 직원에게 일본어로 보여주세요.'
    : `일본어로 물었을 때 AI들이 추천한 ${topic.label}${names && `: ${names} 등`}. 담아서 매장 직원에게 일본어로 보여주세요.`;
  const image = `${SITE}og/${home ? 'home' : topic.id}.png`;
  const [heroTag, titleTag] = home ? ['h1', 'h2'] : ['p', 'h1'];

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
<meta property="og:site_name" content="스미마셍">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${root}style.css">
</head>
<body data-week="${esc(week)}">
<main>
  <${heroTag} class="hero">일본에선 뭘 사지?<br><mark>현지 AI 추천</mark>으로 담기</${heroTag}>
  <p class="lead">담은 제품은 매장 직원에게 일본어로 보여줄 수 있어요.</p>
  <nav class="tabs" aria-label="종류">
    ${groups.map(g => link(topics.find(t => t.group === g), g, g === topic.group)).join('\n    ')}
  </nav>
  <nav class="needs" aria-label="찾는 것">
    ${topics.filter(t => t.group === topic.group).map(t => link(t, t.label, t === topic)).join('\n    ')}
  </nav>
  <${titleTag} class="title">일본 AI가 추천한 ${esc(topic.label)}</${titleTag}>
  <p class="src">출처: <a href="https://www.genrank.com/ja-jp/q/${esc(topic.slug)}" target="_blank" rel="noopener">GenRank.com</a>, ${y}년 ${m}월 ${d}일 주 측정</p>${topic.tip ? `\n  <p class="tip">${esc(topic.tip)}</p>` : ''}
  <p class="notice" id="notice" role="status" hidden></p>
  <noscript><p class="notice">자바스크립트를 켜면 제품을 담아 직원에게 보여줄 수 있어요.</p><style>.add,.bar{display:none}</style></noscript>
  ${topic.items.length ? `<ol class="picks">${topic.items.map((p, i) => pick(p, i, topic.total)).join('')}
  </ol>` : '<p class="notice">이번 측정에는 추천 결과가 없어요. 다른 상황을 골라 보세요.</p>'}
</main>
<footer>
  <p>일본어로 질문했을 때 여러 AI가 함께 추천한 순서예요. 데이터는 <a href="https://www.genrank.com/ja-jp" target="_blank" rel="noopener">GenRank.com 일본판</a>에서 가져와요.</p>
</footer>
<div class="bar"><button id="open" disabled>담기 기능을 불러오는 중이에요</button></div>
<dialog id="dlg" aria-label="직원에게 보여주는 화면">
  <div class="show">
    <div class="top"><span id="count"></span><button id="close">닫기</button></div>
    <div class="ask">
      <p class="hello" lang="ja">すみません、この商品はありますか？</p>
      <p class="name" lang="ja" id="name"></p>
      <p class="alt" lang="ja">なければ、似ている商品を教えてください。</p>
      <p class="mean" id="mean"></p>
    </div>
    <div class="nav"><button id="prev">이전</button><button id="drop">빼기</button><button id="next">다음</button></div>
  </div>
</dialog>
<script src="${root}app.js" onerror="const b=document.getElementById('open');b.textContent='담기를 못 불러왔어요. 새로고침';b.disabled=false;b.onclick=()=>location.reload()"></script>
</body>
</html>
`;
}

writeFileSync('index.html', page(topics[0], true));
for (const t of topics) {
  mkdirSync(`q/${t.id}`, { recursive: true });
  writeFileSync(`q/${t.id}/index.html`, page(t, false));
}
const urls = ['', ...topics.map(t => `q/${t.id}/`)];
writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}
</urlset>
`);
console.log(`화면 ${urls.length}개를 만들었습니다.`);
