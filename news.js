// 물건이 GenRank.com의 숫자로 하는 말. 적어 둔 대사가 아니라 data.json의 숫자로 측정 때마다 새로 짓습니다.
// news(x)는 { say: 고향 말, mean: 한국말 번역, t: 소리 내어 읽을 글 }을 돌려줍니다.
import { lean } from './talk.js';

// ---- 숫자를 말로 읽기. 목소리가 숫자를 잘못 읽지 않게 글자로 풀어 줍니다.
const DIGIT = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'], UNIT = ['', '십', '백', '천'];
const sino = n => [...String(n)].map((d, i, l) => { const u = UNIT[l.length - 1 - i]; return +d ? (d === '1' && u ? '' : DIGIT[d]) + u : ''; }).join('');
const ONE = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'], TEN = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
const native = n => n > 99 ? sino(n) : n === 20 ? '스무' : TEN[Math.floor(n / 10)] + ONE[n % 10]; // 한 번, 서른두 번
const kanji = n => [...sino(n)].map(c => '一二三四五六七八九十百千'['일이삼사오육칠팔구십백천'.indexOf(c)]).join('');
const WORDS = {
  en: ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
  fr: ['', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'],
  de: ['', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'],
};
const word = (lang, n) => WORDS[lang][n] ?? String(n);

// 한국 브랜드: 두 나라 AI가 화장품 답에서 이름을 말한 횟수
function called({ ja, ko, nja, nko }) {
  const r = lean({ ja, ko, nja, nko });
  const say = f => !ja ? `한국 AI는 저를 ${f(ko)} 말했는데, 일본 AI는 한 번도 안 말했어요.`
    : !ko ? `일본 AI는 저를 ${f(ja)} 말했는데, 한국 AI는 한 번도 안 말했어요.`
    : `한국 AI는 저를 ${f(ko)}, 일본 AI는 ${f(ja)} 말했어요.${ja + ko < 5 ? '' : r > 1.5 ? ' 비율로 보면 일본에서 더 자주 불려요.' : r < .67 ? ' 한국에서 더 자주 불려요.' : ' 비율로 보면 두 나라가 비슷해요.'}`; // 몇 번 안 나온 이름은 어디가 많다고 하지 않습니다
  return { say: say(n => `${n}번`), mean: '', t: say(n => `${native(n)} 번`).replaceAll('AI', '에이아이') };
}
// 나머지 물건: 일본 AI 몇 곳이 권했는지, 한국판 순위는 몇 위인지
function picked({ lang, n, of, rank, near }) {
  const k = rank && !near;
  const ko = f => `일본 AI ${f(of)} 곳 중 ${f(n)} 곳이 저를 권했어요.${k ? ` 한국 순위에서는 ${f === native ? sino(rank) : rank}위예요.` : ''}`;
  const mean = ko(String).replace(/(\d) 곳/g, '$1곳');
  const write = {
    ko: f => f ? ko(native).replaceAll('AI', '에이아이') : mean,
    ja: f => `日本のAI${f ? kanji(of) : of}社のうち${f ? kanji(n) : n}社が、私をすすめました。${k ? `韓国の順位では${f ? kanji(rank) : rank}位です。` : ''}`,
    en: f => `In Japan, ${f ? word('en', n) : n} out of ${f ? word('en', of) : of} AIs recommended me.${k ? ` In Korea, I rank number ${f ? word('en', rank) : rank}.` : ''}`,
    fr: f => `Au Japon, ${f || n === 1 ? word('fr', n) : n} IA sur ${f ? word('fr', of) : of} m'${n === 1 ? 'a' : 'ont'} recommandé.${k ? ` En Corée, je suis numéro ${f ? (rank === 1 ? 'un' : word('fr', rank)) : rank}.` : ''}`,
    de: f => `In Japan ${n === 1 ? 'hat' : 'haben'} mich ${n === 1 ? 'eine' : f ? word('de', n) : n} von ${f ? word('de', of) : of} KIs empfohlen.${k ? ` In Korea bin ich auf Platz ${f ? word('de', rank) : rank}.` : ''}`,
  }[lang];
  return { say: write(false), mean: lang === 'ko' ? '' : mean, t: write(true) };
}
export const news = x => !x.land ? null : x.fame && x.fame.ja + x.fame.ko ? called(x.fame) : x.picks ? picked(x) : null;
