// 글 설명을 본문에서 뽑는 한 곳 (2027-01-01)
// 쓰는 곳: prerender.mjs(검색 설명·공유 카드·JSON-LD·rss.xml·llms.txt) · import-blog.mjs(글 목록 카드 요약) · build-search.mjs(검색 자료의 글자) · check-seo.mjs(빌드 검사)
// 왜: 본문의 대괄호는 &#91; 로 저장되는데, 풀지 않은 채 한 번 더 바꿔서 21편 설명이 「&amp;#91;수드의 BM 해부…」로 나갔다.
//     인사말·연재 안내로 시작하는 설명도 많아 검색 결과만 보고는 무슨 글인지 알기 어려웠다.
// 원칙
//  ① 글자 표시(&#91; &quot; 등)는 여기서 한 번만 푼다. 다시 바꾸는 일은 넣는 쪽(esc·JSON.stringify)이 한 번만 한다
//  ② 인사말·사이트 주소·연재 안내·그림 설명·소제목·다른 글 링크는 건너뛰고 글의 첫 내용부터
//  ③ 본문에 있는 문장을 그대로 잇는다(고쳐 쓰지 않는다). 문장 끝에서 끊고, 안 되면 낱말 끝에서 끊어 「…」을 붙인다
// 새 인사말이 걸러지지 않으면 아래 「건너뛸 것」에 한 줄 더한다. 본문 화면은 바뀌지 않는다.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
// 한 번에 훑어서 바꾼다 — 종류별로 차례차례 바꾸면 「&amp;lt;」가 두 번 풀린다
export const decode = (s = '') => String(s).replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos|nbsp));/gi, (m, hex, dec, name) => {
  if (name) return NAMED[name.toLowerCase()];
  const code = hex ? parseInt(hex, 16) : Number(dec);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
});

// 본문 전체 글자 (검색 자료, 본문 길이 재기)
export const plain = (html = '') => decode(html
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// 문단 하나의 글자 — 굵게·링크 태그는 빈칸 없이 걷어야 「지원센터 입니다」처럼 벌어지지 않는다
const blockText = (html) => decode(html.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// ── 문장 나누기 ──
const CLOSE = '["\'”’」』)\\]】］]*';
const STOP = new RegExp(`(?:[.!?。…]+|[~^]+)${CLOSE}[~^!ㅎㅋㅠㅜ]*(?=\\s|$)`, 'g');
const ABBR = /(?:^|[\s(])(?:vs|no|inc|co|ltd|corp|dr|mr|ms|st|etc|e\.g|i\.e|vol|fig)$/i;
function sentences(text) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(STOP)) {
    const before = text.slice(from, m.index);
    const end = m.index + m[0].length;
    const rest = text.slice(end).trimStart();
    if (!before.trim()) continue;
    if (rest) {
      if (m[0][0] === '.' && (/\d$/.test(before) || ABBR.test(before))) continue;       // 2026. 9. 1. · 1. 제목 · vs.
      if (/^[~^]/.test(m[0]) && !/[가-힣.!?)]$/.test(before)) continue;                  // 10 ~ 20
      if (/^(?:이?라고|이?라는|이?라며|하고|하는)(?![가-힣])/.test(rest)) continue;         // "…합니다." 라고
    }
    out.push(text.slice(from, end).trim());
    from = end;
  }
  const tail = text.slice(from).trim();
  if (tail) out.push(tail);
  return out;
}
const DONE = new RegExp(`(?:[.!?。…~^]|(?:니다|니까|까요|[세어아여에예해네데지]요|죠|[이한된했었았였있없]다))${CLOSE}[~^!ㅎㅋㅠㅜ]*$`);
const CONTINUES = /(?:[가-힣](?:는|은|을|를|며|고|니)|,)$/;   // 줄을 바꿔 쓴 한 문장이 두 문단으로 나뉜 것

// ── 건너뛸 것 ──
const ME = '(?:수드|sood)\\s*[\'"’”」]?\\s*(?:\\(\\s*(?:수드|sood)\\s*\\))?\\s*[\'"’”」]?\\s*(?:입니다|이에요|예요|인사드립니다)|주인장입니다';
const SELF = new RegExp(ME, 'i');                                                         // …스타트업 경영 코치 수드(SOOD)입니다
const OPENERS = [
  /^(?:안녕하세요|안녕하십니까|안녕하신가요|반갑습니다)[\s,!?.~^]*/,
  new RegExp(`^[^.!?]{0,60}?(?:${ME})[\\s.,!~^]*`, 'i'),
  /^[[［【(]\s*수드의\s[^\]］】)]{1,30}?\d+\s*편\s*[\]］】)]\s*/,                            // [수드의 BM 해부 20편]
  /^[^.!?]{0,90}?연재(?:입니다|이에요|예요)[\s.!~^]*/,                                      // 한 회사의 돈 버는 구조를 하나씩 분석해보는 연재입니다.
  /^\(?\s*(?:https?:\/\/)?(?:www\.)?soodcoach\.com\/?\s*(?:\)[\s.,]*|$)/i,                // (soodcoach.com)
];
// 첫 내용이 나오기 전에만 건너뛰는 인사 (요일·계절·안부)
const DAY = '[월화수목금토일]요일';
const GREETING = [
  /^[^.!?]{0,45}(?:여러분|대표님들?|이웃님들?)[\s,!~^"”]*$/,
  new RegExp(`(?:좋은|즐거운|활기찬|행복한|상쾌한|설레는|힘찬|멋진)\\s*(?:${DAY}\\s*)?(?:아침|오후|저녁|하루|주말|연휴|명절|한\\s*주)\\s*(?:입니다|이네요|이에요|예요|이죠|되세요|보내|시작하|맞이|[~!.,^]|$)`),
  new RegExp(`(?:벌써|어느덧|드디어|그래도|다시)\\s*${DAY}|${DAY}\\s*(?:아침|오후|저녁)(?:입니다|이네요|이에요|예요)`),
  /(?:주말|연휴|명절|휴가|추석|설날?|크리스마스|한\s*주|하루)[^.!?]{0,14}(?:보내셨|보내고\s*계|보내세요|쉬셨|쉬고\s*계|시작하세요|되세요)/,
  /(?:하루|주말|한\s*주|연휴|명절|휴식|새해)[^.!?]{0,30}(?:보내시길|누리시길|되시길|맞이하시길)/,
  /새해\s*복|메리\s*크리스마스|(?:고생|수고)\s*(?:많으셨|하셨)/,
  /(?:날이|날씨가|기온이|바람이|미세먼지가|아침도|오늘도)[^.!?]{0,14}(?:춥|덥|떨어졌|심하|쌀쌀|포근)[^.!?]{0,6}[.!~^]*$/,
  /(?:건강|감기)[^.!?]{0,8}(?:유의|조심|챙기)[^.!?]{0,8}[.!~^]*$/,
];
// 어디에 있든 설명에는 넣지 않는 짧은 문장
const ASIDE = [
  /(?:끝|마지막)까지[^.!?]{0,20}(?:리뷰|정독|탐독|읽어|읽으|확인|함께)|^(?:리뷰|정독)\s*(?:해\s*)?(?:보세요|보시|하세요|하시)|^(?:지금\s*)?바로\s*확인해\s*보세요/,
  /도움이\s*(?:되길|되시길|되었으면|됐으면)/,
  /(?:다음과|아래와)\s*같(?:습니다|아요|다)[.:]*$|^이\s*(?:자료는|글은|포스트는)\s*(?:이런|다음)\s*분/,
  /^[^.!?]{1,20}이?란\?$/,                                                                 // 피지컬 AI란?
];
// 글 내용이 아니라 글이 어디서 왔는지 알리는 문장. 길어도(100자까지) 뺀다.
// 「이 글은」으로 시작해도 무엇을 다루는지 말하는 문장은 글 내용이므로 그대로 둔다 (224493529281 · 224202985728)
const ORIGIN = [
  /^이\s*(?:글은|포스트는)[^.!?]{0,20}브런치|(?:블로그|브런치)에도\s*(?:포스팅|올|싣)/,        // 이 글은 브런치에 먼저 포스팅하여 … 블로그에도 포스팅합니다.
  /^[^.!?]{0,15}경험을\s*(?:바탕|토대)으로\s*(?:작성|쓴|썼|정리)/,                          // 이 글은 실제 경험을 바탕으로 작성되었으며 …
];
const HEADING = /^[*\s]*(?:\d{1,2}(?:-\d{1,2})?[.)](?!\d)|[가-힣]\)|[A-Z][.)]\s|[ⅠⅡⅢⅣⅤⅥⅦ]+\s*[.)]?\s|\d{1,2}\s*단계\s*[:.]|제\s*\d+\s*장|(?:part|scene|step|prologue|epilogue)\b|제목\s*:|\(부제)/i;
const ITEM = /^(?:[-•·▪◦]\s+|[①-⑳]\s*)/;
const POINTER = /^[\s(]*(?:🔗|▶|►|👉|☞|➡|📚|※|https?:\/\/)/u;
const ORPHAN = /^(?:에서는?|에는?|를|을|의|로|으로|와|과|은|는)\s/;                          // 「지난 글」 링크 뒤에 이어진 문장의 뒷부분
const LINK_ONLY = /^<p>[^<\w가-힣]*<a\b[^>]*>[\s\S]*?<\/a>[^<\w가-힣]*<\/p>$/;
const isLink = (block) => LINK_ONLY.test(block) || POINTER.test(blockText(block));          // 다른 글·사이트로 보내는 줄

function trimOpening(s) {
  let t = s.trim();
  for (let before = ''; t !== before;) { before = t; for (const re of OPENERS) t = t.replace(re, ''); t = t.trim(); }
  return t;
}
const isGreeting = (s) => s.length <= 100 && GREETING.some((re) => re.test(s));
const isOrigin = (s) => s.length <= 100 && ORIGIN.some((re) => re.test(s));

// ── 빌드 검사(check-seo.mjs)와 테스트가 함께 쓰는 기준 ──
// 설명이 인사·자기소개·연재 안내·사이트 주소로 시작하는가. 아래 usable() 이 모든 문장에서 이것을 걷어내므로 describe() 결과는 늘 false
export const badStart = (s = '') => trimOpening(s) !== s.trim();
// 설명이 요일·날씨·명절 인사로 시작하는가. 글 전체가 새해 인사인 글도 있을 수 있어 알리기만 하고 배포는 막지 않는다
export const greets = (s = '') => isGreeting(sentences(s)[0] || '');
// 글 목록 카드 요약이 글 내용이 아닌 것으로 시작하는가 — 위 둘에 「이 글은 브런치에 먼저…」 같은 글 안내까지. describe() 가 첫머리에서 건너뛰는 것과 같다
export const offContent = (s = '') => badStart(s) || greets(s) || isOrigin(sentences(s)[0] || '');
// 사람이 읽는 글자에 글자 표시(&#91; &quot; 등)가 남았는가
export const hasEntity = (s = '') => /&(?:#|(?:amp|lt|gt|quot|apos|nbsp);)/i.test(s);

// 문장 하나를 설명에 쓸 수 있게 다듬는다. 쓸 수 없으면 ''
// opening = 아직 첫 내용이 안 나왔다 · loose = 쓸 문장이 모자란 글이라 안부 인사·짧은 안내까지 받아들인다
function usable(one, { opening = false, loose = false } = {}) {
  if (SELF.test(one) && one.length <= 90) return '';
  const s = trimOpening(one);
  if (hasEntity(s)) return '';                                                             // 글자 표시를 설명하는 글이면 진짜 본문 글자지만, 설명에서는 깨진 것으로 보인다
  if (loose) return s;
  if (s.length <= 60 && ASIDE.some((re) => re.test(s))) return '';
  if (isOrigin(s)) return '';
  return opening && isGreeting(s) ? '' : s;
}

// 본문에서 설명에 쓸 문장을 차례로 골라낸다.
// extra = 본문 문장이 모자랄 때만 쓰는 것(목록·번호 항목), section = 이 문장 앞에서 소제목·구분선을 지났다
function contentSentences(html) {
  const out = [];
  let hold = '';        // 다음 문단으로 이어지는 문장의 앞부분
  let section = false;
  let prompt = false;   // 네이버 「블로그씨」 질문(수드 글이 아님)
  const started = () => out.some((x) => !x.extra);
  const push = (one, extra = false) => {
    const s = usable(one, { opening: !started() });
    if (s) { out.push({ s, extra, section }); section = false; }
  };
  for (const block of html.split('\n')) {
    const tag = (block.match(/^<([a-z0-9]+)/) || [])[1];
    if (tag === 'figure') continue;                                                        // 그림과 그림 설명
    if (tag === 'ul') { for (const li of block.matchAll(/<li>([\s\S]*?)<\/li>/g)) push(blockText(li[1]), true); continue; }
    const text0 = tag === 'p' || tag === 'blockquote' ? blockText(block) : '';
    if (/^h[r1-6]$/.test(tag) || HEADING.test(text0)) {
      hold = '';
      if (text0.length > 80 && DONE.test(text0)) push(text0.replace(HEADING, '').trim(), true);   // 번호를 붙인 긴 본문
      section = true;
      continue;
    }
    if (!/[\w가-힣]/.test(text0) || /^<p class=/.test(block) || isLink(block)) { hold = ''; continue; }
    if (/^from\s*,?\s*블로그씨/i.test(text0)) { prompt = true; continue; }
    if (prompt || ITEM.test(text0)) { prompt = false; hold = ''; if (DONE.test(text0)) push(text0.replace(ITEM, ''), true); continue; }

    const text = hold ? `${hold} ${text0}` : text0;
    hold = '';
    const list = sentences(text);
    if (!DONE.test(list.at(-1))) {
      if (CONTINUES.test(text) && text.length > 12) { hold = text; continue; }
      if (text.length <= 80) continue;                                                     // 마침표 없이 끝난 짧은 문단 = 제목·이름표
      list.pop();
    }
    if (ORPHAN.test(text)) list.shift();
    for (const one of list) push(one);
  }
  return out;
}

// 표·소제목까지 모은 글자 — 본문 문장이 모자란 글에서만 쓴다
function anyText(html, loose = false) {
  const out = [];
  for (const one of html.split('\n').flatMap((block) => sentences(plain(block)))) {
    const s = usable(one, { opening: !out.length, loose });
    if (s) out.push({ s });
  }
  return out;
}

// 낱말 끝에서 자르고 「…」 (「…」까지 max 글자 안)
function cutWord(s, min, max) {
  const at = s.lastIndexOf(' ', max - 1);
  return `${s.slice(0, at >= min ? at : max - 1).replace(/[\s,·:;(\[「『"'“‘-]+$/, '')}…`;
}

// 문장을 차례로 이어 min~max 글자로 맞춘다 (모자라면 있는 만큼)
function fit(list, min, max) {
  let out = '';
  for (const { s, section } of list) {
    if (section && out.length >= min) break;                                               // 이미 넉넉하면 다음 소제목까지 넘어가지 않는다
    const next = out ? `${out} ${s}` : s;
    if (next.length > max) return out.length >= min ? out : cutWord(next, min, max);
    out = next;
  }
  return out;
}

// 본문 HTML → 설명 (80~155자). 쓸 글자가 하나도 없으면 ''
export function describe(html = '', { min = 80, max = 155 } = {}) {
  const all = contentSentences(html);
  const body = fit(all.filter((x) => !x.extra), min, max);
  if (body.length >= min) return body;
  // 본문 문장이 모자란 글: 목록 → 표·소제목까지 넓혀 80자를 채운다. 그래도 모자라면 50자(빌드 검사의 최소 길이)만 넘겨도 쓰고,
  // 그것도 안 될 때만 안부 인사와 그림 설명까지 받아들인다 (새해 인사 글, 사진만 있는 글)
  const text = html.replace(/<figure[\s\S]*?<\/figure>/g, ' ').split('\n').filter((block) => !isLink(block)).join('\n');
  const clean = [body, ...[all, anyText(text)].map((list) => fit(list, min, max))];
  const any = [...clean, ...[anyText(text, true), anyText(html, true)].map((list) => fit(list, min, max))];
  return clean.find((t) => t.length >= min) || any.find((t) => t.length >= 50) || any.find(Boolean) || '';
}
