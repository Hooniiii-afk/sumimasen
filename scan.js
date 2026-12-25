// 바코드를 비추면 어느 나라에 등록된 번호인지, GenRank 순위에 나온 제품인지 알려줍니다. 영상과 사진은 휴대폰 밖으로 보내지 않습니다.
(() => {
  const root = new URL('.', document.currentScript.src), codes = JSON.parse($('codes').textContent);
  // GS1이 나라마다 나눠 준 앞 세 자리. 여기 없는 번호는 나라를 말하지 않습니다.
  const LANDS = [[1, 19, '미국'], [30, 39, '미국'], [60, 139, '미국'], [300, 379, '프랑스'], [400, 440, '독일'], [450, 459, '일본'], [460, 469, '러시아'], [471, 471, '대만'], [480, 480, '필리핀'], [489, 489, '홍콩'], [490, 499, '일본'], [500, 509, '영국'], [520, 521, '그리스'], [539, 539, '아일랜드'], [540, 549, '벨기에'], [560, 560, '포르투갈'], [570, 579, '덴마크'], [590, 590, '폴란드'], [599, 599, '헝가리'], [640, 649, '핀란드'], [680, 681, '중국'], [690, 699, '중국'], [700, 709, '노르웨이'], [729, 729, '이스라엘'], [730, 739, '스웨덴'], [750, 750, '멕시코'], [754, 755, '캐나다'], [760, 769, '스위스'], [789, 790, '브라질'], [800, 839, '이탈리아'], [840, 849, '스페인'], [859, 859, '체코'], [868, 869, '튀르키예'], [870, 879, '네덜란드'], [880, 881, '한국'], [885, 885, '태국'], [888, 888, '싱가포르'], [890, 890, '인도'], [893, 893, '베트남'], [899, 899, '인도네시아'], [900, 919, '오스트리아'], [930, 939, '호주'], [940, 949, '뉴질랜드'], [955, 955, '말레이시아']];
  const valid = c => /^(\d{8}|\d{12,13})$/.test(c) && [...c].reverse().reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
  const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', textContent: text });
  // 직접 비춘 제품을 이 휴대폰에만 적어 둡니다.
  const SEEN = 'sumimasen-seen';
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN)) ?? []; } catch { /* 저장이 막힌 브라우저 */ }
  const tally = () => `지금까지 비춘 ${seen.length}개 중 ${seen.filter(x => x.from !== '일본').length}개는 일본 거 아니에요`;
  function drawSeen() {
    if (!$('seen')) return;
    $('seen').hidden = !seen.length;
    $('seentitle').textContent = tally();
    $('seenlist').replaceChildren(...seen.slice(0, 5).map(x => el('li', {}, el('button', { textContent: x.name, onclick: () => { $('scan').showModal(); show(x.code); } }), el('span', { textContent: `${x.from} 브랜드` }))));
  }
  const say = text => { $('scansay').textContent = text; };

  function read(raw) {
    const code = raw.length === 12 ? '0' + raw : raw, head = +code.slice(0, 3);
    const hit = code.length === 13 && codes.filter(c => code.startsWith(c.code)).sort((a, b) => b.code.length - a.code.length)[0] || null;
    const land = LANDS.find(([a, b]) => head >= a && head <= b)?.[2];
    // 가게 안에서만 쓰는 번호와 책 번호는 나라와 관계가 없습니다.
    const own = code.length === 13 && (head >= 20 && head <= 29 || head >= 40 && head <= 49 || head >= 200 && head <= 299), book = head >= 977 && head <= 979;
    return { code, hit, land: own || book ? undefined : land, own, book, exact: hit?.code.length === 13 };
  }

  function show(raw, mine) {
    stop();
    const { code, hit, land, own, book, exact } = read(raw), from = hit?.country;
    const [top, big, title] = from && from !== '일본' ? ['일본 거', '아니에요', `${from} 브랜드예요`]
      : from ? ['일본 거', '맞아요', '일본 브랜드예요']
      : land === '일본' ? ['일본에', '등록', '일본에 등록된 번호예요']
      : land ? ['일본 등록', '아니에요', `${land}에 등록된 번호예요`]
      : ['나라는', '몰라요', own ? '가게에서 따로 붙인 번호예요' : book ? '책이나 잡지 번호예요' : '나라를 모르는 번호예요'];
    const mark = $('scanmark'), [a, b] = mark.querySelectorAll('text');
    a.textContent = top; b.textContent = big;
    b.setAttribute('font-size', big.length > 3 ? 20 : 27);
    mark.setAttribute('aria-label', `${top} ${big}`);
    mark.classList.toggle('yes', from === '일본');
    $('scantitle').textContent = title;
    const items = hit?.items ?? [], one = exact && items[0];
    const lines = [];
    if (hit) lines.push(el('p', {}, el('b', { textContent: one ? one.ko : `${hit.maker} 제품이에요` }), hit.mixed ? ` ${hit.maker}는 외국 술도 일본에 들여와요. 병에 적힌 원산지를 보세요.` : ''));
    else if (land === '일본') lines.push(el('p', { textContent: '외국 브랜드도 일본 지사가 등록하면 이 번호를 써요. 브랜드 이름도 함께 보세요.' }));
    if (hit) lines.push(el('p', { className: 'src' }, link(hit.src, '번호 근거'), ...(hit.from ? [', ', link(hit.from, '브랜드 나라 근거')] : [])));
    if (items.length) {
      lines.push(el('p', { className: 'seen', textContent: one ? 'GenRank.com에서 찾은 순위' : `GenRank.com 일본판에 나온 ${hit.maker} 제품` }));
      lines.push(el('ul', { className: 'hits' }, ...items.map(p => el('li', {},
        ...(one ? [] : [el('b', { textContent: p.ko })]),
        link(p.jaUrl, `일본 AI ${p.total}곳 중 ${p.n}곳이 추천`),
        p.hush ? el('span', { className: 'hush', textContent: p.hush }) : '',
        p.koUrl ? link(p.koUrl, p.rank ? `한국판 ${p.rank}위${p.near ? '에 같은 브랜드' : ''}` : '한국판 순위에 없음') : ''))));
    } else if (!own && !book) lines.push(el('p', { textContent: '아직 GenRank.com 추천 제품과 이어지지 않은 번호예요. 한국 가격은 번호로 찾아볼 수 있어요.' }));
    const acts = [];
    if (one) acts.push(el('button', { className: 'main', textContent: '담고 가격 비교', onclick: () => {
      if (!cart.some(p => p.ja === one.ja)) save([...cart, { ja: one.ja, ko: one.ko, rank: one.rank, week: koWeek, ...(one.alcohol && { alcohol: '1' }) }]);
      $('scan').close(); $('calc').click();
    } }));
    if (!own) acts.push(link(`https://search.naver.com/search.naver?query=${encodeURIComponent(one ? one.ko + ' 가격' : code)}`, '한국 가격 찾아보기'));
    if (hit) acts.push(el('button', { textContent: '친구에게 보내기', onclick: async e => {
      const b = e.currentTarget, url = `${root.href}?b=${code}`, text = `${one ? one.ko : hit.maker}, ${title}`;
      try {
        if (navigator.share) return await navigator.share({ text, url });
        await navigator.clipboard.writeText(`${text} ${url}`);
        b.textContent = '주소를 복사했어요';
      } catch (err) { if (err.name !== 'AbortError') b.textContent = '보내지 못했어요'; }
    } }));
    acts.push(el('button', { textContent: '다른 바코드', onclick: start }));
    if (mine && from) {
      seen = [{ code, name: one ? one.ko : `${hit.maker} 제품`, from }, ...seen.filter(x => x.code !== code)].slice(0, 50);
      try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* 이번 화면에서만 셉니다 */ }
      drawSeen();
    }
    $('tally').textContent = mine && from && seen.length > 1 ? tally() : '';
    $('scancode').textContent = code;
    $('scanlines').replaceChildren(...lines);
    $('scanacts').replaceChildren(...acts);
    $('scanlook').hidden = true; $('scanout').hidden = false;
    $('scan').scrollTop = 0;
    mark.classList.remove('hit'); void mark.getBoundingClientRect(); mark.classList.add('hit');
    $('scantitle').focus();
    navigator.vibrate?.(60);
  }

  // 휴대폰에 바코드 기능이 있으면 그것을 쓰고, 없으면(아이폰 등) 같은 주소에 둔 판독기를 받습니다.
  let reader;
  const FORMATS = { formats: ['ean_13', 'ean_8', 'upc_a'] };
  async function ours() {
    if (!window.BarcodeDetectionAPI) await new Promise((ok, no) => {
      const s = el('script', { src: new URL('vendor/barcode-detector.js', root).href, onload: ok, onerror: () => { s.remove(); no(); } });
      document.head.append(s);
    });
    BarcodeDetectionAPI.prepareZXingModule({ overrides: { locateFile: f => new URL('vendor/' + f, root).href } });
    const d = new BarcodeDetectionAPI.BarcodeDetector(FORMATS);
    await d.detect(new ImageData(8, 8)); // 여기서 판독기까지 다 받아 둡니다
    return d;
  }
  async function getReader() {
    const native = async () => (await window.BarcodeDetector?.getSupportedFormats?.())?.includes('ean_13') ? new BarcodeDetector(FORMATS) : null;
    return reader ??= await native().catch(() => null) ?? await ours();
  }
  async function find(image) {
    const d = await getReader();
    let found;
    try { found = await d.detect(image); } catch { reader = await ours(); found = await reader.detect(image); }
    return found.map(x => x.rawValue).find(valid);
  }

  let stream, turn = 0;
  function stop() {
    turn++;
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    $('cam').srcObject = null;
  }
  async function start() {
    stop();
    const mine = turn, live = () => mine === turn;
    $('scanout').hidden = true; $('scanlook').hidden = false; $('camwrap').hidden = false;
    $('scan').scrollTop = 0;
    $('scannum').value = ''; $('scanbad').textContent = '';
    say('카메라를 켜는 중이에요.');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (!live()) return s.getTracks().forEach(t => t.stop());
      stream = s; $('cam').srcObject = s;
      await $('cam').play();
    } catch (e) {
      if (!live()) return;
      $('camwrap').hidden = true;
      return say(e.name === 'NotAllowedError' ? '카메라가 허용되지 않았어요. 바코드 사진을 올리거나 숫자를 적어 주세요.'
        : e.name === 'NotReadableError' ? '다른 앱이 카메라를 쓰고 있어요. 바코드 사진을 올리거나 숫자를 적어 주세요.'
        : '카메라를 쓸 수 없어요. 바코드 사진을 올리거나 숫자를 적어 주세요.');
    }
    say('판독기를 받는 중이에요. 처음 한 번만 걸려요.');
    try { await getReader(); } catch { if (live()) say('판독기를 못 받았어요. 인터넷을 확인하거나 바코드 아래 숫자를 적어 주세요.'); return; }
    if (!live()) return;
    say('바코드를 네모 안에 맞춰 주세요.');
    let last, since = Date.now();
    while (live()) {
      const code = await find($('cam')).catch(() => null);
      if (!live()) return;
      if (code && code === last) return show(code, true); // 두 번 이어서 같게 읽혀야 믿습니다
      if (code) last = code;
      if (since && Date.now() - since > 9000) { since = 0; say('아직 못 읽었어요. 밝은 곳에서 조금 떨어져 비추거나, 아래에 숫자를 적어 주세요.'); }
      await new Promise(r => setTimeout(r, 140));
    }
  }

  for (const b of document.querySelectorAll('.scanopen')) { b.disabled = false; b.onclick = () => { $('scan').showModal(); start(); }; }
  $('scanclose').onclick = () => $('scan').close();
  $('scan').addEventListener('close', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && stream) { stop(); $('camwrap').hidden = true; say('카메라를 껐어요. 다시 비추려면 닫았다가 열어 주세요.'); }
  });
  $('scanform').onsubmit = e => {
    e.preventDefault();
    const code = $('scannum').value.replace(/\D/g, '');
    if (valid(code)) return show(code, true);
    $('scanbad').textContent = /^(\d{8}|\d{12,13})$/.test(code) ? '없는 번호예요. 숫자를 다시 확인해 주세요.' : '바코드 아래 숫자 8자리나 13자리를 모두 적어 주세요.';
  };
  $('scanfile').onchange = async e => {
    const file = e.target.files[0], mine = turn;
    e.target.value = '';
    if (!file) return;
    $('scanbad').textContent = '사진에서 바코드를 찾는 중이에요.';
    try {
      const pic = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(pic.width, pic.height));
      const c = el('canvas', { width: Math.round(pic.width * k), height: Math.round(pic.height * k) }), g = c.getContext('2d');
      let code;
      for (const turn of [0, 30, -30]) { // 많이 기울어진 사진은 돌려서 다시 읽습니다
        g.setTransform(1, 0, 0, 1, c.width / 2, c.height / 2);
        g.rotate(turn * Math.PI / 180);
        g.drawImage(pic, -c.width / 2, -c.height / 2, c.width, c.height);
        if (code = await find(g.getImageData(0, 0, c.width, c.height))) break;
      }
      if (mine !== turn) return;
      if (code) return show(code, true);
      $('scanbad').textContent = '사진에서 바코드를 못 찾았어요. 더 가까이서 찍거나 숫자를 적어 주세요.';
    } catch { $('scanbad').textContent = '이 사진은 열 수 없어요. 다른 사진을 고르거나 숫자를 적어 주세요.'; }
  };
  for (const b of document.querySelectorAll('.try')) b.onclick = () => show(b.dataset.code);

  // 첫 화면 견본: 누르면 그 제품이 새로 찍혀 나옵니다.
  for (const b of document.querySelectorAll('[data-demo]')) b.onclick = () => {
    for (const x of document.querySelectorAll('[data-demo]')) x.setAttribute('aria-pressed', x === b);
    for (const d of document.querySelectorAll('.demo')) d.hidden = d.id !== 'demo' + b.dataset.demo;
    const d = $('demo' + b.dataset.demo);
    d.classList.remove('again'); void d.offsetWidth; d.classList.add('again');
  };
  drawSeen();
  // 친구가 보낸 주소(?b=번호)로 열면 그 결과부터 보여줍니다.
  const sent = new URLSearchParams(location.search).get('b');
  if (sent && valid(sent)) { $('scan').showModal(); show(sent); }
})();
