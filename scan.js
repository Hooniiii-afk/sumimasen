// 카메라, 사진, 숫자에서 바코드 번호를 읽습니다. 영상과 사진은 기기 밖으로 보내지 않습니다.
const $ = id => document.getElementById(id);
const valid = c => /^(\d{8}|\d{12,13})$/.test(c) && [...c].reverse().reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10 === 0;

// 바코드의 가운데, 너비, 기울기. 거꾸로 든 바코드도 바로 세웁니다.
function spot({ cornerPoints: p, boundingBox: b }) {
  let angle = p?.length === 4 ? Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) : 0;
  let wide = p?.length === 4 ? Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) : b.width;
  if (Math.abs(angle) > Math.PI / 2) angle -= Math.sign(angle) * Math.PI;
  if (wide < b.width * .5 && wide < b.height * .5) { wide = Math.max(b.width, b.height); angle = 0; }
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, wide, angle };
}

// 막대가 어디서 시작해 어디서 끝나는지, 종이와 잉크가 무슨 색인지 잽니다. 그래야 진짜 막대 위에 꼭 맞게 겹칠 수 있습니다.
const N = 200, small = Object.assign(document.createElement('canvas'), { width: N, height: N }), ink = small.getContext('2d', { willReadFrequently: true });
function measure(image, s) {
  const k = N / (s.wide * 1.12);
  ink.setTransform(1, 0, 0, 1, 0, 0); ink.fillStyle = '#fff'; ink.fillRect(0, 0, N, N);
  ink.translate(N / 2, N / 2); ink.rotate(-s.angle); ink.scale(k, k); ink.drawImage(image, -s.x, -s.y);
  const px = ink.getImageData(0, 0, N, N).data, from = 11, to = N - 11, n = to - from;
  const line = y => { // 한 줄의 밝기에서 평균을 뺀 값
    const r = new Float32Array(n);
    let sum = 0, v = 0;
    for (let i = 0; i < n; i++) { const p = 4 * (y * N + from + i); sum += r[i] = px[p] * .3 + px[p + 1] * .6 + px[p + 2] * .1; }
    for (let i = 0; i < n; i++) { r[i] -= sum / n; v += r[i] * r[i]; }
    return Object.assign(r, { v, mean: sum / n });
  };
  const like = (a, b) => { let best = 0; for (let d = -2; d <= 2; d++) { let c = 0; for (let i = 3; i < n - 3; i++) c += a[i] * b[i + d]; best = Math.max(best, c); } return best / Math.sqrt(a.v * b.v + 1); };
  const mid = line(N / 2), walk = dir => { let ref = mid; for (let i = 1; i < N / 2 - 1; i++) { const r = line(N / 2 + dir * i); if (r.v < mid.v * .3 || like(r, ref) < .6) return i - 1; if (i % 3 === 0) ref = r; } return N / 2 - 1; };
  const up = walk(-1), down = walk(1), off = (down - up) / 2 / k, high = (up + down) / k, sum = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let i = 0; i < n; i++) if (Math.abs(mid[i]) > Math.sqrt(mid.v / n) * .6) { const p = 4 * (N / 2 * N + from + i), t = sum[mid[i] > 0 ? 0 : 1]; t[0] += px[p]; t[1] += px[p + 1]; t[2] += px[p + 2]; t[3]++; }
  const rgb = t => t[3] ? `rgb(${t.slice(0, 3).map(v => Math.round(v / t[3])).join()})` : null, light = t => (t[0] * .3 + t[1] * .6 + t[2] * .1) / t[3], black = rgb(sum[1]);
  const side = x0 => { // 둥근 통은 왼쪽과 오른쪽의 밝기가 달라서, 막대 양옆의 빈 종이를 따로 잽니다
    const t = [0, 0, 0, 0];
    for (let y = N / 2 - (up >> 1); y <= N / 2 + (down >> 1); y++) for (let x = x0; x < x0 + 5; x++) { const p = 4 * (y * N + x); t[0] += px[p]; t[1] += px[p + 1]; t[2] += px[p + 2]; t[3]++; }
    return Math.abs(light(t) / light(sum[0]) - 1) < .3 ? rgb(t) : rgb(sum[0]);
  };
  const paper = sum[0][3] ? [side(1), side(N - 6)] : null;
  if (high < s.wide * .16) return { ...s, high: s.wide * .45, paper, ink: black };
  return { ...s, x: s.x - Math.sin(s.angle) * off, y: s.y + Math.cos(s.angle) * off, high, paper, ink: black };
}
// 영상에서 한 장을 떠 둡니다. 읽는 동안 물건이 움직여도 같은 장면에서 잽니다.
const still = document.createElement('canvas');
function grab(video) {
  if (!video.videoWidth) return null;
  if (still.width !== video.videoWidth || still.height !== video.videoHeight) Object.assign(still, { width: video.videoWidth, height: video.videoHeight });
  still.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0);
  return still;
}

export function scanner({ root, onread }) {
  const say = text => { $('scansay').textContent = text; }, bad = text => { $('scanbad').textContent = text; };
  // 휴대폰에 바코드 기능이 있으면 그것을 쓰고, 없으면(아이폰 등) 같은 주소에 둔 판독기를 받습니다.
  let reader;
  const FORMATS = { formats: ['ean_13', 'ean_8', 'upc_a'] };
  async function ours() {
    if (!window.BarcodeDetectionAPI) await new Promise((ok, no) => {
      const s = document.createElement('script');
      Object.assign(s, { src: new URL('vendor/barcode-detector.js', root).href, onload: ok, onerror: () => { s.remove(); no(new Error('판독기 없음')); } });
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
    const x = found.find(x => valid(x.rawValue));
    return x && { code: x.rawValue, ...spot(x) };
  }

  let stream, turn = 0;
  function stop() {
    turn++;
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    $('cam').srcObject = null;
  }
  // 사진과 숫자로 찾았을 때. still은 사진입니다.
  const found = (hit, pic) => { stop(); onread(hit.code, true, pic && { still: pic, spot: measure(pic, hit) }); };
  // 카메라로 찾으면 카메라를 끄지 않고 넘겨서, 화면 속 물건이 그대로 말하게 합니다.
  let handed = false;
  async function follow(video, moved) {
    const mine = ++turn;
    while (mine === turn && stream) {
      const pic = grab(video), hit = pic && await find(pic).catch(() => null);
      if (mine !== turn) return;
      if (hit) moved(measure(pic, hit));
      await new Promise(r => setTimeout(r, hit ? 16 : 120));
    }
  }
  async function start() {
    stop();
    const mine = turn, live = () => mine === turn;
    $('camwrap').hidden = false;
    $('scan').scrollTop = 0;
    $('scannum').value = ''; bad('');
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
    say('붉은 선에 바코드를 맞춰 주세요.');
    let last, since = Date.now();
    while (live()) {
      const pic = grab($('cam')), hit = pic && await find(pic).catch(() => null);
      if (!live()) return;
      if (hit && hit.code === last) { handed = true; turn++; return onread(hit.code, true, { stream, spot: measure(pic, hit), follow }); } // 두 번 이어서 같게 읽혀야 믿습니다
      if (hit) last = hit.code;
      if (since && Date.now() - since > 9000) { since = 0; say('아직 못 읽었어요. 밝은 곳에서 조금 떨어져 비추거나, 아래에 숫자를 적어 주세요.'); }
      await new Promise(r => setTimeout(r, 140));
    }
  }

  $('scan').addEventListener('close', () => { if (handed) handed = false; else stop(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && stream) { stop(); $('camwrap').hidden = true; say('카메라를 껐어요. 다시 비추려면 닫았다가 열어 주세요.'); }
  });
  $('scanform').onsubmit = e => {
    e.preventDefault();
    const code = $('scannum').value.replace(/\D/g, '');
    if (valid(code)) return found({ code });
    bad(/^(\d{8}|\d{12,13})$/.test(code) ? '없는 번호예요. 숫자를 다시 확인해 주세요.' : '바코드 아래 숫자 8자리나 13자리를 모두 적어 주세요.');
  };
  $('scanfile').onchange = async e => {
    const file = e.target.files[0], mine = turn;
    e.target.value = '';
    if (!file) return;
    bad('사진에서 바코드를 찾는 중이에요.');
    try {
      const pic = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(pic.width, pic.height));
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(pic.width * k), height: Math.round(pic.height * k) }), g = c.getContext('2d');
      let hit;
      for (const tilt of [0, 30, -30]) { // 많이 기울어진 사진은 돌려서 다시 읽습니다
        g.setTransform(1, 0, 0, 1, c.width / 2, c.height / 2);
        g.rotate(tilt * Math.PI / 180);
        g.drawImage(pic, -c.width / 2, -c.height / 2, c.width, c.height);
        if (hit = await find(g.getImageData(0, 0, c.width, c.height))) break;
      }
      if (mine !== turn) return;
      if (hit) return found(hit, c);
      bad('사진에서 바코드를 못 찾았어요. 더 가까이서 찍거나 숫자를 적어 주세요.');
    } catch { bad('이 사진은 열 수 없어요. 다른 사진을 고르거나 숫자를 적어 주세요.'); }
  };
  return { start, stop, valid, bad };
}
