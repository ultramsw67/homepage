import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { services, profile, stats, process, picks } from '../lib/site';
import { loadIndex } from '../lib/posts';
import { COLUMN_TOTAL } from '../lib/columns';
import PostCard from '../components/PostCard';
import CaseBlock from '../components/CaseBlock';
import { Arrow, Down } from '../components/Icons';
import { trackEvent } from '../lib/analytics';

export default function Home() {
  const [posts, setPosts] = useState([]);
  const navigate = useNavigate();
  const [popular, setPopular] = useState(null);
  // 「먼저 읽어 보세요」 3편 — 매일 09:50 대시보드 작업(publish-popular.js)이 네이버 블로그 한 달 조회수 2~4위로 public/picks.json 을 다시 뽑는다 (1위는 아래 「지난 한 달 가장 많이 읽힌 글」 칸, 2026-12-03). 못 받으면 site.js picks
  const [readPicks, setReadPicks] = useState(null);
  useEffect(() => { fetch('/picks.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((p) => { if (p && /^\d{4}-\d\d-\d\d$/.test(p.to || '') && Array.isArray(p.items) && p.items.length === 3 && p.items.every((i) => i.id && i.title)) setReadPicks(p); }).catch(() => {}); }, []);
  useEffect(() => { fetch('/popular.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((p) => { if (p && p.title && p.href) setPopular(p); }).catch(() => {}); }, []);
  useEffect(() => { loadIndex().then(setPosts).catch(() => setPosts([])); }, []);
  const latest = posts.slice(0, 3);

  // 첫 화면 카드에 적은 내용을 상담 폼으로 그대로 옮긴다.
  function toContact(event) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const state = { name: fd.get('leadName')?.trim() || '', email: fd.get('leadEmail')?.trim() || '', message: fd.get('leadIssue')?.trim() || '' };
    navigate('/consulting#contact', { state });
  }

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="eyebrow hero-eyebrow rise d1"><span className="dot" aria-hidden="true" />{profile.role} {profile.name}</p>
            {/* 2026-10-21: 페르소나 인터뷰 1차 반영 — 큰 제목을 방문자 이야기로, 이력은 아래 한 문장으로 (sood-humanize standard 통과) */}
            {/* 2026-11-12 지시서 v3 4단계: 경력 한 줄 (인터랙티비 19년·자문 팀 수·칼럼 수) */}
            <p className="hero-career rise d2"><b>전 (주)인터랙티비 대표이사 19년 · 창업과 매각</b><b>1:1 자문 20팀</b><b>경영 칼럼 {COLUMN_TOTAL}편</b></p>
            <h1 className="rise d2"><span className="nw">창업을 준비 중인</span> <span className="nw">직장인이든</span> <span className="nw">업력 3년 차 대표든,</span><br /><span className="nw">성패를 가르는</span> <span className="nw">다음 선택은</span> <span className="nw">철저히 데이터로</span> <span className="nw">결정해야 합니다</span></h1>
            <p className="lead rise d3">
              사업모델, 숫자, 자금 가운데 지금 제일 급한 것 하나부터 같이 봅니다.
              대기업 기획실에서 사업성을 따졌습니다. 직접 창업해 투자를 받아 키우고 매각까지 해 본 경험으로 자문합니다.
            </p>
            {/* 2026-12-01: 11월 진단 시작 4명 → 진단을 첫 화면 단추로 다시 올림(초기 상담 옆). 이름·연락처 없이 3분 */}
            <div className="actions rise d4">
              <Link className="button primary" to="/consulting#contact" state={{ product: '초기 상담 30분' }}>초기 상담 30분 신청<Arrow /></Link>
              <Link className="button ghost" to="/check" onClick={() => trackEvent('home_to_check')}>3분 진단 해 보기<Arrow /></Link>
            </div>
            <p className="note rise d4" style={{ marginTop: 12, fontSize: 14, color: 'var(--muted)' }}>3분 진단은 질문 10개 · 이름·연락처 없이 바로 시작합니다.</p>
            {profile.voiceIntro && (
              <div className="hero-voice rise d5">
                <p>문성운 소개, 약 1분 · 얼굴 없이 목소리만</p>
                <audio controls preload="none" src={profile.voiceIntro} />
              </div>
            )}
            {profile.handNote && <img className="hero-hand rise d5" src={profile.handNote} alt="손글씨 메모: 숫자는 맞춰야 합니다 — 문성운" width="300" />}
            <div className="hero-meta rise d5">
              <span>회사에 다니며 창업을 준비하는 분, 창업 3년 이내 대표와 함께합니다</span>
              <a className="hero-contact" href="#process">상담 문의는 아래에서<Down /></a>
            </div>
          </div>

          <aside className="pick-card rise d6" aria-labelledby="pick-card-title">
            <h2 id="pick-card-title">먼저 읽어 보세요</h2>
            <p className="note">{readPicks ? '지난 한 달 블로그에서 많이 읽힌 글입니다.' : '처음 오신 분께 권하는 글 3편입니다.'}</p>
            <ol className="pick-list">
              {(readPicks ? readPicks.items : picks).map((p) => (
                <li key={p.id}>
                  <Link to={'/articles/' + p.id}>
                    <span className="pick-tag">{p.tag}</span>
                    <span className="pick-title">{p.title}</span>
                  </Link>
                </li>
              ))}
            </ol>
            <Link className="text-link" to="/articles">칼럼 전체 보기<Arrow /></Link>
          </aside>
        </div>
      </section>

      <section className="trust" aria-label="신뢰 요소">
        <div className="wrap">
          <hr className="gold-rule" />
          <div className="stats-inner">
            {stats.map((s) => (
              <div key={s.label}>
                <strong>{s.dynamic === 'posts' ? s.value.replace('{n}', COLUMN_TOTAL) : s.value}</strong>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 익명 사례: 첫 화면 다음, '지금 어디쯤인가요?'보다 위 (2026-11-12 지시서 v3 3단계) */}
      <section className="section band" id="cases">
        <div className="wrap">
          <CaseBlock />
        </div>
      </section>

      <section className="section" id="doors">
        <div className="wrap">
          <div className="section-head">
            <h2>지금 어디쯤인가요?</h2>
            <p className="lead">단계마다 먼저 볼 것이 다릅니다. 내 쪽 문으로 들어오세요.</p>
          </div>
          <div className="service-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
            <div className="service-card">
              <span className="num">A</span>
              <h3>회사에 다니며 창업을 준비하고 있어요</h3>
              <p className="tagline">무엇부터 할지, 언제 나올지 막막한 단계</p>
              <p>아이디어만 있어도 됩니다. 3분 진단으로 지금 단계와 이번 주에 할 일 하나를 먼저 확인해 보세요.</p>
              <ul><li>3분 진단 · 연락처 없이</li><li>1인 창업 아이템 고르는 5가지 방법</li><li>고객 5명 대화 노트 (무료 자료)</li></ul>
              <Link className="button primary" to="/check" style={{ marginTop: 14 }}>내 단계 3분 진단<Arrow /></Link>
            </div>
            <div className="service-card">
              <span className="num">B</span>
              <h3>창업했어요 (3년 이내)</h3>
              <p className="tagline">지원사업·투자 심사를 앞두고 숫자로 증명해야 하는 단계</p>
              <p>리텐션, 가격, 가치평가처럼 심사에서 묻는 숫자부터 봅니다. 진단에서는 '출시·매출'을 고르면 됩니다.</p>
              <ul><li>3분 진단 · 출시·매출 단계</li><li>TIPS·프리A 심사 준비</li><li>13주 현금흐름, 유닛 이코노믹스</li></ul>
              <Link className="button primary" to="/check" style={{ marginTop: 14 }}>우리 회사 3분 진단<Arrow /></Link>
            </div>
          </div>
        </div>
      </section>


      <section className="section band" id="services">
        <div className="wrap">
          <div className="section-head">
            <h2>이런 문제를 같이 봅니다</h2>
            <p className="lead">사업모델부터 자금, 1인 기업 운영까지 넓게 봅니다. 다만 한 번에 하나씩, 지금 제일 급한 것부터 합니다.</p>
          </div>
          <div className="service-grid">
            {services.map((s) => (
              <Link key={s.id} to={'/consulting#' + s.id} className="service-card">
                <span className="num">{s.number}</span>
                <h3>{s.title}</h3>
                <p className="tagline">{s.tagline}</p>
                <p>{s.description}</p>
                <ul>{s.outputs.map((o) => <li key={o}>{o}</li>)}</ul>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section on-navy" id="story">
        <div className="wrap">
          {/* 문구는 sood-humanize 통과본 (2026-09-24, light, 변경률 0.2%) */}
          <p className="eyebrow">왜 수트와후드인가</p>
          <blockquote className="story-quote">“대기업의 넥타이와 창업가의 후드티, 둘 다 입어봤습니다.”</blockquote>
          <div className="story-body">
            <p>1993년 현대석유화학 기획실에서 첫 경력을 시작해 M&amp;A와 가치평가(Valuation)를 맡았습니다. 수천억 원 규모의 거래를 숫자로 따지는 자리였습니다. 2001년에는 넥타이를 풀고 IT 스타트업 인터랙티비를 창업했습니다. 투자를 유치해 회사를 키웠고 매각까지 이뤄냈습니다.</p>
            <p>그 뒤로 여러 스타트업을 곁에서 자문해 왔습니다. 지금은 수트의 논리와 후드의 실행, 두 경험을 합쳐 창업자를 자문합니다.</p>
          </div>
          <div className="story-sign">
            <div className="who">
              <span className="avatar"><img src="/sood-character-192.webp" alt="" width="58" height="58" /></span>
              <span>
                <span className="name">{profile.name}</span>
                <span className="role">{profile.brand} ({profile.brandEn}) · {profile.role}</span>
              </span>
            </div>
            {/* 최근 한 달 조회수 1위 글 — 매일 09:50 대시보드 작업이 public/popular.json 을 갱신한다 (2026-09-24). 못 받으면 첫 글로 */}
            <div className="story-pick">
              <span className="pick-label">{popular ? '지난 한 달 가장 많이 읽힌 글' : '첫 번째 글'}</span>
              {popular && /^https?:/.test(popular.href)
                ? <a className="text-link" href={popular.href} target="_blank" rel="noreferrer">{popular.title}<Arrow /></a>
                : <Link className="text-link" to={popular ? popular.href : '/articles/224095280583'}>{popular ? popular.title : '넥타이와 후드티'}<Arrow /></Link>}
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="career">
        <div className="wrap">
          <div className="section-head">
            <h2>코치 소개</h2>
          </div>
          <div className="career-grid solo">
            <aside className="portrait">
              <div className="portrait-inner">
                <span className="portrait-avatar"><img src="/sood-character-192.webp" alt={profile.name} width="92" height="92" loading="lazy" /></span>
                <h3>{profile.name} · {profile.brand}</h3>
                <p>기획실에서는 사업성을 따지는 쪽에, 창업하고 나서는 그 숫자를 맞춰야 하는 쪽에 있었습니다. 자료가 정리돼 있지 않아도 지금 상황부터 들려주시면 됩니다.</p>
                <div className="portrait-links">
                  <Link to="/about"><Arrow />경력 전체 보기</Link>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* 2026-10-09: 대표님 문구 그대로 (「홈페이지 안내 문구 최종안11」). 상담 칸 바로 위에서 '왜 같이 봐야 하나'를 잇는다 */}
      <section className="section monologue" id="alone" aria-labelledby="alone-title">
        <div className="wrap">
          <p className="eyebrow">혼자 고민하는 대표에게</p>
          <h2 id="alone-title" className="mono-title">결정은 결국 내 몫이다.</h2>
          <div className="mono-body">
            <p>매출은 지난달보다 늘었다.<br />그런데 월말에 통장을 열면 남은 게 없다.</p>
            <p>가격을 올려야 할까.<br />아니면 지금이라도 방향을 바꿔야 할까.</p>
            <p>주변에 물어보면<br />“잘하고 있어, 곧 될 거야” 하고 어깨를 두드려 준다.<br />고마운 말인데, 답은 아니다.</p>
            <p className="strong">일을 더 하는 건 힘들지 않다.<br />이 길이 맞는지 모르는 채 달리는 게 힘들다.</p>
            <p>오늘 밤도 혼자 엑셀을 열기 전에,<br />돈이 어디서 새는지 누군가와 같이 들여다보고 싶다.</p>
          </div>
          <hr className="mono-rule" />
          <div className="mono-close">
            <p className="mono-label">수드의 1:1 스타트업 경영 자문</p>
            <p>스무 팀과 다음 한 수를 함께 정했습니다.<br />혼자 보던 숫자, 이제 같이 봅니다.</p>
          </div>
        </div>
      </section>

      <section className="section band" id="process">
        <div className="wrap">
          <div className="section-head">
            <h2>상담은 이렇게 진행됩니다</h2>
          </div>
          <div className="process-grid">
            {process.map((p) => (
              <div key={p.step}><span>{p.step}</span><h3>{p.title}</h3><p>{p.desc}</p></div>
            ))}
          </div>
          <div className="entry-offer">
            <div>
              <p className="eyebrow">처음이라면</p>
              <h3>초기 상담 30분 · 보수 없음</h3>
              <p>지금 하시는 일과 어려운 점을 듣고 자문으로 이어 갈 일인지 함께 확인합니다. 자문을 하실지는 상담을 마친 뒤 정하시면 됩니다. 자문을 시작하면 첫 시간에 ‘다음 한 수’ 한 장을 드립니다. 먼저 풀 문제 하나와 그다음 할 일을 종이 한 장에 정리한 것입니다.</p>
            </div>
            {/* 2026-10-09: 첫 화면에 있던 짧은 신청 칸을 이리로 옮김 — 적은 내용은 상담 폼으로 그대로 넘어간다 */}
            <form className="offer-side" onSubmit={toContact} aria-label="상담 요청">
              <div className="field">
                <label htmlFor="leadName">이름</label>
                <input id="leadName" name="leadName" type="text" autoComplete="name" maxLength="100" placeholder="이름 또는 팀 이름" />
              </div>
              <div className="field">
                <label htmlFor="leadEmail">회신받을 이메일</label>
                <input id="leadEmail" name="leadEmail" type="email" autoComplete="email" maxLength="200" placeholder="name@company.com" />
              </div>
              <div className="field">
                <label htmlFor="leadIssue">지금 가장 막힌 것 한 줄</label>
                <input id="leadIssue" name="leadIssue" type="text" maxLength="300" placeholder="지금 가장 급한 문제 하나" />
              </div>
              <button className="button primary block" type="submit">상담 요청 이어서 보내기<Arrow /></button>
              <p className="small">계획서가 없어도 됩니다. 초기 상담 30분은 보수를 받지 않습니다.</p>
            </form>
          </div>
        </div>
      </section>

      <section className="section" id="columns">
        <div className="wrap">
          <div className="section-head row">
            <div>
              <h2>매일 아침 칼럼을 씁니다</h2>
            </div>
            <Link className="button ghost" to="/articles">칼럼 전체 보기 ({COLUMN_TOTAL}편)<Arrow /></Link>
          </div>
          {latest.length ? (
            <div className="post-grid">{latest.map((p) => <PostCard key={p.id} post={p} />)}</div>
          ) : (
            <p className="muted">글을 불러오는 중입니다.</p>
          )}
        </div>
      </section>

      <section className="cta-band on-navy">
        <div className="wrap cta-inner">
          <div>
            <h2>고민을 몇 줄로 보내 주세요</h2>
            <p>계획서가 없어도 됩니다. 지금 상황을 적어 주시면 1~2일 안에 답장드립니다.</p>
          </div>
          {/* 2026-10-09: 바깥 채널·이메일은 바닥글 한 곳, 이메일 주소는 상담 페이지에만 */}
          <div className="actions">
            <Link className="button primary" to="/consulting#contact" state={{ product: '초기 상담 30분' }}>초기 상담 30분 신청<Arrow /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
