const $ = id => document.getElementById(id);
const KEY = 'sumimasen-cart';
let cart = [], at = 0;

function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = false;
}
function draw() {
  for (const b of document.querySelectorAll('.add')) {
    const on = cart.some(p => p.ja === b.dataset.ja);
    b.disabled = false;
    b.setAttribute('aria-pressed', on);
    b.textContent = on ? '담음' : '담기';
  }
  $('open').disabled = $('calc').disabled = !cart.length;
  document.querySelector('.bar').hidden = !cart.length;
  $('open').textContent = cart.length ? `직원에게 보여주기 (${cart.length}개)` : '담으면 가격을 비교할 수 있어요';
}
function load() {
  try { cart = JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { cart = []; }
  draw();
}
// 순위가 바뀌어도 담은 제품이 남도록 이름까지 저장합니다.
function save(next) {
  cart = next;
  try { localStorage.setItem(KEY, JSON.stringify(cart)); }
  catch { notice('이 브라우저에는 담은 목록이 저장되지 않아요. 다른 상황으로 넘어가기 전에 직원에게 보여주세요.'); }
  draw();
}
function drawCard() {
  const p = cart[at];
  $('name').textContent = p.ja;
  $('mean').textContent = `"실례합니다, 이 상품 있나요? 없으면 비슷한 상품을 알려주세요."${p.ko ? ` (${p.ko})` : ''}`;
  $('count').textContent = `${at + 1} / ${cart.length}`;
  $('prev').disabled = at === 0;
  $('next').disabled = at === cart.length - 1;
}

for (const b of document.querySelectorAll('.add')) b.onclick = () => {
  const p = { ...b.dataset };
  save(cart.some(x => x.ja === p.ja) ? cart.filter(x => x.ja !== p.ja) : [...cart, p]);
};
$('open').onclick = () => { at = 0; drawCard(); $('dlg').showModal(); };
$('close').onclick = () => $('dlg').close();
$('prev').onclick = () => { at--; drawCard(); };
$('next').onclick = () => { at++; drawCard(); };
$('drop').onclick = () => {
  save(cart.filter((_, i) => i !== at));
  if (!cart.length) return $('dlg').close();
  at = Math.min(at, cart.length - 1);
  drawCard();
};

// 가격 비교: 매장에서 본 엔화 가격을 원화로 바꾸고, 한국 가격과 면세 한도에 맞춰 봅니다.
let rate = JSON.parse(document.body.dataset.rate);
const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
const usd = n => '$' + Math.round(n).toLocaleString('en-US');
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

function verdict(p) {
  if (!p.yen) return ['매장에서 본 가격을 넣어 보세요.', ''];
  const here = p.yen * rate.krw;
  if (!p.won) return [`한국 돈으로 약 ${won(here)}이에요.`, ''];
  const gap = p.won - here;
  if (Math.abs(gap) < p.won * 0.03) return [`약 ${won(here)}, 한국과 거의 같아요.`, ''];
  return gap > 0 ? [`약 ${won(here)}, 일본이 ${won(gap)} 싸요. 사세요.`, 'buy'] : [`약 ${won(here)}, 한국이 ${won(-gap)} 싸요. 사지 마세요.`, 'skip'];
}
function drawTotal() {
  const priced = cart.filter(p => p.yen);
  const yen = list => list.reduce((s, p) => s + p.yen * (p.qty || 1), 0);
  const drinks = cart.filter(p => p.alcohol), bottles = drinks.reduce((s, p) => s + (p.qty || 1), 0);
  const goods = yen(priced.filter(p => !p.alcohol)) * rate.usd, liquor = yen(priced.filter(p => p.alcohol)) * rate.usd;
  const rows = [[`합계 ${yen(priced).toLocaleString('ko-KR')}엔, 약 ${won(yen(priced) * rate.krw)}`, 'big']];
  rows.push(goods > 800 ? [`면세 한도 800달러를 ${usd(goods - 800)} 넘었어요. 세관에 신고해야 해요.`, 'skip'] : [`면세 한도 800달러까지 ${usd(800 - goods)} 남았어요.`, '']);
  if (bottles) rows.push(bottles * 0.7 > 2 || liquor > 400
    ? [`술 ${bottles}병(${usd(liquor)})은 면세 한도인 2L, 400달러를 넘어요. 세관에 신고해야 해요.`, 'skip']
    : [`술은 ${bottles}병, ${usd(liquor)}예요. 2L, 400달러까지 면세예요.`, '']);
  // 두 가격을 다 넣은 제품만 더해서 어디가 싼지 도장을 찍습니다.
  const pairs = cart.filter(p => p.yen && p.won);
  const korea = pairs.reduce((s, p) => s + p.won * (p.qty || 1), 0), gap = korea - yen(pairs) * rate.krw;
  const text = Math.abs(gap) < korea * 0.03 || !pairs.length ? '' : gap > 0 ? '일본이' : '한국이', old = $('mark').dataset.is;
  const mark = $('mark'), [top, big] = mark.querySelectorAll('text');
  if (old !== text) {
    mark.dataset.is = top.textContent = text;
    big.textContent = text && '싸요';
    mark.setAttribute('aria-label', text ? `${text} 싸요` : '');
    mark.classList.remove('hit'); void mark.getBoundingClientRect();
    if (text) mark.classList.add('hit');
  }
  mark.toggleAttribute('hidden', !text);
  $('total').replaceChildren(...rows.map(([text, cls]) => el('p', { textContent: text, className: cls })));
}
function drawSum() {
  $('ratenote').textContent = `100엔 = ${won(rate.krw * 100)} (${rate.date} 환율). 카드 수수료는 빠져 있어요.`;
  $('lines').replaceChildren(...cart.map(p => {
    const out = el('p', {});
    const show = () => { const [text, cls] = verdict(p); out.textContent = text; out.className = 'verdict ' + cls; };
    const field = (key, label, max) => {
      const input = el('input', { type: 'number', inputMode: 'numeric', min: key === 'qty' ? 1 : 0, max, value: p[key] ?? (key === 'qty' ? 1 : '') });
      input.oninput = () => { p[key] = Math.min(max, Math.max(0, Math.floor(+input.value || 0))); save(cart); show(); drawTotal(); };
      return el('label', {}, label, input);
    };
    show();
    return el('li', {}, el('b', { textContent: p.ko ?? p.ja }),
      el('div', { className: 'fields' }, field('yen', '일본 가격(엔)', 9999999), field('won', '한국 가격(원)', 99999999), field('qty', '개수', 99)), out);
  }));
  drawTotal();
}
$('calc').onclick = () => { drawSum(); $('sum').showModal(); };
$('sumclose').onclick = () => $('sum').close();
fetch('https://api.frankfurter.dev/v1/latest?base=JPY&symbols=KRW,USD').then(r => r.json()).then(r => {
  if (!(r.rates.KRW > 0 && r.rates.USD > 0)) return;
  rate = { date: r.date, krw: r.rates.KRW, usd: r.rates.USD };
  if ($('sum').open) { $('sum').close(); $('calc').click(); }
}).catch(() => {}); // 못 받으면 화면을 만들 때 저장한 환율을 씁니다

// 새 측정 결과를 못 가져와 오래된 순위가 남아 있으면 알립니다.
if (Date.now() - new Date(document.body.dataset.week) > 45 * 864e5) notice('측정한 지 45일이 넘은 결과예요. 지금 순위는 출처에서 확인해 주세요.');
load();
addEventListener('pageshow', e => { if (e.persisted) load(); }); // 뒤로 가기로 돌아왔을 때
