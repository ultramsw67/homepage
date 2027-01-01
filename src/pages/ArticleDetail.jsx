import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { loadIndex, loadPost, label, formatDate, nextReads } from '../lib/posts';
import { profile } from '../lib/site';
import { Q, CATEGORY_Q, POST_SHEET, SHEETS } from '../lib/check';
import { trackEvent } from '../lib/analytics';
import PostCard from '../components/PostCard';
import ColumnCta from '../components/ColumnCta';
import TextCover from '../components/TextCover';

// 2026-11-12 지시서 v3 7단계: 글 위에는 글씨 카드 표지를 두고, 본문 맨 앞의 네이버 표지 그림 한 장만 숨긴다
// (표지 그림 앞 글이 짧을 때만 = 맨 앞일 때만. 본문 중간의 다른 그림은 그대로)
function dropCover(html, thumb) {
  if (!html || !thumb) return html || '';
  const i = html.indexOf('<figure');
  if (i < 0) return html;
  const end = html.indexOf('</figure>', i);
  if (end < 0 || !html.slice(i, end).includes(thumb.split('?')[0])) return html;
  if (html.slice(0, i).replace(/<[^>]+>/g, '').length > 800) return html;
  return html.slice(0, i) + html.slice(end + '</figure>'.length);
}

export default function ArticleDetail() {
  const { id } = useParams();
  const [post, setPost] = useState(undefined);
  const [index, setIndex] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;
    setPost(undefined);
    loadPost(id).then((p) => { if (alive) setPost(p); });
    loadIndex().then((i) => { if (alive) setIndex(i); }).catch(() => {});
    return () => { alive = false; };
  }, [id]);

  useEffect(() => { if (post?.title) document.title = post.title + ' | 수트와후드 SOOD'; }, [post]);
  // 이어서 읽기 3편 — 미리 만든 HTML(prerender.mjs)과 같은 함수라 같은 글이 나온다 (2027-01-01)
  const reads = useMemo(() => nextReads(index).get(id) || [], [index, id]);

  if (post === undefined) return <div className="wrap page"><p className="muted">글을 불러오는 중입니다.</p></div>;
  if (post === null) return (
    <div className="wrap page not-found">
      <p className="eyebrow">글을 찾을 수 없습니다</p>
      <h1>주소가 바뀌었거나 삭제된 글입니다</h1>
      <Link className="button primary" to="/articles">글 목록으로</Link>
    </div>
  );

  const pos = index.findIndex((p) => p.id === post.id);
  const newer = pos > 0 ? index[pos - 1] : null;
  const older = pos >= 0 && pos < index.length - 1 ? index[pos + 1] : null;

  return (
    <article className="wrap page reading">
      <Link className="text-link" to={'/articles?ch=blog&c=' + encodeURIComponent(post.category)}>← {label(post.category)}</Link>
      <header className="article-head">
        <h1>{post.title}</h1>
        <p className="meta">
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          <span>·</span><span>{profile.brand} {profile.name}</span>
          {post.url && <><span>·</span><a href={post.url} target="_blank" rel="noreferrer">네이버 원문{post.comments ? ` · 댓글 ${post.comments}` : ''}</a></>}
        </p>
      </header>
      <TextCover kind={label(post.category)} title={post.title} date={post.date} big />
      <div className="article-body" dangerouslySetInnerHTML={{ __html: dropCover(post.html, post.thumb) }} />
      <footer className="article-foot">
        {/* 2026-10-09: 글 주제에 맞는 진단 질문 하나를 글 안에서 바로 누르게 — 누르면 /check 에서 나머지 9개 */}
        {(() => {
          const qi = CATEGORY_Q[post.category] ?? 0;
          const sheet = POST_SHEET[post.id];
          const go = (v) => { trackEvent('article_check_answer', { q: qi + 1, category: post.category }); navigate(`/check?q=${qi}&v=${v}&from=article`); };
          return (
            <div className="article-check">
              <p className="ac-k">이 글을 읽은 분께 질문 하나 · 3분 진단 1/10</p>
              <p className="ac-q">{Q[qi][1]}</p>
              <div className="ac-b">
                <button type="button" onClick={() => go(10)}>예</button>
                <button type="button" onClick={() => go(5)}>조금</button>
                <button type="button" onClick={() => go(0)}>아니오</button>
              </div>
              <p className="ac-n">누르면 나머지 9개 질문으로 이어집니다. 3분이면 끝나고 이번 주 할 일 하나를 알려 드립니다.</p>
              {sheet && <Link className="ac-sheet" to={`/free?pick=${sheet}`} onClick={() => trackEvent('article_to_free', { pick: sheet })}>이 글의 표, 한 장으로 받기 — {SHEETS[sheet].name} →</Link>}
            </div>
          );
        })()}
        <ColumnCta category={post.category} postId={post.id} />
        <nav className="prev-next" aria-label="이전 · 다음 글">
          {newer ? <Link to={'/articles/' + newer.id}><span>다음 글</span>{newer.title}</Link> : <span />}
          {older ? <Link to={'/articles/' + older.id} className="older"><span>이전 글</span>{older.title}</Link> : <span />}
        </nav>
        {reads.length > 0 && (
          <section className="related">
            <p className="eyebrow">이어서 읽기</p>
            <div className="post-grid">{reads.map((p) => <PostCard key={p.id} post={p} />)}</div>
          </section>
        )}
      </footer>
    </article>
  );
}
