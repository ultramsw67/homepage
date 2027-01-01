// 옵시디언 vault 의 네이버 블로그 발행글(md) → public/posts/*.json + sitemap.xml
// 실행: node scripts/import-blog.mjs [vault 블로그 폴더]
// 기본 폴더: C:\Obsidian\tomwiki\10_블로그\네이버
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, offContent } from './describe.mjs';

const SRC = resolve(process.argv[2] || 'C:/Obsidian/tomwiki/10_블로그/네이버');
const OUT = resolve('public/posts');
const SITE = 'https://soodcoach.com';

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (name.endsWith('.md')) out.push(p);
  }
  return out;
}

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) return null;
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    let v = line.slice(i + 1).trim();
    if (/^".*"$/.test(v)) v = JSON.parse(v);
    meta[line.slice(0, i).trim()] = v;
  }
  return { meta, body: m[2] };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 마크다운 이스케이프(역슬래시+[ ] _ * 등)는 글자 그대로 보이게 숫자 엔티티로 바꾼다 — 10/9 요약·본문에 역슬래시가 그대로 보이던 문제
const MD_ESC = /\\([\\`*_{}\[\]()#+\-.!|~])/g;
const unescapeMd = (t) => t.replace(MD_ESC, (m, c) => `&#${c.charCodeAt(0)};`);

function inline(s) {
  let t = unescapeMd(esc(s));
  t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[\s(])_([^_]+?)_(?=[\s).,!?]|$)/g, '$1<em>$2</em>');
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  t = t.replace(/(^|[^"'>])(https?:\/\/[^\s<]+)/g, (m, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noreferrer">${url}</a>`);
  return t;
}

function toHtml(body, title) {
  const lines = body.split(/\r?\n/);
  const html = [];
  let firstImage = '';
  let excerptFromQuote = '';
  let started = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!started) {
      if (line.startsWith('# ')) continue;
      if (line.startsWith('> ')) { excerptFromQuote = line.slice(2).trim(); continue; }
      if (line.startsWith('원문:')) { started = true; continue; }
      if (line === '') continue;
      started = true;
    }
    if (line === '' || line === '__' || line === '_' || line === '\\' ) continue;
    // 네이버 책·링크 카드: "[" 줄 ~ "](주소)" 줄 사이에 그림·제목·저자가 여러 줄로 저장된다 → 한 덩어리 링크 카드로 (10/9, 58편)
    if (line === '[') {
      let k = i + 1;
      while (k < lines.length && k - i < 20 && !/^\]\(/.test(lines[k].trim())) k++;
      const close = (lines[k] || '').trim().match(/^\]\((\S+)\)$/);
      if (close) {
        const inner = lines.slice(i + 1, k).map((l) => l.trim()).filter(Boolean);
        const pic = inner.map((l) => l.match(/^!\[[^\]]*\]\((\S+?)\)$/)).find(Boolean);
        const texts = inner.filter((l) => !/^!\[/.test(l)).map((l) => unescapeMd(esc(l)));
        html.push(`<a class="link-card" href="${esc(close[1])}" target="_blank" rel="noreferrer">${pic ? `<img src="${esc(pic[1])}" alt="${texts[0] || ''}" loading="lazy" referrerpolicy="no-referrer" />` : ''}<span>${texts[0] ? `<strong>${texts[0]}</strong>` : ''}${texts.slice(1).map((t) => `<small>${t}</small>`).join('')}</span></a>`);
        i = k;
        continue;
      }
    }
    if (/^\*\s\*\s\*$/.test(line) || /^-{3,}$/.test(line) || /^_{3,}$/.test(line)) { html.push('<hr />'); continue; }
    // 네이버 대표 이미지(썸네일)는 "[![](주소)](#)" 처럼 링크로 감싸 저장된다 → 그림으로 읽어야 홈페이지 썸네일이 블로그와 같다 (10/26)
    const img = line.match(/^!\[([^\]]*)\]\((\S+?)\)$/) || line.match(/^\[!\[([^\]]*)\]\((\S+?)\)\]\(\S*\)$/);
    if (img) {
      const url = img[2];
      if (!firstImage) firstImage = url;
      let caption = '';
      let j = i + 1;
      while (j < lines.length && lines[j].trim() === '') j++;
      const next = (lines[j] || '').trim();
      if (next && next.length <= 60 && !/^!\[/.test(next) && !/^\*\s\*\s\*$/.test(next) && !/^\d+\.\s/.test(next) && !/^[가-힣]\)\s/.test(next) && !/^#/.test(next) && !/[.。!?]$/.test(next)) { caption = next; i = j; }
      html.push(`<figure><img src="${esc(url)}" alt="${unescapeMd(esc((caption || title).replace(/\*\*/g, '')))}" loading="lazy" referrerpolicy="no-referrer" />${caption ? `<figcaption>${inline(caption)}</figcaption>` : ''}</figure>`);
      continue;
    }
    if (/^#[^\s#]/.test(line) && line.split(/\s+/).every((w) => w.startsWith('#'))) {
      html.push(`<p class="post-tags">${line.split(/\s+/).map((w) => `<span>${unescapeMd(esc(w))}</span>`).join(' ')}</p>`);
      continue;
    }
    if (/^\d{1,2}\.\s\S/.test(line) && line.length <= 80) { html.push(`<h2>${inline(line)}</h2>`); continue; }
    if (/^[가-힣]\)\s\S/.test(line) && line.length <= 80) { html.push(`<h3>${inline(line)}</h3>`); continue; }
    if (/^#{1,3}\s/.test(line)) { const lvl = Math.min(3, line.match(/^#+/)[0].length + 1); html.push(`<h${lvl}>${inline(line.replace(/^#+\s/, ''))}</h${lvl}>`); continue; }
    if (/^>\s/.test(line)) { html.push(`<blockquote>${inline(line.slice(2))}</blockquote>`); continue; }
    if (/^[-*]\s\S/.test(line)) {
      const items = [line];
      while (i + 1 < lines.length && /^[-*]\s\S/.test(lines[i + 1].trim())) items.push(lines[++i].trim());
      html.push(`<ul>${items.map((it) => `<li>${inline(it.replace(/^[-*]\s/, ''))}</li>`).join('')}</ul>`);
      continue;
    }
    if (/^\|.*\|$/.test(line)) {
      const rows = [line];
      while (i + 1 < lines.length && /^\|.*\|$/.test(lines[i + 1].trim())) rows.push(lines[++i].trim());
      const cells = rows.filter((r) => !/^\|[\s:-|]+\|$/.test(r)).map((r) => r.slice(1, -1).split('|').map((c) => c.trim()));
      if (cells.length) html.push(`<table><thead><tr>${cells[0].map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${cells.slice(1).map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    html.push(`<p>${inline(line)}</p>`);
  }
  return { html: html.join('\n'), firstImage, excerptFromQuote };
}

// 글 목록 카드 요약 (110자까지)
function excerptOf(html, quote) {
  const truncated = /(\.\.\.|…)\s*$/.test(quote);
  let t = quote.replace(/\s*[…\.]{0,3}$/, '');
  if (truncated || t.length < 20) {
    const ps = [...html.matchAll(/<p>(.*?)<\/p>/g)].map((m) => m[1].replace(/<[^>]+>/g, '')).filter((p) => p.length > 30);
    t = ps[0] || t;
  }
  t = t.replace(MD_ESC, '$1').replace(/&#(\d+);/g, (m, c) => String.fromCharCode(Number(c)));
  t = t.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  if (t.length > 110) t = t.slice(0, 108).replace(/\s+\S*$/, '') + '…';
  // 인사말·자기소개·연재 안내로 시작하면 글의 첫 내용으로 바꾼다. 판정도 뽑는 법도 검색 설명과 같은 것을 쓴다 (2027-01-01)
  if (offContent(t)) t = describe(html, { min: 50, max: 110 });
  return t;
}

// 블로그 공지글은 홈페이지 글 목록·칼럼 수에서 뺀다 (2026-10-11 대표님 지시 "앞으로도 그렇게")
// 네이버 공지 목록을 읽어 scripts/blog-notices.json 에 쌓는다 — 한 번 공지였던 글은 공지를 내려도 계속 뺀다.
// 다시 넣고 싶은 글은 이 파일에서 지운다. 네이버를 못 읽으면 저장된 목록만 쓴다.
const NOTICE_FILE = resolve('scripts/blog-notices.json');
const notices = existsSync(NOTICE_FILE) ? JSON.parse(readFileSync(NOTICE_FILE, 'utf8')) : [];
try {
  const res = await fetch('https://m.blog.naver.com/api/blogs/ultramsw67/notice-post-list', {
    headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://m.blog.naver.com/ultramsw67' },
    signal: AbortSignal.timeout(10000),
  });
  const list = (await res.json())?.result?.noticePostViewList || [];
  for (const n of list) {
    if (!notices.some((x) => x.logNo === String(n.logNo))) notices.push({ logNo: String(n.logNo), title: n.title, added: new Date().toISOString().slice(0, 10) });
  }
  writeFileSync(NOTICE_FILE, JSON.stringify(notices, null, 2) + '\n');
} catch (e) {
  console.warn(`네이버 공지 목록을 못 읽었습니다 (${e.message}) — 저장된 공지 ${notices.length}개만 뺍니다`);
}
const noticeIds = new Set(notices.map((x) => x.logNo));

// 대가를 받고 쓴 홍보 글은 홈페이지 글 목록·칼럼 수에 넣지 않는다 (2026-11-27 대표님 지시)
// ① scripts/blog-promo.json 에 logNo 를 직접 적거나 ② 글 앞부분(첫 15줄)에 대가 표시 문구가 있으면 자동으로 빼고 그 파일에 쌓는다.
// 다시 넣고 싶은 글은 파일에서 지우고, 글의 대가 표시 문구도 확인한다.
const PROMO_FILE = resolve('scripts/blog-promo.json');
const promos = existsSync(PROMO_FILE) ? JSON.parse(readFileSync(PROMO_FILE, 'utf8')) : [];
// 일반 글에도 나오는 낱말(유료 광고·협찬 등)은 넣지 않는다 — 11/27 시험에서 「유료 광고보다 먼저 할 일」 같은 글이 잘못 걸렸다.
// 대가 표시는 이 문장 꼴로 쓴다: "○○와 협업해 작성한 글입니다" / "소정의 원고료를 받아 작성했습니다" / "[원고료 지원] 이 글은 원고료를 지원받아 작성했습니다"
// 마지막 꼴은 2027-01-01 추가 — 11/30 글 1편이 걸리지 않아 홈페이지에 실려 있었다 (노트에는 대괄호 앞에 역슬래시가 붙는다)
const PROMO_MARK = /원고료를 (?:지원 ?)?받|\[원고료 지원\\?\]|소정의 원고료|대가를 받고 작성|대가를 받아 작성|협업해 작성한 글|협업하여 작성한 글/;
const isPromo = (body) => PROMO_MARK.test(body.split(/\r?\n/).filter((l) => l.trim()).slice(0, 15).join('\n'));

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const posts = [];
let skippedNotices = 0;
let skippedPromos = 0;
for (const file of walk(SRC)) {
  const parsed = parseFrontmatter(readFileSync(file, 'utf8'));
  if (!parsed || parsed.meta.type !== 'blog-post' || !parsed.meta.logNo) continue;
  if (noticeIds.has(String(parsed.meta.logNo))) { skippedNotices++; continue; }
  const { meta, body } = parsed;
  const logNo = String(meta.logNo);
  if (promos.some((x) => x.logNo === logNo)) { skippedPromos++; continue; }
  if (isPromo(body)) {
    promos.push({ logNo, title: meta.title, added: new Date().toISOString().slice(0, 10), how: '대가 표시 문구 자동 감지' });
    skippedPromos++;
    continue;
  }
  const { html, firstImage, excerptFromQuote } = toHtml(body, meta.title);
  const post = {
    id: String(meta.logNo),
    title: meta.title,
    date: meta.date,
    category: meta.category || 'Etc',
    url: meta.url,
    comments: Number(meta.comments || 0),
    excerpt: excerptOf(html, excerptFromQuote),
    thumb: firstImage,
    words: html.replace(/<[^>]+>/g, '').length,
  };
  writeFileSync(join(OUT, `${post.id}.json`), JSON.stringify({ ...post, html }));
  posts.push(post);
}
posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
writeFileSync(join(OUT, 'index.json'), JSON.stringify(posts));
writeFileSync(PROMO_FILE, JSON.stringify(promos, null, 2) + '\n');

const today = new Date().toISOString().slice(0, 10);
const newest = posts[0]?.date || today;
const urls = [
  { u: '/', m: newest, f: 'daily', p: '1.0' },
  { u: '/articles', m: newest, f: 'daily', p: '0.9' },
  { u: '/series', m: newest, f: 'weekly', p: '0.8' },
  { u: '/about', m: today, f: 'monthly', p: '0.6' },
  { u: '/consulting', m: today, f: 'monthly', p: '0.6' },
  { u: '/check', m: today, f: 'monthly', p: '0.7' },
  { u: '/free', m: today, f: 'monthly', p: '0.5' },
  // 개별 글은 여기 넣지 않는다 — 네이버도 읽는 파일이다. 구글에 알릴 글은 prerender.mjs 가 sitemap-articles.xml 에 따로 쓴다 (2027-01-01)
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((x) => `  <url><loc>${SITE}${x.u}</loc><lastmod>${x.m}</lastmod><changefreq>${x.f}</changefreq><priority>${x.p}</priority></url>`).join('\n')}\n</urlset>\n`;
writeFileSync(resolve('public/sitemap.xml'), sitemap);

const byCat = posts.reduce((a, p) => ((a[p.category] = (a[p.category] || 0) + 1), a), {});
console.log(`imported ${posts.length} posts from ${SRC} (공지글 ${skippedNotices}편 · 대가 받은 홍보 글 ${skippedPromos}편 제외)`);
console.log(byCat);
if (!existsSync(join(OUT, 'index.json'))) process.exit(1);

// 본문 검색 자료도 함께 다시 만든다 (public/search.json)
await import('./build-search.mjs');
