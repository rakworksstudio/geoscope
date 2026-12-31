import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { navigate } from '../lib/router.jsx';
import { QUICK_ACTIONS, buildPaletteGroups } from '../lib/palette.js';

// v17 — ⌘K / Ctrl+K / / command palette. Keyboard-first: search all 166 questions, 72 brands,
// 42 categories, + jump to Swap Lab, Opportunities, Watchlist and key sections.
// Data: /data/audit/search-index.json (built from the audit by scripts/build_v17_search_index.mjs).
// The pure search logic lives in ../lib/palette.js (unit-tested in scripts/test_v17.mjs).

export default function CommandPalette({ open, onClose, index, loading = false, error = false, returnFocusRef = null }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [wasOpen, setWasOpen] = useState(false);
  const inputRef = useRef(null);
  const closeRef = useRef(null);
  const listRef = useRef(null);

  // Reset the query synchronously when the palette opens (render-phase state adjustment) so the
  // very first keystroke after ⌘K is never appended to a stale query.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQ('');
      setActive(0);
    }
  }

  const groups = useMemo(() => buildPaletteGroups(q, index), [q, index]);
  const { flat, rows, total } = useMemo(() => {
    const f = [];
    const r = [];
    for (const g of groups) {
      r.push({ type: 'group', id: g.id, label: g.label });
      for (const it of g.items) {
        const idx = f.length;
        f.push(it);
        r.push({ type: 'item', idx, item: it });
      }
    }
    return { flat: f, rows: r, total: f.length };
  }, [groups]);
  const activeIdx = total ? Math.min(active, total - 1) : 0;

  // open/close lifecycle: lock scroll, focus the input before paint, restore focus on close.
  useLayoutEffect(() => {
    if (!open) return undefined;
    document.documentElement.classList.add('palette-open');
    const el = inputRef.current;
    if (el) {
      try { el.focus({ preventScroll: true }); } catch { el.focus(); }
    }
    return () => {
      document.documentElement.classList.remove('palette-open');
      const prev = returnFocusRef && returnFocusRef.current;
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        try { prev.focus({ preventScroll: true }); } catch { /* ignore */ }
      }
    };
  }, [open, returnFocusRef]);

  // keep the highlighted option in view while arrowing through the list
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector(`[data-palette-index="${activeIdx}"]`);
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [activeIdx, open, q]);

  const run = useCallback(
    (item, alt = false) => {
      if (!item) return;
      const href = alt && item.altHref ? item.altHref : item.href;
      onClose();
      navigate(href);
    },
    [onClose],
  );

  const onDialogKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'Tab') {
      // only two focusables exist inside the dialog: the input and the close button
      e.preventDefault();
      if (document.activeElement === inputRef.current) closeRef.current?.focus();
      else inputRef.current?.focus();
      return;
    }
    if (document.activeElement !== inputRef.current) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (total ? (Math.min(a, total - 1) + 1) % total : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (total ? (Math.min(a, total - 1) - 1 + total) % total : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(flat[activeIdx], e.shiftKey);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(Math.max(0, total - 1));
    }
  };

  if (!open) return null;
  const activeItem = flat[activeIdx] || null;
  const showEmpty = q.trim().length > 0 && total === 0 && !loading && !error;

  return (
    <div className="palette-backdrop" data-palette-backdrop="1" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette" role="dialog" aria-modal="true" aria-labelledby="palette-title" data-palette="1" onKeyDown={onDialogKeyDown}>
        <div className="palette-head">
          <span className="mono palette-kicker" id="palette-title">명령 팔레트 · ⌘K / CTRL+K / /</span>
          <input
            ref={inputRef}
            className="palette-input"
            data-palette-input="1"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-autocomplete="list"
            aria-activedescendant={activeItem ? `palette-opt-${activeIdx}` : undefined}
            placeholder="질문 · 브랜드 · 카테고리 · 화면 검색 — 예: 밀맥주, blog.naver.com, 교체 랩"
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
            enterKeyHint="go"
          />
          <button ref={closeRef} type="button" className="palette-close mono" onClick={onClose} data-palette-close="1" aria-label="명령 팔레트 닫기 (Esc)">
            ESC
          </button>
        </div>

        <ul className="palette-list" id="palette-list" role="listbox" aria-label="검색 결과" ref={listRef} data-palette-count={total}>
          {loading && q.trim() ? (
            <li className="palette-status mono" role="presentation" data-palette-loading="1">
              색인 불러오는 중…
            </li>
          ) : null}
          {error && q.trim() ? (
            <li className="palette-status mono" role="presentation" data-palette-error="1">
              색인을 불러오지 못했습니다 — 질문·브랜드·화면 바로 가기는 계속 쓸 수 있습니다.
            </li>
          ) : null}
          {showEmpty ? (
            <li className="palette-status mono" role="presentation" data-palette-empty="1">
              “{q.trim()}”에 맞는 질문·브랜드·카테고리·화면이 없습니다. 질문 문장·카테고리 이름·도메인으로 검색하세요.
            </li>
          ) : null}
          {rows.map((r) =>
            r.type === 'group' ? (
              <li key={`g:${r.id}`} className="palette-group-label mono" role="presentation" aria-hidden="true">
                {r.label}
              </li>
            ) : (
              <li
                key={r.item.key}
                id={`palette-opt-${r.idx}`}
                role="option"
                aria-selected={r.idx === activeIdx}
                className={`palette-item${r.idx === activeIdx ? ' is-active' : ''} pal-${r.item.kind}`}
                data-palette-item={r.idx}
                data-palette-key={r.item.key}
                data-palette-kind={r.item.kind}
                data-palette-index={r.idx}
                onMouseEnter={() => setActive(r.idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => run(r.item, e.shiftKey)}
              >
                <span className="palette-item-hint mono" aria-hidden="true">{r.item.hint}</span>
                <span className="palette-item-main">
                  <span className="palette-item-title">{r.item.title}</span>
                  {r.item.sub ? <span className="palette-item-sub">{r.item.sub}</span> : null}
                </span>
                <span className="palette-item-arrow mono" aria-hidden="true">{r.idx === activeIdx ? '↵' : ''}</span>
              </li>
            ),
          )}
        </ul>

        <div className="palette-foot mono">
          <span>↑↓ 이동 · ↵ 열기{activeItem?.altHref ? ' · ⇧↵ 교체 랩에서 이 질문으로' : ''} · ESC 닫기</span>
          <span className="palette-foot-src">질문 166 · 브랜드 72 · 카테고리 42</span>
        </div>
      </div>
    </div>
  );
}
