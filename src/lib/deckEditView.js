import { useState } from 'react';

const countFilled = (names) => (names || []).filter(Boolean).length;
const defaultView = (filled, max) => (filled >= max ? 'gear' : 'hero');

/**
 * 덱 편성 창 작업 칸(DeckEditPanel)이 지금 보여줄 것 — 'hero'(영웅 선택) | 'gear'(장비 세팅).
 * - 창 · 라운드 · 팀이 바뀌면(resetKey) 덱이 다 찼을 때만 장비부터
 * - 마지막 영웅을 넣으면 장비로, 영웅을 빼면 다시 영웅 선택으로
 * 덱 카드 칸을 누를 때는 부모가 openSlot(idx) — 빈 칸이면 영웅, 찬 칸이면 장비.
 */
export function useDeckEditView({ heroNames, max = 5, resetKey = '' }) {
  const filled = countFilled(heroNames);
  const [state, setState] = useState(() => ({ key: resetKey, filled, view: defaultView(filled, max) }));

  let current = state;
  if (state.key !== resetKey) {
    current = { key: resetKey, filled, view: defaultView(filled, max) };
    setState(current);
  } else if (state.filled !== filled) {
    let { view } = state;
    if (filled < state.filled) view = 'hero';
    else if (filled >= max) view = 'gear';
    current = { key: resetKey, filled, view };
    setState(current);
  }

  const setView = (view) => setState((prev) => ({ ...prev, view }));
  const openSlot = (idx) => setView(heroNames?.[idx] ? 'gear' : 'hero');
  return { view: current.view, setView, openSlot };
}
