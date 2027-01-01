# soodcoach.com 저장소

- **칼럼은 모두 구글·AI 검색에 열려 있다 (2027-01-01)**: 글의 원본 표시(canonical·JSON-LD)는 홈페이지 주소, 글 목록은 `/sitemap-articles.xml`. 되돌리려면 `scripts/open-articles.json` 의 `"open": "all"` 을 `"none"` 으로 바꿔 `npm run build` 를 통과시킨 뒤 커밋·push 한다(원본 표시가 네이버 블로그로 돌아가고 칼럼 사이트맵이 없어진다). 한 편만 닫으려면 `except` 에 글 번호를 적는다. 어느 쪽이든 네이버 블로그 검색을 지키는 장치, 곧 `public/robots.txt` 의 네이버 로봇(Yeti) `/articles/` 차단과 `scripts/indexnow.mjs` 의 칼럼 제외는 그대로 두고, 네이버가 읽는 `sitemap.xml`·`robots.txt` 에는 칼럼 주소를 적지 않는다.
