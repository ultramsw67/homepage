export const CATEGORY_LABELS = {
  '사업모델·가격-전략': '사업모델·가격 전략',
  '투자유치·정부지원사업': '투자유치·정부지원사업',
  '1인-기업-AI-활용': '1인 기업 AI 활용',
  'MVP·PMF-실전-전술': 'MVP·PMF 실전 전술',
  '창업자-멘탈·조직': '창업자 멘탈·조직',
  'Startup_Business': '기타',
  '에피소드': '에피소드',
  '창업-현장': '창업 현장',
};

export const CATEGORY_ORDER = ['사업모델·가격-전략', '투자유치·정부지원사업', '1인-기업-AI-활용', 'MVP·PMF-실전-전술', '창업자-멘탈·조직'];

export const label = (c) => CATEGORY_LABELS[c] || c;

export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${y}.${m}.${d}`;
}

// 글을 주제별로 묶는다: [[주제, 글들], …] — 주제 차례는 CATEGORY_ORDER, 나머지는 이름순. 묶음 안의 글 차례는 받은 그대로
export function byTopic(posts) {
  const groups = new Map();
  for (const p of posts) { if (!groups.has(p.category)) groups.set(p.category, []); groups.get(p.category).push(p); }
  const rest = [...groups.keys()].filter((c) => !CATEGORY_ORDER.includes(c)).sort();
  return [...CATEGORY_ORDER, ...rest].filter((c) => groups.has(c)).map((c) => [c, groups.get(c)]);
}

// 글 아래 「이어서 읽기」 3편 (2027-01-01) → Map(글 번호 → 글 3편, 새 글부터)
// 화면(ArticleDetail)·미리 만든 HTML(prerender.mjs)·빌드 검사(check-seo.mjs)가 이 함수 하나를 함께 쓴다.
// 고르는 차례: ① 같은 주제의 바로 앞 글과 뒤 글 ② 주제에 혼자뿐인 글을 맡았으면 그 글 ③ 같은 주제에서 날짜가 가까운 글 ④ 다른 주제에서 날짜가 가까운 글
// ①과 ②가 늘 먼저 들어가므로, 새 주제의 글이 한 편만 들어와도 모든 글이 다른 글에서 링크를 받는다.
// 날짜와 글 번호만 보고 정하므로 글이 그대로면 몇 번을 빌드해도 결과가 같다.
export function nextReads(posts, count = 3) {
  const line = [...posts].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
  const at = new Map(line.map((p, i) => [p, i]));
  const day = (p) => Date.parse(p.date) / 864e5 || 0;
  // list 의 i 번째 글에서 날짜가 가까운 차례로 하나씩 (똑같이 가까우면 새 글 먼저)
  function* near(list, i) {
    const t = day(list[i]);
    let older = i - 1;
    let newer = i + 1;
    while (older >= 0 || newer < list.length) {
      const back = older >= 0 ? t - day(list[older]) : Infinity;
      const ahead = newer < list.length ? day(list[newer]) - t : Infinity;
      yield ahead <= back ? list[newer++] : list[older--];
    }
  }
  const topics = byTopic(line).map(([, list]) => list);
  const sides = new Map(topics.flatMap((list) => list.map((p, i) => [p, [list[i - 1], list[i + 1]].filter(Boolean)])));
  const guests = new Map(line.map((p) => [p, []]));
  for (const [lone, ...others] of topics) {
    if (others.length) continue;
    for (const host of near(line, at.get(lone))) {
      if (sides.get(host).length + guests.get(host).length < count) { guests.get(host).push(lone); break; }
    }
  }
  const reads = new Map();
  for (const list of topics) {
    list.forEach((p, i) => {
      const picks = new Set([...sides.get(p), ...guests.get(p)]);
      for (const nearby of [near(list, i), near(line, at.get(p))]) for (const q of nearby) { if (picks.size >= count) break; picks.add(q); }
      reads.set(p.id, [...picks].sort((a, b) => at.get(b) - at.get(a)));
    });
  }
  return reads;
}

let indexPromise;
export function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetch('/posts/index.json', { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error('index ' + r.status);
      return r.json();
    }).catch((e) => { indexPromise = undefined; throw e; });
  }
  return indexPromise;
}

// 브런치 글 (public/brunch.json) — 목록에 함께 보여 주고, 읽기는 브런치 원문에서
let brunchPromise;
export function loadBrunch() {
  if (!brunchPromise) {
    brunchPromise = fetch('/brunch.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return brunchPromise;
}

// 브런치 글을 글 카드가 아는 모양으로 바꾼다 (id 없음 · 바깥 링크)
export const toBrunchPost = (b) => ({
  id: 'br' + b.no,
  channel: 'brunch',
  href: b.url,
  title: b.title,
  date: b.date,
  excerpt: b.sub || b.excerpt,
  thumb: b.thumb,
  category: b.series || '단편',
  series: b.series || null,
  like: b.like,
});

// 본문 검색 자료 (public/search.json, 글 번호 → 소문자로 눌러 놓은 본문 글자).
// 1.6MB 라 첫 화면에서는 받지 않고, 검색창을 누르거나 검색어가 들어올 때 한 번만 받는다.
// 못 받으면 null 을 돌려 제목·요약 검색으로 조용히 되돌아간다.
let searchPromise;
export function loadSearch() {
  if (!searchPromise) {
    searchPromise = fetch('/search.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => { searchPromise = undefined; return null; });
  }
  return searchPromise;
}

const postCache = new Map();
export function loadPost(id) {
  if (!/^\d+$/.test(id)) return Promise.resolve(null);
  if (!postCache.has(id)) {
    postCache.set(id, fetch(`/posts/${id}.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => { postCache.delete(id); return null; }));
  }
  return postCache.get(id);
}

// 사례 연재 6개 (public/series.json, scripts/import-series.mjs 가 vault 연재 목록에서 만든다)
let seriesPromise;
export function loadSeries() {
  if (!seriesPromise) {
    seriesPromise = fetch('/series.json', { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error('series ' + r.status);
      return r.json();
    }).catch((e) => { seriesPromise = undefined; throw e; });
  }
  return seriesPromise;
}

// 브런치북 (2026-12-17) — public/brunch.json 의 series(이름·편수)와 posts[].series 로 만든다.
// 새 책·새 회차는 brunch.json 이 갱신되면 저절로 더해진다. 못 받으면 빈 목록(블로그 연재는 그대로).
// brunch.json 에 완결 정보가 없어 지금 완결된 두 권만 적어 둔다. 새 책은 기본으로 완결 표시를 하지 않는다.
const BOOK_DONE = new Set(['런웨이 12주, 1000억의 증명', '온라인 쇼핑몰의 데이터 경영 전략']);
// 한 줄 소개 (임시 문구). 소개가 없는 새 책은 소개 줄을 비운다.
const BOOK_DESC = {
  '런웨이 12주, 1000억의 증명': '번 레이트부터 텀시트까지, 투자 유치 12주를 한 회사 이야기로 따라갑니다.',
  '온라인 쇼핑몰의 데이터 경영 전략': '고객의 소리, 광고 수익률, 이탈, 리텐션까지 쇼핑몰 데이터를 경영 판단으로 바꾸는 법을 다룹니다.',
};
// 「제1화.」「제10화(최종).」「E01.」 꼴의 앞머리를 뗀다
export const bookTitle = (t) => t.replace(/^\s*(제\s*\d+\s*화(\s*\([^)]*\))?|E\d+)\s*[.:]\s*/, '').trim() || t;

export function toBrunchBooks(brunch) {
  if (!brunch || !Array.isArray(brunch.posts)) return [];
  const names = (brunch.series || []).map((s) => s.name);
  for (const p of brunch.posts) if (p.series && !names.includes(p.series)) names.push(p.series);
  return names.map((name, i) => {
    const items = brunch.posts
      .filter((p) => p.series === name)
      .sort((a, b) => (a.date === b.date ? a.no - b.no : a.date < b.date ? -1 : 1))
      .map((p, n) => ({ id: 'br' + p.no, no: n + 1, date: p.date, url: p.url, title: bookTitle(p.title) }));
    return { key: 'book' + (i + 1), name, desc: BOOK_DESC[name] || '', done: BOOK_DONE.has(name), items };
  }).filter((b) => b.items.length > 0);
}

export function loadBrunchBooks() {
  return loadBrunch().then(toBrunchBooks).catch(() => []);
}
