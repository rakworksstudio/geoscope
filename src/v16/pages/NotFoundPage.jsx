import React from 'react';
import { Link } from '../lib/router.jsx';

export default function NotFoundPage({ path }) {
  return (
    <main id="main">
      <div className="wrap state-page" data-notfound="1">
        <p className="sec-kicker mono">
          <span className="sec-no">404</span> 찾을 수 없는 주소
        </p>
        <h1 className="page-title">이 주소의 검진표가 없습니다</h1>
        <p className="page-dek">
          요청한 주소 <code className="inline-code">{path || '/'}</code> 는 GeoScope에 없습니다. 주소를 다시 확인하거나 아래에서 시작하세요.
        </p>
        <p className="state-actions">
          <Link href="/" className="btn btn-solid">
            인용 워룸으로
          </Link>
          <Link href="/opportunities/" className="btn btn-ghost">
            빈자리 레이더
          </Link>
          <Link href="/brands/" className="btn btn-ghost">
            브랜드
          </Link>
          <Link href="/questions/" className="btn btn-ghost">
            질문
          </Link>
        </p>
      </div>
    </main>
  );
}
