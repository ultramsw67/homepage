import { caseCards } from '../lib/site';

// 익명 사례 네 장 (2026-11-12, 지시서 v3 3단계). 홈(첫 화면 다음)과 상담 페이지(제목과 상품 칸 사이)에 같이 쓴다.
// 2026-12-03: 후기 모집 칸(첫 1회 보수 절반) 삭제 — 실익 없고 신뢰·금액 표기 원칙과 어긋남. 후기는 실제 고객이 생기면 할인 없이 받아 이 자리에.
export default function CaseBlock() {
  return (
    <>
      <div className="section-head">
        <h2>함께 푼 문제 · 익명 사례</h2>
        <p className="lead">초기 스타트업과 1:1로 진행한 자문 가운데 일부입니다. 고객사 이름은 밝히지 않습니다. 후기가 아니라 제가 정리한 사례입니다.</p>
      </div>
      <div className="case-grid">
        {caseCards.map((c) => (
          <div key={c.tag} className="service-card case-card">
            <span className="num">{c.tag}</span>
            <h3>{c.title}</h3>
            <p className="tagline">결과: {c.result}</p>
          </div>
        ))}
      </div>
    </>
  );
}
