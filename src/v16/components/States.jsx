// GeoScope v21 — explicit empty / slow / error screen states (stability condition).
// Each one is a distinct, named component with its own data-* hook so the screen code and the
// E2E tests can point at the exact state that is shown:
//   <EmptyState>  data-state="empty"  data-empty-state="1"   — 빈 입력·검색 0건 + 복구 버튼
//   <SlowNotice>  data-state="slow"   data-slow-notice="1"   — 4초 이상 지연 안내 + 취소·재시도
//   <ErrorState>  data-state="error"  data-error-state="1"   — API/네트워크 오류 코드 + 다시 시도

export function EmptyState({ code = 'EMPTY · 빈 결과', line, children, testid = 'stamp-empty' }) {
  return (
    <div className="state-box state-empty" role="status" aria-live="polite" data-state="empty" data-empty-state="1" data-testid={testid}>
      <p className="mono state-code" data-state-code="1">
        {code}
      </p>
      <p className="state-line" data-state-line="1">
        {line}
      </p>
      {children ? <div className="state-actions">{children}</div> : null}
    </div>
  );
}

export function SlowNotice({ code = 'SLOW · 4초 이상 지연', line, onCancel, onRetry, cancelLabel = '요청 취소', retryLabel = '다시 시도' }) {
  return (
    <div className="state-box state-slow" role="status" aria-live="polite" data-state="slow" data-slow-notice="1">
      <p className="mono state-code" data-state-code="1">
        {code}
      </p>
      <p className="state-line" data-state-line="1">
        {line}
      </p>
      <div className="state-actions">
        <button type="button" className="btn btn-solid btn-sm" onClick={onCancel} data-slow-cancel="1">
          {cancelLabel}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry} data-slow-retry="1">
          {retryLabel}
        </button>
      </div>
    </div>
  );
}

export function ErrorState({ code = 'ERROR', httpStatus = 0, line, onRetry, retryLabel = '다시 시도' }) {
  const codeText = `API 오류 · ${code || 'ERROR'}${httpStatus ? ` · HTTP ${httpStatus}` : ''}`;
  return (
    <div className="state-box state-error" role="alert" data-state="error" data-error-state="1">
      <p className="mono state-code" data-state-code="1">
        {codeText}
      </p>
      <p className="state-line" data-state-line="1">
        {line}
      </p>
      <div className="state-actions">
        <button type="button" className="btn btn-solid btn-sm" onClick={onRetry} data-error-retry="1">
          {retryLabel}
        </button>
      </div>
    </div>
  );
}
