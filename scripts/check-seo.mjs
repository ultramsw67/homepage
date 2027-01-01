// 빌드 검사: prerender 뒤에 dist/ 의 모든 페이지를 검사하고, 하나라도 틀리면 실패(종료 코드 1)해서 배포를 멈춘다 — 2026-10-05
// 검사: <title> 1개 · <h1> 1개 · description 50자 이상 · 본문 200자 이상 · canonical(글은 네이버 원문, 나머지는 자기 주소)
//       · JSON-LD 파싱 · og:image 가 이 사이트 파일이면 dist 에 실제로 있는지 · favicon.ico 존재
//       · 설명 3곳(description·og·twitter)이 같고, JSON-LD·rss.xml·llms.txt 까지 깨진 글자(&#91; &amp;#91; 등)가 없다 (2027-01-01)
//       · 글 설명이 인사말·자기소개·연재 안내·사이트 주소로 시작하지 않는다 (2027-01-01, 기준은 describe.mjs 의 badStart)
// 알리기만 하고 배포는 막지 않는 것: 글 설명이 80~155자 밖이거나 안부 인사로 시작 · 글 목록 요약과 검색 자료에 남은 글자 표시
// 실행: node scripts/check-seo.mjs  (package.json build 맨 끝에서 자동 실행)
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { badStart, decode, greets, hasEntity } from './describe.mjs';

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
// HTML·XML 에 넣은 글자가 깨졌는가: 한 번 풀었는데도 글자 표시가 남으면 두 번 바뀐 것
const broken = (raw) => /&#/.test(raw) || hasEntity(decode(raw));
const ldDescriptions = (node) => (node && typeof node === 'object' ? Object.entries(node).flatMap(([k, v]) => (k === 'description' && typeof v === 'string' ? [v] : ldDescriptions(v))) : []);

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

  // 설명 글자 (검색 제외 페이지도 공유 카드로는 나가므로 함께 본다)
  const descs = [...html.matchAll(/<meta (?:name|property)="((?:og:|twitter:)?description)" content="([^"]*)"/g)];
  if (descs.length !== 3 || new Set(descs.map((m) => m[2])).size !== 1) bad(`설명 3곳(description·og·twitter)이 서로 다르거나 빠짐: ${descs.map((m) => m[1]).join(', ')}`);
  for (const [, name, raw] of descs) if (broken(raw)) bad(`${name} 에 깨진 글자: ${raw.slice(0, 60)}`);
  const lds = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { lds.push(...ldDescriptions(JSON.parse(m[1]))); } catch (e) { bad(`JSON-LD 파싱 실패: ${e.message}`); }
  }
  for (const d of lds) if (hasEntity(d)) bad(`JSON-LD 설명에 깨진 글자: ${d.slice(0, 60)}`);

  if (/<meta name="robots" content="noindex/.test(html)) { noindexed.push(rel); continue; }   // 검색 제외 페이지(본문이 거의 없는 글)

  if (count(html, /<title>/g) !== 1) bad(`<title> ${count(html, /<title>/g)}개`);
  const h1 = count(html, /<h1[\s>]/g);
  if (h1 !== 1) bad(`<h1> ${h1}개`);
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  if (desc.length < 50) bad(`description ${desc.length}자 (50자 이상)`);
  const body = text(html);
  if (body.length < 200) bad(`본문 ${body.length}자 (200자 이상)`);

  const canon = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
  if (canon.length !== 1) bad(`canonical ${canon.length}개`);
  else if (route.startsWith('/articles/')) { if (!/^https:\/\/blog\.naver\.com\//.test(canon[0])) bad(`글 canonical 이 네이버 원문이 아님: ${canon[0]}`); }
  else if (canon[0] !== url) bad(`canonical 불일치: ${canon[0]} (기대 ${url})`);

  if (route.startsWith('/articles/')) {
    const d = decode(desc);
    if (!lds.includes(d)) bad('JSON-LD 설명이 description 과 다름');
    if (badStart(d)) bad(`설명이 인사말·연재 안내로 시작: ${d.slice(0, 60)}`);
    if (greets(d)) notes.push(`${route}: 설명이 안부 인사로 시작: ${d.slice(0, 60)}`);
    if (d.length < 80 || d.length > 155) notes.push(`${route}: 설명 ${d.length}자 (80~155자 밖)`);
  }
  const og = (html.match(/<meta property="og:image" content="([^"]*)"/) || [])[1];
  if (!og) bad('og:image 없음');
  else if (og.startsWith(SITE + '/') && !existsSync(join(DIST, og.slice(SITE.length + 1)))) bad(`og:image 파일 없음: ${og}`);
}
if (!existsSync(join(DIST, 'favicon.ico'))) errors.push('/favicon.ico 없음');

// 같은 설명을 쓰는 파일들
const read = (file) => (existsSync(join(DIST, file)) ? readFileSync(join(DIST, file), 'utf8') : '');
for (const [, raw] of read('rss.xml').matchAll(/<description>([\s\S]*?)<\/description>/g)) if (broken(raw)) errors.push(`/rss.xml: 설명에 깨진 글자: ${raw.slice(0, 60)}`);
for (const [, d] of read('llms.txt').matchAll(/^- \[.*\]\(\S+\/articles\/\S+\) \([\d-]+\): (.*)$/gm)) if (hasEntity(d)) errors.push(`/llms.txt: 설명에 깨진 글자: ${d.slice(0, 60)}`);
// 본문에 글자 표시를 그대로 적은 글(HTML 이야기)일 수도 있어 알리기만 한다
for (const p of JSON.parse(read('posts/index.json') || '[]')) if (hasEntity(p.excerpt)) notes.push(`/articles/${p.id}: 글 목록 요약에 글자 표시가 남음`);
for (const [id, body] of Object.entries(JSON.parse(read('search.json') || '{}'))) if (hasEntity(body)) notes.push(`/articles/${id}: 검색 자료에 글자 표시가 남음`);
if (notes.length) console.log(`한번 봐 주세요 (배포는 계속합니다) ${notes.length}건:\n${notes.slice(0, 10).map((x) => '  - ' + x).join('\n')}${notes.length > 10 ? `\n  … 외 ${notes.length - 10}건` : ''}`);

if (errors.length) {
  console.error(`검색 최적화 검사 실패 ${errors.length}건 (${pages.length}쪽 중):`);
  for (const e of errors.slice(0, 50)) console.error('  - ' + e);
  if (errors.length > 50) console.error(`  … 외 ${errors.length - 50}건`);
  process.exit(1);
}
console.log(`검색 최적화 검사 통과: ${pages.length - noindexed.length}쪽 (title·h1·description·본문·canonical·JSON-LD·og:image·favicon·설명 글자와 첫머리)${noindexed.length ? ` · 검색 제외 ${noindexed.length}쪽` : ''}`);
