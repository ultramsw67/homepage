// 글 설명(구글·AI 검색에 나가는 글자)이 다시 깨지지 않게 — 브라우저 없이 scripts/describe.mjs 만 본다 (2027-01-01). 빌드 검사는 check-seo.spec.js
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { badStart, decode, describe, greets, hasEntity, offContent, plain } from '../scripts/describe.mjs';

// 80~155자인 본문 한 문단 (시험용으로 지은 글)
const CONTENT = '구독자가 10만 명을 넘었는데도 이 회사는 3년째 적자입니다. 돈을 내는 사람과 쓰는 사람이 다르기 때문입니다. 오늘은 그 차이를 숫자로 하나씩 따져 보겠습니다.';
const p = (t) => `<p>${t}</p>`;
const figure = (caption) => `<figure><img src="a.png" alt=""><figcaption>${caption}</figcaption></figure>`;
const INTRO = p('안녕하세요. 스타트업 경영 코치 수드(SOOD)입니다.');
const SERIES = p('&#91;수드의 BM 해부 20편&#93; 한 회사의 돈 버는 구조를 하나씩 분석해보는 연재입니다.');

test('글자 표시는 한 번만 푼다', () => {
  expect(decode('&#91;수드의 BM 해부 20편&#93; &quot;R&amp;D&quot; &#39;AI&#39; &#x5B;끝]')).toBe('[수드의 BM 해부 20편] "R&D" \'AI\' [끝]');
  expect(decode('&amp;#91;')).toBe('&#91;');
  expect(decode('&amp;lt;')).toBe('&lt;');
  expect(plain('<p>&#91;공고&#93; <strong>R&amp;D</strong> 자금</p>\n<p>둘째 줄</p>')).toBe('[공고] R&D 자금 둘째 줄');
  expect(describe(p(`&#91;2026년 예비창업패키지&#93; R&amp;D 자금을 찾는 분이 많습니다. ${CONTENT}`))).toMatch(/^\[2026년 예비창업패키지\] R&D 자금을 찾는 분이 많습니다\. 구독자가/);
});

test('인사말·자기소개·연재 안내·사이트 주소·그림 설명·소제목을 건너뛰고 첫 내용부터', () => {
  const skip = [
    p('스타트업 경영 코치 수드입니다.'), INTRO, p('안녕하세요, 대표님들~ 좋은 아침입니다.'), p('벌써 금요일이네요. 주말 잘 보내시길 바랍니다!'),
    SERIES, p('<strong>&#91;수드의 스타트업 이야기 3편&#93;</strong>'), p('(soodcoach.com)'), p('🔗 <a href="https://soodcoach.com/articles">지난 글 보기</a>'),
    figure('말해보카 앱 첫 화면입니다.'), '<h3>1. 왜 이 회사인가</h3>', '<hr>',
  ];
  for (const a of skip) {
    expect(describe(`${a}\n${p(CONTENT)}`), a).toBe(CONTENT);
    for (const b of skip) expect(describe(`${a}\n${b}\n${p(CONTENT)}`), a + b).toBe(CONTENT);
  }
  // 한 문단에 이어 쓴 것도
  expect(describe(p(`안녕하세요. 스타트업 경영 코치 수드입니다. &#91;수드의 BM 해부 20편&#93; 한 회사의 돈 버는 구조를 하나씩 분석해보는 연재입니다. ${CONTENT}`))).toBe(CONTENT);
});

test('글이 어디서 왔는지 알리는 문장은 건너뛰고, 무엇을 다루는지 말하는 문장은 남긴다', () => {
  // 224217383142 · 224113903468 에 실제로 있는 문장
  const cross = '이 글은 브런치에 먼저 포스팅하여 많은 공감을 받은 이야기입니다. 이미 누군가를 이끌어본 분들, 그리고 앞으로 그런 자리에 서게 될 분들 모두와 나누고 싶어 블로그에도 포스팅합니다.';
  const based = '이 글은 실제 경험을 바탕으로 작성되었으며, 어느 대표의 시행착오가 누군가에겐 지름길이 되길 바랍니다';
  for (const origin of [cross, based]) {
    expect(describe(`${p(origin)}\n${p(CONTENT)}`), origin).toBe(CONTENT);
    expect(describe(p(`${origin.replace(/([^.])$/, '$1.')} ${CONTENT}`)), origin).toBe(CONTENT);
  }
  // 224493529281 · 224202985728 에 실제로 있는 문장 (둘 다 글 내용이라 그대로 첫머리에 둔다)
  for (const about of [
    "이 글은 초기 스타트업 대표님과 예비 창업자가 '완벽한 제품'을 만들려다 자금을 소진하는 실수를 피하도록 돕기 위해 썼습니다.",
    "이 자료는 단순히 자금 조달 방법을 나열하는 것이 아니라, 당신의 회사가 '서류를 잘 쓰는 회사'가 될 것인지 '물건을 잘 파는 회사'가 될 것인지에 대한 답을 담고 있습니다.",
  ]) expect(describe(`${p(about)}\n${p(CONTENT)}`).startsWith(about), about).toBe(true);
});

test('80~155자에서 문장 끝으로 끊고, 안 되면 낱말 끝에서 끊어 「…」', () => {
  const two = describe(`${p(CONTENT)}\n${p('이 문장까지 넣으면 백오십오 자를 넘기 때문에 앞 문단의 마지막 문장에서 끊는 것이 맞고, 그래서 이 글자는 설명에 나오지 않아야 합니다.')}`);
  expect(two).toBe(CONTENT);
  const long = `${'고객 인터뷰에서 가장 자주 듣는 말은 나중에 쓰겠다는 대답이고 '.repeat(8)}그래서 숫자가 틀립니다.`;
  const cut = describe(p(long));
  expect(cut.length).toBeGreaterThanOrEqual(80);
  expect(cut.length).toBeLessThanOrEqual(155);
  expect(cut.endsWith('…')).toBe(true);
  expect(long.startsWith(`${cut.slice(0, -1)} `)).toBe(true);   // 낱말 중간이 아니라 빈칸 앞에서 끊겼다
});

test('문장이 모자란 글(표·목록·소제목·새해 인사·사진)도 나쁜 첫머리 없이 쓸 만큼 채운다', () => {
  const row = '<tr><td>사업화 자금 최대 1억 원</td><td>예비창업자</td></tr>';
  const thin = {
    표: `${p('좋은 아침입니다. 안녕하세요, 수드입니다.')}\n${p('오늘은 짧게 공지만 드립니다.')}\n<table><tbody>${row.repeat(14)}</tbody></table>`,
    목록: `${INTRO}\n${SERIES}\n<ul>${'<li>고객이 지금 돈을 내고 있는 대안을 먼저 적습니다.</li>'.repeat(5)}</ul>`,
    소제목: `${INTRO}\n${Array.from({ length: 6 }, (_, i) => `<h3>${i + 1}. 지원 대상과 신청 자격, 준비할 서류</h3>`).join('\n')}`,
    새해인사: `${INTRO}\n${p('새해 복 많이 받으세요. 지난 한 해 정말 고생 많으셨습니다.')}\n${p('행복한 연휴 보내시길 바랍니다. 다음 주에 다시 찾아뵙겠습니다.')}`,
    사진: `${INTRO}\n${Array.from({ length: 6 }, (_, i) => figure(`${i + 1}번째 강의에서 수강생이 발표하는 모습입니다.`)).join('\n')}`,
  };
  for (const [name, html] of Object.entries(thin)) {
    const d = describe(html);
    expect(badStart(d), `${name}: ${d}`).toBe(false);
    expect(d.length, `${name}: ${d}`).toBeGreaterThanOrEqual(50);
    expect(d.length, `${name}: ${d}`).toBeLessThanOrEqual(155);
  }
  expect(describe(thin.표)).toMatch(/^오늘은 짧게 공지만 드립니다\./);
  expect(describe(INTRO)).toBe('');   // 쓸 글자가 없으면 빈칸 → prerender 가 제목을 쓴다
});

test('나쁜 첫머리 기준이 글을 잘못 잡지 않는다', () => {
  for (const s of ['안녕하세요. 오늘은 가격 이야기입니다.', '스타트업 경영 코치 수드입니다. 매출이 늘었습니다.', '초기 창업자를 돕는 스타트업 경영 코치 수드(SOOD)입니다.', '[수드의 BM 해부 20편] 말해보카는 어떻게 돈을 벌까요?', '한 회사의 돈 버는 구조를 하나씩 분석해보는 연재입니다. 말해보카는', '(soodcoach.com) 매출이 늘었습니다.']) { expect(badStart(s), s).toBe(true); expect(offContent(s), s).toBe(true); }
  for (const s of ['스타트업 코치를 찾는 대표가 늘었습니다.', '수드가 권하는 방법은 세 가지입니다.', '[2026년 예비창업패키지] 모집이 시작됐습니다.', '웹툰 연재 작가를 모으는 플랫폼은 고정비가 낮습니다.', 'soodcoach.com 에서 3분 진단을 해 볼 수 있습니다.', CONTENT]) { expect(badStart(s), s).toBe(false); expect(greets(s), s).toBe(false); expect(offContent(s), s).toBe(false); }
  for (const s of ['좋은 아침입니다. 오늘은', '새해 복 많이 받으세요! 올해는', '벌써 금요일이네요. 이번 주는']) { expect(greets(s), s).toBe(true); expect(offContent(s), s).toBe(true); }
  expect(offContent('이 글은 브런치에 먼저 포스팅하여 많은 공감을 받은 이야기입니다. 리더의 자리는')).toBe(true);
  expect(offContent('이 글은 초기 스타트업 대표님이 자금을 소진하는 실수를 피하도록 돕기 위해 썼습니다. 먼저')).toBe(false);
});

test('지금 실린 글 전체의 설명과 카드 요약이 기준에 맞는다', () => {
  for (const { id, excerpt } of JSON.parse(readFileSync('public/posts/index.json', 'utf8'))) {
    const { html } = JSON.parse(readFileSync(`public/posts/${id}.json`, 'utf8'));
    const d = describe(html);
    expect(hasEntity(d), `${id}: ${d}`).toBe(false);
    expect(badStart(d), `${id}: ${d}`).toBe(false);
    expect(d.length, `${id}: ${d}`).toBeLessThanOrEqual(155);
    expect(badStart(excerpt), `${id} 카드 요약: ${excerpt}`).toBe(false);
    expect(excerpt.length, `${id} 카드 요약: ${excerpt}`).toBeLessThanOrEqual(110);
  }
});
