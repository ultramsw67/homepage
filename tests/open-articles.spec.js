// 화면이 뜬 뒤에도 글 링크가 남는지 — 구글은 화면을 그린 뒤의 모습을 저장하므로, 미리 만든 HTML 만 맞아서는 모자라다 (2027-01-01)
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { byTopic, formatDate, label, nextReads } from '../src/lib/posts.js';

const posts = JSON.parse(readFileSync('public/posts/index.json', 'utf8'));
const ids = (list) => list.map((p) => p.id);
const linkIds = (page, selector) => page.locator(selector).evaluateAll((as) => as.map((a) => new URL(a.href).pathname.replace('/articles/', '')));

test('이어서 읽기: 어떤 글이 들어와도 3편씩이고, 모든 글이 다른 글에서 링크를 받는다', () => {
  const post = (id, date, category) => ({ id: String(id), date, category });
  const A = [post(1, '2026-01-01', 'A'), post(2, '2026-01-03', 'A'), post(3, '2026-01-04', 'A'), post(4, '2026-01-20', 'A'), post(5, '2026-01-21', 'A'), post(6, '2026-03-01', 'A')];
  const cases = {
    '지금 실린 글': posts,
    '내일 새 주제의 글이 한 편 들어온 날': [...posts, post(999999999999, '2099-01-01', '처음-보는-주제')],
    '같은 날 여러 편': Array.from({ length: 9 }, (_, i) => post(i + 1, '2026-01-01', i % 2 ? 'A' : 'B')),
    '주제가 모두 다름': Array.from({ length: 7 }, (_, i) => post(i + 1, `2026-01-0${i + 1}`, `주제${i}`)),
    '한 주제만': A,
  };
  for (const [name, list] of Object.entries(cases)) {
    const reads = nextReads(list);
    const received = new Set();
    expect(reads.size, name).toBe(list.length);
    for (const [id, next] of reads) {
      expect(new Set(ids(next)).size, `${name}: ${id}`).toBe(3);
      expect(ids(next), `${name}: ${id}`).not.toContain(id);
      for (const p of next) received.add(p.id);
    }
    expect(list.filter((p) => !received.has(p.id)).map((p) => p.id), `${name}: 링크를 못 받은 글`).toEqual([]);
    // 글 차례가 달라져도 결과는 같다
    expect([...nextReads([...list].reverse())].map(([id, next]) => `${id}:${ids(next)}`).sort(), name).toEqual([...reads].map(([id, next]) => `${id}:${ids(next)}`).sort());
  }
  // 바로 앞·뒤 글 + 그다음으로 날짜가 가까운 글, 새 글부터
  const reads = nextReads(A);
  expect(ids(reads.get('3'))).toEqual(['4', '2', '1']);
  expect(ids(reads.get('6'))).toEqual(['5', '4', '3']);
  expect(ids(reads.get('1'))).toEqual(['4', '3', '2']);
});

test('글 목록: 접어 둔 전체 제목에 모든 글 링크가 있고, 카드와 더 보기는 그대로', async ({ page }) => {
  await page.goto('/articles');
  const box = page.locator('.title-index');
  const links = '.title-index a[href^="/articles/"]';
  const topics = box.locator('details details > summary');
  await expect(page.locator(links)).toHaveCount(posts.length);
  await expect(page.locator('.post-grid .post-card')).toHaveCount(18);
  await expect(page.locator('.more button')).toContainText('더 보기');

  // 접힌 채로 있고, 제목·날짜만 있고, 주제별로 묶여 있다
  await expect(topics.first()).toBeHidden();
  await expect(page.locator(links).first()).toBeHidden();
  const groups = byTopic(posts);
  expect(await linkIds(page, links)).toEqual(groups.flatMap(([, list]) => ids(list)));
  expect(await topics.allTextContents()).toEqual(groups.map(([topic]) => label(topic)));
  expect((await box.locator('li').first().textContent()).trim()).toBe(`${groups[0][1][0].title} ${formatDate(groups[0][1][0].date)}`);
  await expect(box.locator('a[href^="http"]')).toHaveCount(0);
  expect(await box.locator('summary').first().innerText()).not.toMatch(/\d/);   // 칼럼 수는 블로그+브런치 한 값만 쓴다

  // 채널을 고르거나 검색 결과가 없어도 링크는 남는다
  await page.goto('/articles?ch=brunch');
  await expect(page.locator(links)).toHaveCount(posts.length);
  await page.goto('/articles?q=' + encodeURIComponent('없는낱말없는낱말'));
  await expect(page.locator('.empty')).toBeVisible();
  await expect(page.locator(links)).toHaveCount(posts.length);

  // 휴대폰: 펼치면 주제가 나오고, 고른 주제만 열리고, 옆으로 넘치지 않고, 제목을 누르면 그 글로 간다
  await page.setViewportSize({ width: 390, height: 844 });
  await box.locator('summary').first().click();
  await expect(topics.last()).toBeVisible();
  await expect(page.locator(links).first()).toBeHidden();
  await topics.last().click();
  await expect(page.locator(links).last()).toBeVisible();
  await expect(page.locator(links).first()).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const last = groups.at(-1)[1].at(-1);
  await page.locator(links).last().click();
  await expect(page).toHaveURL(new RegExp(`/articles/${last.id}$`));
  await expect(page.locator('h1')).toHaveText(last.title);
});

test('글 페이지: 「이어서 읽기」 3편이 화면에도 미리 만든 HTML 과 같은 글로 나온다', async ({ page }) => {
  const reads = nextReads(posts);
  const lone = byTopic(posts).find(([, list]) => list.length === 1)?.[1][0];
  const picks = [posts[0], posts[Math.floor(posts.length / 2)], posts.at(-1), lone].filter(Boolean);
  const cards = '.related a.post-card';
  for (const p of picks) {
    await page.goto('/articles/' + p.id);
    await expect(page.locator('.related .eyebrow')).toHaveText('이어서 읽기');
    await expect(page.locator(cards)).toHaveCount(3);
    expect(await linkIds(page, cards), p.title).toEqual(ids(reads.get(p.id)));
    // 좁은 카드에서도 주제는 한 줄이고 카드 밖으로 나가지 않는다 (자리가 모자라면 날짜가 다음 줄로)
    expect(await page.locator('.related .chip').evaluateAll((els) => els.filter((e) => e.offsetHeight > 40 || e.offsetWidth > e.parentElement.clientWidth).map((e) => e.textContent)), p.title).toEqual([]);
  }
  // 눌러서 옮겨 가면 그 글의 3편으로 바뀐다
  const to = reads.get(picks.at(-1).id)[0];
  await page.locator(cards).first().click();
  await expect(page.locator('h1')).toHaveText(to.title);
  await expect.poll(() => linkIds(page, cards)).toEqual(ids(reads.get(to.id)));
});
