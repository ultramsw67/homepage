import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const posts = JSON.parse(readFileSync('public/posts/index.json', 'utf8'));
const first = posts[0].id;

for (const width of [390, 768, 1440]) {
  test('responsive routes at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const path of ['/', '/about', '/consulting', '/articles', '/series', '/series?s=A', '/articles/' + first, '/missing', '/articles/missing', '/check', '/free']) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    }
    expect(errors).toEqual([]);
  });
}

test('first paint: no prerender flash, hero visible within 1s', async ({ page }) => {
  // JS 도착을 늦춰도 검색로봇용 본문(#root > .page)이 화면에 보이면 안 된다
  await page.route('**/assets/index-*.js', async (route) => { await new Promise((r) => setTimeout(r, 700)); route.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  await page.waitForTimeout(250);
  expect(await page.locator('#root > .page').count() === 0 || !(await page.locator('#root > .page').first().isVisible())).toBe(true);
  await page.locator('.hero h1').waitFor({ state: 'attached', timeout: 10000 });
  await page.waitForTimeout(1000);
  const opacity = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.hero h1')).opacity));
  expect(opacity).toBeGreaterThan(0.95);
});

test('contact uses ultramsw67@gmail.com and no themoontech', async ({ page }) => {
  await page.goto('/consulting');
  const mailto = await page.locator('a.contact-email').getAttribute('href');
  expect(mailto).toBe('mailto:ultramsw67@gmail.com');
  const html = await page.content();
  expect(html).not.toContain('themoontech');
  expect(html).not.toContain('더문테크');
  // 2026-09-09: 더문테크는 소개 페이지 경력 타임라인(과거 전략 고문)에만 나타나야 한다. 옛 연락처(themoontech)는 어디에도 없어야 한다.
  await page.goto('/about');
  const about = await page.content();
  expect(about).not.toContain('themoontech');
  expect(await page.locator('.career-span').textContent()).toContain('더문테크');
  expect(await page.locator('.career-span').textContent()).toContain('전략 고문');
  await page.goto('/');
  const home = await page.content();
  expect(home).not.toContain('themoontech');
  // 2026-09-30: 경력 목록은 소개 페이지에만 둔다. 홈은 소개 카드와 '경력 전체 보기' 링크만
  await expect(page.locator('.timeline')).toHaveCount(0);
  await expect(page.locator('#career a[href="/about"]')).toBeVisible();
});

test('consulting FAQ opens and answers', async ({ page }) => {
  await page.goto('/consulting#faq');
  const items = page.locator('.faq-list details');
  // 2026-09-29 타깃 좁히기로 질문 2개 추가 → 8개
  await expect(items).toHaveCount(8);
  // 2026-09-18 리디자인: 첫 항목은 기본으로 열려 있고, 나머지는 눌러서 연다
  await expect(items.first().locator('p')).toBeVisible();
  await items.nth(1).locator('summary').click();
  await expect(items.nth(1).locator('p')).toBeVisible();
});

test('mobile menu and consultation anchor', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: '메뉴 열기' }).click();
  await expect(page.getByRole('button', { name: '메뉴 닫기' })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('link', { name: '상담 문의', exact: true }).click();
  await expect(page).toHaveURL(/consulting#contact/);
  await expect(page.locator('#contact')).toBeInViewport();
  await expect(page.getByRole('button', { name: '메뉴 열기' })).toHaveAttribute('aria-expanded', 'false');
  expect(await page.locator('form').evaluate((f) => f.checkValidity())).toBeFalsy();
  await page.locator('#name').fill('검증용 팀');
  await page.locator('#email').fill('test@example.com');
  await page.locator('#message').fill('MVP 검증 상담 테스트');
  // 2026-11-12: 상품·사업 단계가 비면 보내지지 않는다
  expect(await page.locator('form').evaluate((f) => f.checkValidity())).toBeFalsy();
  await page.locator('#product').selectOption('1회 자문 90분');
  await page.locator('#stage').selectOption('준비 중');
  expect(await page.locator('form').evaluate((f) => f.checkValidity())).toBeTruthy();
});

test('journal filters, search and reading', async ({ page }) => {
  const brunch = JSON.parse(readFileSync('public/brunch.json', 'utf8'));
  await page.goto('/articles');
  await expect(page.locator('.post-card').first()).toBeVisible();
  await expect(page.locator('.result-count')).toContainText(String(posts.length + brunch.posts.length));
  await page.getByRole('button', { name: /^네이버 블로그/ }).click();
  await expect(page.locator('.result-count')).toContainText(String(posts.length));
  await page.getByRole('button', { name: '창업자 멘탈·조직', exact: true }).click();
  const fm = posts.filter((p) => p.category === '창업자-멘탈·조직').length;
  await expect(page.locator('.result-count')).toContainText(String(fm));
  await page.getByRole('button', { name: '전체', exact: true }).click();
  await page.getByRole('searchbox').fill('Canva');
  await expect(page.locator('.post-card').first()).toBeVisible();
  await page.locator('.post-card').first().click();
  await expect(page.locator('.article-body')).toBeVisible();
  await expect(page.locator('.article-body img').first()).toHaveAttribute('referrerpolicy', 'no-referrer');
  await page.goto('/articles?q=존재하지않는주제');
  await expect(page.getByRole('status')).toContainText('검색 결과가 없습니다');
});

test('review screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto('/');
  await page.waitForSelector('.post-card');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'tmp/home-desktop.png', fullPage: true });
  await page.goto('/articles/' + first);
  await page.waitForSelector('.article-body');
  await page.screenshot({ path: 'tmp/article-desktop.png', fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForSelector('.post-card');
  await page.screenshot({ path: 'tmp/home-mobile.png', fullPage: true });
  await page.goto('/about');
  await page.screenshot({ path: 'tmp/about-mobile.png', fullPage: true });
});

test('home lead card carries name, email and issue into the consulting form', async ({ page }) => {
  await page.goto('/');
  await page.locator('#leadName').fill('검증용 팀');
  await page.locator('#leadEmail').fill('lead@example.com');
  await page.locator('#leadIssue').fill('첫 매출이 안 나옵니다');
  await page.getByRole('button', { name: '상담 요청 이어서 보내기' }).click();
  await expect(page).toHaveURL(/consulting#contact/);
  await expect(page.locator('#name')).toHaveValue('검증용 팀');
  await expect(page.locator('#email')).toHaveValue('lead@example.com');
  await expect(page.locator('#message')).toHaveValue('첫 매출이 안 나옵니다');
  await expect(page.locator('#contact')).toBeInViewport();
});

// 2026-09-22: 한글 검색어가 조합 중에 풀려 'ㅅ스슽스타…'로 들어가던 문제 (데스크톱·모바일 모두)
test('글 검색: 한글을 조합해 넣어도 그대로 들어간다', async ({ page, context }) => {
  await page.goto('/articles');
  const input = page.locator('input[type=search]').first();
  await input.click();
  const cdp = await context.newCDPSession(page);
  for (const s of ['ㅅ', '스', '슽', '스타', '스탙', '스타트', '스타트ㅇ', '스타트어', '스타트업']) {
    await cdp.send('Input.imeSetComposition', { text: s, selectionStart: s.length, selectionEnd: s.length });
  }
  await cdp.send('Input.insertText', { text: '스타트업' });
  await expect(input).toHaveValue('스타트업');
  await expect(page.locator('.result-count')).toBeVisible();
  expect(decodeURIComponent(page.url())).toContain('q=스타트업');
});

// 2026-09-22 전체 점검에서 나온 것들
test('글에서 ← 카테고리로 돌아가면 그 분류만 보인다', async ({ page }) => {
  await page.goto('/articles/' + first);
  await page.locator('a.text-link').first().click();
  await page.waitForURL('**/articles?**');
  const cat = posts.find((p) => p.id === first).category;
  const n = posts.filter((p) => p.category === cat).length;
  await expect(page.locator('.result-count')).toContainText(String(n));
  await expect(page.locator('.filters.sub')).toBeVisible();
});

test('주소에 ?c= 만 넣어도 카테고리가 걸러진다', async ({ page }) => {
  await page.goto('/articles?c=' + encodeURIComponent('창업자-멘탈·조직'));
  const n = posts.filter((p) => p.category === '창업자-멘탈·조직').length;
  await expect(page.locator('.result-count')).toContainText(String(n));
});

test('모바일: 보고 있던 쪽을 다시 눌러도 메뉴가 닫힌다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, link] of [['/articles', '글'], ['/about', '소개'], ['/consulting#contact', '상담 문의']]) {
    await page.goto(path);
    await page.getByRole('button', { name: '메뉴 열기' }).click();
    await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: link, exact: link !== '상담 문의' }).click();
    await expect(page.locator('#primary-nav.is-open')).toHaveCount(0);
  }
});

test('모바일: 메뉴를 연 채 상담 문의를 눌러도 메뉴가 닫힌다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/consulting');
  await page.getByRole('button', { name: '메뉴 열기' }).click();
  await expect(page.locator('#primary-nav.is-open')).toBeVisible();
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '상담 문의' }).click();
  await expect(page.locator('#primary-nav.is-open')).toHaveCount(0);
});

test('앵커로 이동하면 고정 헤더 바로 아래에 붙는다', async ({ page }) => {
  for (const [path, id] of [['/consulting#strategy', 'strategy'], ['/consulting#contact', 'contact'], ['/consulting#faq', 'faq']]) {
    await page.goto(path);
    await page.waitForTimeout(700);
    const top = await page.locator('#' + id).evaluate((n) => Math.round(n.getBoundingClientRect().top));
    expect(Math.abs(top - 92)).toBeLessThan(12);
  }
});

// 2026-09-22: 검색이 본문까지 훑는다 (public/search.json, 검색창을 누를 때만 내려받음)
test('글 검색이 본문까지 찾는다', async ({ page }) => {
  const requests = [];
  page.on('request', (r) => { if (r.url().includes('/search.json')) requests.push(r.url()); });
  await page.goto('/articles');
  await expect(page.locator('.post-card').first()).toBeVisible();
  expect(requests).toHaveLength(0); // 목록만 열었을 때는 받지 않는다
  // '엑셀러레이터' 는 어느 글의 제목·요약에도 없고 본문에만 있는 낱말
  await page.locator('input[type=search]').first().fill('엑셀러레이터');
  await expect(page.locator('.post-card').first()).toBeVisible({ timeout: 15000 });
  expect(requests.length).toBeGreaterThan(0);
  const n = Number((await page.locator('.result-count').innerText()).match(/(\d+)편/)[1]);
  expect(n).toBeGreaterThan(0);
});

test('검색 자료를 못 받아도 제목 검색은 된다', async ({ page }) => {
  await page.route('**/search.json', (r) => r.abort());
  await page.goto('/articles');
  await page.locator('input[type=search]').first().fill('Canva');
  await expect(page.locator('.result-count')).toContainText('1편');
});

test('제목에 있는 글이 본문에만 있는 글보다 먼저 나온다', async ({ page }) => {
  await page.goto('/articles');
  await page.locator('input[type=search]').first().fill('Canva');
  await expect(page.locator('.post-card').first()).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.result-count')).not.toContainText('1편');
  await expect(page.locator('.post-card h3').first()).toContainText('Canva');
});

test('연재: 6개 카드, 전체 보기 펼침, 연재 하나 고르기, 블로그 새 창 링크', async ({ page }) => {
  const data = JSON.parse(readFileSync('public/series.json', 'utf8'));
  await page.goto('/series');
  const cards = page.locator('.series-card:not(.book-card)');
  await expect(cards).toHaveCount(6);
  const a = data.series[0];
  const first = cards.first();
  await expect(first.locator('.series-list li')).toHaveCount(3);
  await expect(first.locator('.series-title').first()).toHaveText(a.items[a.items.length - 1].title);
  await first.locator('.series-more').click();
  await expect(first.locator('.series-list li')).toHaveCount(a.items.length);
  const link = first.locator('.series-title').first();
  await expect(link).toHaveAttribute('target', '_blank');
  expect(await link.getAttribute('href')).toMatch(/^https:\/\/blog\.naver\.com\/ultramsw67\/\d+$/);
  await page.locator('.series-filters button', { hasText: 'MVP' }).click();
  await expect(page).toHaveURL(/s=B/);
  await expect(cards).toHaveCount(1);
  await expect(cards.first().locator('.series-list li')).toHaveCount(data.series[1].items.length);
  await expect(page.locator('#primary-nav a[href="/series"]')).toHaveClass(/active/);
});

// 2026-10-09: 첫 화면은 글 먼저 — 신청 칸·바깥 링크는 첫 화면에 두지 않고, 상담은 메뉴와 아래 칸에서 바로 찾는다
test('첫 화면: 먼저 읽을 글 3편, 신청 칸·바깥 링크 없음, 상담은 바로 찾기', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('.hero');
  await expect(hero.locator('.pick-list li')).toHaveCount(3);
  await expect(hero.locator('input')).toHaveCount(0);
  await expect(hero.locator('a[href^="http"], a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.locator('.site-header .nav-cta')).toHaveAttribute('href', '/consulting#contact');
  await hero.locator('.hero-contact').click();
  await expect(page.locator('#leadName')).toBeInViewport();
  await hero.locator('.pick-list a').first().click();
  await expect(page.locator('.article-body')).toBeVisible();
});

// 2026-10-09: 대표님 문구 「혼자 고민하는 대표에게」는 상담 칸 바로 위, 버튼 없이
test('홈: 혼자 고민하는 대표에게 칸이 상담 진행 바로 위에 있다', async ({ page }) => {
  await page.goto('/');
  const alone = page.locator('#alone');
  await expect(alone.locator('h2')).toHaveText('결정은 결국 내 몫이다.');
  await expect(alone.locator('.mono-body p')).toHaveCount(5);
  await expect(alone.locator('a, button')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector('#alone').nextElementSibling.id)).toBe('process');
});

// ── 2026-10-09 3분 진단·체크표 받기 ── (메일은 실제로 보내지 않는다: api.web3forms.com 을 가로챈다. 진단 결과 DB(firestore)도 가로챈다 — 10/11)
async function fakeForms(page) {
  const sent = [];
  await page.route('https://firestore.googleapis.com/**', async (route) => { sent.push({ firestore: true }); await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
  await page.route('https://api.web3forms.com/**', async (route) => { sent.push(JSON.parse(route.request().postData() || '{}')); await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' }); });
  return sent;
}

test('3분 진단: 아이디어 단계 → 결과·빨간 펜·다음 칸 → 구글 캘린더 1주 뒤 알림 → 모바일 바 D-7', async ({ page }) => {
  const sent = await fakeForms(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.mobile-bar .mb-check')).toHaveText('3분 진단');
  await page.locator('.hero a[href="/check"]').click();   // 2026-11-12: 첫 화면 진단은 글씨 안내로 내림
  await expect(page).toHaveURL(/\/check$/);
  await page.getByRole('button', { name: '진단 시작하기' }).click();
  await page.locator('.answers button').first().click();   // 아이디어 단계
  for (const [k, v] of ['조금', '아니오', '조금', '조금', '아니오', '예', '아니오', '아직 이릅니다', '아직 이릅니다', '아직 이릅니다'].entries()) {
    if (k === 7) {   // 8번 '숫자' 질문: 무엇을 숫자로 치는지 보조 문구가 붙는다 (10/10)
      await expect(page.locator('.qtext')).toContainText('매주 적어 두었나요');
      await expect(page.locator('.qhint')).toContainText('그냥 본 숫자는 빼고');
      await page.screenshot({ path: 'tmp/check-q8-mobile.png' });
    } else await expect(page.locator('.qhint')).toHaveCount(0);
    await page.locator('.answers button', { hasText: new RegExp('^' + v) }).first().click();
  }
  await expect(page.locator('.check .zone')).toContainText('씨앗 구간');
  await expect(page.locator('.check .road .st.on')).toContainText('씨앗');
  await expect(page.locator('.check .score-top')).not.toContainText('점');
  await expect(page.locator('.nextbar')).toContainText('고객 5명 대화');
  await expect(page.locator('.pen .note')).toContainText('직접 만나서');
  await expect(page.locator('.check .posts a')).toHaveCount(2);
  // 다음 단계: 표 한 장은 이메일 없이 바로 PDF
  await expect(page.locator('.ladder a[download]')).toHaveAttribute('href', '/sheets/sood-customer-talk-note.pdf');
  expect(sent.length).toBe(0);   // 로컬에서는 진단 알림 메일을 보내지 않는다
  await page.locator('#note').fill('고객 후보 5명 만나기');
  const gcal = page.getByRole('link', { name: '구글 캘린더에 넣기' });
  const href = await gcal.getAttribute('href');
  expect(href).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
  const p = new URL(href).searchParams;
  expect(p.get('ctz')).toBe('Asia/Seoul');
  expect(p.get('dates')).toMatch(/^\d{8}T090000\/\d{8}T091500$/);
  const url = p.get('details').match(/https:\/\/soodcoach\.com\/check#k=\S+/)[0];
  await page.getByRole('button', { name: '링크만 복사하기' }).click();   // 새 창을 열지 않고 이 기기에 저장
  await page.goto('/');
  await expect(page.locator('.mobile-bar .mb-check')).toHaveText('다시 재기 D-7');
  // 캘린더 링크로 일찍 오면 남은 날 화면 → 할 일 끝냈다고 체크하면 지금 다시 재기 → 달라진 것만 다시 재기
  await page.goto(url.replace('https://soodcoach.com', ''));
  await expect(page.locator('.envelope .wax')).toHaveText('D-7');
  await page.locator('.earlybox input').check();
  await page.getByRole('button', { name: '지금 다시 재기' }).click();
  await expect(page.locator('.oldnote .hand')).toContainText('고객 후보 5명 만나기');
  await page.getByRole('button', { name: '못 했어요' }).click();
  await expect(page.locator('.reply')).toContainText('만나 볼 사람 이름 3개');
  await page.getByRole('button', { name: /달라진 것만 다시 재기/ }).click();
  await page.locator('.answers button').first().click();
  let n = 0;
  while (await page.locator('.answers button', { hasText: /^예$/ }).count()) { await page.locator('.answers button', { hasText: /^예$/ }).click(); n++; if (n > 12) break; }
  expect(n).toBe(9);
  await expect(page.locator('.move')).toHaveText('씨앗→열매');
  await expect(page.locator('.grow > div')).toHaveCount(2);
});

test('3분 진단: 결과에서 상담으로 가면 고민 칸이 채워지고, 한 줄 질문은 진단 상담실로 간다', async ({ page }) => {
  const sent = await fakeForms(page);
  await page.goto('/check');
  await page.getByRole('button', { name: '진단 시작하기' }).click();
  await page.locator('.answers button').nth(1).click();   // 준비 중
  for (let i = 0; i < 10; i++) await page.locator('.answers button', { hasText: /^조금$/ }).click();
  await expect(page.locator('.check .zone')).toContainText('새싹 구간');
  await page.locator('.ask textarea').fill('시간이 없어요');
  await page.getByRole('button', { name: '보내기' }).click();
  await expect(page.locator('.ask .sent')).toBeVisible();
  expect(sent.find((x) => (x.subject || '').includes('[진단 상담실]'))).toBeTruthy();
  const mail = page.locator('.mailme');
  await expect(mail.getByRole('button', { name: '결과 받기' })).toBeDisabled();
  await mail.getByRole('textbox').fill('test@example.com');
  await expect(mail.getByRole('button', { name: '결과 받기' })).toBeDisabled();
  await mail.getByRole('checkbox').check();
  await mail.getByRole('button', { name: '결과 받기' }).click();
  await expect(mail.locator('.sent')).toBeVisible();
  const req = sent.find((x) => (x.subject || '').includes('[진단 결과 요청]'));
  expect(req.replyto).toBe('test@example.com');
  expect(req.message).toContain('이번 주 할 일');
  await page.getByRole('link', { name: /이 결과로 30분 상담 신청하기/ }).click();
  await expect(page.locator('#message')).toHaveValue(/준비도 진단 새싹 구간/);
});

test('글 끝 질문 하나 → 진단이 2번부터 이어지고, 표가 있는 글은 체크표로 간다', async ({ page }) => {
  await page.goto('/articles/224428611517');   // 10/2 유닛 이코노믹스 (돈 → 가격 질문)
  const box = page.locator('.article-check');
  await expect(box.locator('.ac-q')).toHaveText('누가 얼마를 낼지 가격을 정해 봤나요?');
  await expect(box.locator('.ac-sheet')).toHaveAttribute('href', '/free?pick=unit');
  await box.getByRole('button', { name: '조금' }).click();
  await expect(page).toHaveURL(/\/check\?q=4&v=5/);
  await expect(page.locator('.check .progress')).toContainText('1/10');
  await page.locator('.answers button').first().click();
  await expect(page.locator('.check .progress')).toContainText('2/10');
  for (let i = 0; i < 9; i++) await page.locator('.answers button', { hasText: /^예$/ }).click();
  await expect(page.locator('.pen .q')).toContainText('가격');
});

// 2026-12-01: 체크표는 이메일 없이 바로. 이메일은 「새 체크표 알림」을 고른 분만, 그때만 동의 필수
test('체크표 받기: 이메일 없이 바로 PDF, 알림을 고르면 이메일·동의 필수', async ({ page, request }) => {
  const sent = await fakeForms(page);
  await page.goto('/free?pick=deck');
  await expect(page.locator('.card').first()).toContainText('피치덱 12항목 체크표');
  await expect(page.locator('.card.sel')).toHaveCount(1);
  await expect(page.locator('#free-email')).toHaveCount(0);
  await page.getByRole('button', { name: /체크표 받기/ }).click();
  await expect(page.locator('.dl a')).toHaveCount(1);
  expect(sent.length).toBe(0);
  // 알림을 고르면 이메일·동의를 받는다
  await page.goto('/free?pick=deck');
  await page.locator('.consent input').first().check();
  await page.locator('#free-email').fill('test@example.com');
  await page.getByRole('button', { name: /체크표 받기/ }).click();
  await expect(page.locator('.hint-err')).toHaveText('동의에 체크해 주세요.');
  await page.locator('.consent input').nth(1).check();
  await page.getByRole('button', { name: /체크표 받기/ }).click();
  await expect(page.locator('.dl a')).toHaveCount(1);
  expect(sent[0].subject).toContain('[체크표 알림 신청]');
  const href = await page.locator('.dl a').getAttribute('href');
  const res = await request.get(href);
  expect(res.status()).toBe(200);
  expect((await res.body()).slice(0, 4).toString()).toBe('%PDF');
});

test('3분 진단 자리: 메뉴·상담 페이지에서 진단으로 간다', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.site-header .nav-check')).toHaveAttribute('href', '/check');
  await page.goto('/consulting');
  await expect(page.locator('a.contact-email')).toBeVisible();
  await page.locator('.contact-check').click();
  await expect(page).toHaveURL(/\/check$/);
});

// 2026-12-17: 연재 페이지 아래 브런치북 칸 — 책마다 카드 1장, 1화부터 3편, 브런치 원문 새 창, ?s=book 이면 브런치북만
test('연재: 브런치북 칸이 블로그 연재 아래에 보이고 1화부터 차례로 연다', async ({ page }) => {
  const brunch = JSON.parse(readFileSync('public/brunch.json', 'utf8'));
  const names = [...new Set([...(brunch.series || []).map((s) => s.name), ...brunch.posts.filter((p) => p.series).map((p) => p.series)])]
    .filter((n) => brunch.posts.some((p) => p.series === n));
  await page.goto('/series');
  await expect(page.locator('.lead')).toContainText(`브런치북 ${names.length}권`);
  // 고르기 단추는 모두 편 수 (2026-12-17): 전체 = 블로그 연재 편수 + 브런치북 편수, 브런치북 = 브런치북 편수
  const seriesTotal = JSON.parse(readFileSync('public/series.json', 'utf8')).total;
  const bookPosts = brunch.posts.filter((p) => names.includes(p.series)).length;
  await expect(page.locator('.lead')).toContainText(`브런치북 ${names.length}권(${bookPosts}편)`);
  await expect(page.locator('.series-filters button').first()).toHaveText(`전체 ${seriesTotal + bookPosts}`);
  await expect(page.locator('.series-filters button', { hasText: '브런치북' })).toHaveText(`브런치북 ${bookPosts}`);
  const shelf = page.locator('.book-shelf');
  await expect(shelf.locator('h2#book-shelf-h')).toHaveText('브런치북');
  const books = shelf.locator('.book-card');
  await expect(books).toHaveCount(names.length);
  // 블로그 연재 카드 묶음 아래에 있다
  const blogBox = await page.locator('.series-grid').first().boundingBox();
  const shelfBox = await shelf.boundingBox();
  expect(shelfBox.y).toBeGreaterThan(blogBox.y + blogBox.height - 1);
  const b = books.first();
  const items = brunch.posts.filter((p) => p.series === names[0]).sort((x, y) => (x.date < y.date ? -1 : 1));
  await expect(b.locator('h2')).toHaveText(names[0]);
  await expect(b.locator('.series-key')).toHaveText('책');
  await expect(b.locator('.series-count')).toContainText(`${items.length}편`);
  await expect(b.locator('.series-list li')).toHaveCount(3);
  await expect(b.locator('.series-no').first()).toHaveText('1화');
  const link = b.locator('.series-title').first();
  await expect(link).toHaveAttribute('href', items[0].url);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noreferrer');
  await expect(link).not.toContainText(/^(제\s*\d+\s*화|E\d+)/);
  await b.locator('.series-more').click();
  await expect(b.locator('.series-list li')).toHaveCount(items.length);
  // 고르기 단추 「브런치북 M」 → 브런치북만
  await page.locator('.series-filters button', { hasText: '브런치북' }).click();
  await expect(page).toHaveURL(/s=book/);
  await expect(page.locator('.series-card:not(.book-card)')).toHaveCount(0);
  await expect(page.locator('.book-card')).toHaveCount(names.length);
  // 브런치 자료를 못 받아도 블로그 연재는 그대로
  await page.route('**/brunch.json', (r) => r.abort());
  await page.goto('/series');
  await expect(page.locator('.series-card:not(.book-card)')).toHaveCount(6);
  await expect(page.locator('.book-shelf')).toHaveCount(0);
});

// 2026-10-09: 바깥 채널(블로그·브런치·링크드인)·이메일은 바닥글 한 곳. 이메일은 상담 페이지에만, 소개는 경력 아래 작은 한 줄만 (11/12: 상담 페이지 링크드인 한 줄 추가)
test('바깥 링크 정리: 본문에는 채널·이메일이 반복되지 않는다', async ({ page }) => {
  const outside = 'main a[href*="blog.naver.com/ultramsw67"]:not(.article-head a), main a[href*="brunch.co.kr"], main a[href*="linkedin.com"], main a[href^="mailto:"]';
  await page.goto('/');
  await expect(page.locator(outside)).toHaveCount(0);
  await expect(page.locator('footer a[href^="mailto:"]')).toHaveCount(1);
  await page.goto('/consulting');
  await expect(page.locator('main a[href^="mailto:"]')).toHaveCount(1);
  await expect(page.locator('main a[href*="brunch.co.kr"]')).toHaveCount(0);
  // 2026-11-12 지시서 v3 8단계: 상담 페이지는 사례 아래 링크드인 한 줄만 (대표님 선택)
  await expect(page.locator('main a[href*="linkedin.com"]')).toHaveCount(1);
  await expect(page.locator('main .linkedin-line a[href*="linkedin.com"]')).toHaveCount(1);
  await page.goto('/about');
  await expect(page.locator('main a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.locator('main a[href*="linkedin.com"]')).toHaveCount(1);
  await expect(page.locator('.about-channels a')).toHaveCount(3);
  await page.goto('/articles/' + first);
  await expect(page.locator('.article-cta a[href^="mailto:"]')).toHaveCount(0);
  // 규칙 41 예외(2026-12-17 사용자 승인): 연재 페이지의 브런치북 회차 링크만 브런치로 간다
  await page.goto('/series');
  await expect(page.locator('.book-card').first()).toBeVisible();
  await expect(page.locator('main a[href*="brunch.co.kr"]:not(.book-card .series-title), main a[href*="linkedin.com"], main a[href^="mailto:"]')).toHaveCount(0);
});

// 2026-10-09: 홈 '칼럼 전체 보기' 편 수 = 블로그 + 브런치 (글 목록 페이지와 같게)
test('칼럼 수는 어디서나 같은 값(블로그+브런치)', async ({ page }) => {
  const total = posts.length + JSON.parse(readFileSync('public/brunch.json', 'utf8')).posts.length;
  await page.goto('/');
  await expect(page.locator('#columns .section-head a')).toContainText(`(${total}편)`);
  await expect(page.locator('main')).toContainText(`경영 칼럼 ${total}편`);
  await page.goto('/articles');
  await expect(page.locator('.result-count')).toContainText(`${total}편`);
});

// 2026-10-11: 블로그 공지글은 글 목록·검색·칼럼 수에 넣지 않는다 (scripts/blog-notices.json)
// 2026-11-27: 대가를 받고 쓴 글도 같다 (scripts/blog-promo.json)
test('블로그 공지글·대가를 받고 쓴 글은 홈페이지 글에 없다', async ({ page }) => {
  const notices = ['scripts/blog-notices.json', 'scripts/blog-promo.json'].flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));
  const search = readFileSync('public/search.json', 'utf8');
  for (const n of notices) {
    expect(posts.some((p) => p.id === n.logNo)).toBeFalsy();
    expect(search.includes(n.logNo)).toBeFalsy();
  }
  await page.goto('/articles');
  for (const n of notices) await expect(page.locator(`a[href$="/articles/${n.logNo}"]`)).toHaveCount(0);
});

// 2026-11-12 지시서 v3 2단계: 상품 칸 단추를 누르면 서식에 그 상품이 골라져 있고, 보내면 상품·단계가 함께 간다 (실제 메일은 가로챔)
test('상담: 상품 칸 단추 → 서식에 상품이 골라지고 상품·단계가 함께 전송된다', async ({ page }) => {
  const sent = [];
  await page.route('https://api.web3forms.com/**', async (route) => { sent.push(JSON.parse(route.request().postData() || '{}')); await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' }); });
  await page.goto('/consulting');
  await page.locator('#offer-4weeks a.button').click();
  await expect(page.locator('#product')).toHaveValue('4주 자문');
  await page.locator('#name').fill('테스트');
  await page.locator('#email').fill('test@example.com');
  await page.locator('#stage').selectOption('아이디어');
  await page.locator('#message').fill('시험');
  await page.getByRole('button', { name: '상담 요청 보내기' }).click();
  await expect(page.locator('.form-status')).toContainText('1~2일');
  expect(sent).toHaveLength(1);
  expect(sent[0].product).toBe('4주 자문');
  expect(sent[0].stage).toBe('아이디어');
  expect(sent[0].subject).toContain('4주 자문');
});

// 2026-11-12 지시서 v3 3단계: 홈·상담 페이지 윗부분에 익명 사례 4장. 2026-12-03 후기 모집 칸·「사례 모집」 항목 삭제 — 다시 넣지 않는다
test('사례: 홈 첫 화면 다음과 상담 페이지 위에 익명 사례 4장, 후기 모집 칸은 없다', async ({ page }) => {
  await page.goto('/');
  const ids = await page.locator('main > section, #root section').evaluateAll((els) => els.map((e) => e.id).filter(Boolean));
  expect(ids.indexOf('cases')).toBeLessThan(ids.indexOf('doors'));
  await expect(page.locator('#cases .case-card')).toHaveCount(4);
  await expect(page.locator('#cases h2')).toHaveText('이런 문제를 함께 풀었습니다');
  await expect(page.locator('#cases')).not.toContainText('후기 모집');
  await page.goto('/consulting');
  const order = await page.locator('section[id]').evaluateAll((els) => els.map((e) => e.id));
  expect(order.indexOf('cases')).toBeLessThan(order.indexOf('offers'));
  await expect(page.locator('#cases')).not.toContainText('후기 모집');
  await expect(page.locator('#cases h2')).toHaveText('이런 문제를 함께 풀었습니다');
  await expect(page.locator('#product option', { hasText: '사례 모집' })).toHaveCount(0);
});

// 2026-11-12 지시서 v3 4단계: 첫 화면 주 단추는 초기 상담(상품이 골라짐), 경력 한 줄, 사진·빈 목소리 자리 없음
// 2026-12-01: 3분 진단을 초기 상담 옆 두 번째 단추로 다시 올림 (11월 진단 시작 4명)
test('홈 첫 화면: 경력 한 줄, 초기 상담 단추와 3분 진단 단추', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('.hero');
  await expect(hero.locator('.hero-career')).toContainText('인터랙티비 대표이사 19년');
  await expect(hero.locator('.actions .button')).toHaveCount(2);
  await expect(hero.locator('.actions .button').first()).toHaveText(/초기 상담 30분 신청/);
  await expect(hero.locator('audio, .hero-hand')).toHaveCount(0);
  await expect(hero.locator('.actions a[href="/check"]')).toBeVisible();
  await hero.getByRole('link', { name: '초기 상담 30분 신청' }).click();
  await expect(page).toHaveURL(/consulting#contact/);
  await expect(page.locator('#product')).toHaveValue('초기 상담 30분');
});

// 2026-11-12 지시서 v3 5단계: 글·글 목록·연재 목록 아래 같은 자문 안내(보수 보임), 글 분류가 맞으면 서식에 분야가 골라짐
test('칼럼 하단: 금액 없는 자문 안내, 분류에 맞는 분야가 골라진다', async ({ page }) => {
  const inv = posts.find((p) => p.category === '투자유치·정부지원사업');
  await page.goto('/articles/' + inv.id);
  const cta = page.locator('.article-cta');
  await expect(cta).toContainText('보수를 받지 않습니다');
  await expect(cta).not.toContainText(/\d+,?\d*원|만 원/);
  await expect(cta).not.toContainText('커피챗');
  await cta.getByRole('link', { name: '자문 문의' }).click();
  await expect(page).toHaveURL(/consulting#contact/);
  await expect(page.locator('#service')).toHaveValue('투자 · 정부지원');
  for (const path of ['/articles', '/series']) {
    await page.goto(path);
    await expect(page.locator('.list-cta .article-cta')).toContainText('초기 상담 30분');
  }
});

// 2026-11-12 지시서 v3 7단계: 글 위 표지는 글씨 카드, 네이버 그림을 불러오지 못해도 검은 네모가 없다
// 2026-11-27: 홈·글 목록 카드에는 표지를 두지 않는다 — 제목이 카드에 한 번만 나온다
test('표지: 카드는 제목 한 번만, 글 세 편 위는 글씨 카드, 그림이 막혀도 표지가 보인다', async ({ page }) => {
  await page.route('https://postfiles.pstatic.net/**', (r) => r.abort());
  await page.goto('/');
  const home = page.locator('.post-grid .post-card').first();
  await expect(home.locator('h3')).toHaveText(posts[0].title);
  await expect(home.locator('.post-thumb, .text-cover, img')).toHaveCount(0);
  await page.goto('/articles');
  const cards = page.locator('.post-grid .post-card');
  await expect(cards.first().locator('h3')).toBeVisible();
  expect(await cards.locator('.text-cover').count()).toBe(0);
  for (const p of posts.slice(0, 3)) {
    await page.goto('/articles/' + p.id);
    await expect(page.locator('.text-cover.big .tc-title')).toHaveText(p.title);
    if (p.thumb) await expect(page.locator(`.article-body img[src="${p.thumb}"]`)).toHaveCount(0);
  }
});

// 2026-11-12 지시서 v3 8단계: 상담에서 링크드인으로 가는 길, 소개·자료 받기에 예전 문구(커피챗·코칭)가 없다
test('상담·소개·자료 받기: 링크드인 길과 자문 문구', async ({ page }) => {
  await page.goto('/consulting');
  await expect(page.locator('#cases .linkedin-line a')).toHaveAttribute('href', /linkedin\.com\/in\//);
  for (const path of ['/about', '/free', '/']) {
    await page.goto(path);
    await expect(page.locator('main, #root').first()).not.toContainText(/커피챗|코칭/);
  }
  await page.goto('/about');
  await expect(page.getByRole('link', { name: '자문 문의하기' })).toBeVisible();
});

// 2026-11-12 배포 전 확정: 상담 상품 칸에 빈칸 표시([보수]·[부가세]·[화상/대면])가 남아 있지 않다
test('상담 상품: 빈칸 표시 없음, 4주 자문은 문의, 화상·대면 모두 가능', async ({ page }) => {
  await page.goto('/consulting');
  const offers = page.locator('#offers');
  await expect(offers).not.toContainText(/\[[^\]]*\]/);
  await expect(offers).not.toContainText(/\d+,?\d*원|만 원/);
  await expect(offers.locator('.fee-rules li')).toHaveCount(3);
  await expect(offers).not.toContainText('성공보수');
  await expect(offers).toContainText('화상·대면 모두 가능');
  await expect(offers).not.toContainText('부가세');
});

// 2026-12-08 대표님 결정: 공헌이익·ROAS 글 끝 안내 칸 → 90분 자문, 계기(from)가 상담 폼에 담긴다. 금액·이메일·utm 없음
test('글 끝 90분 자문 안내: 공헌이익·ROAS 글만 덮어쓰고, 계기가 서식에 담긴다', async ({ page }) => {
  for (const [id, from] of [['224488757321', 'margin'], ['224466365137', 'roas']]) {
    await page.goto('/articles/' + id);
    const cta = page.locator('.article-cta');
    await expect(cta).toContainText('90분 자문에서 상품 하나의 숫자를 함께 검토합니다');
    await expect(cta.locator('a')).toHaveAttribute('href', `/consulting?from=${from}#contact`);
    await expect(cta.locator('a')).toHaveText('90분 자문 안내 보기 →');
    await expect(cta.locator('a[href^="mailto:"], a[href^="http"], a[href*="utm_"]')).toHaveCount(0);
    await expect(cta).not.toContainText(/\d+,?\d*원|만 원/);
  }
  const other = posts.find((p) => !['224488757321', '224466365137'].includes(p.id));
  await page.goto('/articles/' + other.id);
  await expect(page.locator('.article-cta').getByRole('link', { name: '자문 문의' })).toBeVisible();

  const sent = [];
  await page.route('https://api.web3forms.com/**', async (route) => { sent.push(JSON.parse(route.request().postData() || '{}')); await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' }); });
  await page.goto('/articles/224488757321');
  await page.locator('.article-cta a').click();
  await expect(page).toHaveURL(/\/consulting\?from=margin#contact$/);
  await expect(page.locator('input[name="trigger"]')).toHaveValue('공헌이익 글');
  await expect(page.locator('#product')).toHaveValue('1회 자문 90분');
  await page.locator('#name').fill('테스트');
  await page.locator('#email').fill('test@example.com');
  await page.locator('#stage').selectOption('아이디어');
  await page.locator('#message').fill('시험');
  await page.getByRole('button', { name: '상담 요청 보내기' }).click();
  await expect(page.locator('.form-status')).toContainText('1~2일');
  expect(sent[0]['계기']).toBe('공헌이익 글');

  await page.goto('/consulting?from=roas#contact');
  await expect(page.locator('input[name="trigger"]')).toHaveValue('ROAS 글');
  await page.goto('/consulting?from=xyz');
  await expect(page.locator('input[name="trigger"]')).toHaveCount(0);
});

// 2026-12-08: 상담 흐름(초기 상담 → 90분 자문 뒤 한 장 → 4주 자문), 90분 자문 예시 주제, 첫 화면 소개 두 줄
test('상담 흐름 문구·90분 자문 예시·첫 화면 소개', async ({ page }) => {
  await page.goto('/consulting');
  await expect(page.locator('main, #root').first()).not.toContainText('첫 시간에');
  await expect(page.locator('#process .entry-offer')).toContainText('90분 자문을 마친 뒤에는 판단 근거와 다음에 할 일을 한 장으로 정리해 드립니다');
  await expect(page.locator('#offer-single .offer-example')).toContainText('예: 상품별 마진과 광고비 검토');
  await expect(page.locator('#offer-single')).toContainText('상담 뒤 안내');
  await page.goto('/');
  await expect(page.locator('.hero .lead')).toContainText('회사를 창업해 투자 유치부터 매각까지 이끌었습니다.');
  await expect(page.locator('.hero .lead')).toContainText('초기 기업 대표와 가격, 마진, 현금흐름을 같이 봅니다.');
  await expect(page.locator('#process .entry-offer')).not.toContainText('첫 시간에');
});

test('3분 진단 첫 화면: 휴대폰에서 시작 단추가 첫 화면 안, 부담 덜어 주는 말, 결과 예시 미리보기 (2026-12-18 시안)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/check');
  const btn = page.getByRole('button', { name: '진단 시작하기' });
  const box = await btn.boundingBox();
  expect(box.y + box.height).toBeLessThan(844 - 90);   // 아래 고정 바(약 80px)에 가리지 않는다
  await expect(page.locator('.check .ease')).toHaveText(/질문 10개.*약 3분.*무료.*가입·연락처 없이/);
  await expect(page.locator('.check .preview .ex')).toHaveText('예시 화면');
  await expect(page.locator('.check .preview .road .st.on')).toContainText('새싹');
  await expect(page.locator('.check .preview .pv-list li')).toHaveCount(3);
  await expect(page.locator('.check .privacy')).toContainText('결과 요약만 이름 없이 수드에게 전달됩니다');
  await btn.click();
  await expect(page.locator('.check .qtext')).toHaveText('지금 어느 단계인가요?');
});
