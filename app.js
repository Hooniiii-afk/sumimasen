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
  $('open').disabled = !cart.length;
  $('open').textContent = cart.length ? `직원에게 보여주기 (${cart.length}개)` : '제품을 담으면 일본어로 보여줄 수 있어요';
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

// 새 측정 결과를 못 가져와 오래된 순위가 남아 있으면 알립니다.
if (Date.now() - new Date(document.body.dataset.week) > 45 * 864e5) notice('측정한 지 45일이 넘은 결과예요. 지금 순위는 출처에서 확인해 주세요.');
load();
addEventListener('pageshow', e => { if (e.persisted) load(); }); // 뒤로 가기로 돌아왔을 때
