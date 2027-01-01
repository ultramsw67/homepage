// 글 설명(구글·AI 검색에 나가는 글자)이 다시 깨지지 않게 — 브라우저 없이 scripts/describe.mjs 와 빌드 검사만 본다 (2027-01-01)
import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { badStart, decode, describe, greets, hasEntity, plain } from '../scripts/describe.mjs';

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
  for (const s of ['안녕하세요. 오늘은 가격 이야기입니다.', '스타트업 경영 코치 수드입니다. 매출이 늘었습니다.', '초기 창업자를 돕는 스타트업 경영 코치 수드(SOOD)입니다.', '[수드의 BM 해부 20편] 말해보카는 어떻게 돈을 벌까요?', '한 회사의 돈 버는 구조를 하나씩 분석해보는 연재입니다. 말해보카는', '(soodcoach.com) 매출이 늘었습니다.']) expect(badStart(s), s).toBe(true);
  for (const s of ['스타트업 코치를 찾는 대표가 늘었습니다.', '수드가 권하는 방법은 세 가지입니다.', '[2026년 예비창업패키지] 모집이 시작됐습니다.', '웹툰 연재 작가를 모으는 플랫폼은 고정비가 낮습니다.', 'soodcoach.com 에서 3분 진단을 해 볼 수 있습니다.', CONTENT]) { expect(badStart(s), s).toBe(false); expect(greets(s), s).toBe(false); }
  for (const s of ['좋은 아침입니다. 오늘은', '새해 복 많이 받으세요! 올해는', '벌써 금요일이네요. 이번 주는']) expect(greets(s), s).toBe(true);
});

test('지금 실린 글 전체의 설명이 기준에 맞는다', () => {
  for (const { id } of JSON.parse(readFileSync('public/posts/index.json', 'utf8'))) {
    const { html } = JSON.parse(readFileSync(`public/posts/${id}.json`, 'utf8'));
    const d = describe(html);
    expect(hasEntity(d), `${id}: ${d}`).toBe(false);
    expect(badStart(d), `${id}: ${d}`).toBe(false);
    expect(d.length, `${id}: ${d}`).toBeLessThanOrEqual(155);
  }
});

// 빌드 검사가 정말 멈추는지: 글 한 편짜리 dist 를 만들어 check-seo.mjs 를 돌려 본다
test('빌드 검사: 깨진 글자나 나쁜 첫머리가 있으면 배포를 멈춘다', ({}, testInfo) => {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const run = (name, { desc = CONTENT, attr = esc(desc), og = attr, ld = desc, rss = esc(desc), llms = desc, robots = 'index, follow' } = {}) => {
    const root = testInfo.outputPath(name);
    const put = (file, body) => { mkdirSync(dirname(join(root, 'dist', file)), { recursive: true }); writeFileSync(join(root, 'dist', file), body); };
    put('favicon.ico', '');
    put('rss.xml', `<rss><channel><item><description>${rss}</description></item></channel></rss>`);
    put('llms.txt', `- [시험 글](https://soodcoach.com/articles/1) (2027-01-01): ${llms}\n`);
    put('articles/1/index.html', `<html><head><title>시험 글</title><meta name="robots" content="${robots}" /><meta name="description" content="${attr}" /><meta property="og:description" content="${og}" /><meta name="twitter:description" content="${attr}" /><meta property="og:image" content="https://example.com/a.png" /><link rel="canonical" href="https://blog.naver.com/ultramsw67/1" /><script type="application/ld+json">${JSON.stringify({ '@graph': [{ '@type': 'BlogPosting', description: ld }] })}</script></head><body><h1>시험 글</h1><p>${CONTENT.repeat(3)}</p></body></html>`);
    const r = spawnSync(process.execPath, [resolve('scripts/check-seo.mjs')], { cwd: root, encoding: 'utf8' });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const good = run('good');
  expect(good.out).toContain('검사 통과');
  expect(good.code).toBe(0);
  const series = '[수드의 BM 해부 20편] 한 회사의 돈 버는 구조를 하나씩 분석해보는 연재입니다. 말해보카는 광고를 크게 늘렸는데도 지난해 적자를 냈습니다.';
  const cases = {
    twice: [{ attr: '&amp;#91;공고&amp;#93; ' + CONTENT }, 'description 에 깨진 글자'],
    raw: [{ attr: '&#91;공고&#93; ' + CONTENT }, 'description 에 깨진 글자'],
    noindex: [{ attr: '&amp;#91;공고&amp;#93; ' + CONTENT, robots: 'noindex, follow' }, 'description 에 깨진 글자'],
    og: [{ og: '다른 설명' }, '서로 다르거나 빠짐'],
    ld: [{ ld: '&#91;공고&#93; ' + CONTENT }, 'JSON-LD 설명에 깨진 글자'],
    rss: [{ rss: '&amp;#91;공고&amp;#93; ' + CONTENT }, '/rss.xml: 설명에 깨진 글자'],
    llms: [{ llms: '&#91;공고&#93; ' + CONTENT }, '/llms.txt: 설명에 깨진 글자'],
    series: [{ desc: series }, '인사말·연재 안내로 시작'],
    hello: [{ desc: `안녕하세요. 스타트업 경영 코치 수드입니다. ${CONTENT}` }, '인사말·연재 안내로 시작'],
    site: [{ desc: `(soodcoach.com) ${CONTENT}` }, '인사말·연재 안내로 시작'],
  };
  for (const [name, [input, message]] of Object.entries(cases)) {
    const r = run(name, input);
    expect(r.out, name).toContain(message);
    expect(r.code, name).toBe(1);
  }
});
