// 느릴 때, 비었을 때, 오류가 났을 때 화면에 나오는 말을 한곳에 모았습니다.
// scripts/build.mjs가 첫 HTML에 넣어 두고, app.js가 그때그때 맞는 것을 보여 줍니다.
export const day = w => { const [, m, d] = w.split('-').map(Number); return `${m}월 ${d}일`; };

// ---- 새 측정이 나왔는지 확인할 때. 출처 바로 아래에 한 줄로 나옵니다. status.json은 scripts/fetch.mjs가 GenRank.com API를 부를 때마다 적습니다.
export const CHECK = {
  ok: s => `${day(s.checked)}에 확인한 가장 새 측정이에요.`,
  fresh: () => '새 측정이 나왔어요.',
  slow: s => `응답이 느려요. 그동안 ${day(s.koWeek)} 주 결과를 보여 드려요.`,
  fail: s => `새 측정이 나왔는지 확인하지 못했어요. 저장해 둔 ${day(s.koWeek)} 주 결과예요.`,
  error: s => `${day(s.checked)}에 GenRank.com API가 ${s.error === 'slow' ? '답을 안 해서' : s.error === 'empty' ? '빈 결과를 보내서' : s.error > 0 ? `오류(${s.error})를 내서` : '연결되지 않아서'} 새 측정을 못 받았어요. ${day(s.koWeek)} 주 결과를 보여 드려요.`,
  empty: s => `이번 측정은 ${s.empty?.length ? s.empty.join(', ') : '일부 질문'}의 결과가 비어 있어요. 다른 것을 골라 보세요.`,
  old: s => `${day(s.checked)} 뒤로 새 측정을 확인하지 못했어요. ${day(s.koWeek)} 주 결과를 보여 드려요.`,
};
export const AGAIN = { fresh: '새로고침', slow: '다시 확인', fail: '다시 확인', error: '다시 확인' };

// ---- 제품 목록과 목소리를 받을 때. 화면 맨 위에 떠서 나오고, 못 받았으면 '다시 받기' 단추가 붙습니다.
export const LOAD = {
  slow: '응답이 느려요. 조금만 기다려 주세요.',
  list: '제품 목록을 못 받았어요. 인터넷을 확인해 주세요.',
  voice: '목소리를 못 받았어요. 인터넷을 확인해 주세요.',
  mute: '목소리를 못 받아서 자막만 보여 드렸어요.',
  offline: '인터넷이 끊겼어요. 이미 받은 목소리와 담은 것은 그대로 쓸 수 있어요.',
  store: '이 브라우저에는 담은 것이 저장되지 않아요. 창을 닫기 전에 다 보세요.',
};

// ---- 결과가 비었을 때
export const EMPTY = {
  topic: '이번 측정에는 추천 결과가 없어요. 다른 것을 골라 보세요.',
  thing: '이번 측정에서는 추천에 나오지 않았어요.',
  moves: '이번 주에는 한국판에서 자리를 옮긴 것이 없어요.',
};

// ---- 환율을 받을 때. 담은 것 창에 나옵니다.
export const RATE = {
  slow: d => `오늘 환율을 받는 중이에요. 그동안 ${d} 환율로 계산해요.`,
  fail: d => `오늘 환율을 못 받았어요. ${d} 환율로 계산했어요.`,
};
