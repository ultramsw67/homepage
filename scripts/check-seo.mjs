// 빌드 검사: prerender 뒤에 dist/ 의 모든 페이지를 검사하고, 하나라도 틀리면 실패(종료 코드 1)해서 배포를 멈춘다 — 2026-10-05
// 검사: <title> 1개 · <h1> 1개 · description 50자 이상 · 본문 200자 이상 · canonical(열린 글과 나머지 쪽은 자기 주소, 닫힌 글은 네이버 원문)
//       · JSON-LD 파싱 · og:image 가 이 사이트 파일이면 dist 에 실제로 있는지 · favicon.ico 존재
//       · 설명 3곳(description·og·twitter)이 같고, JSON-LD·rss.xml·llms.txt 까지 깨진 글자(&#91; &amp;#91; 등)가 없다 (2027-01-01)
//       · 글 설명이 인사말·자기소개·연재 안내·사이트 주소로 시작하지 않는다 (2027-01-01, 기준은 describe.mjs 의 badStart)
//       · 칼럼 열기(2027-01-01, scripts/open-articles.json): JSON-LD 의 원본 주소가 canonical 과 같은 규칙이고, 네이버 원문 링크가 남아 있다
//         · sitemap-articles.xml = 열렸고 검색 제외가 아닌 글 전부, 날짜는 글 날짜 · sitemap.xml 에는 개별 글이 없다
//         · robots.txt 의 네이버 로봇(Yeti) /articles/ 차단이 살아 있다 (없으면 네이버가 블로그 원문 대신 홈페이지 사본을 보여 준다)
//         · 글마다 「이어서 읽기」가 정해진 3편이고, 모든 글이 다른 글에서 링크를 받고, /articles 에 모든 글 링크가 있다
// 알리기만 하고 배포는 막지 않는 것: 글 설명이 80~155자 밖이거나 안부 인사로 시작 · 글 목록 요약과 검색 자료에 남은 글자 표시 · except 에 적힌 없는 글 번호
// 실행: node scripts/check-seo.mjs  (package.json build 맨 끝에서 자동 실행)
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { nextReads } from '../src/lib/posts.js';
import { badStart, decode, greets, hasEntity, offContent } from './describe.mjs';
import { readOpen } from './open-articles.mjs';

const SITE = 'https://soodcoach.com';
const DIST = resolve('dist');
const SKIP = new Set(['404.html']);   // noindex 페이지
const SKIP_DIRS = new Set(['dashboard', 'assets', 'posts']);   // 잠긴 대시보드·빌드 산출물

const pages = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (!SKIP_DIRS.has(f)) walk(p); }
    else if (f === 'index.html') pages.push(p);
  }
})(DIST);

const text = (html) => html
  .replace(/<head[\s\S]*?<\/head>/, ' ')
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
const count = (html, re) => (html.match(re) || []).length;
const read = (file) => (existsSync(join(DIST, file)) ? readFileSync(join(DIST, file), 'utf8') : '');
const postLinks = (html) => [...html.matchAll(/href="\/articles\/(\d+)"/g)].map((m) => m[1]);
// HTML·XML 에 넣은 글자가 깨졌는가: 한 번 풀었는데도 글자 표시가 남으면 두 번 바뀐 것
const broken = (raw) => /&#/.test(raw) || hasEntity(decode(raw));
const ldDescriptions = (node) => (node && typeof node === 'object' ? Object.entries(node).flatMap(([k, v]) => (k === 'description' && typeof v === 'string' ? [v] : ldDescriptions(v))) : []);

const { except, isOpen } = readOpen();
const posts = JSON.parse(read('posts/index.json') || '[]');
const byId = new Map(posts.map((p) => [p.id, p]));
const reads = nextReads(posts);
const built = new Set();      // 실제로 만들어진 글 쪽
const linked = new Set();     // 다른 글의 「이어서 읽기」에서 링크를 받은 글
const mapped = new Map();     // 칼럼 사이트맵에 있어야 할 주소 → 글 날짜

const errors = [];
const notes = [];
const noindexed = [];
for (const file of pages) {
  const html = readFileSync(file, 'utf8');
  const rel = relative(DIST, file).replace(/\\/g, '/');
  if (SKIP.has(rel)) continue;
  const route = '/' + rel.replace(/(^|\/)index\.html$/, '');
  const url = SITE + (route === '/' ? '/' : route.replace(/\/$/, ''));
  const bad = (msg) => errors.push(`${route}: ${msg}`);
  const id = route.startsWith('/articles/') ? route.slice('/articles/'.length) : '';
  const post = byId.get(id);
  const naver = post?.url || '(글 목록에 없는 글)';
  const original = id && !isOpen(id) ? naver : url;   // 검색엔진에 원본이라고 알려야 할 주소

  // 설명 글자 (검색 제외 페이지도 공유 카드로는 나가므로 함께 본다)
  const descs = [...html.matchAll(/<meta (?:name|property)="((?:og:|twitter:)?description)" content="([^"]*)"/g)];
  if (descs.length !== 3 || new Set(descs.map((m) => m[2])).size !== 1) bad(`설명 3곳(description·og·twitter)이 서로 다르거나 빠짐: ${descs.map((m) => m[1]).join(', ')}`);
  for (const [, name, raw] of descs) if (broken(raw)) bad(`${name} 에 깨진 글자: ${raw.slice(0, 60)}`);
  const lds = [];
  const nodes = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { const data = JSON.parse(m[1]); nodes.push(...(data['@graph'] || [data])); lds.push(...ldDescriptions(data)); } catch (e) { bad(`JSON-LD 파싱 실패: ${e.message}`); }
  }
  for (const d of lds) if (hasEntity(d)) bad(`JSON-LD 설명에 깨진 글자: ${d.slice(0, 60)}`);

  // 글끼리 잇는 링크와 원본 표시 (검색 제외 글도 사람은 읽고, 링크도 주고받는다)
  if (id) {
    built.add(id);
    if (!post) bad('글 목록(posts/index.json)에 없는 글');
    else if (!/^https:\/\/blog\.naver\.com\//.test(naver)) bad(`글 목록의 원문 주소가 네이버 블로그가 아님: ${naver}`);
    const ld = nodes.find((n) => n['@type'] === 'BlogPosting') || {};
    if (ld.mainEntityOfPage !== original) bad(`JSON-LD mainEntityOfPage 불일치: ${ld.mainEntityOfPage} (기대 ${original})`);
    if (ld.isBasedOn !== naver) bad(`JSON-LD isBasedOn 이 네이버 원문이 아님: ${ld.isBasedOn}`);
    if (!html.includes(`<a href="${naver}"`)) bad('「네이버 블로그 원문 보기」 링크가 없음');
    const next = postLinks((html.match(/<section class="related">([\s\S]*?)<\/section>/) || [])[1] || '');
    const expected = (reads.get(id) || []).map((p) => p.id);
    if (next.length !== 3 || next.join() !== expected.join()) bad(`「이어서 읽기」가 정해진 3편이 아님: ${next.join(', ') || '없음'} (기대 ${expected.join(', ')})`);
    for (const to of next) if (to !== id) linked.add(to);
  }

  if (/<meta name="robots" content="noindex/.test(html)) { noindexed.push(rel); continue; }   // 검색 제외 페이지(본문이 거의 없는 글)
  if (id && isOpen(id)) mapped.set(url, post?.date);

  if (count(html, /<title>/g) !== 1) bad(`<title> ${count(html, /<title>/g)}개`);
  const h1 = count(html, /<h1[\s>]/g);
  if (h1 !== 1) bad(`<h1> ${h1}개`);
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  if (desc.length < 50) bad(`description ${desc.length}자 (50자 이상)`);
  const body = text(html);
  if (body.length < 200) bad(`본문 ${body.length}자 (200자 이상)`);

  const canon = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
  if (canon.length !== 1) bad(`canonical ${canon.length}개`);
  else if (canon[0] !== original) bad(`canonical 불일치: ${canon[0]} (기대 ${original}${id ? (isOpen(id) ? ' — 열린 글은 자기 주소' : ' — 닫힌 글은 네이버 원문') : ''})`);

  if (id) {
    const d = decode(desc);
    if (!lds.includes(d)) bad('JSON-LD 설명이 description 과 다름');
    if (badStart(d)) bad(`설명이 인사말·연재 안내로 시작: ${d.slice(0, 60)}`);
    if (greets(d)) notes.push(`${route}: 설명이 안부 인사로 시작: ${d.slice(0, 60)}`);
    if (d.length < 80 || d.length > 155) notes.push(`${route}: 설명 ${d.length}자 (80~155자 밖)`);
  }
  if (route === '/articles') {
    const have = new Set(postLinks(html));
    const missing = posts.filter((p) => !have.has(p.id));
    if (missing.length) bad(`글 링크 ${missing.length}편이 빠짐: ${missing.slice(0, 5).map((p) => p.id).join(', ')}`);
  }
  const og = (html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1];
  if (!og) bad('og:image 없음');
  else if (og.startsWith(SITE + '/') && !existsSync(join(DIST, og.slice(SITE.length + 1)))) bad(`og:image 파일 없음: ${og}`);
}
if (!existsSync(join(DIST, 'favicon.ico'))) errors.push('/favicon.ico 없음');

// 모든 글에 쪽이 있고, 다른 글에서 링크를 받는가
for (const { id } of posts) {
  if (!built.has(id)) errors.push(`/articles/${id}: 글 목록에는 있는데 쪽이 만들어지지 않음`);
  if (!linked.has(id)) errors.push(`/articles/${id}: 「이어서 읽기」로 이 글을 가리키는 다른 글이 없음`);
}

// 칼럼 사이트맵: 열렸고 검색 제외가 아닌 글과 똑같아야 한다. 열린 글이 없으면 파일도 없어야 한다
const articleMap = read('sitemap-articles.xml');
const entries = [...articleMap.matchAll(/<url><loc>([^<]*)<\/loc><lastmod>([^<]*)<\/lastmod><\/url>/g)].map((m) => [m[1], m[2]]);
const inMap = new Map(entries);
if (!mapped.size && existsSync(join(DIST, 'sitemap-articles.xml'))) errors.push('/sitemap-articles.xml: 열린 글이 없는데 파일이 있음');
if (mapped.size && !/^<\?xml [^>]*\?>\s*<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">[\s\S]*<\/urlset>\s*$/.test(articleMap)) errors.push('/sitemap-articles.xml: 없거나 사이트맵 모양이 아님');
if (entries.length !== count(articleMap, /<loc>/g) || inMap.size !== entries.length) errors.push('/sitemap-articles.xml: 날짜 없는 주소나 겹치는 주소가 있음');
for (const [u, date] of mapped) if (inMap.get(u) !== date) errors.push(`/sitemap-articles.xml: ${inMap.has(u) ? `lastmod 가 글 날짜와 다름 ${inMap.get(u)} (기대 ${date})` : '빠진 글'} — ${u}`);
for (const u of inMap.keys()) if (!mapped.has(u)) errors.push(`/sitemap-articles.xml: 있으면 안 되는 주소(닫힌 글·검색 제외 글·없는 글) — ${u}`);

// 네이버가 읽는 두 파일: 개별 글을 알리지 않고, 네이버 로봇의 /articles/ 차단을 지킨다
const siteMap = read('sitemap.xml');
const robots = read('robots.txt');
if (!/<loc>/.test(siteMap)) errors.push('/sitemap.xml: 없거나 비어 있음');
if (/\/articles\/\d|sitemap-articles/.test(siteMap)) errors.push('/sitemap.xml: 개별 글이나 칼럼 사이트맵이 적혀 있음 (네이버가 읽는 파일)');
if (/sitemap-articles/.test(robots)) errors.push('/robots.txt: 칼럼 사이트맵이 적혀 있음 (네이버가 읽는 파일)');
const yeti = [];
let agents = [];
let inRules = false;
for (const line of robots.split(/\r?\n/)) {
  const [, key = '', value = ''] = line.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(\S*)/i) || [];
  if (/^user-agent$/i.test(key)) { if (inRules) agents = []; inRules = false; agents.push(value.toLowerCase()); }
  else if (/^(?:dis)?allow$/i.test(key)) { inRules = true; if (agents.includes('yeti')) yeti.push(`${key.toLowerCase()} ${value}`); }
}
if (!yeti.includes('disallow /articles/') || yeti.some((r) => r.startsWith('allow /articles/'))) errors.push(`/robots.txt: 네이버 로봇(Yeti)의 「Disallow: /articles/」가 없거나 풀려 있음 (지금 ${yeti.join(', ') || '규칙 없음'})`);

// 같은 설명을 쓰는 파일들
for (const [, raw] of read('rss.xml').matchAll(/<description>([\s\S]*?)<\/description>/g)) if (broken(raw)) errors.push(`/rss.xml: 설명에 깨진 글자: ${raw.slice(0, 60)}`);
for (const [, d] of read('llms.txt').matchAll(/^- \[.*\]\(\S+\/articles\/\S+\) \([\d-]+\): (.*)$/gm)) if (hasEntity(d)) errors.push(`/llms.txt: 설명에 깨진 글자: ${d.slice(0, 60)}`);
// 본문에 글자 표시를 그대로 적은 글(HTML 이야기)일 수도 있어 알리기만 한다
for (const p of posts) if (hasEntity(p.excerpt)) notes.push(`/articles/${p.id}: 글 목록 요약에 글자 표시가 남음`);
for (const p of posts) if (offContent(p.excerpt)) notes.push(`/articles/${p.id}: 글 목록 요약이 인사말·안내로 시작: ${p.excerpt.slice(0, 40)}`);
for (const [id, body] of Object.entries(JSON.parse(read('search.json') || '{}'))) if (hasEntity(body)) notes.push(`/articles/${id}: 검색 자료에 글자 표시가 남음`);
for (const id of except) if (!byId.has(id)) notes.push(`scripts/open-articles.json: except 의 ${id} 는 글 목록에 없음`);
if (notes.length) console.log(`한번 봐 주세요 (배포는 계속합니다) ${notes.length}건:\n${notes.slice(0, 10).map((x) => '  - ' + x).join('\n')}${notes.length > 10 ? `\n  … 외 ${notes.length - 10}건` : ''}`);

if (errors.length) {
  console.error(`검색 최적화 검사 실패 ${errors.length}건 (${pages.length}쪽 중):`);
  for (const e of errors.slice(0, 50)) console.error('  - ' + e);
  if (errors.length > 50) console.error(`  … 외 ${errors.length - 50}건`);
  process.exit(1);
}
console.log(`검색 최적화 검사 통과: ${pages.length - noindexed.length}쪽 (title·h1·description·본문·canonical·JSON-LD·og:image·favicon·설명 글자와 첫머리·글끼리 링크·사이트맵·네이버 차단)${noindexed.length ? ` · 검색 제외 ${noindexed.length}쪽` : ''}`);
console.log(`칼럼 ${posts.length}편: 구글·AI 검색에 엶 ${mapped.size}편(sitemap-articles.xml) · 네이버 블로그가 원본 ${posts.filter((p) => !isOpen(p.id)).length}편`);
