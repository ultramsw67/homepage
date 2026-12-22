// 옵시디언 vault 의 「수드 사례 연재 목록」 → public/series.json (홈페이지 /series 연재 페이지 자료, 2026-10-05)
// 사용: node scripts/import-series.mjs   (npm run import:blog 가 글 가져오기 뒤에 함께 실행한다)
// 연재 목록 노트는 평일 07:10 자동 작업(tomwiki 연재 문구)이 새 사례 글마다 한 줄씩 더한다 → 08:00 발행 마무리 때 이 파일도 갱신된다.
// 노트가 없으면(다른 컴퓨터·CI) 지난번 series.json 을 그대로 둔다.
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const SRC = 'C:/Obsidian/tomwiki/10_블로그/블로그 운영/수드 사례 연재 목록.md';
const OUT = resolve('public/series.json');

if (!existsSync(SRC)) { console.log('series: 연재 목록 노트가 없어 건너뜀'); process.exit(0); }
const md = readFileSync(SRC, 'utf8');

const series = [];
let cur = null;
for (const line of md.split(/\r?\n/)) {
  let m = line.match(/^## ([A-Z])\. (.+?) \((\d+)편\)\s*$/);
  if (m) { cur = { key: m[1], name: m[2].trim(), desc: '', items: [] }; series.push(cur); continue; }
  if (!cur) continue;
  m = line.match(/^본문 문구: `\[[^\]]+\] ([^`]+)`/);
  // "…분석해보는 연재입니다." → "…분석합니다." (카드 한 줄 설명)
  if (m) { cur.desc = m[1].replace(/ 연재입니다\.$/, '').replace(/분석해보는$/, '분석합니다.').replace(/살펴보는$/, '살펴봅니다.').trim(); continue; }
  // 손으로 쓴 줄은 "[제목](주소) · [[노트]]", 자동 작업이 더한 줄은 "[제목](주소)" 로 끝난다 — 둘 다 받는다
  m = line.match(/^\| *(\d+) *\| *(\d{4}-\d\d-\d\d) *\| *(.*?) *\| *\d* *\| *\[(.+)\]\((https:\/\/blog\.naver\.com\/ultramsw67\/(\d+))\)/);
  if (m) cur.items.push({ no: +m[1], date: m[2], subject: m[3] === '—' ? '' : m[3], title: m[4].replace(/｜/g, '|'), url: m[5], id: m[6] });
}
for (const s of series) s.items.sort((a, b) => a.no - b.no);

const total = series.reduce((n, s) => n + s.items.length, 0);
if (series.length < 6 || total < 59) { console.error(`series: 연재 목록을 다 읽지 못함 (연재 ${series.length}개, ${total}편) → 지난 파일 유지`); process.exit(0); }

const data = { at: series.flatMap((s) => s.items.map((i) => i.date)).sort().pop(), total, series };
const before = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';

// 2026-12-22 안전장치: 지난 series.json 에 있던 글이 새 목록에서 빠지면(편 수가 줄면) 덮어쓰지 않고 멈춘다.
// (12/21 토스 DRI 를 series.json 에만 넣고 노트에 안 넣어, 12/22 08:00 발행 마무리가 70→69편으로 되돌린 일)
// 일부러 편을 지울 때만: SERIES_ALLOW_DECREASE=1 node scripts/import-series.mjs
// 멈추면 임시 폴더에 sood-series-guard.txt 를 남긴다 → 발행 마무리가 보고 배포를 멈추고 알림을 띄운다.
const GUARD = join(tmpdir(), 'sood-series-guard.txt');
if (before) {
  const prev = JSON.parse(before);
  const nowIds = new Set(series.flatMap((s) => s.items.map((i) => i.id)));
  const gone = prev.series.flatMap((s) => s.items.map((i) => ({ ...i, sname: s.name }))).filter((i) => !nowIds.has(i.id));
  if ((gone.length || total < prev.total) && process.env.SERIES_ALLOW_DECREASE !== '1') {
    const list = gone.map((i) => `${i.sname} ${i.no}편 「${i.subject || i.title}」(${i.id})`).join(' / ');
    const msg = `연재 편 수가 줄어듦 ${prev.total}→${total}편${list ? ' · 노트에 없는 글: ' + list : ''}`;
    writeFileSync(GUARD, msg);
    console.error(`series: ✗ ${msg}\n  → series.json·배너를 그대로 두고 멈춤. 「수드 사례 연재 목록」 노트에 그 줄을 넣거나, 일부러 지운 것이면 SERIES_ALLOW_DECREASE=1 로 다시 실행`);
    process.exit(3);
  }
}
if (existsSync(GUARD)) unlinkSync(GUARD);
const next = JSON.stringify(data);
if (before !== next) writeFileSync(OUT, next);
// 편 수가 바뀌면 블로그 사이드바 배너(「스타트업 사례 N편을 분석했습니다」)도 다시 그린다
const prevTotal = before ? JSON.parse(before).total : 0;
if (prevTotal !== total) {
  try { execFileSync(process.execPath, [resolve('scripts/widget-series-banner.mjs')], { stdio: 'inherit', timeout: 120000 }); }
  catch (e) { console.error('series: 배너 다시 그리기 실패 — 지난 그림 유지', e.message); }
}
console.log(`series: 연재 ${series.length}개 · ${total}편${before === next ? ' (변경 없음)' : ' → public/series.json'}`);
