import { useEffect, useState } from 'react';
import ColumnCta from '../components/ColumnCta';
import { Link, useSearchParams } from 'react-router-dom';
import { loadSeries, loadBrunchBooks, formatDate } from '../lib/posts';

// 사례 연재 6개 모아 보기 (2026-10-05). 회차 제목은 네이버 블로그 원문으로 새 창에서 연다.
// 아래에 브런치북 묶음 (2026-12-17, ?s=book 이면 브런치북만).
// 블로그 사이드바 위젯 「수드의 연재 6개」가 이 페이지로 보낸다.
const LATEST = 3;
const short = (name) => name.replace(/^수드의 /, '');

function SeriesItem({ item }) {
  return (
    <li>
      <span className="series-no">{item.no}편</span>
      <span className="series-meta">{item.subject}{item.subject ? ' · ' : ''}{formatDate(item.date)}</span>
      <a className="series-title" href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
    </li>
  );
}

// 브런치북 회차 (2026-12-17): 1화부터 차례로, 원문은 브런치 새 창 (규칙 41 예외 — 사용자 승인)
function BookItem({ item }) {
  return (
    <li>
      <span className="series-no">{item.no}화</span>
      <span className="series-meta">{formatDate(item.date)}</span>
      <a className="series-title" href={item.url} target="_blank" rel="noreferrer">{item.title}<span className="series-ext" aria-hidden="true">↗</span></a>
    </li>
  );
}

function BookCard({ b, full, onToggle }) {
  const shown = full ? b.items : b.items.slice(0, LATEST);
  return (
    <section className={full ? 'series-card book-card is-open' : 'series-card book-card'} id={'series-' + b.key} aria-labelledby={'series-h-' + b.key}>
      <header className="series-head">
        <span className="series-key" aria-hidden="true">책</span>
        <div>
          <h2 id={'series-h-' + b.key}>{b.name}</h2>
          {b.desc && <p>{b.desc}</p>}
        </div>
        <span className="series-count">{b.items.length}편{b.done ? ' · 완결' : ''}</span>
      </header>
      <ol className="series-list">{shown.map((i) => <BookItem key={i.id} item={i} />)}</ol>
      {onToggle && b.items.length > LATEST && (
        <button type="button" className="series-more" aria-expanded={full} onClick={onToggle}>
          {full ? '앞 3편만 보기' : `전체 ${b.items.length}편 보기`}
        </button>
      )}
    </section>
  );
}

function SeriesCard({ s, full, onToggle }) {
  // onToggle 이 없으면(연재 하나만 고른 화면) 늘 전체 목록
  const newest = [...s.items].reverse();
  const shown = full ? newest : newest.slice(0, LATEST);
  return (
    <section className={full ? 'series-card is-open' : 'series-card'} id={'series-' + s.key} aria-labelledby={'series-h-' + s.key}>
      <header className="series-head">
        <span className="series-key" aria-hidden="true">{s.key}</span>
        <div>
          <h2 id={'series-h-' + s.key}>{s.name}</h2>
          <p>{s.desc}</p>
        </div>
        <span className="series-count">{s.items.length}편</span>
      </header>
      <ol className="series-list">{shown.map((i) => <SeriesItem key={i.id} item={i} />)}</ol>
      {onToggle && s.items.length > LATEST && (
        <button type="button" className="series-more" aria-expanded={full} onClick={onToggle}>
          {full ? '최신 3편만 보기' : `전체 ${s.items.length}편 보기`}
        </button>
      )}
    </section>
  );
}

export default function Series() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState({});
  const [params, setParams] = useSearchParams();
  const pick = (params.get('s') || '').toUpperCase();

  const [bookData, setBooks] = useState(null); // null = 받는 중

  useEffect(() => { loadSeries().then(setData).catch(() => setError(true)); }, []);
  // 브런치북은 따로 받는다 — 못 받아도 블로그 연재는 그대로 보인다
  useEffect(() => { loadBrunchBooks().then(setBooks); }, []);

  const list = data ? data.series : [];
  const books = bookData || [];
  // ?s=book: 받는 중엔 브런치북 자리로 두고, 못 받았으면(빈 목록) 전체로 되돌린다
  const bookPick = pick === 'BOOK' && (bookData === null || books.length > 0);
  const chosen = bookPick ? null : list.find((s) => s.key === pick);
  const shown = bookPick ? [] : chosen ? [chosen] : list;
  // 고르기 단추는 모두 편 수 (2026-12-17): 전체 = 블로그 연재 편수 + 브런치북 편수
  const bookTotal = books.reduce((n, b) => n + b.items.length, 0);
  const showBooks = books.length > 0 && !chosen && (bookPick || data || error);

  function choose(key) {
    setParams((prev) => {
      const n = new URLSearchParams(prev);
      if (key) n.set('s', key); else n.delete('s');
      return n;
    }, { replace: true });
  }

  return (
    <div className="wrap page">
      <header className="page-head">
        <p className="eyebrow">연재</p>
        <h1>앞서간 회사들의 케이스 스터디에서<br />우리 회사에 맞는 <em>성장 전략</em>을 찾습니다</h1>
        <p className="lead">
          블로그 사례 글{data ? ` ${data.total}편` : ''}을 연재별로 모았습니다. 수익 구조, 첫 제품, 방향 전환, 혼자 일하는 법,
          AI 스타트업, 창업자의 결정.{books.length > 0 ? ` 한 권으로 이어 읽는 브런치북 ${books.length}권(${bookTotal}편)도 아래에 함께 두었습니다.` : ''}
          {' '}회차 제목을 누르면 원문이 새 창에서 열립니다.
        </p>
      </header>

      {data && (
        <div className="filters series-filters" aria-label="연재 고르기">
          <button type="button" aria-pressed={!chosen && !bookPick} onClick={() => choose('')}>전체 {data.total + bookTotal}</button>
          {list.map((s) => (
            <button key={s.key} type="button" aria-pressed={chosen?.key === s.key} onClick={() => choose(s.key)}>
              {short(s.name)} {s.items.length}
            </button>
          ))}
          {books.length > 0 && (
            <button type="button" aria-pressed={bookPick} onClick={() => choose('book')}>브런치북 {bookTotal}</button>
          )}
        </div>
      )}

      {error && !bookPick && <p className="empty" role="status">연재 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>}
      {!data && !error && <p className="muted">연재 목록을 불러오는 중입니다.</p>}
      {data && shown.length > 0 && (
        <div className={chosen ? 'series-grid one' : 'series-grid'}>
          {shown.map((s) => (
            <SeriesCard key={s.key} s={s} full={Boolean(chosen) || Boolean(open[s.key])} onToggle={chosen ? null : () => setOpen({ ...open, [s.key]: !open[s.key] })} />
          ))}
        </div>
      )}

      {showBooks && (
        <section className={bookPick ? 'book-shelf is-only' : 'book-shelf'} aria-labelledby="book-shelf-h">
          <div className="book-shelf-head">
            <h2 id="book-shelf-h">브런치북</h2>
            <p>브런치에 한 권으로 엮은 이야기입니다. 1화부터 차례로 읽도록 앞 회차부터 보여 드립니다.</p>
          </div>
          <div className="series-grid">
            {books.map((b) => (
              <BookCard key={b.key} b={b} full={Boolean(open[b.key])} onToggle={() => setOpen({ ...open, [b.key]: !open[b.key] })} />
            ))}
          </div>
        </section>
      )}

      {data && (
        <p className="series-foot muted">
          새 편이 나오면 이 목록에 바로 더해집니다. 다른 글은 <Link to="/articles">글 전체 보기</Link>에서,
          내 회사에 맞춰 같이 보고 싶다면 <Link to="/consulting#contact">상담 문의</Link>로 오세요.
        </p>
      )}
      {data && <div className="list-cta"><ColumnCta title="연재에서 다룬 문제를 내 회사에 맞춰 보고 싶다면" /></div>}
    </div>
  );
}
