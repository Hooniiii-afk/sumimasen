// 물건에 붙은 상표를 그립니다. 물건이 말하면 바코드 막대가 목소리의 파형이 됩니다.
// 화면을 미리 만드는 scripts/build.mjs와 브라우저가 같은 코드를 씁니다.
const n = x => Math.round(x * 10) / 10;

// ---- 바코드 막대 [자리, 너비]. 전체 너비는 95칸입니다.
const A = '0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011'.split(' ');
const C = A.map(l => [...l].map(x => 1 - x).join('')), B = C.map(r => [...r].reverse().join(''));
const ORDER = 'AAAAAA AABABB AABBAB AABBBA ABAABB ABBAAB ABBBAA ABABAB ABABBA ABBABA'.split(' ');
function ean(code) { // 13자리 상품 번호. 다른 휴대폰으로 비춰도 읽힙니다
  const left = [...code.slice(1, 7)].map((d, i) => (ORDER[code[0]][i] === 'A' ? A : B)[d]).join('');
  const bits = `101${left}01010${[...code.slice(7)].map(d => C[d]).join('')}101`;
  return [...bits.matchAll(/1+/g)].map(m => [m.index, m[0].length]);
}
function made(name) { // 번호를 모르는 물건의 막대. 규칙에 맞지 않아서 비춰도 읽히지 않습니다
  let s = 7, x = 0;
  const out = [], next = k => (s = (s * 9301 + 49297) % 233280) % k;
  for (const c of name) s = (s * 31 + c.charCodeAt(0)) % 233280;
  while (x < 92) { const w = 1 + next(4); out.push([x, Math.min(w, 95 - x)]); x += w + 1 + next(3); }
  return out;
}
export const spaced = c => !c ? '' : c.length === 13 ? `${c[0]} ${c.slice(1, 7)} ${c.slice(7)}` : c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c;
const real = x => [x.code, x.bar].find(c => /^\d{13}$/.test(c ?? '')); // 비춘 번호, 없으면 근거를 찾아 둔 번호
export const strips = x => real(x) ? ean(real(x)) : made(x.code ?? x.id ?? '');

// 막대마다 높이를 곱해 그립니다. high(가운데에서 떨어진 정도 0-1, 순서)가 1이면 원래 바코드입니다.
export function draw(bars, high) {
  const from = bars[0][0], half = (bars.at(-1)[0] + bars.at(-1)[2] - from) / 2;
  return bars.map(([x, y, w, h], i) => { const t = high ? h * high(Math.abs((x + w / 2 - from) / half - 1), i) : h; return `M${n(x)} ${n(y + (h - t) / 2)}h${n(w)}v${n(t)}h${n(-w)}z`; }).join('');
}
const uneven = i => .5 + .5 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1);
// 목소리의 세기 o가 가운데에서 바깥으로 퍼져 나갑니다. rest가 1이면 바코드, 0이면 파형입니다.
export const voice = (o, rest = 0) => (d, i) => rest + (1 - rest) * (.05 + 1.2 * o(d) * uneven(i) * (1 - .4 * d));
const pause = d => .3 + .7 * Math.abs(Math.sin(d * 6.3 + 1.2)); // 멈춘 그림에 쓰는 파형
export function bars(el) { // 그려 둔 막대를 다시 읽습니다
  if (!el.bars) { const { y, h } = el.dataset; el.bars = [...el.getAttribute('d').matchAll(/M([\d.-]+) [\d.-]+h([\d.]+)/g)].map(m => [+m[1], +y, +m[2], +h]); }
  return el.bars;
}

// ---- 상표에 적는 이름. 글자 너비를 어림해서 가장 크게 들어가는 크기와 줄을 고릅니다.
const em = c => c >= '\u2e80' ? 1 : /[A-ZÀ-Þ&@%]/.test(c) ? .72 : /[a-zß-ÿ0-9]/.test(c) ? .58 : .34;
const long = s => [...s].reduce((sum, c) => sum + em(c), 0);
function fold(text, max) {
  const rows = [''], last = () => rows.at(-1);
  for (const word of text.split(/(?<= )/)) {
    if (long((last() + word).trimEnd()) <= max) { rows[rows.length - 1] += word; continue; }
    if (last()) rows.push('');
    for (const c of word) {
      if (long(last() + c) > max && !/[ーッャュョァィゥェォ、。 ]/.test(c)) rows.push('');
      rows[rows.length - 1] += c;
    }
  }
  return rows.map(r => r.trim()).filter(Boolean);
}
function name(text, room, high, cap) {
  const words = text.split(' ');
  for (const whole of [true, false]) for (let size = cap; size > (whole ? cap * .5 : 9); size *= .95) {
    if (whole && words.some(w => long(w) > room / size)) continue; // 되도록 낱말 가운데에서 끊지 않습니다
    const rows = fold(text, room / size);
    if (rows.length * size * 1.18 <= high) return { rows, size };
  }
  return { rows: [text], size: 9 };
}

// 너비 w, 높이 h인 상표에 이름, 바코드, 번호를 놓습니다. round는 둥근 통의 반지름입니다.
export function layout(x, w, h, round) {
  const pad = Math.min(w, h) * .07, text = (x.ja || x.name || '').replace(/（[^）]*）|\([^)]*\)/g, '').trim();
  const { rows, size } = text ? name(text, w * .9, h * .38, Math.min(h * .17, w * .15)) : { rows: [], size: 0 };
  const code = real(x), digits = spaced(code), small = Math.min(w * .052, h * .085);
  const top = pad + rows.length * size * 1.18 + (rows.length ? h * .06 : 0), low = h - pad - (digits ? small * 1.5 : 0);
  const bend = u => round ? w / 2 + round * Math.sin((u - .5) * 2 * Math.asin(Math.min(.97, w / 2 / round))) : u * w; // 둥근 면에서는 가장자리 막대가 좁아 보입니다
  const at = k => bend(.11 + .78 * k / 95);
  return {
    texts: [...rows.map((t, i) => ({ t, x: w / 2, y: pad + size * (.9 + i * 1.18), size })), ...(digits ? [{ t: digits, x: w / 2, y: h - pad * .8, size: small, code: 1 }] : [])],
    bars: strips(x).map(([k, wide]) => [at(k), top, at(k + wide) - at(k), low - top]),
  };
}
export const ROUND = { jar: 500, mask: 500, row: 500, bottle: 363, tube: 290 };
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
// 그림 위에 얹는 상표. m은 img/labels.json의 행렬이고, talking이면 막대를 파형으로 그려 둡니다.
export function tag(x, m, round, talking) {
  const [a, b, c, d, e, f, w, h] = m, { texts, bars } = layout(x, w, h, round);
  return `<g class="tag" data-id="${esc(x.id ?? '')}" transform="matrix(${a} ${b} ${c} ${d} ${e} ${f})">${texts.map(t => `<text x="${n(t.x)}" y="${n(t.y)}" font-size="${n(t.size)}"${t.code ? ' class="num"' : ''}>${esc(t.t)}</text>`).join('')}<path class="bar" data-y="${n(bars[0][1])}" data-h="${n(bars[0][3])}" d="${draw(bars, talking && voice(pause))}"/></g>`;
}
// 화면에 크게 놓는 바코드
export function barcode(x, talking) {
  const list = strips(x).map(([k, w]) => [k, 0, w, 44]);
  return `<svg class="ean" viewBox="-8 -4 111 52" role="img" aria-label="바코드 ${real(x) ?? ''}"><path class="bar" data-y="0" data-h="44" d="${draw(list, talking && voice(pause))}"/></svg>`;
}

// 물건 그림. 불을 켠 사진 위에 불을 끈 장면을 똑같은 자리로 겹쳐 둡니다. WIDE는 그림(1600x900) 속 물건의 너비입니다.
export const WIDE = { jar: 680, mask: 680, bottle: 290, choco: 850, tube: 310, gummy: 500, cracker: 640, bread: 950, liner: 410, pen: 410, pencil: 410, nails: 390, lipstick: 660, tin: 1150, box: 780 };
export const size = kind => ({ shelf: [2000, 900], row: [512, 544] })[kind] ?? [1600, 900];
export function stage(kind, inner, root = '', small = false, hue = 0) {
  const [w, h] = size(kind), wh = `width="${w}" height="${h}" alt="" draggable="false"`, s = small ? '-s' : '';
  return `<div class="stage" data-kind="${kind}"${WIDE[kind] ? ` style="--z:${Math.min(1.85, 1300 / WIDE[kind]).toFixed(2)}${hue ? `;--h:${hue}deg` : ''}"` : ''}><img class="day" src="${root}img/${kind}${s}.webp" ${wh}${small ? ' loading="lazy"' : ''}>${small ? '' : `<img class="nit" data-src="${root}img/${kind}-n.webp" ${wh}>`}<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg></div>`;
}
