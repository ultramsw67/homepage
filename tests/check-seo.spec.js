// 빌드 검사(scripts/check-seo.mjs)가 정말 배포를 멈추는지 — 시험 글 6편으로 실제 prerender.mjs 를 돌려 작은 dist 를 만들고, 한 곳씩 망가뜨려 본다 (2027-01-01)
import { test, expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
// 시험 폴더 이름에는 테스트 제목(한글)이 들어간다. Node 24 의 cpSync·rmSync 는 윈도우의 한글 경로에서 통째로 죽으므로 쓰지 않는다

const SITE = 'https://soodcoach.com';
const naver = (id) => `https://blog.naver.com/ultramsw67/${id}`;
const CONTENT = '구독자가 10만 명을 넘었는데도 이 회사는 3년째 적자입니다. 돈을 내는 사람과 쓰는 사람이 다르기 때문입니다. 오늘은 그 차이를 숫자로 하나씩 따져 보겠습니다.';
// 설명(최대 155자)에 이어 붙지 않는 긴 문장 — 시험 글의 설명이 늘 CONTENT 가 되게
const MORE = '그래서 이번 글에서는 돈을 내는 사람이 누구인지부터 다시 정하고, 한 사람을 데려오는 데 드는 돈과 그 사람이 남기는 돈을 한 표에 적어 비교한 다음, 다음 달에 바꿀 가격 하나를 고르는 순서까지 차례로 살펴봅니다.';
const MVP = 'MVP·PMF-실전-전술';
// 105 는 주제에 혼자뿐인 글, 106 은 본문이 짧아 검색에서 빠지는 글
const POSTS = [['101', '2026-12-01', MVP], ['102', '2026-12-03', MVP], ['103', '2026-12-05', MVP], ['104', '2026-12-09', MVP], ['105', '2026-12-04', '새로-생긴-주제'], ['106', '2026-12-07', MVP]]
  .map(([id, date, category]) => ({ id, title: `시험 글 ${id}`, date, category, url: naver(id), comments: 0, excerpt: CONTENT, thumb: null, words: 300, html: id === '106' ? `<p>${CONTENT}</p>` : `<p>${CONTENT}</p>\n<p>${MORE}</p>\n<p>${MORE}</p>` }))
  .reverse();

const node = (script, cwd) => new Promise((done) => {
  execFile(process.execPath, [resolve(script)], { cwd, encoding: 'utf8' }, (error, stdout, stderr) => done({ code: error ? error.code : 0, out: stdout + stderr }));
});
const put = (root, file, body) => { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), body); };
// 폴더를 옮겨 적으면서 changed 에 적은 파일만 다른 글자로(null 이면 빼고) 쓴다. 방금 쓴 파일을 다시 쓰면 윈도우가 아직 붙잡고 있어 가끔 실패하고(UNKNOWN … open),
// 이 테스트가 실패하면 매일 발행도 멈추므로, 같은 파일을 두 번 쓰지 않는다
const copy = (from, to, changed = {}) => {
  for (const f of readdirSync(from, { recursive: true, withFileTypes: true }).filter((x) => x.isFile())) {
    const at = join(f.parentPath, f.name);
    const file = at.slice(from.length + 1).replaceAll('\\', '/');
    const body = file in changed ? changed[file] : readFileSync(at);
    if (body !== null) put(to, file, body);
  }
};

async function build(root, open) {
  put(root, 'scripts/open-articles.json', JSON.stringify({ except: [], ...open }));
  for (const post of POSTS) put(root, `public/posts/${post.id}.json`, JSON.stringify(post));
  const index = JSON.stringify(POSTS.map(({ html, ...rest }) => ({ ...rest, words: html.length })));
  put(root, 'public/posts/index.json', index);
  for (const f of ['brunch.json', 'series.json']) put(root, `public/${f}`, readFileSync(`public/${f}`));
  // vite build 가 dist 에 옮겨 놓는 것들
  put(root, 'dist/index.html', readFileSync('index.html', 'utf8'));
  put(root, 'dist/posts/index.json', index);
  put(root, 'dist/robots.txt', readFileSync('public/robots.txt', 'utf8'));
  put(root, 'dist/sitemap.xml', readFileSync('public/sitemap.xml', 'utf8'));
  for (const f of ['favicon.ico', 'og-card.png', 'og-check.png', 'og-consulting.png']) put(root, `dist/${f}`, '');
  const made = await node('scripts/prerender.mjs', root);
  expect(made.out, '시험 글로 만든 HTML').toContain('7 pages + 6 articles');
  expect(made.code).toBe(0);
}
const canonical = (root, id) => [...readFileSync(join(root, `dist/articles/${id}/index.html`), 'utf8').matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
const articleMap = (root) => [...readFileSync(join(root, 'dist/sitemap-articles.xml'), 'utf8').matchAll(/<loc>([^<]*)<\/loc><lastmod>([^<]*)</g)].map((m) => `${m[1].slice(SITE.length)} ${m[2]}`);

// 망가뜨린 경우마다: 검사가 종료 코드 1 로 멈추고, 무엇이 틀렸는지 말해야 한다
async function mustStop(base, cases, testInfo) {
  const intact = await node('scripts/check-seo.mjs', base);
  expect(intact.out, '망가뜨리기 전').toContain('검사 통과');
  expect(intact.code, '망가뜨리기 전').toBe(0);
  const list = Object.entries(cases);
  for (let i = 0; i < list.length; i += 6) {
    await Promise.all(list.slice(i, i + 6).map(async ([name, [file, change, message]], k) => {
      const before = readFileSync(join(base, file), 'utf8');
      const after = change(before);
      expect(after, `${name}: 바꾼 것이 없음`).not.toBe(before);
      const root = testInfo.outputPath(`case-${i + k}`);
      copy(base, root, { [file]: after });
      const r = await node('scripts/check-seo.mjs', root);
      expect(r.out, name).toContain(message);
      expect(r.code, name).toBe(1);
    }));
  }
}

test('칼럼 열기: all 은 자기 주소, none 과 except 는 네이버 원문, 검색 제외 글은 사이트맵에 없다', async ({}, testInfo) => {
  const [all, none, one, stranger] = ['all', 'none', 'except', 'stranger'].map((n) => testInfo.outputPath(n));
  await Promise.all([build(all, { open: 'all' }), build(none, { open: 'none' }), build(one, { open: 'all', except: ['102'] }), build(stranger, { open: 'all', except: ['999'] })]);
  const passed = await Promise.all([all, none, one, stranger].map((root) => node('scripts/check-seo.mjs', root)));
  for (const r of passed) { expect(r.out).toContain('검사 통과'); expect(r.code).toBe(0); }
  expect(passed[3].out).toContain('except 의 999 는 글 목록에 없음');

  for (const id of ['101', '102', '103', '104', '105']) {
    expect(canonical(all, id)).toEqual([`${SITE}/articles/${id}`]);
    expect(canonical(none, id)).toEqual([naver(id)]);
    expect(canonical(one, id)).toEqual([id === '102' ? naver(id) : `${SITE}/articles/${id}`]);
  }
  expect(canonical(all, '106')).toEqual([]);   // 본문이 짧은 글은 noindex 그대로
  expect(readFileSync(join(all, 'dist/articles/106/index.html'), 'utf8')).toContain('<meta name="robots" content="noindex, follow" />');
  expect(articleMap(all)).toEqual(['/articles/105 2026-12-04', '/articles/104 2026-12-09', '/articles/103 2026-12-05', '/articles/102 2026-12-03', '/articles/101 2026-12-01']);
  expect(articleMap(one)).toEqual(['/articles/105 2026-12-04', '/articles/104 2026-12-09', '/articles/103 2026-12-05', '/articles/101 2026-12-01']);
  expect(existsSync(join(none, 'dist/sitemap-articles.xml'))).toBe(false);

  // 낱말을 잘못 적으면 조용히 넘어가지 않는다 (만들기도 검사도 멈춤)
  await Promise.all(['{ "open": "All" }', '{ "open": true }', '{}', '{ "open": "all", "except": "102" }', '{ "open": "all", "except": ["10 2"] }'].map(async (wrong, k) => {
    const typo = testInfo.outputPath(`typo-${k}`);
    copy(all, typo, { 'scripts/open-articles.json': wrong });
    for (const script of ['scripts/prerender.mjs', 'scripts/check-seo.mjs']) { const r = await node(script, typo); expect(r.out, wrong).toContain('open-articles.json'); expect(r.code, wrong).not.toBe(0); }
  }));
});

test('빌드 검사: 깨진 글자나 나쁜 첫머리가 있으면 배포를 멈춘다', async ({}, testInfo) => {
  const base = testInfo.outputPath('base');
  await build(base, { open: 'all' });
  const page = 'dist/articles/103/index.html';
  const meta = (to) => (s) => s.replaceAll(`content="${CONTENT}"`, `content="${to}"`);
  const everywhere = (to) => (s) => meta(to)(s).replace(`"description":"${CONTENT}"`, `"description":"${to}"`);
  await mustStop(base, {
    '두 번 바뀐 글자': [page, meta(`&amp;#91;공고&amp;#93; ${CONTENT}`), 'description 에 깨진 글자'],
    '풀지 않은 글자': [page, meta(`&#91;공고&#93; ${CONTENT}`), 'description 에 깨진 글자'],
    '검색 제외 글의 깨진 글자': ['dist/articles/106/index.html', meta(`&amp;#91;공고&amp;#93; ${CONTENT}`), '/articles/106: description 에 깨진 글자'],
    '공유 카드 설명만 다름': [page, (s) => s.replace(`<meta property="og:description" content="${CONTENT}"`, '<meta property="og:description" content="다른 설명"'), '서로 다르거나 빠짐'],
    'JSON-LD 의 깨진 글자': [page, (s) => s.replace(`"description":"${CONTENT}"`, `"description":"&#91;공고&#93; ${CONTENT}"`), 'JSON-LD 설명에 깨진 글자'],
    'RSS 의 깨진 글자': ['dist/rss.xml', (s) => s.replace(`<description>${CONTENT}`, `<description>&amp;#91;공고&amp;#93; ${CONTENT}`), '/rss.xml: 설명에 깨진 글자'],
    'llms.txt 의 깨진 글자': ['dist/llms.txt', (s) => s.replace(`: ${CONTENT}`, `: &#91;공고&#93; ${CONTENT}`), '/llms.txt: 설명에 깨진 글자'],
    '연재 안내로 시작': [page, everywhere(`[수드의 BM 해부 20편] 한 회사의 돈 버는 구조를 하나씩 분석해보는 연재입니다. ${CONTENT}`), '인사말·연재 안내로 시작'],
    '인사말로 시작': [page, everywhere(`안녕하세요. 스타트업 경영 코치 수드입니다. ${CONTENT}`), '인사말·연재 안내로 시작'],
    '사이트 주소로 시작': [page, everywhere(`(soodcoach.com) ${CONTENT}`), '인사말·연재 안내로 시작'],
  }, testInfo);
});

test('빌드 검사: 원본 표시·칼럼 사이트맵·글끼리 링크가 어긋나면 배포를 멈춘다', async ({}, testInfo) => {
  const base = testInfo.outputPath('base');
  await build(base, { open: 'all' });
  const page = 'dist/articles/103/index.html';
  const own = `${SITE}/articles/103`;
  const map = 'dist/sitemap-articles.xml';
  await mustStop(base, {
    '열린 글이 네이버를 원본으로': [page, (s) => s.replace(`rel="canonical" href="${own}"`, `rel="canonical" href="${naver('103')}"`), 'canonical 불일치'],
    '원본 표시가 둘': [page, (s) => s.replace('</head>', `<link rel="canonical" href="${naver('103')}" /></head>`), 'canonical 2개'],
    '원본 표시가 없음': [page, (s) => s.replace(/<link rel="canonical"[^>]*>/, ''), 'canonical 0개'],
    'JSON-LD 만 네이버를 원본으로': [page, (s) => s.replace(`"mainEntityOfPage":"${own}"`, `"mainEntityOfPage":"${naver('103')}"`), 'mainEntityOfPage 불일치'],
    'isBasedOn 이 사라짐': [page, (s) => s.replace(`,"isBasedOn":"${naver('103')}"`, ''), 'isBasedOn 이 네이버 원문이 아님'],
    '네이버 원문 링크가 사라짐': [page, (s) => s.replace(`<a href="${naver('103')}"`, '<a href="/articles"'), '「네이버 블로그 원문 보기」 링크가 없음'],
    '이어서 읽기가 2편': [page, (s) => s.replace(/(<section class="related">.*?)<li>.*?<\/li>/, '$1'), '「이어서 읽기」가 정해진 3편이 아님'],
    '이어서 읽기가 다른 글': [page, (s) => s.replace(/(<section class="related">.*?)\/articles\/\d+/, '$1/articles/103'), '「이어서 읽기」가 정해진 3편이 아님'],
    '검색 제외 글에 이어서 읽기가 없음': ['dist/articles/106/index.html', (s) => s.replace(/<section class="related">.*?<\/section>/, ''), '/articles/106: 「이어서 읽기」가 정해진 3편이 아님'],
    '혼자뿐인 주제의 글로 가는 하나뿐인 링크가 사라짐': [page, (s) => s.replace('<a href="/articles/105"', '<a href="/articles/104"'), '/articles/105: 「이어서 읽기」로 이 글을 가리키는 다른 글이 없음'],
    '목록에만 있고 쪽이 없는 글': ['dist/posts/index.json', (s) => JSON.stringify([...JSON.parse(s), { ...JSON.parse(s)[0], id: '107', url: naver('107'), category: '또-새-주제' }]), '/articles/107: 글 목록에는 있는데 쪽이 만들어지지 않음'],
    '글 목록 쪽에서 글 하나가 빠짐': ['dist/articles/index.html', (s) => s.replace('href="/articles/101"', 'href="/articles"'), '/articles: 글 링크 1편이 빠짐: 101'],
    '칼럼 사이트맵에서 글이 빠짐': [map, (s) => s.replace(/ {2}<url><loc>[^<]*\/101<.*\n/, ''), '빠진 글 — https://soodcoach.com/articles/101'],
    '칼럼 사이트맵에 검색 제외 글': [map, (s) => s.replace('</urlset>', `  <url><loc>${SITE}/articles/106</loc><lastmod>2026-12-07</lastmod></url>\n</urlset>`), '있으면 안 되는 주소'],
    '칼럼 사이트맵 날짜가 만든 날': [map, (s) => s.replace('2026-12-05', '2027-01-01'), 'lastmod 가 글 날짜와 다름 2027-01-01'],
    '칼럼 사이트맵에 날짜가 없음': [map, (s) => s.replace('<lastmod>2026-12-05</lastmod>', ''), '날짜 없는 주소나 겹치는 주소'],
    '칼럼 사이트맵이 없음': [map, () => null, '/sitemap-articles.xml: 없거나 사이트맵 모양이 아님'],
    '칼럼 사이트맵 자리에 첫 화면': [map, () => '<!doctype html><html><body>홈</body></html>', '/sitemap-articles.xml: 없거나 사이트맵 모양이 아님'],
    '닫은 글이 홈페이지를 원본으로': ['scripts/open-articles.json', () => '{ "open": "all", "except": ["103"] }', '닫힌 글은 네이버 원문'],
    '모두 닫았는데 칼럼 사이트맵이 남음': ['scripts/open-articles.json', () => '{ "open": "none" }', '열린 글이 없는데 파일이 있음'],
  }, testInfo);
});

test('빌드 검사: 네이버가 읽는 파일이 칼럼을 알리거나 차단이 풀리면 배포를 멈춘다', async ({}, testInfo) => {
  const base = testInfo.outputPath('base');
  await build(base, { open: 'all' });
  const robots = 'dist/robots.txt';
  const lost = '네이버 로봇(Yeti)의 「Disallow: /articles/」가 없거나 풀려 있음';
  await mustStop(base, {
    '차단 줄이 사라짐': [robots, (s) => s.replace(/^Disallow: \/articles\/\r?\n/m, ''), lost],
    '차단 줄이 주석이 됨': [robots, (s) => s.replace(/^Disallow: \/articles\/$/m, '# Disallow: /articles/').replace(/^Disallow: \/articles\/\r$/m, '# Disallow: /articles/\r'), lost],
    '차단이 다른 로봇으로 옮겨 감': [robots, (s) => s.replace('User-agent: Yeti', 'User-agent: Yandex'), lost],
    '차단 아래에 허용이 더해짐': [robots, (s) => s.replace('Disallow: /articles/', 'Disallow: /articles/\nAllow: /articles/2'), lost],
    'robots.txt 가 없음': [robots, () => null, lost],
    'robots.txt 에 칼럼 사이트맵': [robots, (s) => `${s}\nSitemap: ${SITE}/sitemap-articles.xml\n`, '/robots.txt: 칼럼 사이트맵이 적혀 있음'],
    'sitemap.xml 에 개별 글': ['dist/sitemap.xml', (s) => s.replace('</urlset>', `<url><loc>${SITE}/articles/103</loc></url></urlset>`), '/sitemap.xml: 개별 글이나 칼럼 사이트맵이 적혀 있음'],
    'sitemap.xml 이 없음': ['dist/sitemap.xml', () => null, '/sitemap.xml: 없거나 비어 있음'],
  }, testInfo);
});
