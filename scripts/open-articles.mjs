// 홈페이지 칼럼을 구글·AI 검색에 여는 스위치(scripts/open-articles.json)를 읽는 한 곳 — prerender.mjs 와 check-seo.mjs 가 함께 쓴다 (2027-01-01)
//  open "all"  : 모든 글(앞으로 들어올 새 글까지)의 원본 표시가 홈페이지 주소이고, 칼럼 사이트맵에 실린다
//  open "none" : 모든 글의 원본 표시가 네이버 블로그 원문이고, 칼럼 사이트맵이 없다 (2026-10-02 ~ 12-31 상태)
//  except      : 여기 적은 글 번호만 네이버를 원본으로 둔다
// 낱말을 잘못 적었을 때 말없이 열거나 닫지 않도록, 모르는 값이면 빌드를 멈춘다.
// 네이버 로봇(Yeti)의 /articles/ 차단(robots.txt)과 IndexNow 칼럼 제외는 이 스위치와 상관없이 늘 그대로다.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function readOpen(file = resolve('scripts/open-articles.json')) {
  const { open, except = [] } = JSON.parse(readFileSync(file, 'utf8'));
  if (open !== 'all' && open !== 'none') throw new Error(`scripts/open-articles.json: open 은 "all" 이나 "none" 이어야 합니다 (지금 ${JSON.stringify(open)})`);
  if (!Array.isArray(except) || !except.every((id) => /^\d+$/.test(id))) throw new Error(`scripts/open-articles.json: except 는 글 번호 목록이어야 합니다, 예: ["224404004807"] (지금 ${JSON.stringify(except)})`);
  const closed = new Set(except.map(String));
  return { open, except: [...closed], isOpen: (id) => open === 'all' && !closed.has(String(id)) };
}
